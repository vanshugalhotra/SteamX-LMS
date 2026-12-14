# Application logging

## Fields

- Base: `service`, `env`, `version`, `level`, `time`.
- HTTP completion: `requestId`, `method`, `route`, `statusCode`, `responseTime`, `ip`.
- Authenticated HTTP: `userId`, `role`, `schoolId`.
- Failed HTTP: `errorCode`.
- Background jobs: `job`, `runId`, plus relevant IDs and `durationMs`.

## Level policy

- `info`: successful business operations and completed work.
- `debug`: no-op/idle ticks and sensitive-path access details.
- `warn`: 4xx HTTP responses, login failures, failed current-password checks, Prisma warnings, and slow queries.
- `error`: 5xx HTTP responses and background failures.
- A 4xx is a caller/domain outcome. A 5xx is an application or dependency failure.

## Must not be logged

Never log passwords, password hashes, cookies, authorization headers, names, emails,
filenames, answers, feedback, grade values, submission storage keys, signed URLs,
CloudFront policy/signature values, or AWS `X-Amz-*` query parameters.

## Tracing a user report

Take `requestId` from the API error response and query CloudWatch Logs by that value.

```sql
fields @timestamp, level, msg, requestId, statusCode, errorCode, userId, role, schoolId
| filter requestId = "<requestId>"
| sort @timestamp asc
```

```sql
fields @timestamp, level, msg, requestId, statusCode, errorCode
| filter level = "error" and @timestamp > ago(1h)
| sort @timestamp desc
```

```sql
fields @timestamp, requestId, route, responseTime, statusCode
| filter ispresent(responseTime)
| sort responseTime desc
| limit 100
```

```sql
fields @timestamp, level, msg, job, runId, err, durationMs
| filter job = "<job-name>" and runId = "<runId>" and level = "error"
| sort @timestamp asc
```

Error alarms are handled separately by INFRA-11.
