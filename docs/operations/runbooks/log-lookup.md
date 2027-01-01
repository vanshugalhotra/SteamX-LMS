# Log lookup runbook

Use this to find the cause of a problem a user reported. For an alarm email, use [Alarms](./alarms.md).

> **Before any query:** CloudWatch → **Log Analytics** (formerly Logs Insights) → log group
> `/steamx/<env>/api` → set a time range that covers the problem → paste the query → **Run query**.
> It searches every log stream, so you never need to pick one. Expand a row to see all its fields.
>
> **No results?** Check the time range first (IST is UTC+5:30), then the region (`ap-south-1`) and the
> ID. Logs are kept for 30 days on staging and 90 in production.

| You have                             | Go to                                                |
| ------------------------------------ | ---------------------------------------------------- |
| A reference ID                       | [1. Reference ID](#1-reference-id)                   |
| A page or API route, and a time      | [2. Page or route](#2-page-or-route)                 |
| A user or school                     | [3. User or school](#3-user-or-school)               |
| "I can't log in" / "I'm logged out"  | [4. Login problems](#4-login-problems)               |
| "It's slow"                          | [5. Slow requests](#5-slow-requests)                 |
| An error, and want to know its reach | [6. Who is affected](#6-who-is-affected)             |
| An error that started recently       | [7. Did a deploy cause it](#7-did-a-deploy-cause-it) |

## 1. Reference ID

The reference on an error message, "Reference for support" on an audit log entry and the
`X-Request-Id` header are all the `requestId`.

```sql
fields @timestamp, level, msg, method, route, statusCode, code, errorCode, dependency, err.message, userId, schoolId
| filter requestId = "<requestId>"
| sort @timestamp asc
```

A 500 has an `error` line with the cause and stack (`err`), and a `warn` line with who and where.
Then see [Reading the result](#reading-the-result).

## 2. Page or route

Find the API path the page calls in Swagger or the browser's Network tab. Part of the path is enough.

```sql
fields @timestamp, requestId, method, route, statusCode, errorCode, userId, schoolId
| filter ispresent(responseTime) and statusCode >= 400 and route like "/audit-logs"
| sort @timestamp desc
| limit 100
```

Pick the row that matches the time and user, then use its `requestId` in query 1.

## 3. User or school

Logs hold IDs, never names or emails, so get the user's or school's UUID first. For a school, filter
on `schoolId` instead.

```sql
fields @timestamp, requestId, method, route, statusCode, errorCode, responseTime
| filter ispresent(responseTime) and userId = "<userId>"
| sort @timestamp asc
| limit 500
```

This shows what they did leading up to the problem. Add `and statusCode >= 400` for failures only.
401s are missing here because they carry no user; use query 4.

## 4. Login problems

```sql
fields @timestamp, requestId, msg, reason, userId
| filter msg in ["Login failed", "Login successful", "Authentication failed"]
| filter userId = "<userId>"
| sort @timestamp desc
| limit 100
```

| `msg`                   | `reason`                                                                | Meaning                                              |
| ----------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------- |
| `Login failed`          | `invalid_credentials`                                                   | Wrong password, or the user or school is deactivated |
| `Authentication failed` | `invalid_token`, `user_inactive`, `school_inactive`, `password_changed` | Session rejected for that reason                     |

A mistyped SteamX ID or an expired session has no `userId`: remove that filter and match by time.

## 5. Slow requests

Slowest single requests (`responseTime` is in ms):

```sql
fields @timestamp, requestId, method, route, responseTime, statusCode
| filter ispresent(responseTime)
| sort responseTime desc
| limit 100
```

Slowest endpoints:

```sql
filter ispresent(routePattern)
| stats count(*) as requests, avg(responseTime) as avgMs, pct(responseTime, 95) as p95Ms by method, routePattern
| sort p95Ms desc
```

If one endpoint stands out, check the [slow database queries](../logging.md#slow-queries) at the same time.

## 6. Who is affected

```sql
filter ispresent(responseTime) and statusCode >= 400
| stats count(*) as failures, count_distinct(userId) as users, count_distinct(schoolId) as schools by errorCode, method, routePattern
| sort failures desc
```

One user points to their data or access. Many schools point to a bug or an outage.

## 7. Did a deploy cause it

`version` is the deployed git SHA. Use a time range that starts before the problem did.

```sql
filter ispresent(responseTime) and statusCode >= 500
| stats count(*) as failures by bin(30m), version, routePattern, errorCode
```

Failures on only the new `version` point to that deploy. To roll back, see [Deployment](./deployment.md).

## Reading the result

`errorCode` gives the exact reason; look it up in [API error codes](../../api/error-codes.md).

| Status   | Usually means                                 | Next step                                                         |
| -------- | --------------------------------------------- | ----------------------------------------------------------------- |
| 400      | Invalid input                                 | Ask what they entered; the form may allow something it should not |
| 401      | Not logged in, or session ended               | Query 4                                                           |
| 403      | Role not allowed, or password change required | Check their role                                                  |
| 404      | Missing, or belongs to another school         | Check the record and the user's school                            |
| 409, 422 | Not allowed in the current state              | Look up the `errorCode`                                           |
| 429      | Too many requests                             | Wait a minute and retry                                           |
| 500      | A bug                                         | Give a developer the `requestId`, `err` and `version`             |
| 503      | Database or storage unavailable               | Check `dependency`, then [Alarms](./alarms.md)                    |

**Nothing in the logs at the right time?** The request may not have reached the API: the user was
offline, the page crashed in the browser, or it was blocked at the edge
([Edge protection](../edge-protection.md)).
