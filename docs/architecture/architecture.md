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
| `access`                                | Actor-vs-record scope rules shared by every feature ([Access layer](../access.md)). |
| `auth`, `users`                         | Cookie sessions, permission checks, accounts, profiles, and passwords.              |
| `schools`, `class-sections`             | School records and school-owned class/section records.                              |
| `curriculum`                            | Global courses, modules, lessons, and versioned lesson content.                     |
| `subscriptions`                         | School/course access terms (subscription CRUD).                                     |
| `deliveries`                            | School course groups, teacher assignments, enrollments, and lesson releases.        |
| `assignments`                           | Global templates, delivery assignments, student submissions and files, and grading. |
| `learning`                              | Student learning views, assignment visibility, submissions, and lesson access.      |
| `progress`                              | Teacher views of lesson and assignment progress for a delivery.                     |
| `assets`, `storage`                     | Private asset and submission-file storage, signed access, and cleanup queue.        |
| `health`, `logging`, `config`, `prisma` | Health routes, request logging, validated settings, and database access.            |

Features communicate through services exported by their Nest modules. Scope checks (school,
delivery, subscription access) come from the shared `access` module, which imports no feature;
see [Access & scope](../access.md). Repositories stay private to their feature.

## Request flow

1. Request logging assigns a request ID.
2. `OriginGuard` checks the Origin on state-changing requests.
3. `ThrottlerGuard` enforces request rate limits (health routes skip throttling); see [Rate-limiting strategy](./rate-limiting-strategy.md).
4. `AuthGuard` and `PermissionGuard` enforce cookie sessions, live account/school status, and route policies; see [Auth & tenancy](../auth-tenancy.md).
5. DTO validation transforms input and rejects unknown fields.
6. The controller calls a service, which applies business rules and uses repositories.
7. The global exception filter normalizes failures; see [API error codes](../api/error-codes.md).

School scope comes from the authenticated actor (`resolveSchoolScope`, `schoolFilter` in `src/access/`) and is applied in repository queries. Learning content also checks enrollment, release, and subscription access; private files use authorized routes for short-lived signed URLs.

API routes use `/api/v1`; health routes are `/health/live` and `/health/ready`. Swagger is at
`/api/docs` when enabled.

## Not built yet

- Idempotency keys for critical writes.
- A persistent audit log for admin actions.
- HLS video processing and streaming.
- Data-retention purge workflows.
- Error monitoring and alerting.

## Related guides

- [Auth & tenancy](../auth-tenancy.md)
- [Database](./database.md)
- [Assignments](../assignments.md)
- [Infrastructure](../operations/infrastructure.md)
