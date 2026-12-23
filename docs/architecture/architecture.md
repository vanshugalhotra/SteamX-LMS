# Architecture

## System

One CloudFront distribution on one host serves three things: the SPA (S3 `media/spa/`), the API
(`/api/*` → ALB → ECS Fargate NestJS) and video (`/media/*` → S3 HLS output, behind signed cookies).
The API uses RDS PostgreSQL and two private S3 buckets. Details are in [Infrastructure](../operations/infrastructure.md).

## Domain model

| Term         | Meaning                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| Course       | Central curriculum: course → module → lesson → blocks. Authored by Admin only. No `school_id`.       |
| Audience     | A lesson is `STUDENT` (releasable) or `TEACHER_ONLY` (default; assigned teachers only).              |
| Subscription | A dated term giving one school access to one course. Access is derived from the dates, never stored. |
| Delivery     | One school's labeled run of one course in one academic year. The cap per term is `max_deliveries`.   |
| Stint        | A teacher's assignment to a delivery. Removal sets `removedAt`; the row stays as history.            |
| Enrollment   | A student's membership in a delivery. This is what grants learning access, not the class section.    |
| Release      | Makes a STUDENT lesson visible in one delivery.                                                      |
| Template     | A central assignment blueprint. Teachers copy it into their delivery as an assignment.               |

A student sees a lesson only if all of these hold: they have an active enrollment, the delivery is
ACTIVE, the school has a current subscription, the lesson is released, and its audience is STUDENT.

Roles: Admin = `PLATFORM_STAFF` (no school), Teacher = `SCHOOL_STAFF`, Student = `STUDENT`.

## Request pipeline

1. The JSON parser accepts bodies up to 1 MB (413). A body in which one object has more than 200 keys
   is rejected (400), because validating it would block the event loop for seconds
   (`common/validation/object-key-limit.ts`). Logging assigns a `requestId`.
2. `OriginGuard`: for `POST`/`PUT`/`PATCH`/`DELETE`, the `Origin` must be in `CORS_ORIGINS`, else
   `403 ORIGIN_NOT_ALLOWED`.
3. `ThrottlerGuard`: see [Rate limiting](./rate-limiting-strategy.md).
4. `AuthGuard`: verifies the cookie and reloads the user and school (401).
5. `PermissionGuard`: checks the route's `@RequirePermission` key (403). It fails closed if the
   route has no policy.
6. DTO validation rejects unknown fields (400).
7. The service loads the record through `src/access/` (404) and checks its state through
   `src/entitlement/` (403/409). See [Request checks](./request-checks.md).
8. The global filter maps errors to `{ statusCode, code, message, details?, requestId }`. See
   [Error codes](../api/error-codes.md).

## List queries

Every list is paginated (`page`, `limit` up to 100). Each list declares its own params in its DTO,
using the shared helpers in `src/common/query/`:

- `q`: trimmed, case-insensitive partial match on the fields that list names; at most 100 characters.
  `%` and `_` match literally.
- `sort`: one key from that list's allowlist (not a column name). `order`: `asc` or `desc`; without
  it each key uses its natural direction. An `id` tiebreak keeps pages stable.
- Filters are typed fields. They only narrow results: school scope and visibility come from the
  actor and are combined with filters using `AND`, never replaced by them.

## Background jobs

These run inside every API task on intervals: `mediaconvert-status-poller` (30 s), `asset-cleanup`
(5 min) and `storage-cleanup` (5 min). There is no leader election. Each job uses conditional
updates, so running it twice is harmless. `CLEANUP_ENABLED` and `MEDIACONVERT_POLL_ENABLED` turn
them off. A job that keeps failing logs `error` with `stuck: true` after 15 minutes (see
[Logging](../operations/logging.md)).

## Code layout rules

These are in [AGENTS.md](../../AGENTS.md): layers, module boundaries, and the rule that `common/`
stays domain-free. Two boundaries are enforced by tests: `src/access/` and `src/entitlement/`
import no feature module (`access-boundary.spec.ts`, `entitlement-boundary.spec.ts`).
