# Architecture

This page maps the backend features and request flow. Use it to find the owner of a behavior
before changing it.

## Backend layers

| Layer      | Responsibility                                   |
| ---------- | ------------------------------------------------ |
| Controller | HTTP routes, input DTOs, and response status.    |
| Service    | Business rules and coordination across features. |
| Repository | Prisma reads, writes, and transactions.          |
| Mapper     | Converts selected records into response DTOs.    |

Feature code lives in `apps/backend/src/<feature>/`. Shared, domain-free helpers live in
`common/`.

## Feature map

| Feature                                 | Responsibility                                                                      |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| `auth`, `users`                         | Cookie sessions, permission checks, accounts, profiles, and passwords.              |
| `schools`, `class-sections`             | School records and school-owned class/section records.                              |
| `curriculum`                            | Global courses, modules, lessons, and versioned lesson content.                     |
| `subscriptions`                         | School/course access terms and shared course-access checks.                         |
| `deliveries`                            | School course groups, teacher assignments, enrollments, and lesson releases.        |
| `assignments`                           | Global templates, delivery assignments, student submissions and files, and grading. |
| `learning`                              | Student learning views, assignment visibility, submissions, and lesson access.      |
| `progress`                              | Teacher views of lesson and assignment progress for a delivery.                     |
| `assets`, `storage`                     | Private asset and submission-file storage, signed access, and cleanup queue.        |
| `health`, `logging`, `config`, `prisma` | Health routes, request logging, validated settings, and database access.            |

Features communicate through services exported by their Nest modules. For example, learning uses
the exported assignment and delivery-access services; assignment workflows use exported delivery,
subscription, curriculum, and storage services. Repositories stay private to their feature.

## Request flow

1. Request logging assigns a request ID.
2. `OriginGuard` checks the Origin on state-changing requests.
3. `ThrottlerGuard` enforces request rate limits (health routes skip throttling); see [Rate-limiting strategy](./rate-limiting-strategy.md).
4. `AuthGuard` validates the session and reloads current account and school state.
5. `PermissionGuard` checks explicit route policy. Routes without policy are denied.
6. DTO validation transforms input and rejects unknown fields.
7. The controller calls a service, which applies business rules and uses repositories.
8. The global exception filter normalizes failures; see [API error codes](../api/error-codes.md).

School scope comes from the authenticated actor and is applied in repository queries. Learning
content also checks enrollment, release, and subscription access. Private files are reached through
authorized routes that issue short-lived signed URLs.

API routes use `/api/v1`; health routes are `/health/live` and `/health/ready`. Swagger is at
`/api/docs` when enabled.

## Not built yet

- Idempotency keys for critical writes.
- A persistent audit log for admin actions.
- HLS video processing and streaming.
- Data-retention purge workflows.
- Error monitoring and alerting.

## Related guides

- [Access control](./access-control.md)
- [Database](./database.md)
- [Assignments](../assignments.md)
- [Infrastructure](../operations/infrastructure.md)
