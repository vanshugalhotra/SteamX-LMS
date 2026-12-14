# Edge protection runbook

CloudFront uses a WAFv2 web ACL in `us-east-1` with `CLOUDFRONT` scope. For rule thresholds,
priorities, and how WAF interacts with backend throttling, see the
[rate-limiting strategy](../architecture/rate-limiting-strategy.md).

Rule keys in `infra/lib/environments/staging.ts` (`edge.rateLimitsPer5Min`) map to CloudWatch
metrics `SteamxLoginPer5Min` (`login`), `SteamxApiPer5Min` (`api`), and
`SteamxAllRequestsPer5Min` (`all`; omitted when `null`), alongside `SteamxAmazonIpReputationList`.

## Staging plan choice

1. Deploy with `pnpm staging:deploy foundation`. This deploys `SteamxStagingEdgeProtection` first,
   then the Foundation distribution with the ACL attached.
2. Keep staging on pay-as-you-go. The console rejected the Free plan because this ACL uses
   byte-match scope-down statements for the login and API rate rules. Pro supports those rules,
   but staging does not need the flat-rate plan.
3. Confirm the ACL remains attached to the distribution and use the WAF metrics below to monitor it.

### Subscription result

No flat-rate CloudFront plan was selected for staging. The Free plan rejected the byte-match
statements; Pro was available but not selected. If a plan subscription is evaluated later, record:

- Did the console accept the existing ACL?
- Did the console replace the existing ACL?
- Did the rule cap accept the IP-reputation managed rule group?

If the console replaces the ACL, stop setting `webAclId` in CDK and treat the console-managed ACL
as the source of truth.

## Responding to blocked schools

- Raise a limit by changing the matching `edge.rateLimitsPer5Min` value in
  `infra/lib/environments/staging.ts` and deploying Foundation. For an emergency, edit the rule in
  the console first, then back-port the final value to config and deploy.
- To temporarily observe a rule without blocking, change only that rule's action from `Block` to
  `Count` in CDK and deploy. Restore `Block` after diagnosing the traffic.
- On pay-as-you-go, inspect WAF sampled requests and the rule's `BlockedRequests` CloudWatch
  metric. Use the rule metric name to distinguish login, API, all-request, and IP-reputation matches.

Review thresholds against these metrics after the first real schools use the platform.

## Production checklist

- Subscribe to CloudFront Pro.
- For the custom 429 response contract, see [API error codes](../api/error-codes.md); include a `Retry-After` header.
- Enable WAF logging to an `aws-waf-logs-*` log group. Redact cookie and authorization fields and
  set 30-day retention.
- Use the same `EnvConfig.edge.rateLimitsPer5Min` shape for production configuration.

## Verification checklist

- A direct request to the ALB DNS name is refused; only CloudFront can reach the ALB.
- `https://<public-domain>/health/live` returns the SPA `index.html`, not an API response.
- Login and HLS playback still work.
- Request logs show the real client IP.
