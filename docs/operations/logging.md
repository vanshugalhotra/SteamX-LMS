# Application logging

## Fields

- Base: `service`, `env`, `version`, `level`, `time`.
- HTTP completion: `requestId`, `method`, `route` (path as requested), `routePattern` (matched route, e.g.
  `/api/v1/deliveries/:id`), `statusCode`, `responseTime`, `ip`. Each key appears once per line.
- Authenticated HTTP: `userId`, `role`, `schoolId`.
- Failed HTTP: `errorCode`.
- Background jobs: `job`, `runId`, plus relevant IDs and `durationMs`.
- Dependency failures: `dependency` (`postgres`, `s3`, `mediaconvert` via `jobId`), `err`.

## Level policy

A level says who has to act.

| Level   | Meaning                                                                     | Examples                                                                         |
| ------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `fatal` | The process is exiting.                                                     | `Fatal process error` (startup failure, uncaught exception, unhandled rejection) |
| `error` | Our fault or a dependency's, and a human should look.                       | Unexpected 500, dependency outage, failed video, stuck job or cleanup entry      |
| `warn`  | Unusual but handled, or retried automatically. No action unless it repeats. | Every 4xx (access log), login failures, first failure of a retried job           |
| `info`  | Normal business events.                                                     | Created/updated/deleted records, completed jobs, recoveries                      |
| `debug` | Developer detail. Off in production.                                        | Idle job ticks, signed-URL issuance, S3 metadata reads                           |

Rules:

1. A client mistake is never `error`: validation, 401/403/404/409/422, wrong password, expired
   subscription, blocked delete. The exception filter does not log 4xx; the access log records them at `warn`.
2. Each event is logged once. A 500 gives one `error` line from the exception filter (with the stack);
   its access-log line is `warn`. Prisma's own `error` event is turned off because it fires for every
   failed query, including the 409/404 cases; the thrown error is logged by whoever handles it.
3. A failure that is retried automatically goes through `RepeatedFailureLog`
   (`logging/repeated-failure-log.ts`), which owns this rule so services only report failed/succeeded:
   `warn` on the first failure, one `error` with `stuck: true` once it has failed too long, nothing in
   between. Both lines share one message, so a query by `msg` finds both. Thresholds: interval jobs
   15 min (plus an `info` "Scheduled job recovered"), storage cleanup entry 6 h after `queuedAt`.
   A MediaConvert poll has no stuck line; the 120 min processing timeout fails the file at `error`.
   The readiness probe is not tracked: it logs `warn` per failed probe, which the alarm ignores, and a
   database outage already raises `error` through requests and jobs.
4. Dependency outages seen by users (`DATABASE_UNAVAILABLE`, `DATABASE_QUERY_TIMEOUT`,
   `STORAGE_UNAVAILABLE`) are `error`, sampled to one line per code per minute with `suppressedCount`.
   Every affected request still has its own `warn` access line with `requestId` for tracing.
5. A dependency failure is never swallowed or logged at `debug`. When code catches one and carries on,
   it logs at `warn` or above with the dependency named.

## Alarm contract

The `api-error-logs` alarm counts lines matching `{ ($.level = "error") || ($.level = "fatal") }`
(`infra/lib/constructs/monitoring.ts`). `fatal` is kept separate so crashes stand out, so an alarm on
`error` alone misses crashes. Startup crashes that happen before the app logger exists are written as
the same JSON shape to stderr (`logging/fatal-error.ts`), so the filter still matches.

Renaming `level`, changing its values to numbers, or logging a client mistake at `error` is a breaking
change for this alarm. Change the metric filter in the same PR. Runbook: [Alarms](./runbooks/alarms.md).

## External dependencies

| Dependency                      | Called from                            | How a failure is logged                                                                                                                                                                                                                                                                                              |
| ------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL (Prisma + `pg` pool) | every repository, health, jobs         | Startup: one `fatal` "Fatal process error" naming PostgreSQL. Request: `error` (500, or sampled 503 with `dependency: postgres`). Job: `warn` then `error` when stuck. Idle client drop: `warn` (pg reconnects). Readiness probe: `warn` per failed probe. Shutdown close failure: `warn`.                           |
| S3                              | `S3StorageService`                     | Request: transient → sampled `error` 503 `dependency: s3`; permanent (AccessDenied, NoSuchBucket) → `error` 500. Cleanup queue: "Storage cleanup entry failed", `warn` once per entry, `error` with `stuck: true` after 6 h. Missing object is not a failure.                                                        |
| MediaConvert                    | video processor, status poller         | `CreateJob` failure: `error` "Asset processing failed". Job `ERROR`/`CANCELED` or timeout: `error` "Video processing failed" with `assetId`, `fileId`, `jobId`, `reason`, MediaConvert error code (full message in the AWS console by `jobId`). `GetJob` failure: `warn` once per file. `CancelJob` failure: `warn`. |
| CloudFront cookie signing       | `MediaCookieSigner` (local crypto)     | A bad key throws; the request fails as a 500 at `error`.                                                                                                                                                                                                                                                             |
| Argon2 (native module)          | `PasswordService`                      | Wrong password is silent. Malformed stored hash or a native failure: `error`; the login still fails with the generic 401.                                                                                                                                                                                            |
| Secrets Manager                 | ECS task definition only, not app code | Not visible in app logs: a failure stops the task before the app starts. Covered by the `api-not-running` alarm.                                                                                                                                                                                                     |

## Slow queries

RDS logs every statement slower than 1 s to `/aws/rds/instance/steamx/postgresql`, without bind
values (`infra/lib/constructs/database.ts`). Use that log group in staging and production. The app's
own `Slow Prisma query` line only appears with `LOG_LEVEL=debug` or `trace`, for local work.

```sql
fields @timestamp, @message
| filter @message like /duration: /
| sort @timestamp desc
| limit 50
```

These lines carry no `requestId`. Match them to a slow request by time and `responseTime`.

## Must not be logged

Never log passwords, password hashes, cookies, authorization headers, names, emails, filenames,
answers, feedback, grade values, storage keys (asset or submission), signed URLs, CloudFront
policy/signature values, or AWS `X-Amz-*` query parameters. Storage log lines carry only `area`
(`assets`/`submissions`). `serializeError` scrubs URLs, signature fields and storage keys from the
message, the stack, nested causes, aggregated errors and copied SDK properties (such as an S3 `Key`).

## Error-level lines (reviewed for OBS-1)

| Message                                                                                 | Where                              | Why a human should look                               |
| --------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------- |
| `Unhandled request error`                                                               | `http-exception.filter.ts`         | Unexpected 500: a bug or an unmapped dependency error |
| `Database unavailable` / `Database query timed out` / `Storage temporarily unavailable` | `http-exception.filter.ts`         | Dependency outage seen by users (sampled)             |
| access line with status 5xx                                                             | `logging.module.ts`                | Only for a 5xx that did not pass the filter           |
| `Scheduled job failed` (`stuck: true`)                                                  | `interval-job.ts`                  | A background job has failed for 15 min                |
| `Storage cleanup entry failed` (`stuck: true`)                                          | `storage-cleanup-queue.service.ts` | An S3 delete has failed for 6 h; data stays in S3     |
| `Asset processing failed`                                                               | `asset-uploads.service.ts`         | Admin upload could not be processed                   |
| `Video processing failed`                                                               | `mediaconvert-status.service.ts`   | A validated video failed to transcode or timed out    |
| `MediaConvert timed-out asset file could not be marked failed`                          | `mediaconvert-status.service.ts`   | File stuck in PROCESSING                              |
| `Password verification failed unexpectedly` (and dummy, non-Argon2id hash)              | `password.service.ts`              | Corrupt stored hash or broken native module           |
| `No role-permission mappings loaded`                                                    | `permissions.service.ts`           | Every request would be denied                         |
| `Database role cannot execute public.purge_school(uuid)`                                | `schools.service.ts`               | Missing grant; purge returns 403                      |
| `Fatal process error` (fatal)                                                           | `logging/fatal-error.ts`           | Process is exiting                                    |

## Tracing a user report

Take `requestId` from the API error response (or the `X-Request-Id` header) and run these in
CloudWatch Logs Insights on `/steamx/<env>/api`. Insights has no relative-time function: set the time
range in the console picker or with `--start-time` (see the [Alarms runbook](./runbooks/alarms.md#reading-logs)).

The 500 line from the exception filter carries `code`, `route` (matched pattern), `err` and, for an
outage, `dependency`. The access line carries `errorCode`, `routePattern` and `statusCode`.

```sql
fields @timestamp, level, msg, method, route, routePattern, statusCode, code, errorCode, dependency,
  err.type, err.message, userId, role, schoolId
| filter requestId = "<requestId>"
| sort @timestamp asc
```

All error and fatal lines (time range: last hour):

```sql
fields @timestamp, level, msg, requestId, route, code, dependency, job, err.message
| filter level = "error" or level = "fatal"
| sort @timestamp desc
| limit 200
```

Background job failures by job name (the cleanup queue runs as job `storage-cleanup`):

```sql
filter ispresent(job) and (level = "warn" or level = "error")
| stats count(*) as failures, max(failingForMs) as longestFailingMs by job, level, msg
| sort failures desc
```

```sql
fields @timestamp, requestId, route, responseTime, statusCode
| filter ispresent(responseTime)
| sort responseTime desc
| limit 100
```

```sql
filter ispresent(routePattern)
| stats count(*) as requests, avg(responseTime) as avgMs, pct(responseTime, 95) as p95Ms by method, routePattern
| sort p95Ms desc
```

```sql
fields @timestamp, level, msg, job, runId, err, durationMs, failingForMs
| filter job = "<job-name>" and level in ["warn", "error"]
| sort @timestamp asc
```
