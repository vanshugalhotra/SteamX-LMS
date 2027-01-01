# Deliveries

A delivery is one school's run of one course in one academic year, shown as
`{course.title} - {label} - {academicYear}`. Teachers, enrollments, lesson releases and assignments
all hang off a delivery. Enrollments and releases have their own routes under `/deliveries/:id`; see
[Access & scope](./access.md) and [Entitlements](./entitlements.md). Fields and limits are in Swagger
at `/api/docs`.

## Rules

- `schoolId`, `courseId` and `academicYear` (`YYYY-YY`) never change after creation (DB trigger).
  The label is trimmed, 1-100 characters, and unique per school, course and year, ignoring case:
  409 `DELIVERY_ALREADY_EXISTS`.
- `subscriptionActive` in responses is informational: whether the school has course access today.
  Reads never depend on it.
- `activeTeachers` (id and name) lists teachers assigned now whose account is ACTIVE, the same rule as
  the dashboard's `NO_TEACHER` alert. `activeStudentCount` counts ACTIVE enrollments. Assigned teachers
  get both fields too, so they see their co-teachers' names.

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
  delivery INACTIVE instead. Deleting also removes its teacher stints, lesson
  releases and taught marks.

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
  `includeRemoved=true` adds history. `accountStatus` shows teachers who are still assigned but
  INACTIVE, so can't sign in.
- The teacher and delivery status checks run in the app only, with no DB trigger. A concurrent
  deactivation can leave an active stint on an INACTIVE delivery or teacher. This is accepted: writes
  on the delivery still return 409, and an inactive teacher cannot log in.
- Grades and submissions belong to the delivery, not the teacher, so a replacement teacher sees
  everything.

## Enrollments

Routes need `enrollment.manage` and the same delivery scope as above.

- **Enroll** (`POST /deliveries/:id/enrollments`, up to 500 IDs, duplicates processed once): the
  delivery must be usable (409 `DELIVERY_NOT_ACTIVE`, 403 `SUBSCRIPTION_EXPIRED`). Every student must
  be in the delivery's school (else 404 `STUDENT_NOT_FOUND`) and ACTIVE (409 `STUDENT_NOT_ACTIVE`).
  All or nothing, in one transaction. Returns `enrolled`, `reactivated` and `alreadyEnrolled` counts.
- **Re-enroll** flips the same row back to ACTIVE, so submissions and completions stay attached.
- **Remove** (`DELETE /deliveries/:id/enrollments/:studentId`): sets REMOVED and keeps the row. Not
  gated by delivery status or subscription. No enrollment is 404 `ENROLLMENT_NOT_FOUND`; COMPLETED is
  409 `ENROLLMENT_NOT_ACTIVE`.
- The enrollment trigger repeats the student, delivery and course-access checks; if state changes
  after the pre-checks, the same error codes are returned.

## Releases

Routes need `release.manage`. The outline (`GET /deliveries/:id/releases`) lists ACTIVE modules and
lessons only. A lesson is releasable when it and its module are ACTIVE and its audience is STUDENT
(else 409 `LESSON_NOT_RELEASABLE` with a `reason`). Release (`PUT .../lessons/:lessonId`) keeps the
first `releasedAt`. Module release (`POST .../modules/:moduleId`) counts only ACTIVE lessons:
`newlyReleased`, `alreadyReleased`, and `skippedNotReleasable` (teacher-only). Un-release
(`DELETE .../lessons/:lessonId`) is ungated and keeps completions. Release writes need a usable
delivery, as enroll does.

## Taught lessons

A teacher or admin (`release.manage`) marks a lesson as taught to the class with
`PUT /deliveries/:id/teachings/lessons/:lessonId` and undoes it with `DELETE`.

- There is one mark per lesson and delivery, shared by its teachers. A repeat keeps the first date and teacher.
- Any ACTIVE lesson in an ACTIVE module can be marked, even unreleased or teacher-only (else 409
  `LESSON_NOT_ACTIVE` or `MODULE_NOT_ACTIVE`). Marking needs a usable delivery; undo is ungated.
- It is only a record for staff. Students never see it, and it changes no release, progress or grade.
  Unreleasing a lesson keeps its mark.
- The release outline returns `taughtAt` per lesson and `taughtCount` per module. Archived lessons are not
  listed there, so they leave the count.
- These checks are in the API only, with no DB trigger: a mark gives nobody access, so a race is harmless.

## Lists

- `GET /deliveries`: `q` matches label, academic year, course title, school name or school code; filters `schoolId`
  (admins), `courseId`, `academicYear`, `status`, `teacherId` (current assignment); sort `created`
  (default), `course`, `label` or `year`. `teacherId` is combined with teacher visibility using `AND`,
  so a teacher asking for another teacher's deliveries gets only the ones they also teach.
- `GET /deliveries/:id/enrollments`: `q` matches student name or SteamX ID; filters `status`,
  `classSectionId`; sort `name` (default) or `enrolled`.
- `GET /deliveries/:id/enrollable-students`: `q` (any length) and `classSectionId`; fixed name order.
  `previousEnrollment` is `REMOVED` or `COMPLETED` when enrolling the student would reactivate an earlier
  enrollment in this delivery, else `null`.

Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).

## Admin screens

- **List**: tab counts follow the school and course filters, not the search. An active delivery without a
  current subscription shows as Blocked, with a link to its subscriptions. Add teachers and Add students
  show only when there are none and the API would accept them.
- **Create**: the academic year is a list of last, this and next year. The API accepts any `YYYY-YY`.
- **Teachers and Students tabs**: each points to the other while a usable delivery still has no active teacher
  or no student.
- **Students tab**: an ACTIVE enrollment is labelled Enrolled, so it is not read as the account status, which
  the enrollments API does not return. Each student has one status per delivery, so All is the sum of the other counts.
  Completed shows only when there are completed enrollments; nothing in the app sets that status yet.

## Teacher screens

- **My deliveries**: opens on Active. Tab counts don't follow the search. An active delivery without a current
  subscription shows as Blocked. Lesson and grading numbers come from the teacher dashboard API, which covers
  active deliveries only, so inactive cards have none.
- **Lessons tab**: a switch releases or unreleases one lesson; unreleasing asks first. Only the first module with
  lessons left to release gets the primary button. "Unrelease module" is in the module's menu.
  "Mark as taught" records that the class was taught the lesson, then shows the date; the lesson page has the same
  control below the content. Undo asks first, because the date is shared by the delivery's teachers and is lost.
- **Students tab**: Enrolled shows progress, and a row opens the student. The other tabs show enrollments, as for
  admins. Reset password shows only while the delivery is ACTIVE, the same rule as the API.
- **Assignments tab**: tab counts are assignments, not submissions, and don't follow the search. A row says when an
  open assignment is hidden because its lesson is not released. A blocked delivery offers no new assignment.
- **Create / Edit assignment / Use template**: the same layout as the admin assignment form, with a checklist of what is
  missing before publishing. A template used in this delivery links to its copy. "Change template" keeps what was
  typed until another template is chosen.
- **Assignment details**: submitted and graded numbers show once the assignment is open or has submissions. They
  count enrolled students only.
- **Assignments page** (all classes): lists current deliveries; a filter picks one delivery, and a switch adds past ones.
  Tab counts are assignments. They follow the chosen delivery, but not the search. "To grade" and "Due this week" leave out blocked deliveries.
