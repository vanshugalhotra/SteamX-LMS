# Dashboard

Read-only dashboards for admins, teachers and students: `GET /api/v1/dashboard/{admin,teacher,student}/...`.
Code: `apps/backend/src/dashboard/` with one `admin/`, `teacher/` and `student/` folder (repository, service,
mapper) behind a single controller.

## Admin summary

`GET /api/v1/dashboard/admin/summary` returns four platform-wide KPI counts and requires the
`dashboard.admin` permission, granted to the platform admin role.

```json
{
  "schoolsWithValidSubscription": 4,
  "validSubscriptions": 7,
  "activeTeachers": 12,
  "activeStudents": 48
}
```

- A valid subscription has an inclusive start/end date range covering the database
  `business_today()` date and belongs to an active school.
- A school is counted once even when it has multiple valid subscriptions.
- Active teacher and student counts require an active user, the matching role and user type, and an
  active school. Platform staff are excluded.

## Admin needs attention

`GET /api/v1/dashboard/admin/attention` requires the `dashboard.admin` permission. It returns
up to 20 items per list, with `total` reflecting the full result count:

- `expiringSubscriptions`: valid subscriptions ending within the next 30 days, inclusive. A term whose next
  term starts the day after it ends (a renewal without a gap) is left out; a renewal after a gap still alerts.
- `recentlyExpired`: the latest subscription for each school-course pair that expired within the
  last 60 days.
- `setupIncomplete`: valid subscriptions started more than 7 days ago that have no active delivery,
  an active delivery without an active teacher, or an active delivery without active students.
- `deliveryCapReached`: valid subscriptions with their active delivery limit reached.
- `problemAssets`: non-archived assets whose latest file failed or has been processing past the fixed
  processing timeout.
- `storageCleanup`: pending cleanup queue count and the oldest pending queue timestamp.

School-scoped lists exclude inactive schools. Asset and storage cleanup lists are platform-wide.
Subscription dates use `business_today()` in the database; asset processing timeout uses typed
application configuration.

## Teacher deliveries

`GET /api/v1/dashboard/teacher/deliveries` requires `dashboard.teacher` and returns a plain,
course-title/label-sorted array for the authenticated teacher's active deliveries in active schools.
The response includes active enrollment, lesson progress, submitted work awaiting grading, student
lesson release counts, a release nudge, and a subscription end date when it falls within the next
30 calendar days, inclusive, and no next term starts the day after it. An active enrollment requires both an active enrollment record and an
active student account.

Progress, release counts, and nudge calculations use the shared released-student lesson rule:
released lessons with STUDENT audience and ACTIVE or ARCHIVED status, whose module and course are
also ACTIVE or ARCHIVED. The rule is defined by `releasedStudentLessonFilter()` in
`apps/backend/src/entitlement/learning-visibility.ts` and is shared by student and teacher dashboard
queries. Each enrolled student's completed/total ratio is averaged, treating a student with no
released lessons as 0%, then rounded once to the nearest whole percent. A `RUNNING_OUT` nudge
requires at least 80% of enrolled-student/released-lesson pairs to be complete and at least one
eligible student lesson still unreleased; a `NOTHING_RELEASED` nudge requires enrolled students
and no released lessons.

## Student courses

`GET /api/v1/dashboard/student/courses` requires `dashboard.student` and returns a plain,
course-title/delivery-label/delivery-ID-sorted array for the authenticated student's active
enrollments in active deliveries at active schools, for courses whose status is ACTIVE or ARCHIVED.
DRAFT courses are also filtered out in the query; database constraints prevent them from having
subscriptions or active deliveries. The schema has no INACTIVE course status. The endpoint uses the
shared released-student lesson rule described above. Completions are restricted to that released
set, so progress cannot exceed 100% when a release is removed. An incomplete course never displays
100% due to rounding. Subscription access is evaluated with the database `business_today()` date in
the course query; ended access returns zero progress and no next lesson. The next lesson is the
earliest incomplete released lesson by module position and then lesson position.

## Student assignments

`GET /api/v1/dashboard/student/assignments` requires `dashboard.student` and returns `{ total,
items }` for published assignments without any submission row from the authenticated student.
Assignments are limited to that student's active enrollments in active deliveries at active
schools, and deliveries whose course access is not valid today are excluded. Results have no
lookback window and are capped at 10; `total` is the full count. Items are ordered by `OVERDUE`,
`DUE_SOON`, then `PENDING`, with due timestamp ascending within each group. `DUE_SOON` covers the
next seven days, inclusive; an assignment due at the request time is `OVERDUE`.
Visibility matches the learning assignment list (`studentVisibleAssignmentSql()` in
`apps/backend/src/entitlement/learning-visibility.ts`): an assignment anchored to a lesson is listed only
while that lesson is released in the delivery and student-visible. Unanchored and module-anchored
assignments are always listed. A module anchor ID is returned only when the module has a released,
student-visible lesson; otherwise it is `null`.

## Student recent grades

`GET /api/v1/dashboard/student/recent-grades` requires `dashboard.student` and returns the
authenticated student's latest 5 `GRADED` submissions in active enrolled deliveries with valid
course access today, for assignments the student can still open under the same visibility rule
(published, and a lesson anchor still released). An auto-graded (multiple-choice) score is left out while its assignment allows
resubmission and the due date has not passed. Results are ordered by grading time descending, then submission ID ascending.
Each item includes the percentage and its level derived by the shared grading scale, a trimmed
feedback preview capped at 120 characters, and whether it was auto-graded. Rubric levels and
answer-level data are not included.

## Teacher assignment overview

`GET /api/v1/dashboard/teacher/to-grade` requires `dashboard.teacher` and returns submitted work
from active enrollments of active students in the authenticated teacher's active deliveries. The
submission's assignment status and lesson release are not used as filters: a submission shows the
student could open the work, and it still needs grading if the assignment is hidden later. Multiple-choice submissions are excluded
because they are automatically graded. Results are ordered oldest-first and capped at 10; `total`
is the full count. Lateness uses the submission's saved due-date snapshot.

`GET /api/v1/dashboard/teacher/assignments` requires `dashboard.teacher` and returns three
independently counted lists in those same deliveries:

- `dueSoon`: student-visible assignments due after the request time and within the next 7 days.
- `overdue`: student-visible assignments due within the previous 14 days that still have unsubmitted
  active-enrollment students.

Student-visible uses the same rule as the student assignment list, so the teacher's deadlines match
what students see and the students-needing-attention list. An assignment published on a lesson that
is not yet released is not due for anyone, so it does not appear here. The teacher still sees it on
the delivery's assignment page.

- `drafts`: assignments whose status is `DRAFT`; `UNPUBLISHED` assignments are omitted.

Enrollment and submission counts exclude inactive students and ended enrollments. Due-soon and
overdue lists are capped at 10 each; drafts are capped at 5. All cutoffs use one service-computed
request timestamp. These teacher read lists do not require a current subscription.

## Teacher students needing attention

`GET /api/v1/dashboard/teacher/students-attention` requires `dashboard.teacher` and returns at most
10 rows for active enrollments of active students in the authenticated teacher's active deliveries
and active school. Each student/delivery pair appears once. A row is `OVERDUE_NOT_SUBMITTED` when
one or more student-visible assignments (the same rule as student assignments) have a due timestamp earlier than the request time, later than
the enrollment timestamp, and no submission exists; any submission status counts as submitted.
Otherwise, an `INACTIVE` row requires an incomplete released student-visible lesson under the
shared lesson rule above and a last activity (enrollment or lesson completion) strictly older than
14 days. The full row count is returned as `total`; overdue rows are ordered by overdue count
descending, followed by inactive rows ordered by oldest activity.
