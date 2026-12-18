# API testing checklist

This checklist records endpoint-level API cases and expected outcomes. Start with the section for
the route you changed; use [workflow testing](./workflows-testing.md) for multi-request scenarios
and [API error codes](../api/error-codes.md) for shared error codes, statuses, and response details.

Use Swagger at `/api/docs` for the API contract. Routes below use the `/api/v1` prefix, except
health checks.

## Before testing

- Apply migrations to an isolated development or test database.
- The reference-data migration creates `admin`, `teacher`, and `student` roles.
- Permission grants are loaded into memory at startup. Restart the backend after changing them.
- For write requests, send an allowed configured origin; otherwise `OriginGuard` returns
  `403 ORIGIN_NOT_ALLOWED` before authentication or permission checks.
- Auth and test fixtures use database users and schools. Do not use production data for manual tests.
- Labels: `[auto]` means an existing automated test covers the case; `[auto: known-failing]` means
  an automated regression test exposes a current behavior mismatch; `[manual]` means add or run the
  case outside the current automated coverage.

Released student lessons share one rule: the lesson is ACTIVE or ARCHIVED with STUDENT audience,
and its module and course are ACTIVE or ARCHIVED. Use `releasedStudentLessonFilter()` from
`apps/backend/src/entitlement/learning-visibility.ts` rather than hand-writing status predicates.

## Authentication

### `POST /auth/login`

Caller: public; checks credentials and sets a session cookie for an active user in an active school.

- [auto] When credentials are valid and `Origin` is allowed -> expect `200` and an `httpOnly` session cookie.
- [auto] When SteamX ID has surrounding spaces or lowercase letters -> expect normalization and successful login.
- [auto] When platform staff has no school -> expect successful login.
- [auto] When ID is unknown, password is wrong, user inactive, or school inactive -> expect the same `401 UNAUTHORIZED`.
- [auto] When login body has empty required fields -> expect `400 VALIDATION_ERROR`.
- [auto] When body has an unknown field, wrong field type, or SteamX ID exceeds 64 characters -> expect `400 VALIDATION_ERROR`.
- [auto] When SteamX ID contains only whitespace -> expect `400 VALIDATION_ERROR` after trimming; a whitespace password is checked as supplied and fails credentials with `401`.
- [auto] When `Origin` is missing, `null`, malformed, or not allowed -> expect `403 ORIGIN_NOT_ALLOWED`.
- [auto] When repeated login attempts exceed the rate limit -> expect `429 TOO_MANY_REQUESTS` with a `Retry-After` header.
- [auto] When login succeeds -> expect no `passwordHash` in the profile and `Cache-Control: no-store`.

### `POST /auth/logout`

Caller: any authenticated role, including a user required to change their password; clears the browser cookie.

- [auto] When an active valid cookie and allowed `Origin` are sent -> expect `204` and a cleared cookie.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When password change is required -> expect logout remains available and returns `204`.
- [auto] When `Origin` is disallowed -> expect `403 ORIGIN_NOT_ALLOWED` before checking the session.
- [auto] When an old copied cookie is replayed after logout -> expect it to remain valid until expiry unless another revocation rule applies; logout clears only the browser cookie.

### `GET /auth/me`

Caller: any authenticated role, including a user required to change their password; returns the current profile.

- [auto] When a valid cookie is sent -> expect `200` and `Cache-Control: no-store`.
- [auto] When cookie is absent, malformed, expired, or has an invalid signature -> expect `401 UNAUTHORIZED`.
- [auto] When token subject is missing from the database -> expect `401 UNAUTHORIZED`.
- [auto] When user or school is inactive -> expect `401 UNAUTHORIZED`.
- [auto] When token was issued before `passwordChangedAt` -> expect `401 UNAUTHORIZED`.
- [auto] When token and `passwordChangedAt` are in the same whole second -> expect the token to remain valid.
- [auto] When account requires a password change -> expect `/auth/me` remains available and reports that state.
- [auto] When profile is returned -> expect no `passwordHash`.
- [auto] When a valid route cookie is combined with an invalid `Origin` on this GET -> Origin is not required for GET.

### `POST /auth/change-password`

Caller: any authenticated role, including a user required to change their password; changes the caller's password and refreshes their cookie.

- [auto] When current password and new password are valid -> expect `200`, cleared forced-change state, and a new cookie.
- [auto] When current password is wrong -> expect `400 INVALID_CURRENT_PASSWORD`.
- [auto] When new password equals current password -> expect `400 PASSWORD_REUSED`.
- [auto] When new password violates policy -> expect `400 PASSWORD_POLICY` with policy details.
- [auto] When new password is shorter than 8 characters, has leading/trailing whitespace, is on the weak-password list, or contains the SteamX ID -> expect `400 PASSWORD_POLICY`.
- [auto] When password is valid but has no special character or digit -> expect acceptance; no character-composition rule exists.
- [auto] When required password fields are missing or non-string, or exceed DTO length limits -> expect `400 VALIDATION_ERROR` (100-character new passwords are accepted; over 100 are rejected).
- [auto] When old cookie predates the password update by at least one second -> expect `401 UNAUTHORIZED` on its next protected request.
- [auto] When old and new token have the same issue-time second -> the old token may remain valid until the next second boundary.
- [auto] When user no longer exists -> expect `401 UNAUTHORIZED`.
- [auto] When state-changing request has no allowed Origin -> expect `403 ORIGIN_NOT_ALLOWED`.

## Courses

### `POST /courses`

Caller: platform `admin` with `curriculum.write`; creates a global course in `DRAFT`.

- [auto] When admin sends a trimmed nonblank title and optional description -> expect `201`.
- [auto] When title is empty, whitespace-only, or over 200 characters -> expect `400 VALIDATION_ERROR`.
- [auto] When description exceeds 2000 characters or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher/school staff or student calls, even with curriculum permissions granted -> expect `403 FORBIDDEN`.
- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.

### `GET /courses`

Caller: platform `admin` with `curriculum.read`; lists global courses.

- [auto] When admin lists courses -> expect paginated `items`, `page`, `limit`, and `total`.
- [auto] When `status` is supplied -> expect only courses with that content status.
- [auto] When `q` is partial and differently cased -> expect case-insensitive title matching.
- [auto] When results share a creation timestamp -> expect stable ID ordering after newest-first creation ordering.
- [auto] When page and limit are supplied -> expect the matching deterministic slice.
- [auto] When teacher/school staff or student calls, even with curriculum permissions granted -> expect `403 FORBIDDEN`.
- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.

### `GET /courses/:id`

Caller: platform `admin` with `curriculum.read`; reads a global course.

- [auto] When admin requests an existing course -> expect `200` and only the course response fields.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls, even with curriculum permissions granted -> expect `403 FORBIDDEN`.

### `GET /courses/:id/outline`

Caller: platform `admin` with `curriculum.read`; reads the complete, unfiltered global outline.

- [auto] When the course has several modules and lessons -> expect only the documented nested
  `course` object, modules, and lessons, ordered by position at both levels.
- [auto] When module or lesson positions have gaps after deletion -> expect the remaining content in
  ascending position order without renumbering.
- [auto] When course/module/lesson statuses are mixed -> expect all statuses and lesson audiences;
  no status or audience filtering is applied.
- [auto] When the course has no modules -> expect `modules: []`; when a module has no lessons ->
  expect `lessons: []`.
- [auto] After reorder, deletion, or archive cascade -> expect
  the next outline read to reflect the current hierarchy and statuses.
- [auto] The outline e2e test changes a lesson's module directly in test setup; this is not an API
  operation, and no lesson-move route currently exists.
- [auto] When the course has 20 modules with 10 lessons each -> expect all 200 lessons and
  position-ordered modules and lessons.
- [auto] When the ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When teacher, school staff, or student calls, even with `curriculum.read` granted ->
  expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.
- [auto] When the response is returned -> verify no fields exist outside the documented nested set.

### `PATCH /courses/:id`

Caller: platform `admin` with `curriculum.write`; updates title and/or description.

- [auto] When admin updates valid fields -> expect `200` with trimmed values.
- [auto] When body is empty, title is blank/null/too long, or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When description is set to null -> expect `200` with a cleared description.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls, even with curriculum permissions granted -> expect `403 FORBIDDEN`.

### `PATCH /courses/:id/status`

Caller: platform `admin` with `curriculum.write`; changes global course status.

- [auto] When admin requests `DRAFT -> ACTIVE`, `DRAFT -> ARCHIVED`, `ACTIVE -> ARCHIVED`, or `ARCHIVED -> ACTIVE` -> expect `200`.
- [auto] When admin repeats the current status -> expect `200` without a status change.
- [auto] When admin requests a forbidden transition -> expect `409 INVALID_STATUS_TRANSITION`.
- [auto] When a course is archived -> expect database triggers to archive active modules and lessons only; draft descendants stay draft.
- [auto] When a course is reactivated -> expect archived descendants to stay archived and draft descendants to stay draft.
- [auto] When status is missing or invalid -> expect `400 VALIDATION_ERROR`.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When an error response is returned -> verify it has no stack trace or database details.

### `DELETE /courses/:id`

Caller: platform `admin` with `curriculum.write`; deletes an unused global course.

- [auto] When admin deletes a course with no related records -> expect `204` and the course no longer exists.
- [auto] When a course is referenced by a module or other record -> expect `409 RESOURCE_IN_USE`; the course remains.
- [auto] When the course ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls, even with curriculum permissions granted -> expect `403 FORBIDDEN`.
- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When an error response is returned -> verify it has no stack trace or database details.

## Subscriptions

All six endpoints require platform staff with `subscription.manage`; missing authentication returns
`401 AUTHENTICATION_FAILED`, and missing permission returns `403 PERMISSION_REQUIRED`. Dates are
date-only `YYYY-MM-DD`; subscription status, active-delivery count, and retention date are derived.

### `POST /subscriptions`

- [auto] Granting for an existing school and ACTIVE course with a valid date range and positive cap -> expect `201`.
- [auto] When the date range overlaps an existing subscription for the same school-course -> expect `409 SUBSCRIPTION_OVERLAP`; the next-day adjacent range is accepted.
- [auto] When the school is unknown -> expect `404 NOT_FOUND`; when it is inactive -> expect `409 SCHOOL_INACTIVE`; when the course is DRAFT or ARCHIVED -> expect `409 COURSE_NOT_ACTIVE`.
- [auto] When dates are malformed or reversed, cap is below one, or an unknown field is sent -> expect `400`.

### `GET /subscriptions`

- [auto] When listing -> expect pagination and newest `startDate` first, with derived status, `retainedUntil`, and `activeDeliveries`.
- [auto] When `schoolId`, `courseId`, or `status` (`UPCOMING`, `ACTIVE`, `EXPIRED`) is supplied -> expect the matching records only.
- [auto] When page and limit are supplied -> expect the stable requested slice.

### `GET /subscriptions/:id`

- [auto] When the subscription exists -> expect `200` with school/course display names and derived fields.
- [auto] When the ID is malformed -> expect `400 BAD_REQUEST`; when a valid unknown UUID is supplied -> expect `404 SUBSCRIPTION_NOT_FOUND`.

### `PATCH /subscriptions/:id`

- [auto] When `endDate` and/or `maxDeliveries` is valid -> expect `200` and the updated response.
- [auto] When the updated end date overlaps another school-course subscription -> expect `409 SUBSCRIPTION_OVERLAP`.
- [auto] When the new cap is lower than active deliveries for the school-course -> expect `409 DELIVERY_CAP_BELOW_ACTIVE`.
- [auto] When any field besides `endDate` or `maxDeliveries` is supplied, the patch is empty, or end date precedes start date -> expect `400`.

### `POST /subscriptions/:id/revoke`

- [auto] When start date is today or later -> expect `204` and the row is deleted.
- [auto] When access has started and has not ended -> expect `204`; end date becomes yesterday and status is `EXPIRED`.
- [auto] When the subscription already ended -> expect `409 SUBSCRIPTION_ALREADY_ENDED`.

### `POST /subscriptions/:id/renew`

- [auto] When only `endDate` is supplied -> expect `201`, with start date one day after the source end date and the source delivery cap.
- [auto] When explicit `startDate` and/or `maxDeliveries` are supplied -> expect `201` with those values.
- [auto] When dates overlap another school-course subscription -> expect `409 SUBSCRIPTION_OVERLAP`.
- [auto] When the source expired more than two years ago -> renewal remains allowed; no retention-window check is applied.

### Subscription access checks

- [auto] When a school's subscription does not cover the database business date -> expect
  `403 SUBSCRIPTION_EXPIRED` before course content is returned or changed.

## Deliveries

### `POST /deliveries`

Caller: `admin` with `delivery.manage`; creates an ACTIVE delivery in the requested school's
scope. The school and ACTIVE course are checked before current
subscription access and the active delivery cap.

- [auto] When school, course, label, and current subscription are valid and capacity remains -> expect `201`, nested course fields, label, derived `displayName`, and `subscriptionActive: true`.
- [auto] When school or course is unknown -> expect `404 NOT_FOUND`.
- [auto] When course is unknown -> expect `404 NOT_FOUND`; when DRAFT or ARCHIVED -> expect `409 COURSE_NOT_ACTIVE`.
- [auto] When subscription is expired, absent, or upcoming, including for platform admin -> expect `403 SUBSCRIPTION_EXPIRED`.
- [auto] When active delivery count reaches `maxDeliveries` -> expect `409 DELIVERY_LIMIT_REACHED` with used/max in the message.
- [auto] When `(schoolId, courseId, academicYear, lower(label))` already exists -> expect `409 DELIVERY_ALREADY_EXISTS`; another label, year, or school is allowed.
- [auto] Labels are trimmed and must contain 1..100 characters; blank/overlong labels -> expect `400 VALIDATION_ERROR`.
- [auto] When two requests race for the final slot -> expect exactly one `201` and one `409 DELIVERY_LIMIT_REACHED`.
- [auto] When academic year does not match `YYYY-YY` or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `PATCH /deliveries/:id`

Caller: `admin` with `delivery.manage`; updates only the delivery label.

- [auto] When the label is valid -> expect `200` with trimmed `label` and `displayName` recomputed as `{course.title} - {label} - {academicYear}`.
- [auto] When another delivery has the same label ignoring case for the school, course, and year -> expect `409 DELIVERY_ALREADY_EXISTS`.
- [auto] Renaming an INACTIVE delivery or renaming after subscription expiry is allowed; renaming does not consume a delivery slot or require subscription access.
- [auto] When delivery is missing or foreign -> expect `404 NOT_FOUND`; when teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `GET /deliveries`

Caller: `admin` or `teacher` with `delivery.read`; returns a paginated, newest-first list and an
informational `subscriptionActive` value derived for each school-course pair.

- [auto] When course, academic year, or status is supplied -> expect results matching all supplied filters; there is no class-section filter.
- [auto] When page and limit are supplied -> expect the correct page and total.
- [auto] When a course subscription expires -> deliveries remain readable and report `subscriptionActive: false`.
- [auto] When a teacher lists deliveries -> only rows with that teacher's active assignment appear; removed and foreign-school rows are absent.
- [auto] When a teacher requests another school in `schoolId` -> expect `404 NOT_FOUND`.
- [auto] When student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `GET /deliveries/:id`

Caller: `admin` or `teacher` with `delivery.read`; returns delivery metadata regardless of
subscription status.

- [auto] When delivery is visible -> expect `200` with the response DTO and derived subscription state.
- [auto] When delivery is missing, belongs to another school, or has no active teacher assignment -> expect the same `404 NOT_FOUND`.
- [auto] When student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `PATCH /deliveries/:id/status`

Caller: `admin` with `delivery.manage`; changes only delivery status.

- [auto] When status is unchanged -> expect `200` without re-running activation rules.
- [auto] When changing ACTIVE to INACTIVE -> expect `200`, even if course access has expired.
- [auto] When changing INACTIVE to ACTIVE -> require ACTIVE course, current subscription, and remaining capacity; otherwise expect `409 COURSE_NOT_ACTIVE`, `403 SUBSCRIPTION_EXPIRED`, or `409 DELIVERY_LIMIT_REACHED`.
- [auto] When delivery is missing -> expect `404 NOT_FOUND`.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `POST /deliveries/:id/teachers`

Caller: `admin` with `delivery.manage`; assigns a teacher from the delivery's school.

- [auto] When the delivery is ACTIVE and its school has an ACTIVE teacher profile -> expect `201` with the assignment and its assigning actor.
- [auto] When the delivery is missing -> expect `404 NOT_FOUND`; when its school does not contain the teacher profile -> expect `404 NOT_FOUND`.
- [auto] When the delivery is INACTIVE -> expect `409 DELIVERY_NOT_ACTIVE`; when the teacher user is INACTIVE -> expect `409 TEACHER_NOT_ACTIVE`.
- [auto] When the teacher already has an active assignment -> expect `409 TEACHER_ALREADY_ASSIGNED`; concurrent duplicate assignments produce exactly one `201` and one `409`.
- [auto] When a previously removed teacher is assigned again -> expect a new assignment row; history retains both assignments.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `DELETE /deliveries/:id/teachers/:teacherId`

Caller: `admin` with `delivery.manage`; ends an active assignment without deleting its history or changing teacher data.

- [auto] When an active assignment exists -> expect `204` with `removedAt` and `removedBy` recorded.
- [auto] When no active assignment exists, including a repeated removal -> expect `404 TEACHER_NOT_ASSIGNED`.
- [auto] When the delivery is INACTIVE -> removal is still allowed.
- [auto] After removal the teacher no longer sees the delivery; a different active teacher's access is unchanged.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `GET /deliveries/:id/teachers`

Caller: `admin` with `delivery.manage`; returns a paginated assignment list.

- [auto] By default, only active assignments are returned; `includeRemoved=true` returns full history newest first, including `removedAt` and `removedBy`.
- [auto] When the delivery is missing -> expect `404 NOT_FOUND`; invalid delivery IDs or paging inputs -> expect `400`.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; when unauthenticated -> expect `401 UNAUTHORIZED`.

### `POST /deliveries/:id/enrollments`

Caller: `admin` or an assigned `teacher` with `enrollment.manage`; enrolls the supplied active
students in one delivery.

Send up to 500 student IDs in one request. Larger sets must use multiple requests.

- [auto] When valid student IDs are supplied -> expect `200` with `enrolled`, `reactivated`, and `alreadyEnrolled` counts; duplicate IDs are processed once.
- [auto] When any student is missing or belongs to another school -> expect `404 STUDENT_NOT_FOUND` with IDs in details and no enrollment writes.
- [auto] Students in any current class in the delivery's school may be enrolled; class placement does not grant or restrict access.
- [auto] When any student is inactive -> expect `409 STUDENT_NOT_ACTIVE`; the full request is validated before writing.
- [auto] When the delivery is inactive -> expect `409 DELIVERY_NOT_ACTIVE`; when the subscription is expired -> expect `403 SUBSCRIPTION_EXPIRED`, including for admin.
- [auto] Repeating an enrollment returns `alreadyEnrolled`; reactivating a REMOVED or COMPLETED row reuses its ID and clears ended fields.
- [auto] When body has 0 or more than 500 IDs, malformed UUIDs, or unknown fields -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher is unassigned, foreign-school, or removed from the delivery -> expect `404 NOT_FOUND`; student -> `403 FORBIDDEN`; no cookie -> `401 UNAUTHORIZED`.
- [auto] A student a teacher just created (not enrolled anywhere) can be enrolled here; this is the only way a teacher enrolls.

### `GET /deliveries/:id/enrollable-students`

Caller: `admin` or an assigned `teacher` with `enrollment.manage` (no separate key); the enrollment
picker. Uses the enrollable-student rule, never the managed-student rule.

- [auto] `search` is optional; without it every enrollable student is listed. When given it must be 2-100 characters after trimming and matches name or SteamX ID, case-insensitive. Paginated (max `limit` 100), sorted by name.
- [auto] Returns ACTIVE students of the delivery's school, excluding those ACTIVE in this delivery; REMOVED or COMPLETED enrollments stay pickable. Never teachers, admins, inactive students or other schools.
- [auto] Each item has exactly `id`, `name`, `steamxId` and `classSection`.
- [auto] Admin gets the same result, scoped to the delivery's school.
- [auto] Teacher of another delivery, removed teacher, or foreign-school teacher -> `404 NOT_FOUND`; student -> `403`; no cookie -> `401`.

### `GET /deliveries/:id/enrollments`

Caller: `admin` or an assigned `teacher` with `enrollment.manage`; reads are available after
subscription expiry and return a paginated, newest-first list.

- [auto] When `status` is omitted, all statuses are returned; `status=ACTIVE`, `status=REMOVED`, or `status=COMPLETED` filters the list before pagination.
- [auto] Each item includes student identity, the student's CURRENT class section as read-only information, enrollment status/timestamps, and enrolling/ending actors; there is no class filter.
- [auto] When the delivery is missing, foreign, or has no active teacher stint -> expect `404 NOT_FOUND`; student -> `403 FORBIDDEN`; no cookie -> `401 UNAUTHORIZED`.
- [auto] This is the teacher's student list for a delivery (`studentId`, `name`, `steamxId`, `classSection`); teachers have no `GET /users` access.

### `GET /deliveries/:id/progress/students`

Caller: `admin` or `teacher` with `delivery.read`; a teacher must have an active assignment to the
delivery. The list defaults to ACTIVE enrollments.

- [auto] Return students sorted by name and ID with only their id, name, SteamX ID, current
  class/section, eligible lesson totals/completions, PUBLISHED assignment counts, average grade
  percent, and grade level.
- [auto] Counts match the student's own learning progress for the same delivery; lessons include
  only released ACTIVE or ARCHIVED STUDENT lessons under ACTIVE or ARCHIVED modules and courses.
  Zero completions and zero graded submissions produce zero counts and a null average/level.
- [auto] Assignment counts include only PUBLISHED assignments; the latest resubmission counts once,
  and unpublished assignments do not contribute. Removed enrollments are omitted by default and
  appear only with `status=REMOVED`.
- [auto] Filter enrollment status before pagination; names are stable-sorted, totals match the
  filter, and limits above 100 or invalid status/page values return `400 VALIDATION_ERROR`.
- [auto] List queries use one enrollment-page query and a fixed pair of grouped lesson and
  assignment aggregate queries; query count does not grow with page size.
- [auto] Another delivery, school, or removed/inactive teacher assignment -> expect `404 NOT_FOUND`;
  student -> `403 FORBIDDEN`; admin reads follow platform school scope. Reads remain available after
  subscription expiry, like grading GET reads.
- [auto] Response has `Cache-Control: private, no-store` and no password, guardian, feedback,
  answer, storage key, email, or unrelated user fields.

### `GET /deliveries/:id/progress/students/:studentId`

Caller and delivery scope are the same as the progress list.

- [auto] Return only released student-facing lessons with completion timestamps and all PUBLISHED
  assignments with status, lateness/overdue state, submission timestamp, grade percent, and level.
- [auto] Late submissions use the due-date snapshot captured at submission. `isOverdue` is true
  only for a not-submitted assignment whose due date has passed. Unsubmitted or ungraded work has
  null grade percent and level.
- [auto] Unreleased, TEACHER_ONLY, DRAFT, or otherwise ineligible lessons and DRAFT/UNPUBLISHED
  assignments are absent. No answers, feedback, answer keys, password data, guardian data, or
  storage keys appear.
- [auto] A student not enrolled in the delivery, a foreign student, or a delivery outside teacher
  assignment/school scope -> expect `404 NOT_FOUND`; student caller -> `403 FORBIDDEN`; malformed
  UUID -> `400 BAD_REQUEST`; no cookie -> `401 UNAUTHORIZED`.

### `DELETE /deliveries/:id/enrollments/:studentId`

Caller: `admin` or an assigned `teacher` with `enrollment.manage`; ends an active enrollment without
deleting history or changing submissions/completions.

- [auto] When ACTIVE -> expect `204` and status REMOVED with ended actor/time; repeating removal is `204` and leaves the row unchanged.
- [auto] When COMPLETED -> expect `409 ENROLLMENT_NOT_ACTIVE`; when no enrollment exists -> expect `404 ENROLLMENT_NOT_FOUND`.
- [auto] Removal is allowed on an inactive delivery and with an expired subscription.
- [auto] When delivery is missing, foreign, or has no active teacher stint -> expect `404 NOT_FOUND`; student -> `403 FORBIDDEN`; no cookie -> `401 UNAUTHORIZED`.

## Learning

### `GET /learning/courses`

Caller: a student with `learning.read`; returns a paginated list of the student's ACTIVE
enrollments in ACTIVE deliveries, ordered by course title and academic year.

- [auto] Each item includes only delivery ID, course ID/title/description, delivery label, academic year, eligible lesson/completion counts, and `subscriptionActive`; it does not include class-section data.
- [auto] Counts include only lessons matching the shared released-student rule; completed lessons
  are limited to that same set.
- [auto] COMPLETED or REMOVED enrollments, INACTIVE deliveries, and another student's or another school's enrollments are omitted.
- [auto] An expired subscription does not hide a course; it returns `subscriptionActive: false`.
- [auto] When page and limit are supplied -> expect the correct page and total; non-integer, zero, negative, or out-of-range paging values and unknown query fields -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher or platform staff calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `GET /learning/deliveries/:id/outline`

Caller: an enrolled student with `learning.read`; returns the delivery's released student lessons in
module and lesson position order.

- [auto] Only lessons matching the shared released-student rule are returned; DRAFT, unreleased,
  TEACHER_ONLY, or lessons under DRAFT modules/courses are omitted.
- [auto] Modules without an eligible lesson are omitted, regardless of module status; `completed` is true only when this student has a completion for that delivery and lesson.
- [auto] Response contains only delivery ID, course ID/title, module ID/title/position, and lesson ID/title/position/completed; status, audience, release metadata, and teacher or storage fields are absent.
- [auto] When an accessible delivery has no released student lessons -> expect `200` with an empty `modules` array.
- [auto] When delivery is inactive, belongs to another school, or the student's enrollment is missing/inactive -> expect `404 NOT_FOUND`; when its subscription has expired -> expect `403 SUBSCRIPTION_EXPIRED`.
- [auto] When teacher or platform staff calls -> expect `403 FORBIDDEN`; malformed delivery ID -> expect `400 BAD_REQUEST`; a valid unknown delivery ID -> expect `404 NOT_FOUND`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `PUT /learning/deliveries/:id/lessons/:lessonId/completion`

Caller: an enrolled student with `lesson.complete`; records completion for one released lesson.

- [auto] The first call inserts one completion; repeated or parallel calls -> expect `200` with the same original `completedAt` and exactly one row. An ARCHIVED lesson remains completable if it is released.
- [auto] Inactive delivery or enrollment; unreleased, TEACHER_ONLY, DRAFT, cross-delivery, or cross-school lesson -> expect `404 NOT_FOUND`; expired subscription -> expect `403 SUBSCRIPTION_EXPIRED`.
- [auto] Teacher or platform staff -> expect `403 FORBIDDEN`; either malformed ID -> expect `400 BAD_REQUEST`; valid but unknown IDs -> expect `404 NOT_FOUND`; without a session cookie -> expect `401 UNAUTHORIZED`.
- [auto] The response contains only lesson ID, `completed: true`, and the original completion timestamp; there is no un-complete route.

### `GET /learning/deliveries/:id/progress`

Caller: an enrolled student with `learning.read`; returns progress for released lessons in the delivery.

- [auto] Counts include only lessons matching the shared released-student rule, grouped by module
  position; completed counts include only this student, modules without eligible lessons are
  omitted, and completed never exceeds total.
- [auto] Un-releasing a completed lesson preserves its completion row but removes it from both counts; re-releasing it restores both counts. Un-releasing an incomplete lesson reduces only the total.
- [auto] Overall totals match the same student's course-list counts. Empty deliveries return zero totals and no modules.
- [auto] Another school, inactive or missing delivery, or inactive enrollment -> expect `404 NOT_FOUND`; expired subscription -> expect `403 SUBSCRIPTION_EXPIRED`; teacher or platform staff -> expect `403 FORBIDDEN`; malformed delivery ID -> expect `400 BAD_REQUEST`; a valid unknown delivery ID -> expect `404 NOT_FOUND`; without a session cookie -> expect `401 UNAUTHORIZED`.
- [auto] The response contains only delivery ID, overall lesson totals, and module ID/title/position with each module's lesson totals.

### `GET /learning/deliveries/:id/assignments`

Caller: an enrolled student with `learning.read`; returns published assignments visible in the
delivery and submission state for that authenticated student only.

- [auto] Course-level and module-anchored published assignments are visible. A lesson-anchored
  assignment is visible only when its lesson matches the shared released-student rule.
- [auto] DRAFT or UNPUBLISHED assignments, another delivery's or school's assignment, assignments anchored to an unreleased lesson, and assignments anchored to a lesson whose release is removed or audience becomes TEACHER_ONLY -> expect the same `404 NOT_FOUND`.
- [auto] Archived lessons remain eligible when they were released; module-anchored and course-level assignments do not require a lesson release.
- [auto] `NOT_SUBMITTED`, `SUBMITTED`, and `GRADED` reflect only this student's submission. Another student's submission does not change the result. A grade includes percent, grade level, and letter.
- [auto] `lessonId` and `moduleId` filter the matching anchor exactly; state and anchor filters combine, and results order by due date ascending then ID. Page and limit return the matching total and stable page slice.
- [auto] `canSubmit` is true when no submission exists or resubmission is enabled. With no submission, `isLate` indicates whether a submission now would be late; with a submission it uses the due-date snapshot captured at submission, and a null snapshot is not late.
- [auto] When delivery is inactive, foreign, or the student is unenrolled or removed -> expect `404 NOT_FOUND`; expired subscription -> expect `403 SUBSCRIPTION_EXPIRED`. Teacher or platform staff -> expect `403 FORBIDDEN`; malformed IDs or query fields -> expect `400 VALIDATION_ERROR`; without a cookie -> expect `401 UNAUTHORIZED`.
- [auto] Responses include `Cache-Control: private, no-store` and omit assignment status, answer correctness, answer keys, template/teacher fields, storage keys, and file URLs.

### `GET /learning/deliveries/:id/assignments/:assignmentId`

Caller: an enrolled student with `learning.read`; returns visible assignment content and only that
student's submission.

- [auto] Items and options are ordered by position; options contain exactly `id`, `position`, and `text`. Rubric names/descriptions, the student's own answer text and selected option IDs, file metadata, and grade details are returned when present.
- [auto] Another student's submission is never returned. Full JSON contains no correctness fields, answer keys, template/teacher IDs, school IDs, storage keys, or assignment status; file metadata contains no download URL.
- [auto] Visibility and access failures match the list route: hidden assignments and deliveries return `404 NOT_FOUND`; expired subscription returns `403 SUBSCRIPTION_EXPIRED`; teacher/platform staff return `403 FORBIDDEN`; malformed IDs return `400 BAD_REQUEST`; no cookie returns `401 UNAUTHORIZED`.
- [auto] `canSubmit`, `isLate`, and `Cache-Control: private, no-store` follow the list route semantics.

### `PUT /learning/deliveries/:id/assignments/:assignmentId/submission`

Caller: a student with `submission.submit`; submits or replaces the complete answer set and returns
the same own-submission shape used by assignment detail.

- [auto] Every assignment item is required exactly once. Unknown or foreign items, duplicates,
  missing items, invalid option IDs, answer fields for the wrong item type, empty or oversized text,
  and HTML text -> expect `422 SUBMISSION_INVALID` with all `{ itemId, rule }` details.
- [auto] FILE_UPLOAD items accept one file group in the `files` array; text/choice items continue
  to require one answer in `answers`.
- [auto] Upload init rejects a MIME category outside the item `allowedTypes`, PRESENTATION MIME
  types, zero/invalid sizes, and sizes over `maxSizeMb` or the 25 MiB server cap; it creates no
  SubmissionFile row and never includes the original filename in the pending key.
- [auto] Submit rejects too many files, missing objects, stored MIME/size outside the item config,
  duplicate pending keys, and keys with another student, school, or assignment pending prefix.
  Stored HEAD metadata, not request metadata, determines accepted type and size.
- [auto] A transaction failure after storage copy queues each copied final key for object cleanup;
  pending objects are retained for bucket lifecycle cleanup. Resubmission deletes prior file rows
  in the same transaction, and the DB trigger queues their old final keys.
- [auto] Student downloads return attachment URLs only for the authenticated student's own file.
  Teacher downloads require an active teacher assignment, current subscription, and matching
  delivery/assignment/submission/file IDs; another delivery's file returns `404 NOT_FOUND`.
- [auto] A first TEXT submission creates one `SUBMITTED` row; a past due date is captured and
  returned as `isLate: true`. Late submissions are accepted.
- [auto] A multiple-choice submission is immediately `GRADED`; percent, level, and letter are
  derived from the database-computed correct-answer count.
- [auto] A changed submission with resubmission disabled -> expect `409 SUBMISSION_ALREADY_EXISTS`.
  An identical retry is `200` and preserves submitted time, late state, and grade, even after the
  due date.
- [auto] With resubmission enabled, changed answers replace all prior answers, advance submission
  time, clear teacher grading fields, and auto-grade multiple-choice answers again.
- [auto] Concurrent first identical submissions -> all `200`, one identical response, and one row.
  Concurrent replacements never mix answer sets and return no server errors.
- [auto] Visibility and access failures match student assignment reads: hidden assignments or
  deliveries, inactive delivery/enrollment, foreign school, or removed student -> `404 NOT_FOUND`;
  expired subscription -> `403 SUBSCRIPTION_EXPIRED`; teacher/platform staff -> `403 FORBIDDEN`;
  malformed IDs -> `400 BAD_REQUEST`; no cookie -> `401 UNAUTHORIZED`.
- [auto] Responses include `Cache-Control: private, no-store`; another student's submission is
  never read or changed.

### Submission file downloads

The student and teacher download routes return a short-lived attachment URL, never a storage key.

- [auto] The student's own file returns `200`; another student's, school’s, assignment's, or
  delivery's file -> expect `404 NOT_FOUND`.
- [auto] A teacher assigned to the matching delivery with current course access receives `200`;
  a teacher assigned only to another delivery, or with an expired subscription, is denied.
- [auto] Response contains only `url` and `expiresAt`; URL uses attachment content disposition and
  `Cache-Control: private, no-store`.

### `GET /learning/deliveries/:id/lessons/:lessonId/content`

Caller: a student enrolled in the delivery or a teacher actively assigned to it, with `learning.read`.

- [auto] An enrolled student reads a released STUDENT lesson; response includes ordered blocks, nested TWO_COLUMN children, accordion and rich-text content, and summaries only for referenced assets. Asset blocks remain present when an asset has no READY file.
- [auto] An inactive delivery -> expect `404 NOT_FOUND` for either role. Student reads of unreleased, TEACHER_ONLY, or DRAFT lessons; lessons outside the delivery/course or school; and lessons in a delivery without an active enrollment -> expect `404 NOT_FOUND`. An expired course subscription -> expect `403 SUBSCRIPTION_EXPIRED`.
- [auto] ARCHIVED lessons remain readable when they were released; removing the release makes the student's next read return `404 NOT_FOUND`.
- [auto] An assigned teacher can read ACTIVE or ARCHIVED STUDENT and TEACHER_ONLY lessons, including unreleased lessons. DRAFT lessons, unassigned or removed assignments, and another school's delivery -> expect `404 NOT_FOUND`.
- [auto] A referenced asset without a READY file remains in the content tree and has a summary with `mimeType: null`.
- [auto] Platform staff -> expect `403 FORBIDDEN`; any malformed ID -> expect `400 BAD_REQUEST`; valid but unknown IDs -> expect `404 NOT_FOUND`; without a session cookie -> expect `401 UNAUTHORIZED`.
- [auto] The successful response contains only lesson ID/title, blocks, and `{ id, type, title, mimeType }` asset summaries; hidden fields are absent throughout the JSON and the response has `Cache-Control: private, no-store`.

### `GET /learning/deliveries/:id/lessons/:lessonId/assets/:assetId/access`

Caller: a student enrolled in the delivery or a teacher actively assigned to it, with `learning.read`.

- [auto] A referenced asset with a READY file on an ACTIVE or ARCHIVED asset returns a short-lived URL, type, MIME type, and viewer watermark data; the response has `Cache-Control: private, no-store`.
- [auto] PDF, image, video, top-level, and TWO_COLUMN child assets are served; each type uses its configured author-access TTL, and no storage keys, file IDs, bucket names, or permanent URLs appear anywhere in the response.
- [auto] An asset not referenced by this lesson (including one used by another lesson in the same delivery), an asset with no READY file, an unknown asset ID, or an asset from another school's lesson -> expect `404 NOT_FOUND`.
- [auto] An inactive delivery -> expect `404 NOT_FOUND` for either role. Student reads of an unreleased or TEACHER_ONLY lesson, another school's delivery, and unenrolled or removed enrollments -> expect `404 NOT_FOUND`; removing a lesson release makes the next access request return `404 NOT_FOUND`.
- [auto] An assigned teacher can access assets in student and TEACHER_ONLY lessons; an unassigned teacher -> expect `404 NOT_FOUND`.
- [auto] An expired course subscription -> expect `403 SUBSCRIPTION_EXPIRED` only after lesson visibility succeeds; platform staff -> expect `403 FORBIDDEN`; any malformed ID -> expect `400 BAD_REQUEST`; valid but unknown IDs -> expect `404 NOT_FOUND`; without a session cookie -> expect `401 UNAUTHORIZED`.
- [auto] No learning route accepts only an asset ID: access always includes the delivery and lesson, and the asset must be referenced by that lesson.

## Course modules

### `POST /courses/:courseId/modules`

Caller: platform `admin` with `curriculum.write`; creates a draft module at the end of the course.

- [auto] When title is valid -> expect `201`, trimmed title, DRAFT status, and position after existing modules.
- [auto] When title is blank, whitespace, too long, or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When course ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When two creates run concurrently -> expect both `201` responses and distinct ordered positions.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `GET /courses/:courseId/modules`

Caller: platform `admin` with `curriculum.read`; lists every module in position order (deliberately not paginated).

- [auto] When course has modules -> expect the complete list ordered by strictly increasing positions.
- [auto] When course has no modules -> expect an empty array.
- [auto] When course ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`.

### `PUT /courses/:courseId/modules/order`

Caller: platform `admin` with `curriculum.write`; replaces the full module order.

- [auto] When IDs are the exact course module set -> expect `200` with the requested order and strictly increasing positions.
- [auto] When IDs omit, add, or duplicate a module, including a nonempty list for an empty course -> expect `400 INVALID_ORDER`.
- [auto] When an empty list is sent for an empty course -> expect `200` with an empty array.
- [auto] When course ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.

### `GET /modules/:id`, `PATCH /modules/:id`, and `PATCH /modules/:id/status`

Caller: platform admin with `curriculum.read` for GET and `curriculum.write` for PATCH.

- [auto] When module exists -> GET returns the module response; title PATCH returns the trimmed title.
- [auto] When title is blank, whitespace, too long, or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When activating under a DRAFT or ARCHIVED course -> expect `409 PARENT_NOT_ACTIVE`.
- [auto] When a status transition is forbidden -> expect `409 INVALID_STATUS_TRANSITION`; database triggers archive active lessons when a module is archived.
- [auto] When module ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `DELETE /modules/:id`

Caller: platform `admin` with `curriculum.write`; deletes a module with no dependent records.

- [auto] When module has no dependent records -> expect `204`; repeating deletion returns `404 NOT_FOUND`.
- [auto] When a lesson or other dependent record references the module -> expect `409 RESOURCE_IN_USE` and preserve module and lesson.
- [auto] After deletion leaves a position gap -> a new module appends after the highest remaining position without renumbering.
- [auto] When module ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

## Lessons

### `POST /modules/:moduleId/lessons`

Caller: platform `admin` with `curriculum.write`; creates a draft lesson appended to the module.

- [auto] When title and optional audience are valid -> expect `201`, trimmed title, DRAFT status, module-derived course ID, and default `TEACHER_ONLY` audience.
- [auto] When title is blank, whitespace, too long, audience is invalid, or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When module ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When concurrent creates target one module -> expect both `201` responses and distinct positions.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `GET /modules/:moduleId/lessons`

Caller: platform `admin` with `curriculum.read`; lists all lessons in position order (deliberately not paginated).

- [auto] When module has lessons -> expect the complete list ordered by strictly increasing positions.
- [auto] When module has no lessons -> expect an empty array.
- [auto] When module ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.

### `PUT /modules/:moduleId/lessons/order`

Caller: platform `admin` with `curriculum.write`; replaces the full lesson order.

- [auto] When IDs are the exact lesson set -> expect `200` with the requested order and strictly increasing positions.
- [auto] When IDs omit, add, or duplicate a lesson -> expect `400 INVALID_ORDER`.
- [auto] When an empty list is sent for a module with no lessons -> expect `200` with an empty array.
- [auto] When module ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.

### `GET /lessons/:id`, `PATCH /lessons/:id`, and `PATCH /lessons/:id/status`

Caller: platform admin with `curriculum.read` for GET and `curriculum.write` for PATCH.

- [auto] When lesson exists -> GET returns only the lesson response fields; PATCH trims title and can change audience.
- [auto] When PATCH body is empty, title is null/blank/too long, audience is null/invalid, or an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When activating under a DRAFT or ARCHIVED module -> expect `409 PARENT_NOT_ACTIVE`.
- [auto] When a forbidden status transition is requested -> expect `409 INVALID_STATUS_TRANSITION`.
- [auto] When module is archived -> expect the database trigger to archive active lessons.
- [auto] When lesson ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `GET /lessons/:id/content`

Caller: platform `admin` with `curriculum.read`; reads content regardless of lesson status or
audience. Authentication runs before permission checks; a school role remains forbidden even when
granted `curriculum.read`. A valid unknown lesson returns `404`; a malformed UUID returns `400`.

- [auto] When lesson has no blocks -> expect `{ version: 0, blocks: [], assets: {} }`.
- [auto] When blocks include rich text, accordion, image, video, PDF, and two-column layouts -> expect stored content and top-level blocks in position order; layouts contain two nullable column entries.
- [auto] When one asset is reused in top-level and nested blocks -> expect one asset-summary entry; assets referenced only inside columns are included.
- [auto] When an asset has only a FAILED file, is ARCHIVED, or has a READY file plus a newer UPLOADING replacement -> expect the summary to include its state and choose READY over the replacement.
- [auto] When lesson content version is set to `7` -> expect `version: 7`; the returned blocks pass `validateLessonContent` unchanged.
- [auto] When lesson has 100 blocks and 30 distinct referenced assets -> expect every block ordered and all summaries returned.
- [auto] When response JSON is scanned -> expect no storage keys, playback keys, upload/processing IDs, or signed URLs.
- [auto] When lesson ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`; when teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

### `PUT /lessons/:id/content`

Caller: platform `admin` with `curriculum.write`; replaces the complete lesson content tree. A
school role remains forbidden even when granted `curriculum.write`. The global validation pipe
requires an object with only `expectedVersion` and `blocks`; `expectedVersion` is an integer `>= 0`
and `blocks` is an array. A valid unknown lesson returns `404`; a malformed UUID returns `400`.

- [auto] When a valid tree is saved with the current `expectedVersion` -> expect `200` with the normalized blocks, referenced asset summaries, and incremented version; verify ordered top-level positions and column child ownership in the database.
- [auto] When a read response's blocks are sent back unchanged -> expect `200` and no version increment, even on an identical retry. The no-op check precedes the version check; a stale version conflicts only when the submitted normalized tree changes stored content.
- [auto] When blocks are omitted, reordered, or moved between top level and columns -> expect replace semantics; omitted rows are deleted and re-sent IDs are retained. An empty tree clears content and increments version only if content changed.
- [auto] When changed content has a stale version -> expect `409 VERSION_CONFLICT` with `details.currentVersion`; verify no block or version changes. When expectedVersion is missing, negative, fractional, or a string -> expect `400`.
- [auto] When block structure, rich text, links, IDs, fields, asset references, or cross-lesson block ownership are invalid -> expect `400 INVALID_LESSON_CONTENT` with issue paths and no writes. IDs must be UUIDs, unique across the full tree, and not owned by another lesson.
- [auto] When a referenced asset is missing, has the wrong type, is archived for a new reference, or has no READY file for a new reference -> expect `400 INVALID_LESSON_CONTENT` with the matching issue code and path.
- [auto] When an asset was already referenced by this lesson before it becomes ARCHIVED or loses its READY file -> it may remain in the saved tree; new references still require an ACTIVE asset, matching type, and READY file.
- [auto] When two changed saves race with the same expected version -> expect one `200` and one `409`; when identical requests race -> expect both `200` with one version increment.
- [auto] A valid JSON body below 1 MB returns `200`. The oversized-body response contract is in [API error codes](../api/error-codes.md).
- [auto] When a save fails during child insertion -> expect the old blocks and version to remain intact. An asset referenced by saved content cannot be deleted (`409 RESOURCE_IN_USE`) until a later save removes that reference.
- [auto] When validation or persistence fails -> expect the transaction to leave both block rows and `content_version` unchanged; errors use `{ statusCode, code, message, requestId }` with optional `details`, and responses never expose storage keys, playback keys, upload/processing IDs, or password hashes.
- [auto] When lesson status or audience is DRAFT, ACTIVE, ARCHIVED, TEACHER_ONLY, or STUDENT -> expect save to work without changing lesson metadata. Teacher, school staff, and student callers receive `403` even with the route permission; unauthenticated callers receive `401`.

Block shapes, the TipTap whitelist, per-document limits (100 blocks, 50,000 text characters,
5,000 rich-text nodes, depth 20, and 50 issues), and validation issue codes are specified in
[lesson-content.md](../architecture/lesson-content.md). Saves are whole-lesson replacements in one transaction;
there is no per-block endpoint or content history.

### `DELETE /lessons/:id`

Caller: platform `admin` with `curriculum.write`; deletes a lesson with no dependent records.

- [auto] When lesson has no dependents -> expect `204`; repeating deletion returns `404 NOT_FOUND`.
- [auto] When a lesson block or other dependent record exists -> expect `409 RESOURCE_IN_USE` and preserve lesson and dependent.
- [auto] After deletion leaves a position gap -> a new lesson appends after the highest remaining position without renumbering.
- [auto] When lesson ID is malformed -> expect `400 BAD_REQUEST`; when valid but unknown -> expect `404 NOT_FOUND`.
- [auto] When teacher/school staff or student calls -> expect `403 FORBIDDEN`; without a session cookie -> expect `401 UNAUTHORIZED`.

## Assets

### `GET /assets`

Caller: authenticated role with `asset.read`; lists ACTIVE assets by default and ARCHIVED assets on request, regardless of file state.

- [auto] When no query is supplied -> expect page 1, limit 20, ACTIVE assets with or without files.
- [auto] Each item includes the READY file when one exists, otherwise the most recent file; when there are no files, `file` is null. The summary includes file ID, status, last error, size, MIME, and original filename.
- [auto] When `fileStatus` is supplied -> include assets with at least one file in that status (READY, FAILED, UPLOADING, UPLOADED, or PROCESSING); the file summary still prefers READY over other files. A FAILED filter can therefore include an asset whose summary file is READY.
- [auto] When `status=ARCHIVED` -> return archived assets regardless of file state; DRAFT and unknown status values -> expect `400`.
- [auto] When type is supplied -> return only matching asset types; invalid types -> expect `400`.
- [auto] When search has surrounding spaces, partial text, or different casing -> trim and match asset titles case-insensitively.
- [auto] When search contains `%` or `_` -> treat those characters literally.
- [auto] When status, type, and search are combined -> apply all filters to both returned items and `total`.
- [auto] When pagination is omitted -> expect page 1 and limit 20; when page is beyond the last page -> expect empty items and matching total; limits above 100 and search longer than 100 characters -> expect `400`.
- [auto] When assets share a `createdAt` value -> order by descending ID after descending creation time.
- [auto] Each item has only asset identity/type/title/status/timestamps and a safe file summary; no usage or internal storage fields.
- [auto] When caller is unauthenticated -> expect `401`; roles without `asset.read` -> expect `403`.

### `GET /assets/:id`

Caller: authenticated role with `asset.read`; returns any asset by ID and its current file plus distinct lesson usage.

- [auto] When a READY file exists -> return it even when a newer replacement is UPLOADING.
- [auto] When no READY file exists -> return the most recently created file (ID descending breaks timestamp ties), including FAILED status and its stable `lastError` code; when the asset has no files -> return `file: null`.
- [auto] When an archived asset is requested -> return it; assets without READY files remain directly inspectable.
- [auto] When one lesson references the asset in multiple top-level or nested two-column blocks -> list that lesson once.
- [auto] When usage spans courses -> order by course title, module position, then lesson position; include DRAFT and ARCHIVED lesson statuses.
- [auto] When the asset is used by more than 50 lessons -> return 50 ordered items and the real total; unused assets have total zero and an empty items list.
- [auto] When the ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] File response contains lifecycle details and stable error code only; no storage, playback, upload, or processing-job keys/IDs.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `GET /assets/:id/access`

Caller: authenticated platform staff with `asset.read`; the service also requires `PLATFORM_STAFF`
identity even if another role is later granted the permission. Returns a short-lived inline URL for
the asset's READY file.

- [auto] When the READY file is IMAGE, PDF, or VIDEO -> expect `200` with only `url`, `expiresAt`, `type`, and `mimeType`; `Cache-Control` is `no-store`.
- [auto] Expiry is approximately the configured type TTL from the current time (defaults: image 600 seconds, PDF 1800 seconds, video 7200 seconds; maximum 43,200 seconds).
- [auto] When a VIDEO file has a `playbackKey` -> sign it; otherwise sign `storageKey`.
- [auto] When no files exist or only FAILED, UPLOADING, UPLOADED, or PROCESSING files exist -> expect `409 ASSET_NOT_READY`; a READY file remains served while a newer UPLOADING replacement exists.
- [auto] When the asset is ARCHIVED and has a READY file -> expect `200`.
- [auto] When the ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`, including at the service boundary if they are granted `asset.read`.
- [manual] Request a fresh access URL when a fetch returns `403`; verify the signed object returns the expected content type, inline filename, and supports byte ranges for images, PDFs, and video.

### `POST /assets`

Caller: authenticated admin with `asset.write`; creates an ACTIVE asset and UPLOADING file in one database transaction, then returns upload instructions.

- [auto] When type is IMAGE with `image/jpeg`, `image/png`, or `image/webp`; PDF with `application/pdf`; or VIDEO with `video/mp4` -> expect `201`, persisted asset/file rows, and a PUT URL with required headers.
- [auto] When title has surrounding whitespace -> expect it trimmed; when filename includes control characters -> expect them removed before storing as `originalFilename`.
- [auto] When MIME is padded or uppercase -> expect normalized lowercase MIME to be stored.
- [auto] When type is PPTX or otherwise unsupported -> expect `400 ASSET_TYPE_NOT_SUPPORTED`.
- [auto] When MIME is not allowed for the type or includes parameters -> expect `400 MIME_NOT_ALLOWED`.
- [auto] When declared size is 1-15 bytes -> expect `400 FILE_TOO_SMALL`; signature verification requires a 16-byte sample.
- [auto] When declared size exceeds the configured type limit -> expect `400 FILE_TOO_LARGE`; exactly the limit is allowed by unit tests.
- [auto] When size is zero, negative, fractional, or title/filename is empty or whitespace -> expect `400`.
- [auto] When the body includes an unknown field -> expect `400 VALIDATION_ERROR`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.
- [manual] Upload using the returned URL, method, and headers; confirm the object uses the exact declared content type and size.

### `POST /assets/:id/files`

Caller: authenticated admin with `asset.write`; prepares a replacement or retry upload for the
existing asset, retaining the asset ID. The body contains `filename`, `mimeType`, and `sizeBytes`;
the asset's existing type selects the MIME allow-list and size limit.

- [auto] When the asset is IMAGE, PDF, or VIDEO and the MIME/size fit that type -> expect `201` with the same `{ asset, file, upload }` shape as `POST /assets`.
- [auto] When a READY file exists -> keep it serving during upload; completing a valid replacement deletes its row and queues exactly its prefix for asynchronous cleanup.
- [auto] When a replacement fails verification -> keep the old READY row serving and do not queue its prefix.
- [auto] When any file is UPLOADED or PROCESSING -> expect `409 REPLACEMENT_IN_PROGRESS` without deleting or creating file rows.
- [auto] When older UPLOADING or FAILED attempts exist -> delete them, queue their prefixes, and retain only the new non-READY attempt; completing a superseded file ID returns `404`.
- [auto] When no READY file exists after a failed or abandoned first upload -> allow the same route as a retry; a successful completion makes the asset appear in `GET /assets`.
- [auto] When two replacement requests race -> expect both `201`, no server error, one remaining non-READY row, and one cleanup entry for the superseded attempt.
- [auto] When MIME is disallowed or size exceeds the asset-type limit -> expect `400 MIME_NOT_ALLOWED` or `400 FILE_TOO_LARGE`; zero, negative, fractional, empty filename, or unknown fields -> expect `400`.
- [auto] When filename contains control characters -> expect them removed before persistence; MIME is trimmed and lowercased.
- [auto] When the asset ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404`; archived assets remain replaceable.
- [auto] Replacing and completing a file does not alter lesson-block asset IDs or where-used results.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `PATCH /assets/:id`

Caller: authenticated admin with `asset.write`; renames an asset whether ACTIVE or ARCHIVED.

- [auto] When title has surrounding whitespace -> expect `200` and a trimmed title in the response, detail route, and library list.
- [auto] When title is empty, whitespace-only, or longer than 200 characters -> expect `400`.
- [auto] When the body includes an unknown field -> expect `400 VALIDATION_ERROR`.
- [auto] When the ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `PATCH /assets/:id/status`

Caller: authenticated admin with `asset.write`; sets status directly to ACTIVE or ARCHIVED.

- [auto] When status changes to ARCHIVED -> expect `200`; the asset disappears from the default library, but remains available by detail and preview access.
- [auto] When status changes back to ACTIVE -> expect `200` and the asset returns to the default library.
- [auto] When status is unchanged -> expect `200` without changing `updatedAt`.
- [auto] When status is DRAFT or any unknown value -> expect `400`; when ID is malformed -> expect `400 BAD_REQUEST`; when it is a valid unknown UUID -> expect `404 NOT_FOUND`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `DELETE /assets/:id`

Caller: authenticated admin with `asset.write`; deletes an asset only when it is not referenced by lesson blocks and has no UPLOADED or PROCESSING file.

- [auto] When the asset is unused -> expect `204`; all file rows are deleted and each file prefix is queued for asynchronous storage cleanup.
- [auto] When a lesson block references the asset, including a child block inside a TWO_COLUMN block -> expect `409 RESOURCE_IN_USE`; file rows and cleanup queue remain unchanged.
- [auto] After removing the lesson block -> expect deletion to succeed.
- [auto] When any file is UPLOADED or PROCESSING -> expect `409 REPLACEMENT_IN_PROGRESS` without deleting files or changing the cleanup queue.
- [auto] READY, UPLOADING, and FAILED files are eligible for deletion; archived assets and assets without files are also deletable.
- [auto] Repeating deletion or using a valid unknown UUID -> expect `404 NOT_FOUND`; a malformed ID -> expect `400 BAD_REQUEST`.
- [auto] After deletion, detail and access return `404`, and the asset is absent from the library.
- [auto] When deletion races with starting a replacement -> expect no 5xx and either the asset is gone with no files or exists with exactly one UPLOADING file.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `GET /assets/:id/files/:fileId`

Caller: authenticated admin with `asset.read`; returns the state of a file belonging to that asset.

- [auto] When asset and file IDs match a row -> expect `200` with status, original filename, MIME, numeric size, error code, and timestamps.
- [auto] When file belongs to another asset or either valid UUID is unknown -> expect `404 NOT_FOUND`; when either ID is malformed -> expect `400 BAD_REQUEST`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

### `POST /assets/:id/files/:fileId/complete`

Caller: authenticated admin with `asset.write`; verifies the object uploaded to the previously returned storage key.

- [auto] When called while the object is not in storage -> expect `409 UPLOAD_NOT_COMPLETE`, leave status `UPLOADING`, then succeed after the upload is present.
- [auto] When HEAD size differs from the declared size -> expect `200` with status `FAILED` and `lastError: SIZE_MISMATCH`.
- [auto] When HEAD content type does not match the declared MIME (ignoring case, whitespace, and parameters) -> expect `200 FAILED` with `lastError: TYPE_MISMATCH`.
- [auto] When file signature does not match the declared MIME, including PNG-as-JPEG, text-as-PDF, MOV, or HEIC -> expect `200 FAILED` with `lastError: CONTENT_NOT_RECOGNIZED`.
- [auto] When image, PDF, or MP4 signature and HEAD metadata match -> expect `200 READY`; video playback key equals its original storage key, while image/PDF playback keys are null.
- [auto] When a supported processor throws -> expect `200 FAILED` with `lastError: PROCESSING_FAILED`; response and stored error contain no provider error text.
- [auto] When completion is repeated for READY or FAILED files -> expect `200` and the unchanged file state.
- [auto] When two completion requests race -> expect both `200`, one processor execution, and one final READY file.
- [auto] When file does not belong to the supplied asset or either valid UUID is unknown -> expect `404 NOT_FOUND`; when either ID is malformed -> expect `400 BAD_REQUEST`.
- [auto] When caller is unauthenticated -> expect `401`; teacher, student, and school staff -> expect `403`.

## Schools

### `POST /schools`

Caller: platform staff with `school.manage`; creates a school. Non-platform user types are rejected even if granted the permission.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin sends valid fields -> expect `201`; school code is trimmed and uppercased.
- [auto] When code already exists, including case-only difference -> expect `409 SCHOOL_CODE_EXISTS`.
- [auto] When code is malformed or too long -> expect `400 VALIDATION_ERROR`.
- [auto] When required text is blank or contact email is invalid -> expect `400 VALIDATION_ERROR`.
- [auto] When optional address/contact fields are null -> expect `201`; the fields remain null.
- [auto] When optional text is whitespace-only -> expect `400 VALIDATION_ERROR` after trimming.
- [auto] When an unknown body field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher or student calls the route without permission -> expect `403 FORBIDDEN`.
- [auto] When an otherwise permitted non-platform caller is used -> expect `403 FORBIDDEN` from the service's platform-staff check.
- [auto] When allowed Origin is missing -> expect `403 ORIGIN_NOT_ALLOWED`.
- [auto] When code is at the 2- or 12-character boundary, or another required/optional field is exactly at its length limit -> expect `201`.
- [auto] When the same create request is retried -> expect the duplicate code to conflict; there is no idempotency-key behavior.

### `GET /schools`

Caller: authenticated role with `school.read`; lists schools in caller scope with optional status and search.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin lists without filters -> expect all schools in default pagination.
- [auto] When teacher has an explicit `school.read` grant -> expect only their own school.
- [auto] When student or ungranted teacher calls -> expect `403 FORBIDDEN`.
- [auto] When `status` and `q` filters are combined -> expect rows matching both filters.
- [auto] When `q` is partial and differently cased -> expect case-insensitive name/code matching.
- [auto] When names tie -> expect stable ordering by school name then ID.
- [auto] When each optional filter is used alone -> expect only matching rows.
- [auto] When page and limit are omitted -> expect page 1 and limit 20.
- [auto] When limit is 0, negative, non-integer, or over 100, or page is over 100000 -> expect `400 VALIDATION_ERROR`.
- [auto] When page is beyond the final page -> expect an empty `items` list and total count for the matching filter.
- [auto] When no records match -> expect an empty page with total zero.

### `GET /schools/:id`

Caller: authenticated role with `school.read`; reads a school only within caller scope.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin requests an existing school -> expect `200`.
- [auto] When teacher has `school.read` and requests own school -> expect `200`.
- [auto] When teacher requests another school's ID or a random UUID -> expect the same `404 NOT_FOUND`.
- [auto] When student or ungranted teacher calls -> expect `403 FORBIDDEN`.
- [auto] When path ID is not a UUID -> expect `400 BAD_REQUEST`.
- [auto] When an error is returned -> verify it includes `requestId` and no stack trace or database detail.

### `PATCH /schools/:id`

Caller: authenticated role with `school.manage`; changes school details but not code or status.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin updates valid fields -> expect `200`.
- [auto] When a school manager updates its own school -> expect `200`; a foreign school ID returns `404 NOT_FOUND`.
- [auto] When optional nullable fields are set to null -> expect `200` and cleared values.
- [auto] When body is empty or required text is null -> expect `400 VALIDATION_ERROR`.
- [auto] When body includes immutable `code` or unknown field -> expect `400 VALIDATION_ERROR`.
- [auto] When teacher or student calls without permission -> expect `403 FORBIDDEN`.
- [auto] When ID is foreign to a scoped school caller -> expect `404 NOT_FOUND` if caller has the route permission.
- [auto] When path ID is invalid -> expect `400 BAD_REQUEST`.
- [auto] When a field exceeds its DTO length or has the wrong type -> expect `400 VALIDATION_ERROR`.
- [auto] When valid name/contact text has surrounding whitespace -> expect trimming; contact email is lowercased.
- [auto] When the same values are submitted -> expect a successful update; this route does not implement a same-value shortcut.

### `PATCH /schools/:id/status`

Caller: authenticated role with `school.manage`; activates or deactivates a school.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin changes status -> expect `200`.
- [auto] When a school manager changes its own school's status -> expect `200`; foreign and missing IDs return `404 NOT_FOUND`.
- [auto] When admin repeats the current status -> expect `200` with no status change.
- [auto] When status is padded with spaces -> expect trimming and valid enum handling.
- [auto] When status is absent, null, wrong type, or not an enum value -> expect `400 VALIDATION_ERROR`.
- [auto] When school becomes inactive -> expect its school users' next request and login to return `401 UNAUTHORIZED`.
- [auto] When school is reactivated -> expect its users to log in again.
- [auto] When teacher or student calls without permission -> expect `403 FORBIDDEN`.
- [auto] When ID is invalid -> expect `400 BAD_REQUEST`; when foreign or missing -> expect `404 NOT_FOUND`.

## Class sections

### `POST /class-sections`

Caller: authenticated role with `classsection.manage`; creates a class section in one active school.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin supplies school and class name without section name -> expect `201` and default section name `All`.
- [auto] When a teacher with explicit manage permission creates in its own school -> expect `201`; a foreign school ID returns `404 NOT_FOUND`.
- [auto] When section name is supplied with surrounding whitespace -> expect trimming and `201`.
- [auto] When school ID is omitted -> expect `400 SCHOOL_REQUIRED`.
- [auto] When school does not exist -> expect `404 NOT_FOUND`.
- [auto] When school is inactive -> expect `409 SCHOOL_INACTIVE`.
- [auto] When class and section names duplicate case-insensitively in the same school -> expect `409 CLASS_SECTION_EXISTS`.
- [auto] When same names are used in another school -> expect success.
- [auto] When class or section name is blank, null (section), or over 50 characters -> expect `400 VALIDATION_ERROR`.
- [auto] When an unknown field is supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When className is missing or non-string -> expect `400 VALIDATION_ERROR`; when either name is exactly 50 characters -> expect acceptance.
- [auto] When student or teacher lacks permission -> expect `403 FORBIDDEN`.
- [auto] When platform staff omits school ID or uses a malformed UUID -> expect `400` (`SCHOOL_REQUIRED` or `VALIDATION_ERROR`).

### `GET /class-sections`

Caller: authenticated role with `classsection.read`; lists sections within resolved school scope.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin lists without school filter -> expect sections across schools.
- [auto] When admin supplies `schoolId` -> expect only that school's sections.
- [auto] When teacher is granted `classsection.read` -> expect own-school sections.
- [auto] When teacher supplies another `schoolId` -> expect `404 NOT_FOUND`.
- [auto] When student or ungranted teacher calls -> expect `403 FORBIDDEN`.
- [auto] When partial, differently cased `q` is supplied -> expect matching class or section names.
- [auto] When pagination is used -> expect stable ordering and page metadata.
- [auto] When page/limit are omitted -> expect defaults page 1 and limit 20.
- [auto] When limit is over 100, page over 100000, malformed UUID, or `q` over 100 characters -> expect `400 VALIDATION_ERROR`.
- [auto] When page is beyond the end or no filter matches -> expect an empty item list and correct total.
- [auto] When filters are tested one at a time and together -> expect their intersection.

### `GET /class-sections/:id`

Caller: authenticated role with `classsection.read`; reads one section only in caller scope.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin requests an existing section in either school -> expect `200`.
- [auto] When teacher with read permission requests own-school section -> expect `200`.
- [auto] When teacher requests foreign section or missing UUID -> expect the same `404 NOT_FOUND`.
- [auto] When student or ungranted caller calls -> expect `403 FORBIDDEN`.
- [auto] When path ID is not a UUID -> expect `400 BAD_REQUEST`.

### `PATCH /class-sections/:id`

Caller: authenticated role with `classsection.manage`; changes class or section names within caller scope.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin changes a name -> expect `200`.
- [auto] When update body is empty or a name is null -> expect `400 VALIDATION_ERROR`.
- [auto] When update creates a case-insensitive duplicate -> expect `409 CLASS_SECTION_EXISTS`.
- [auto] When only letter case changes and no other row conflicts -> expect `200`.
- [auto] When teacher has manage permission and changes a foreign section -> expect `404 NOT_FOUND` and no data change.
- [auto] When student or ungranted caller calls -> expect `403 FORBIDDEN`.
- [auto] When caller sends schoolId or another unknown property -> expect `400 VALIDATION_ERROR`.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; when record is missing -> expect `404 NOT_FOUND`.
- [auto] When same name values are sent -> expect `200`; there is no explicit no-op shortcut.

### `DELETE /class-sections/:id`

Caller: authenticated role with `classsection.manage`; deletes a section with no referencing student profile or delivery.

- [auto] When no session cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin deletes an unused section -> expect `204`.
- [auto] When a student profile or delivery references the section -> expect `409 RESOURCE_IN_USE`.
- [auto] When section does not exist -> expect `404 NOT_FOUND`.
- [auto] When teacher with manage permission targets a foreign section or missing ID -> expect same `404 NOT_FOUND`.
- [auto] When student or ungranted caller calls -> expect `403 FORBIDDEN`.
- [auto] When ID is not a UUID -> expect `400 BAD_REQUEST`.

## Users

Default role grants come from the reference-data migration (see [Auth & tenancy](../auth-tenancy.md)).
The E2E suite adds selected teacher grants before starting its app to test additional scope and
visibility cases; those test-only grants are not part of the default deployment state.

### `POST /users/teachers`

Caller: authenticated role with `user.create.teacher`; creates an active-school staff account and teacher profile.

- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin provides valid school, name, and password -> expect `201`, generated SteamX ID, and teacher profile created atomically.
- [auto] When fields include padded name, email, or assignment -> expect trimming; email is lowercased.
- [auto] When teacher is explicitly granted `user.create.teacher` -> expect creation in their own school.
- [auto] When a school caller targets a foreign school -> expect `404 NOT_FOUND`.
- [auto] When generated SteamX IDs use short, single, honorific, or non-Latin names -> expect a valid school-prefixed ID.
- [auto] When generated SteamX ID collides -> expect retry; the rejected ID is not returned.
- [auto] When account is created -> expect initial password login and `mustChangePassword: true`.
- [auto] When school ID is omitted -> expect `400 SCHOOL_REQUIRED`.
- [auto] When school ID is unknown or belongs to another school caller -> expect `404 NOT_FOUND`.
- [auto] When school is inactive -> expect `409 SCHOOL_INACTIVE`.
- [auto] When SteamX ID collides once -> expect retry and successful creation with the next candidate.
- [auto] When SteamX ID collides three times -> expect `409 STEAMX_ID_UNAVAILABLE`.
- [auto] When email duplicates an existing user -> expect `409 CONFLICT`.
- [auto] When required field missing/blank, email invalid, unknown field supplied, or field length/type invalid -> expect `400 VALIDATION_ERROR`.
- [auto] When password is missing, non-string, or over 100 characters -> expect `400 VALIDATION_ERROR`; when too short or padded with whitespace -> expect `400 PASSWORD_POLICY`.
- [auto] When response is returned -> expect no `passwordHash`.
- [auto] When either teacher or student profile insertion fails -> expect the user insert to roll back.
- [manual] When the same successful request is retried without a unique email -> a second account may be created; this route has no idempotency key.
- [manual] When Origin is missing or unlisted -> expect `403 ORIGIN_NOT_ALLOWED`.

### `POST /users/students`

Caller: authenticated role with `user.create.student`; creates an active-school student and required profile.

- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When admin supplies school, valid class section, name, and password -> expect `201` and student profile created atomically.
- [auto] When guardian name is padded -> expect trimming.
- [auto] When student body contains an email field -> expect `400 VALIDATION_ERROR` because email is not accepted.
- [auto] When class section belongs to a different school than requested -> expect `404 NOT_FOUND`.
- [auto] When a teacher with the seeded `user.create.student` grant creates in their own school -> expect `201`.
- [auto] When that teacher targets a foreign school (`schoolId` or `classSectionId`) -> expect `404 NOT_FOUND`; omitting `schoolId` uses the teacher's school.
- [auto] Creating never enrolls: the new student has no enrollment, shows in the picker, and is not resettable by the teacher until enrolled through `POST /deliveries/:id/enrollments`.
- [auto] When a student without `user.create.student` calls -> expect `403 FORBIDDEN`.
- [auto] When school is omitted -> expect `400 SCHOOL_REQUIRED`; when unknown -> expect `404`; when inactive -> expect `409 SCHOOL_INACTIVE`.
- [auto] When class section ID is invalid UUID -> expect `400 VALIDATION_ERROR`; when nonexistent or foreign -> expect `404 NOT_FOUND`.
- [auto] When name/password is missing, invalid, over limit, or unknown fields are supplied -> expect `400 VALIDATION_ERROR` or `400 PASSWORD_POLICY` for policy failures.
- [auto] When email is supplied for a student -> expect `400 VALIDATION_ERROR`.
- [auto] When student profile insertion fails -> expect the user insert to roll back.
- [auto] When response is returned -> expect no `passwordHash` and `mustChangePassword` true.
- [manual] When repeated without a unique field such as email -> a second student may be created; the route has no idempotency key.

### `GET /users`

Caller: authenticated role with `user.read`; returns filtered and paginated users after school scope and user visibility.

- [auto] When admin lists with school, role, status, and search filters -> expect matching paginated results.
- [auto] When search matches a partial email -> expect the matching user.
- [auto] When pages split equal-created-time users -> expect stable ID tie-breaking.
- [auto] When a default teacher calls without `user.read` -> expect `403 FORBIDDEN`.
- [auto] When a test grants a teacher `user.read` -> expect only visible users.
- [auto] When that granted school staff member requests another school's filter -> expect `404 NOT_FOUND`.
- [auto] When a student without `user.read` calls -> expect `403 FORBIDDEN` with a permission-related message.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When role, status, school, or search is used alone -> expect only rows matching that filter.
- [auto] When filters are combined -> expect their intersection.
- [auto] When search uses mixed case -> expect case-insensitive partial matches in name, SteamX ID, or email.
- [auto] When defaults are omitted -> expect page 1 and limit 20; limit max is 100 and page max is 100000.
- [auto] When page exceeds results -> expect empty items and a matching total; when there are no matches -> total zero.
- [auto] When query UUID, enum, role, page, or limit is invalid -> expect `400 VALIDATION_ERROR`.
- [auto] When list results are returned -> expect no `passwordHash`.

### `GET /users/:id`

Caller: authenticated role with `user.read`; returns a user only if both school scope and visibility allow it.

- [auto] When admin requests a user in either school -> expect `200`.
- [auto] When a default teacher calls without `user.read` -> expect `403 FORBIDDEN`.
- [auto] When a test grants a teacher `user.read` and they request their own user -> expect `200`.
- [auto] When a school caller requests a foreign or otherwise invisible user -> expect `404 NOT_FOUND`, not `403`.
- [auto] When user ID is a random UUID -> expect same not-found response as an invisible ID.
- [auto] When a student without `user.read` calls -> expect `403 FORBIDDEN`.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When ID is not a UUID -> expect `400 BAD_REQUEST`.
- [auto] When response is returned -> expect no `passwordHash`.

### `PATCH /users/:id`

Caller: authenticated role with `user.update`; updates only fields valid for the target account type.

- [auto] When admin updates teacher name/email/primary assignment -> expect `200`, trimmed fields, and lowercase email.
- [auto] When admin updates student class within same school -> expect `200` and new current class.
- [auto] When target is a student and email or primary assignment is supplied -> expect `400 FIELD_NOT_APPLICABLE`.
- [auto] When target is a teacher and guardian/class fields are supplied -> expect `400 FIELD_NOT_APPLICABLE`.
- [auto] When body is empty -> expect `400 VALIDATION_ERROR`.
- [auto] When email duplicates another user -> expect `409 CONFLICT`.
- [auto] When student class section belongs to another school -> expect `404 NOT_FOUND` and unchanged profile.
- [auto] When admin targets platform-staff account -> expect `400 USER_NOT_MANAGEABLE`.
- [auto] When school staff targets a foreign account -> expect `404 NOT_FOUND`.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When target is missing or invisible -> expect `404 NOT_FOUND`.
- [auto] When optional nullable profile fields are set to null -> they are accepted when that field applies; null classSectionId/name is invalid.
- [auto] When field is unknown, wrong type, too long, or whitespace-only where non-empty is required -> expect `400 VALIDATION_ERROR`.
- [auto] When user repeats current values -> expect successful response without changing values.
- [auto] After changing a student's class -> old-class ACTIVE enrollments become COMPLETED with ending actor/time; REMOVED and COMPLETED rows stay unchanged, and no new-class enrollment is created.
- [auto] When response is returned -> expect no `passwordHash`.

### `PATCH /users/:id/status`

Caller: authenticated role with `user.deactivate`; changes status of another manageable school user.

- [auto] When admin changes active user to inactive -> expect `200`.
- [auto] When target's cookie is reused immediately -> expect `401 UNAUTHORIZED` on next protected request and login.
- [auto] When admin reactivates target -> expect `200` and the existing token works again if not otherwise revoked.
- [auto] When admin repeats current status -> expect `200`.
- [auto] When caller targets own ID -> expect `400 CANNOT_DEACTIVATE_SELF`.
- [auto] When target is platform staff -> expect `400 USER_NOT_MANAGEABLE`.
- [auto] When school staff targets a foreign user -> expect `404 NOT_FOUND`.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When status is absent, null, invalid enum, or unknown fields supplied -> expect `400 VALIDATION_ERROR`.
- [auto] When student calls -> expect `403 FORBIDDEN`.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; when missing/invisible -> expect `404 NOT_FOUND`.

### `PATCH /users/:id/steamx-id`

Caller: authenticated role with `user.steamx-id.update`; changes an eligible school user's login ID.

- [auto] When admin supplies lowercased/padded, valid ID with target school's prefix -> expect `200` and normalized ID.
- [auto] When prefix is wrong or name/digit format is invalid -> expect `400 INVALID_STEAMX_ID`.
- [auto] When new ID is already used -> expect `409 STEAMX_ID_TAKEN`.
- [auto] When target is platform staff -> expect `400 STEAMX_ID_NOT_RENAMABLE`.
- [auto] When teacher targets foreign user -> expect `404 NOT_FOUND`.
- [auto] When student lacks permission -> expect `403 FORBIDDEN`.
- [auto] When login uses old ID after rename -> expect `401`; new ID login succeeds.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When target ID is malformed -> expect `400 BAD_REQUEST`; missing or invisible target -> expect `404 NOT_FOUND`.
- [auto] When DTO value is empty or over 32 characters -> expect `400 VALIDATION_ERROR`.
- [auto] When the same current ID is submitted -> expect `200` with no database rename.
- [auto] When a current session cookie is used after rename -> it remains valid; tokens identify immutable user UUID, not SteamX ID.

### `POST /users/:id/reset-password`

Caller: authenticated role with `user.password.reset`; resets another visible user's password and requires a password change.

- [auto] When admin resets a school user's password -> expect `204`.
- [auto] When target's old cookie is used after reset -> expect `401 UNAUTHORIZED`.
- [auto] When target logs in with new password -> expect success and forced password change.
- [auto] When target logs in with old password -> expect `401 UNAUTHORIZED`.
- [auto] When admin resets own password -> expect `400 CANNOT_RESET_OWN_PASSWORD`.
- [auto] When reset password violates policy -> expect `400 PASSWORD_POLICY`.
- [auto] When a student without `user.password.reset` calls -> expect `403 FORBIDDEN`.
- [auto] When a teacher with the seeded reset grant targets another user outside their visibility -> expect `404`; targeting self is rejected with `400 CANNOT_RESET_OWN_PASSWORD`.
- [auto] A teacher may reset only managed students (ACTIVE enrollment in an ACTIVE delivery they are assigned to). Unenrolled, REMOVED-enrollment, other-delivery and foreign students -> `404`; a removed teacher -> `404`.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.
- [auto] When target is another platform-staff account -> expect `400 USER_NOT_MANAGEABLE`.
- [auto] When ID is malformed -> expect `400 BAD_REQUEST`; missing or invisible target -> expect `404 NOT_FOUND`.
- [manual] When reset is repeatedly submitted -> general user rate limiting applies, with no idempotency key; an accepted reset invalidates prior tokens.

## Health

### `GET /health/live`

Caller: public; confirms the process is responding without checking database readiness.

- [auto] When called without cookie or Origin -> expect `200`.
- [auto] When called at `/api/v1/health/live` -> expect `404`; this route is unversioned and outside the API prefix.

### `GET /health/ready`

Caller: public; checks PostgreSQL readiness.

- [auto] When database check succeeds -> expect `200`.
- [auto] When the readiness query fails -> expect `503` with no database connection details in the response.
- [auto] When called under `/api/v1` -> expect `404`.

## Shared validation and safety checks

- [auto] When nested DTO contains wrong type or unknown field -> expect `400 VALIDATION_ERROR` with nested field paths.
- [auto] When request ID is a UUID -> expect it echoed in `X-Request-Id` and the error envelope.
- [auto] When request ID is invalid -> expect a generated UUID.
- [manual] For every API error -> verify `statusCode`, `code`, `message`, and `requestId`; verify no stack trace, SQL, internal column, or constraint name is exposed.
- [manual] For every successful user response/list -> verify password hashes and unselected internal fields are absent.
- [auto] For user success and error responses exercised by e2e tests -> verify no `passwordHash` is returned.
- [manual] For every state-changing operation -> test an allowed, missing, `null`, malformed, and unlisted Origin where applicable.

## Database rules that bypassing the API must not bypass

- [auto: DB] When a SteamX ID is lowercase, padded, malformed, or outside the database length/format -> expect the `users_steamx_id_fmt` check to reject it.
- [auto: DB] When school code is malformed/lowercase, school name/city is blank, or contact email is uppercase/padded -> expect the matching school check to reject it.
- [auto: DB] When platform staff has a school or school staff has none -> expect `users_school_scope` to reject the row.
- [auto: DB] When student has email, email is uppercase/padded, or name is blank -> expect the matching user check to reject the row.
- [auto: DB] When student/teacher profile user type does not match its table -> expect the profile type check to reject it.
- [auto: DB] When student or role `teacher` user is committed without its required profile -> expect the deferred trigger to reject the transaction and roll it back.
- [auto: DB] When class/section names are blank or have surrounding whitespace -> expect `class_sections_names_ok` to reject them.
- [auto: DB] When class and section differ only by case in one school -> expect the expression unique index to reject the duplicate; the same names in another school are allowed.
- [auto: DB] When role key, school code, class-section school ID, or user identity/scope is changed -> expect its immutability trigger to reject it.
- [auto: DB] When SteamX ID changes outside the controlled transaction-local setting -> expect the trigger to reject it.
- [auto] When teacher or student profile insertion fails midway -> verify the user insert rolls back with the profile.
- [manual] When a rename operation fails midway -> verify the user ID remains unchanged.

## Assignments

### `POST /assignment-templates`

Caller: platform admin with `assignment.template.manage`; creates a DRAFT template and defaults an
omitted blueprint to empty items, a null rubric, and resubmission disabled.

- [auto] When a course and optional module or lesson anchor belong together -> expect `201` and trimmed template text.
- [auto] When a module or lesson belongs to another course -> expect `404 NOT_FOUND`.
- [auto] When the course is ARCHIVED or both anchor IDs are supplied -> expect `409` for the archived course or `400 VALIDATION_ERROR` for two anchors.
- [auto] When the blueprint is structurally valid but incomplete for publishing -> expect `201`; drafts do not require complete validation.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; without a cookie -> expect `401 UNAUTHORIZED`.

### `GET /assignment-templates` and `GET /assignment-templates/:id`

Caller: `admin` or `teacher` with `assignment.template.read`. Admins see every template; teachers see
ACTIVE templates of courses of ACTIVE deliveries where they have an active assignment.

- [auto] When listing templates with course, module, lesson, or status filters and page settings -> expect matching summaries ordered by most recently updated.
- [auto] When a summary is returned -> expect item count, unique item types, rubric and resubmission metadata, and no blueprint or answer keys.
- [auto] When an admin reads a template by ID -> expect the full blueprint including `isCorrect`; a missing valid UUID returns `404 NOT_FOUND`.
- [auto] When a teacher reads a visible template -> expect the full blueprint including `isCorrect` (deliberate).
- [auto] When a teacher requests a DRAFT, ARCHIVED or other-course template, or is removed, on an INACTIVE delivery, or in another school -> absent from the list and `404 NOT_FOUND` on detail.
- [auto] Filters (`courseId`, `status`) only narrow the teacher rule; `status=DRAFT` returns nothing to a teacher.
- [auto] When a student calls either route -> expect `403 FORBIDDEN`; without a cookie -> expect `401 UNAUTHORIZED`.

### `PATCH /assignment-templates/:id` and `PATCH /assignment-templates/:id/status`

Caller: platform admin with `assignment.template.manage`.

- [auto] When saving a DRAFT blueprint that passes shape validation but is not publishable -> expect success.
- [auto] When a DRAFT template is activated with no items, an incomplete single-choice item, mixed item types, or a rubric on single-choice items -> expect `409 ASSIGNMENT_BLUEPRINT_INVALID` with every problem path and rule.
- [auto] When an ACTIVE template's blueprint is replaced -> expect the complete validation rules to run again; title-only edits remain allowed.
- [auto] When moving DRAFT to ARCHIVED or ACTIVE to ARCHIVED and back to ACTIVE -> expect success; any transition to DRAFT returns `409 ASSIGNMENT_TEMPLATE_INVALID_STATUS_TRANSITION`.
- [auto] When an ARCHIVED template is edited -> expect `409 ASSIGNMENT_TEMPLATE_ARCHIVED`.
- [auto] When teacher or student calls either route -> expect `403 FORBIDDEN`; without a cookie -> expect `401 UNAUTHORIZED`.

### `DELETE /assignment-templates/:id`

Caller: platform admin with `assignment.template.manage`.

- [auto] When no assignment copy refers to the template -> expect `204`.
- [auto] When a copy references the template -> expect `409 RESOURCE_IN_USE`.
- [auto] When teacher or student calls -> expect `403 FORBIDDEN`; without a cookie -> expect `401 UNAUTHORIZED`.

### `GET /assignments/defaults`

Caller: any authenticated user; no permission is required.

- [auto] When an authenticated teacher or student calls -> expect rubric categories, grade-level code/letter pairs, and the server's assignment limits.
- [auto] When reading the limits -> expect plain-text feedback maximum length of 5,000 characters.
- [auto] When no cookie is sent -> expect `401 UNAUTHORIZED`.

### `/deliveries/:id/assignments`

Caller: teacher with `assignment.manage` and an active teacher assignment to the delivery.

- [auto] When creating from scratch with an incomplete blueprint -> expect `201` and a DRAFT; omitted blueprint defaults to no items, no rubric, and resubmission disabled.
- [auto] When the module or lesson anchor belongs to the delivery course -> expect success; another-course anchors return `404`, and supplying both anchors returns `400`.
- [auto] When copying an ACTIVE same-course template -> expect a DRAFT with copied item/option order, anchor, rubric, and resubmission setting; title, description, due date, resubmission, and rubric text overrides are applied.
- [auto] When a template is inactive, belongs to another course, or a rubric is added to a template with no rubric -> expect rejection; a second copy in the same delivery returns `409 TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY`.
- [auto] When listing by status and page -> expect newest `updatedAt` first, summary counts, and no item or option data; counts match inserted submissions and graded submissions.
- [auto] When reading a teacher-authored assignment -> expect `isCorrect`; for a template copy, walk the full JSON response and verify `isCorrect` is absent.
- [auto] When content is edited in DRAFT or UNPUBLISHED with no submissions -> expect success; replacement changes item and option IDs. Content edits in PUBLISHED or after any submission return `409 ASSIGNMENT_CONTENT_LOCKED`.
- [auto] When editing title, description, due date, or resubmission setting in any status or with submissions -> expect success. Template-copy items remain locked; rubric text can change only while unlocked and its presence and four entries remain fixed.
- [auto] When publishing without an ACTIVE delivery, current subscription, due date, complete blueprint, or student-facing anchored lesson -> expect the respective `DELIVERY_NOT_ACTIVE`, `SUBSCRIPTION_EXPIRED`, `ASSIGNMENT_DUE_DATE_REQUIRED`, `ASSIGNMENT_BLUEPRINT_INVALID`, or `ASSIGNMENT_LESSON_NOT_STUDENT_FACING`.
- [auto] When publishing successfully, publishing again, unpublishing, unpublishing again, and republishing -> expect 200; repeated operations retain the first `publishedAt`. Unpublishing a DRAFT returns `409`.
- [auto] When deleting an assignment without submissions -> expect `204`; with a submission -> expect `409`.
- [auto] When an unassigned or removed teacher, a teacher from another school, or an assignment ID from another delivery is used -> expect `404`. Any active teacher assigned to the delivery can edit.
- [auto] When platform staff or a student calls -> expect `403`; without a cookie -> expect `401`. Reads continue after subscription expiry; writes return `403 SUBSCRIPTION_EXPIRED`.

### `/deliveries/:id/assignments/:assignmentId/submissions`

Caller: teacher with `submission.grade` and an active teacher assignment to the delivery.

- [auto] When listing submissions -> expect one row per ACTIVE enrollment, ordered by student name and ID; each row includes only student name and SteamX ID, and a submission if one exists. Removed enrollments and students from other deliveries never appear.
- [auto] When filtering by `NOT_SUBMITTED`, `SUBMITTED`, or `GRADED` and paginating -> expect only matching rows and a total matching the filter.
- [auto] When reading one submission -> expect answer text and selected option IDs, assignment rubric and ordered items/options without correctness, file metadata only, and the current grade with grader details; auto-grades have `gradedBy: null`. Walk the whole response and assert it has no `isCorrect`, `is_correct`, `blueprint`, `sourceTemplateId`, `storageKey`, `passwordHash`, or `email` key.
- [auto] When grading an assignment with a rubric -> expect exactly one valid level per rubric category, calculated grade percent/level/letter, trimmed plain-text feedback, and the teacher as grader. When grading a non-rubric, non-MCQ assignment -> expect one valid overall level and null rubric levels.
- [auto] When a rubric grade includes `level`, an overall grade includes `rubricLevels`, rubric length is wrong, a level code is invalid, or the required grade field is missing -> expect `422 SUBMISSION_GRADE_INVALID` with every `{ field, rule }` problem.
- [auto] When grading an all-multiple-choice assignment -> expect `409 ASSIGNMENT_AUTO_GRADED`.
- [auto] When `submittedAt` is not a valid exact ISO timestamp with milliseconds -> expect `422 SUBMISSION_GRADE_INVALID`. When it differs from the latest submission by one second -> expect `409 SUBMISSION_CHANGED` and no grade changes; echoing the current detail timestamp succeeds.
- [auto] When a second delivery teacher regrades -> expect the grade and `gradedBy` to be overwritten, and the student assignment detail to show the new grade.
- [auto] When grade and allowed student resubmit run concurrently -> expect no final state combining the new answers with the grade based on the old answers.
- [auto] When an unassigned or removed teacher, a teacher from another school, or an assignment/submission from another delivery is used -> expect `404`; student or platform staff -> `403`; no cookie -> `401`.
- [auto] When the subscription is expired -> expect both GET routes to keep working and grading to return `403 SUBSCRIPTION_EXPIRED`. An INACTIVE delivery blocks grading but not reads.
