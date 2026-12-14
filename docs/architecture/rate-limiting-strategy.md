# Rate-Limiting Strategy

Multi-layer defense sized for 2–30 schools where students and teachers share school NAT IPs.

## Layers and Config

Request path: `Client → CloudFront WAF → ALB → ECS Fargate (NestJS) → PostgreSQL`

### 1. Edge: CloudFront WAFv2

Defined in [edge-web-acl.ts](../../infra/lib/constructs/edge-web-acl.ts); thresholds per environment in [staging.ts](../../infra/lib/environments/staging.ts). Defaults to `Allow`, evaluates in priority order, and returns WAF `403` when blocked (custom `429` is on the [edge protection runbook](../operations/edge-protection.md) production checklist).

| Priority | Rule                     | Config key                     | Limit (per IP / 300s)        | Scope                              |
| -------- | ------------------------ | ------------------------------ | ---------------------------- | ---------------------------------- |
| 0        | `AmazonIpReputationList` | —                              | AWS managed                  | Entire distribution                |
| 1        | `LoginPer5Min`           | `edge.rateLimitsPer5Min.login` | `600`                        | `/api/v1/auth/login*` (lowercased) |
| 2        | `ApiPer5Min`             | `edge.rateLimitsPer5Min.api`   | `10,000`                     | `/api/*` (lowercased)              |
| 3        | `AllRequestsPer5Min`     | `edge.rateLimitsPer5Min.all`   | `30,000` (omitted if `null`) | Entire distribution                |

Thresholds are high because an entire school can sit behind one public IP.

### 2. HTTP Server, Proxy Trust, and Guard Order

Defined in [configure-app.ts](../../apps/backend/src/configure-app.ts) and [app.module.ts](../../apps/backend/src/app.module.ts):

- `trust proxy = 2` (`CloudFront → ALB → app`): extracts client IP from `X-Forwarded-For` (`request.ip`).
- Body limit: `JSON_BODY_LIMIT = '1mb'`.
- Node HTTP timeouts: `keepAliveTimeout = 65_000 ms`, `headersTimeout = 66_000 ms`, `requestTimeout = 70_000 ms` (`requestTimeout >= headersTimeout`).
- Global guard order: `OriginGuard → ThrottlerGuard → AuthGuard → PermissionGuard`. Mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) without an allowed `Origin` fail with `403 ORIGIN_NOT_ALLOWED` before touching rate-limit counters.

### 3. Application Throttling (`@nestjs/throttler`)

Defined in [throttling.module.ts](../../apps/backend/src/throttling/throttling.module.ts), [request.ts](../../apps/backend/src/throttling/request.ts), and [env.schema.ts](../../apps/backend/src/config/env.schema.ts).

- **Window & storage:** `THROTTLE_WINDOW_MS = 60_000` (60s window and 60s block duration), stored in-process in `ThrottlerStorageService` (idle sweep every 60s). Keys are `sha256("${name}:${tracker}")`.
- **IP normalization:** `getClientIp` uses `@nestjs/throttler`'s `normalizeIp(..., 64)` — masks IPv6 to `/64` and unwraps `::ffff:` IPv4-mapped addresses.
- **Session detection:** `getSessionUserId` verifies the `steamx_session` JWT once per request (memoized on `req.rateLimitSessionUserId`). Missing, malformed, or expired cookies fall back to anonymous (`ip`).
- **Health exemption:** `HealthController` (`/health/live`, `/health/ready`) skips all three throttlers via `@SkipThrottle`.

| Order | Name    | Env var (default / min, int >= 1) | Applies when                                                     | Tracker key                                                                                                                                                          |
| ----- | ------- | --------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `user`  | `THROTTLE_USER_PER_MIN` (`120`)   | Valid `steamx_session` JWT                                       | `userId`                                                                                                                                                             |
| 2     | `ip`    | `THROTTLE_IP_PER_MIN` (`300`)     | No valid `steamx_session` JWT                                    | Normalized IP (`/64` for IPv6)                                                                                                                                       |
| 3     | `login` | `THROTTLE_LOGIN_PER_MIN` (`10`)   | `POST /api/v1/auth/login` or `POST /api/v1/auth/change-password` | Login: `${normalizedSteamxId}:${ip}` (falls back to `ip` if `steamxId` is non-string or fails `isValidSteamxId`). Change-password: `change-password:${userId ?? ip}` |

- **429 response contract** ([http-exception.filter.ts](../../apps/backend/src/common/filters/http-exception.filter.ts), [configure-app.ts](../../apps/backend/src/configure-app.ts)):
  - Status `429`, JSON `{ statusCode: 429, code: 'TOO_MANY_REQUESTS', message, requestId }`, standard `Retry-After` header (exposed in CORS `exposedHeaders`), logged at `warn` by `LoggingModule`.

### 4. Database Pool & Timeouts (Backpressure)

Defined in [prisma.service.ts](../../apps/backend/src/prisma/prisma.service.ts), [app-constants.ts](../../apps/backend/src/config/app-constants.ts), and [health.service.ts](../../apps/backend/src/health/health.service.ts).

| Setting                              | Source                               | Value                                        | Failure / behavior                                                                               |
| ------------------------------------ | ------------------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Pool max connections                 | `DB_POOL_MAX`                        | `10` per task (`1`–`50`)                     | Limits concurrent DB work per task                                                               |
| Connection acquire timeout           | `DB_CONNECTION_TIMEOUT_MILLISECONDS` | `5_000 ms`                                   | Returns `503 DATABASE_UNAVAILABLE`; pool-exhaustion `warn` log throttled to once per `60_000 ms` |
| Query statement timeout              | `DB_STATEMENT_TIMEOUT_MILLISECONDS`  | `15_000 ms`                                  | Returns `503 DATABASE_QUERY_TIMEOUT`                                                             |
| Idle connection / lifetime / idle tx | `prisma.service.ts`                  | `30_000 ms` / `1_800 s` / `30_000 ms`        | Reclaims idle or stuck transactions                                                              |
| Readiness probe timeout              | `health.service.ts`                  | `2_000 ms` (`1_500 ms` SQL, `1_000 ms` wait) | Returns `503` without consuming long pool slots                                                  |

## Known Limitations and Bewares

- **Per-task in-memory counters:** no Redis is used. With ECS autoscaling `minTasks: 1`, `maxTasks: 2`, effective app limits can reach up to `2×` configured values across tasks and reset on task restart/deploy.
- **Proxy trust assumption:** `trust proxy = 2` is safe only while the ALB security group allows traffic solely from CloudFront (with `X-Origin-Verify`). Direct access to the ALB or app lets callers spoof `X-Forwarded-For` and rotate IP-keyed throttles.
- **WAF IPv6 granularity & 5-minute bursts:** WAF `aggregateKeyType: 'IP'` counts per exact `/128` IPv6 address (unlike the app's `/64` masking), and `LoginPer5Min = 600 / 300s` permits a 1-minute burst up to the backend's `THROTTLE_IP_PER_MIN` (`300/min`).
- **Argon2id login spraying from one IP:** `POST /auth/login` runs Argon2id (`19,456 KiB` RAM, `timeCost: 2`) on every attempt (even unknown IDs). Varying valid-format `steamxId`s bypasses the `10/min` `login` key up to `300/min` (`ip`) or `120/min` (`user` with a valid cookie), which is bounded on 0.5 vCPU / 1 GB tasks only by WAF's `600 / 5 min`.
- **Shared NAT IP exhaustion order:** `ip` (`300/min`) runs before `login` (`10/min`) in `throttlers`, so unauthenticated login retries past `10/min` on one ID still burn the shared school `ip` quota for that minute.
- **No per-account cap across IPs:** `login` keys on `(SteamX ID + IP)`, so multi-IP attacks scale at `10 × N / min` (accepted trade-off to prevent trivial account lockouts by knowing a `steamxId`).
- **429 log context & extra headers:** `ThrottlerGuard` runs before `AuthGuard`, so `429` logs omit `userId`/`role`/`schoolId` even for cookie holders. Named throttler headers (`Retry-After-user`, `Retry-After-ip`, `Retry-After-login`) are also emitted alongside `Retry-After`, and `HttpExceptionFilter` hardcodes those three header names (`'60'` fallback if a new throttler is added).
