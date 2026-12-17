# Deliveries

A delivery is one school's run of one course in one academic year, shown as
`{course.title} - {label} - {academicYear}`. Teachers, enrollments, lesson releases and assignments
all hang off a delivery. Enrollments and releases have their own routes under `/deliveries/:id`; see
[Access & scope](./access.md) and [Entitlements](./entitlements.md). Fields and limits are in Swagger
at `/api/docs`.

## Who may do what

Only Admin holds `delivery.manage`: create, rename, change status, delete, and manage teachers.
Teachers hold `delivery.read` and see only deliveries where they have an active assignment. Any other
delivery, including one in another school, returns 404. Students get 403 on every route.

## Rules

- `schoolId`, `courseId` and `academicYear` (`YYYY-YY`) never change after creation (DB trigger).
  The label is trimmed, 1-100 characters, and unique per school, course and year, ignoring case:
  409 `DELIVERY_ALREADY_EXISTS`.
- `subscriptionActive` in responses is informational: whether the school has course access today.
  Reads never depend on it.

## Lifecycle

- **Create** (`POST /deliveries`): starts ACTIVE. The checks run in this order: school ACTIVE (409
  `SCHOOL_INACTIVE`), course exists (404), course ACTIVE (409 `COURSE_NOT_ACTIVE`), current
  subscription (403 `SUBSCRIPTION_EXPIRED`), then ACTIVE deliveries below the subscription's
  `max_deliveries` (409 `DELIVERY_LIMIT_REACHED`, with `used/max` in the message).
- **Rename** (`PATCH /deliveries/:id`): label only. Works on INACTIVE deliveries and after expiry.
- **Status** (`PATCH /deliveries/:id/status`): deactivating is always allowed. Reactivating runs the
  same checks as create. Setting the current status again is a no-op 200.
- **Delete** (`DELETE /deliveries/:id`): only when the delivery has no enrollments and no
  assignments. Otherwise the response is 409 `RESOURCE_IN_USE`, with the counts in `details`; set the
  delivery INACTIVE instead. Deleting also removes its teacher stints and lesson releases.

`guard_delivery_subscription` repeats the course, subscription and cap checks on insert and on
INACTIVE -> ACTIVE. It locks the current subscription row, so concurrent creates cannot exceed the
cap. The school check runs in the app only.

## Teachers

- **Assign** (`POST /deliveries/:id/teachers`): the delivery must be ACTIVE (409
  `DELIVERY_NOT_ACTIVE`). The teacher must belong to the delivery's school (else 404) and be ACTIVE
  (409 `TEACHER_NOT_ACTIVE`). No current subscription is needed. A teacher can have only one active
  stint per delivery (409 `TEACHER_ALREADY_ASSIGNED`, enforced by a partial unique index).
- **Remove** (`DELETE /deliveries/:id/teachers/:teacherId`): sets `removedAt`; the row stays as
  history. No active stint gives 404 `TEACHER_NOT_ASSIGNED`. Re-adding creates a new row.
- **List** (`GET /deliveries/:id/teachers`): active stints, newest first, paginated.
  `includeRemoved=true` adds history.
- The teacher and delivery status checks run in the app only, with no DB trigger. A concurrent
  deactivation can leave an active stint on an INACTIVE delivery or teacher. This is accepted: writes
  on the delivery still return 409, and an inactive teacher cannot log in.
- Grades and submissions belong to the delivery, not the teacher, so a replacement teacher sees
  everything.

## Retry safety

Create and assign repeat as 409. Rename and status are idempotent. Remove and delete repeat as 404.

## Audit logging

Create, rename, status change, delete, assign and remove log `actorId`, `deliveryId` and, where
known, `schoolId`, `courseId` and `teacherId`.
