# Docs

Setup, run and test commands: [repository README](../README.md). Working rules for changes:
[AGENTS.md](../AGENTS.md). Routes and DTO fields: Swagger at `/api/docs`.

Client-facing guide to limits, permanent choices and common mistakes (for admins, teachers, students):
[Bewares](./bewares.md).

## Understand

| Doc                                                       | Read when                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------------- |
| [Architecture](./architecture/architecture.md)            | Start here: system shape, domain model, request pipeline, jobs         |
| [Decisions](./architecture/decisions.md)                  | Before changing a core rule, or wondering "why is it like this?"       |
| [Request checks](./architecture/request-checks.md)        | Adding an endpoint, or deciding where a new rule goes                  |
| [Access & scope](./access.md)                             | Deciding who may see or change a record                                |
| [Entitlements](./entitlements.md)                         | Subscription gating, released-lesson rules, status rules shared in SQL |
| [Auth & tenancy](./auth-tenancy.md)                       | Sessions, permission grants, auth gotchas                              |
| [Database](./architecture/database.md)                    | Changing schema, triggers or migrations                                |
| [Lesson content](./architecture/lesson-content.md)        | Changing blocks, rich text or the content save                         |
| [Rate limiting](./architecture/rate-limiting-strategy.md) | Throttling, WAF limits, DB pool backpressure                           |

Module rules (read before you change that module):
[Curriculum](./curriculum.md) ·
[Assets](./assets.md) ·
[Storage](./storage.md) ·
[Schools](./schools.md) ·
[School report](./school-report.md) ·
[Subscriptions](./subscriptions.md) ·
[Deliveries](./deliveries.md) (teachers, enrollments, releases) ·
[Class sections](./class-sections.md) ·
[Users](./users.md) ·
[Assignments](./assignments.md) (templates, submissions, grading) ·
[Learning](./learning.md) ·
[Progress](./progress.md) ·
[Dashboard](./dashboard.md) ·
[Audit log](./audit-logs.md)

## Operate

| Doc                                                                        | Read when                                             |
| -------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Infrastructure](./operations/infrastructure.md)                           | You need to know what runs in AWS, roles, backups     |
| [Deployment runbook](./operations/runbooks/deployment.md)                  | Deploying, stopping or tearing down staging; rollback |
| [Log lookup](./operations/runbooks/log-lookup.md)                          | A user reported a problem and you need the cause      |
| [Logging](./operations/logging.md)                                         | Adding logs, log levels, alarm queries                |
| [Alarms](./operations/runbooks/alarms.md)                                  | An alarm email arrived; alert setup and contacts      |
| [Backup and restore](./operations/runbooks/backup-restore.md)              | Restoring the database or a deleted file; drill       |
| [Edge protection](./operations/edge-protection.md)                         | A school is blocked, or WAF limits change             |
| [School purge](./operations/runbooks/school-purge.md)                      | Permanently removing a school                         |
| [Admin recovery](./operations/runbooks/admin-recovery.md)                  | An admin is locked out                                |
| [Media signing key](./operations/runbooks/cloudfront-media-signing-key.md) | Setting up or rotating the video signing key          |

## Integrate and test

| Doc                                                 | Read when                                    |
| --------------------------------------------------- | -------------------------------------------- |
| [Environment](./operations/environment.md)          | Setting or adding a config variable          |
| [API error codes](./api/error-codes.md)             | Handling or adding an error `code`           |
| [Retry safety](./api/retry-safety.md)               | Building retries or double-submit protection |
| [Testing](./testing/testing.md)                     | Choosing a suite, writing tests              |
| [Testing seed data](./testing/testing-seed-data.md) | Manual testing with ready-made accounts      |
