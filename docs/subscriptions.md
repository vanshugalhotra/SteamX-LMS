# Subscriptions

A subscription is one dated term that gives a school access to one course. Access is derived from
the dates (`has_course_access`); nothing stores "active" or "expired". See
[Entitlements](./entitlements.md) for how other modules check access, and Swagger at `/api/docs`
for fields and limits.

## Rules

- Dates are inclusive `YYYY-MM-DD` in the business timezone (`business_today()`). Status is
  `UPCOMING`, `ACTIVE` or `EXPIRED`, derived from today.
- One school-course pair can't have overlapping terms (DB exclusion constraint, checked at commit):
  409 `SUBSCRIPTION_OVERLAP`. `end_date >= start_date`: 400 `SUBSCRIPTION_INVALID_DATE_RANGE`.
- `schoolId`, `courseId` and `startDate` never change after creation.
- `activeDeliveries` counts the pair's ACTIVE deliveries today. Only the current (ACTIVE) term has
  it; it is `null` on UPCOMING and EXPIRED terms, because their cap doesn't govern today's deliveries.
- `nextTerm` holds the dates of the term that follows for the same pair, or `null` on the latest term. It
  can start after a gap; only a `startDate` one day after this `endDate` keeps access continuous.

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
- **Logs**: there is no history table. Update logs the dates and cap `before` and `after`; renew logs
  the new term and its source; revoke logs the term `before` and the `outcome` (`DELETE` or `END`).

## Admin screens

- **List**: opens on Active terms, ending first. Tab counts follow the school and course filters, not the search.
  A card shows a Renew button only when the term has expired or ends within 30 days and no next term
  exists. Otherwise Renew is in the card menu, next to Revoke.
- **Add, edit and renew** show a live preview of the list card. Its status comes from the typed dates.
- **Moving the end date earlier** on an active term asks first and names the school, course and new last day.

## List

`GET /subscriptions`: `q` matches school name, school code or course title; filters `schoolId`,
`courseId`, `status` (derived) and `endFrom`/`endTo` (inclusive dates; `endTo` before `endFrom` returns
400 `VALIDATION_ERROR`); sort `start` (default, newest first), `end`, `school` or `course`.
`status=ACTIVE&sort=end` lists the next renewals first. Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
