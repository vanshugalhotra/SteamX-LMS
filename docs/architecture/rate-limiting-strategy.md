# Rate limiting and backpressure

Sized for 2-30 schools. A whole school often shares one public NAT IP, so per-IP limits are high.

## Layers

| Layer         | Where                                                                                                   | What it does                                                                                                                                                                                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| WAF (edge)    | `infra/lib/constructs/edge-web-acl.ts`, `edge.rateLimitsPer5Min` in `infra/lib/environments/staging.ts` | AWS IP reputation list, then per-IP limits per 5 min: login 600, `/api/*` 10,000, everything 30,000. A block is a WAF `403`, not a `429`.                                                                                                                          |
| App throttler | `src/throttling/`                                                                                       | 60 s windows. One of `user` (valid session) or `ip` (no session) applies, plus `login` for login and change-password. Exceeding a limit gives `429 TOO_MANY_REQUESTS` with `Retry-After`. Limits: `THROTTLE_*` in [Environment](../operations/environment.md).     |
| DB pool       | `src/prisma/prisma.service.ts`, `config/app-constants.ts`                                               | `DB_POOL_MAX` connections per task. A 5 s acquire timeout (2 s for a transaction), or a transaction past its time limit (5 s by default), gives `503 DATABASE_UNAVAILABLE`; the 15 s statement timeout gives `503 DATABASE_QUERY_TIMEOUT`. Both are safe to retry. |

Health routes skip throttling. `trust proxy = 2` (CloudFront → ALB → app) takes the client IP from
`X-Forwarded-For`. IPv6 is masked to `/64` in the app.

## Frontend behavior

The frontend reads `Retry-After` from 429 responses, shows one deduplicated global message, and
disables login submission until the wait has passed. TanStack Query does not retry 4xx responses;
429 queries are also not automatically refetched on mount or reconnect until the wait has passed
(60 seconds if there is no `Retry-After`). Before that, only an explicit user action retries them.

## Known limits

- **Counters live in each task's memory.** With up to 2 tasks, the effective limit is up to 2× the
  configured value. Counters reset on deploy.
- **Proxy trust depends on the ALB being reachable only from CloudFront.** The ALB allows only the
  CloudFront prefix list plus the `X-Origin-Verify` header. If the ALB is ever opened directly,
  callers can spoof `X-Forwarded-For` and dodge the IP limits.
- **Login spraying.** Every login runs Argon2id, even for unknown IDs. Rotating valid-format
  SteamX IDs bypasses the 10/min `login` key, up to the 300/min `ip` limit. On 0.5 vCPU tasks, only
  the WAF's 600 per 5 min bounds this.
- **A shared NAT burns the shared quota.** The `ip` throttler runs before `login`. One user retrying
  past 10/min still uses up the school's `ip` budget for that minute.
- **No per-account cap across IPs.** `login` keys on SteamX ID + IP. This is a deliberate choice: a
  per-account cap would let anyone lock out an account whose ID they know.
- **A classmate can block one person's login.** Behind a shared school IP, everyone shares the same
  SteamX ID + IP key, so about 11 wrong logins a minute with someone's ID gives that person a 429 even
  with the right password. It lasts only while the attempts continue, and existing sessions keep
  working. Accepted (2026-12-23). The victim's `userId` is on the `Login failed` log lines.
- **WAF counts IPv6 per `/128`**, while the app counts per `/64`.
- **429 log lines have no `userId`**, because the throttler runs before `AuthGuard`. If you add a
  throttler, also add its `Retry-After-<name>` header name to `HttpExceptionFilter`; the names are
  hard-coded there.

Operating the WAF: [Edge protection](../operations/edge-protection.md).
