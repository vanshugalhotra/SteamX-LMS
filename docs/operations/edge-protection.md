# Edge protection runbook

The WAFv2 web ACL lives in the `<Env>EdgeProtection` stack (`us-east-1`, CloudFront scope). Rules
and thresholds are described in [Rate limiting](../architecture/rate-limiting-strategy.md). Limits
are set in `edge.rateLimitsPer5Min` in `infra/lib/environments/staging.ts`.

CloudWatch metrics per rule: `SteamxLoginPer5Min`, `SteamxApiPer5Min`, `SteamxAllRequestsPer5Min`,
`SteamxAmazonIpReputationList`.

## A school reports being blocked

1. Check the rule's `BlockedRequests` metric and the WAF sampled requests to find which rule
   matched. A WAF block is a plain `403` from CloudFront. An app throttle is a JSON
   `429 TOO_MANY_REQUESTS`.
2. Raise the matching `edge.rateLimitsPer5Min` value and run `pnpm infra:deploy --staging foundation`. In
   an emergency, edit the rule in the console first, then copy the value back into config and
   deploy, or the next deploy reverts it.
3. To watch a rule without blocking, switch its action from `Block` to `Count` in CDK, deploy, and
   switch it back when you are done.

Review the thresholds against real traffic once the first schools are live.

## Plan choice

Staging stays on CloudFront pay-as-you-go. The Free flat-rate plan rejects this ACL's byte-match
scope-down statements. If a flat-rate plan is adopted and the console replaces the ACL, stop
setting `webAclId` in CDK and treat the console ACL as the source of truth.

## Before production

- Decide on CloudFront Pro.
- Return a custom `429` with `Retry-After` from WAF instead of `403`.
- Enable WAF logging to an `aws-waf-logs-*` group, with cookie and authorization fields redacted
  and 30-day retention.

## Verify after a change

- A direct request to the ALB DNS name is refused.
- `https://<host>/health/live` returns the SPA `index.html` (health is not under `/api`).
- Login and video playback work.
- Request logs show the real client IP.
