# Subscriptions

A subscription is one dated term that gives a school access to one course. Access is derived from
the dates (`has_course_access`); nothing stores "active" or "expired". See
[Entitlements](./entitlements.md) for how other modules check access, and Swagger at `/api/docs`
for fields and limits.

## Who may do what

Only Admin (`PLATFORM_STAFF`) holds `subscription.manage`. Every route also asserts platform staff in
the service, so teachers and students get 403 before any lookup. There are no school-scoped routes.

## Rules

- Dates are inclusive `YYYY-MM-DD` in the business timezone (`business_today()`). Status is
  `UPCOMING`, `ACTIVE` or `EXPIRED`, derived from today.
- One school-course pair can't have overlapping terms (DB exclusion constraint, checked at commit):
  409 `SUBSCRIPTION_OVERLAP`. `end_date >= start_date`: 400 `SUBSCRIPTION_INVALID_DATE_RANGE`.
- `schoolId`, `courseId` and `startDate` never change after creation.
- `activeDeliveries` counts the pair's ACTIVE deliveries today. Only the current (ACTIVE) term has
  it; it is `null` on UPCOMING and EXPIRED terms, because their cap doesn't govern today's deliveries.

## Lifecycle

- **Grant** (`POST /subscriptions`): the school must be ACTIVE (409 `SCHOOL_INACTIVE`) and the course
  ACTIVE (409 `COURSE_NOT_ACTIVE`). Both rows are locked `FOR SHARE` during the insert. Grant, renew
  and a later `endDate` first take a transaction advisory lock on the school-course pair, so
  concurrent overlapping writes wait and get 409 instead of deadlocking in the commit-time
  overlap check. A missing
  school or course returns 404 `NOT_FOUND` with `details[0].field` = `schoolId` or `courseId`.
- **Update** (`PATCH /subscriptions/:id`): `endDate` and/or `maxDeliveries`. This is a correction
  tool. Moving `endDate` later extends access, so it rechecks the grant rules above. Moving it
  earlier is always allowed. Empty body: 400 `EMPTY_UPDATE`.
- **Cap range**: `maxDeliveries` is 1 to 1000 (`MAX_DELIVERIES_PER_SUBSCRIPTION`) on grant, update
  and renew; anything else is 400 `VALIDATION_ERROR`.
- **Delivery cap**: `max_deliveries` limits the pair's ACTIVE deliveries while its term is the
  current one. The trigger `trg_subscriptions_guard_max_deliveries` is the only check. It returns 409
  `DELIVERY_CAP_BELOW_ACTIVE` only when a change makes the current term worse: a new term starting
  today, an expired term extended into today, or a lowered cap on the current term. Raising a cap,
  or changing an upcoming or expired term, is never checked.
- **Rollover**: when an upcoming term with a lower cap becomes current, existing deliveries stay
  ACTIVE. New or reactivated deliveries are blocked until the count is under the cap. That current
  term then shows `activeDeliveries` above `maxDeliveries`, the only over-cap case the API reports.
- **Revoke** (`POST /subscriptions/:id/revoke`): a term starting today or later is deleted. A
  current term ends yesterday. An expired term returns 409 `SUBSCRIPTION_ALREADY_ENDED`.
- **Renew** (`POST /subscriptions/:id/renew`): creates a new term for the same pair. `startDate`
  defaults to the source end date + 1, and `maxDeliveries` defaults to the source cap. Same grant
  rules as create.

## Retry safety

Grant and renew repeat as 409 `SUBSCRIPTION_OVERLAP`. Revoke repeats as 409 or 404. Patch is
idempotent.

## Used by other modules

Deliveries, enrollments, releases, completions and submissions call `has_course_access` (DB) or
`CourseEntitlementService` (app) to check access. The delivery trigger locks the current term and enforces
`max_deliveries` when a delivery is created or reactivated.

## Audit logging

Grant, update, revoke and renew log `actorId`, `subscriptionId`, `schoolId` and `courseId`.
