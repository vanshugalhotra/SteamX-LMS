# Alarms runbook

Eight CloudWatch alarms email the SNS topic `steamx-<env>-alerts`. An email titled `ALARM: "<name>"`
means act now. A later `OK: "<name>"` means it recovered. The first line of the email links to the
entry below. Code: `infra/lib/constructs/monitoring.ts`. Thresholds: `alarms` in
`infra/lib/environments/<env>.ts`. Cost is about USD 1/month.

## Setup

- Set `STEAMX_ALERT_EMAILS=a@example.com,b@example.com` in the repository-root `.env`. Synth (and so
  every deploy) fails without it. The same addresses also get the budget emails.
- After `pnpm infra:deploy --staging foundation`, each new address gets an "AWS Notification - Subscription
  Confirmation" email. **Click the link once.** Until then that address gets no alarms. Check:

  ```bash
  aws sns list-subscriptions-by-topic --region ap-south-1 \
    --topic-arn arn:aws:sns:ap-south-1:<account>:steamx-staging-alerts \
    --query "Subscriptions[].SubscriptionArn" --output text
  ```

  `PendingConfirmation` means someone still has to click. Removing an address from the list removes
  its subscription on the next deploy.

- The topic is in the Foundation stack, so `infra:destroy` (App only) keeps the confirmations.
- The budget `steamx-<env>-monthly-budget` publishes to the same topic, so it needs the same
  confirmation. Alerts fire at 50% and 80% of actual spend and 100% of forecast spend. The limit
  comes from `monthlyBudgetUsd`. The budget's subscriber is the topic, not the addresses, because
  changing a budget's subscribers makes CloudFormation replace it, and that fails on the fixed name.

## Who to tell

| Situation                                       | Tell                                           |
| ----------------------------------------------- | ---------------------------------------------- |
| Any alarm                                       | Backend developer on duty: `<fill in>`         |
| Users affected for more than 15 minutes         | Team lead `<fill in>`, then the client contact |
| `db-free-storage`, or the budget at 80% or more | Team lead `<fill in>`: it costs money          |

## Alarms

### api-not-running

**Means:** fewer healthy API tasks behind the load balancer than `apiScaling.minTasks` for
5 minutes, or no metric at all. This covers a stopped service, a crash loop, a failed secret fetch
and a container that runs but fails `/health/live`. One restart that heals itself does not fire it.
**First check:** ECS service events, then the logs of the last task:

```bash
aws ecs describe-services --region ap-south-1 --cluster steamx-staging --services api \
  --query "services[0].[runningCount,desiredCount,events[:5].message]"
```

`infra:stop` mutes this alarm and `infra:start` turns it back on. A first
`infra:deploy app` after `infra:destroy` can send one ALARM and then one OK while the task starts.

### api-5xx

**Means:** the API returned `api5xxPer5Min` or more 5xx responses in 5 minutes. Users are seeing errors.
**First check:** run the "All error and fatal lines" query in [Logging](../logging.md#tracing-a-user-report).
`api-error-logs` usually fires as well. A `dependency` field (`postgres`, `s3`) means an outage, not a bug.

### alb-5xx

**Means:** the load balancer itself returned `loadBalancer5xxPer5Min` or more 5xx (502, 503, 504) in
5 minutes. These never reach the app, so `api-5xx` and `api-error-logs` stay quiet. 502: a task closed
the connection or crashed. 503: no healthy task. 504: a task took longer than 60 s.
**First check:** `api-not-running` and the ECS service events (see above), then slow routes with the
p95 query in [Logging](../logging.md#tracing-a-user-report).

### alb-4xx

**Means:** the load balancer itself returned `loadBalancer4xxPer5Min` or more 4xx in 5 minutes. App
4xx do not count here. The usual cause is its default `403 Forbidden`: CloudFront's `X-Origin-Verify`
header no longer matches the listener rule, so **every API call fails** while tasks look healthy.
This happens when `OriginVerifySecret` changed and only one of Foundation (CloudFront) or App (load
balancer) was redeployed.
**First check:** open the app; if every page fails to load data, redeploy both stacks
(`pnpm infra:deploy --staging foundation`, then `pnpm infra:deploy --staging app`) so they read the same secret value.

### api-error-logs

**Means:** the API logged `appErrorLinesPer5Min` or more `error`/`fatal` lines in 5 minutes. Each
one means a human should look. This covers 500s, dependency outages, crashes, failed videos, and
jobs or cleanup entries that are stuck. Client mistakes are `warn` and never count.
**First check:** the "All error and fatal lines" query. Look up its `msg` in the error-level table in
[Logging](../logging.md#error-level-lines-reviewed-for-obs-1). For `Scheduled job failed` or
`Storage cleanup entry failed`, run the "Background job failures" query.

### db-free-storage

**Means:** RDS free storage is below `dbFreeStorageGb`. Storage autoscaling stops at
`dbMaxAllocatedStorageGb`, and a full disk stops every write. This is the most urgent DB alarm.
**First check:** RDS console → `steamx` → Monitoring (Free storage) and Configuration (allocated and
maximum storage). Fix: raise `dbMaxAllocatedStorageGb` and run `pnpm infra:deploy --staging foundation`, or
remove data.

### db-cpu

**Means:** RDS CPU has been above `dbCpuPercent` for 15 minutes. The t4g class does not throttle,
but it costs more and queries slow down.
**First check:** slow routes with the p95 query in [Logging](../logging.md#tracing-a-user-report),
and the [slow queries](../logging.md#slow-queries) in the RDS log. Performance Insights is not enabled.

### db-connections

**Means:** more than `dbConnections` connections for 15 minutes. Normal is up to tasks ×
`DB_POOL_MAX` (10), and about 80 is the t4g.micro limit.
**First check:** `runningCount` (see api-not-running) and any `Database unavailable`
error lines. Something other than the app may be holding connections, such as a stuck ECS Exec session.

## Reading logs

Use the console (CloudWatch → Logs Insights → `/steamx/staging/api`, queries in
[Logging](../logging.md#tracing-a-user-report)) or the CLI. Run the CLI in Git Bash or another POSIX
shell, because PowerShell 5.1 strips the inner double quotes.

```bash
# Follow error and fatal lines live
aws logs tail /steamx/staging/api --region ap-south-1 --since 1h --follow \
  --filter-pattern '{ ($.level = "error") || ($.level = "fatal") }'

# Every line for one request ID in the last 24 hours
id=$(aws logs start-query --region ap-south-1 --log-group-name /steamx/staging/api \
  --start-time $(( $(date +%s) - 86400 )) --end-time $(date +%s) \
  --query-string 'fields @timestamp, level, msg, route, statusCode, code, dependency, err.message | filter requestId = "<requestId>" | sort @timestamp asc' \
  --query queryId --output text)
sleep 5; aws logs get-query-results --region ap-south-1 --query-id "$id"
```

## Verification log (INFRA-11)

Fill this in on staging. Tune a threshold in config if an alarm fires falsely during the first week.

| Check                                                                                                                                                                                                      | Date | Delay to email | Result |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | -------------- | ------ |
| Subscriptions confirmed (`list-subscriptions-by-topic` shows no `PendingConfirmation`)                                                                                                                     |      | n/a            |        |
| Budget subscribers present (`aws budgets describe-notifications-for-budget --account-id <account> --budget-name steamx-staging-monthly-budget`)                                                            |      | n/a            |        |
| API stopped **without** `infra:stop`: run its two commands by hand (autoscaling min/max 0, desired count 0). Expect `api-not-running`. Restore with `pnpm infra:start --staging`                           |      |                |        |
| Dependency error: `aws rds stop-db-instance --db-instance-identifier steamx`, then call any API route. Expect `api-error-logs` and a 503 `DATABASE_UNAVAILABLE`. Restore with `pnpm infra:start --staging` |      |                |        |
| The 503's `requestId` found with the query above, showing `dependency: postgres`                                                                                                                           |      | n/a            |        |
| Wrong password plus an invalid request body: no alarm, and no `error` lines for their request IDs                                                                                                          |      | n/a            |        |
| One week of normal staging use with no false alarm                                                                                                                                                         |      | n/a            |        |
