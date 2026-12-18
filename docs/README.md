# Documentation

This index helps developers find the guide for the task they are working on.

## Start here

- [Project setup and scripts](../README.md)
- [System architecture](./architecture/architecture.md)
- [Glossary](./glossary.md)

## Guides

| If you need to…                                   | Read                                                                                                                         |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Change authentication or permission grants        | [Auth & tenancy](./auth-tenancy.md)                                                                                          |
| Add an endpoint or decide where a rule belongs    | [Request checks](./architecture/request-checks.md)                                                                           |
| Decide who may see a record                       | [Access & scope](./access.md)                                                                                                |
| Check whether a course is usable now              | [Entitlements](./entitlements.md)                                                                                            |
| Understand rate limits, WAF, or pool backpressure | [Rate-limiting strategy](./architecture/rate-limiting-strategy.md)                                                           |
| Change persistence rules or a migration           | [Database](./architecture/database.md)                                                                                       |
| Author courses, modules, lessons or their status  | [Curriculum](./curriculum.md)                                                                                                |
| Change lesson block content                       | [Lesson content](./architecture/lesson-content.md)                                                                           |
| Serve student/teacher learning reads, completion  | [Learning](./learning.md)                                                                                                    |
| Work with assignments, grading, and submissions   | [Assignments](./assignments.md)                                                                                              |
| Read teacher progress for a delivery              | [Progress](./progress.md)                                                                                                    |
| Upload, replace, or serve library assets          | [Assets](./assets.md)                                                                                                        |
| Understand file storage, upload URLs, or cleanup  | [Storage](./storage.md)                                                                                                      |
| Manage schools, status, delete or purge           | [Schools](./schools.md)                                                                                                      |
| Grant, change, revoke or renew subscriptions      | [Subscriptions](./subscriptions.md)                                                                                          |
| Create deliveries or assign their teachers        | [Deliveries](./deliveries.md)                                                                                                |
| Manage class sections                             | [Class sections](./class-sections.md)                                                                                        |
| Manage user accounts, status, reset or delete     | [Users](./users.md)                                                                                                          |
| Understand a recorded design choice               | [Decisions](./architecture/decisions.md)                                                                                     |
| Interpret an API error                            | [API error codes](./api/error-codes.md)                                                                                      |
| Plan retry behavior for mutating routes           | [Retry safety](./api/retry-safety.md)                                                                                        |
| Understand admin dashboard KPIs                   | [Admin dashboard](./api/dashboard.md)                                                                                        |
| Run tests or write API/workflow tests             | [Testing](./testing/testing.md), [API testing](./testing/api-testing.md), [workflow testing](./testing/workflows-testing.md) |
| Load manual test data                             | [Testing seed data](./testing/testing-seed-data.md)                                                                          |
| Deploy the current CDK stack                      | [Infrastructure](./operations/infrastructure.md)                                                                             |
| Deploy, stop, start, or tear down staging         | [Deployment runbook](./operations/runbooks/deployment.md)                                                                    |
| Reset a platform admin password                   | [Admin recovery](./operations/runbooks/admin-recovery.md)                                                                    |

The [AWS architecture](./architecture/aws-architecture.md) describes a proposed target design; it
is not the deployed infrastructure.
