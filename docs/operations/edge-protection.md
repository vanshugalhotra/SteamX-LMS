# Edge protection runbook

CloudFront uses a WAFv2 web ACL in `us-east-1` with `CLOUDFRONT` scope. The ACL defaults to
Allow; each listed rule blocks requests when its condition is met. Staging uses the Free plan.
Production is not deployed; Pro is planned.

## Rules and thresholds

Rules run in this order:

| Rule                                    | Threshold per source IP / rolling 5 minutes | Scope                                                      |
| --------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| `AWSManagedRulesAmazonIpReputationList` | AWS-managed IP reputation                   | Entire distribution                                        |
| `LoginPer5Min`                          | 600                                         | Paths starting with `/api/v1/auth/login`, case-insensitive |
| `ApiPer5Min`                            | 10,000                                      | Paths starting with `/api/`, case-insensitive              |
| `AllRequestsPer5Min`                    | 30,000                                      | Entire distribution                                        |

The limits are intentionally generous because multiple students and teachers at a school may
share a public IP. They are starting thresholds, not a substitute for reviewing real traffic.
`AllRequestsPer5Min` is omitted if its `EnvConfig` value is `null`.

## Staging plan subscription

1. While staging is still on pay-as-you-go, run `pnpm staging:deploy foundation`. This deploys
   `SteamxStagingEdgeProtection` first, then the Foundation distribution with the ACL attached.
2. Subscribe to the CloudFront plan in the AWS console.
3. Record what the console did below before making further ACL changes.

### Subscription result

To be recorded after the first staging subscription:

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
- On the Free plan, inspect WAF sampled requests and the rule's `BlockedRequests` CloudWatch metric.
  Use the rule metric name to distinguish login, API, all-request, and IP-reputation matches.

Review thresholds against these metrics after the first real schools use the platform.

## Production checklist

- Subscribe to CloudFront Pro.
- Add a custom 429 block response whose JSON body matches the API error envelope:
  `statusCode`, `code: "TOO_MANY_REQUESTS"`, and `message`; include a `Retry-After` header.
- Enable WAF logging to an `aws-waf-logs-*` log group. Redact cookie and authorization fields and
  set 30-day retention.
- Use the same `EnvConfig.edge.rateLimitsPer5Min` shape for production configuration.

## Verification checklist

- A direct request to the ALB DNS name is refused; only CloudFront can reach the ALB.
- `https://<public-domain>/health/live` returns the SPA `index.html`, not an API response.
- Login and HLS playback still work.
- Request logs show the real client IP.
