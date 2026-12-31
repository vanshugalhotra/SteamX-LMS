# Dashboard

Read-only dashboards under `/dashboard/{admin,teacher,student}/...`, gated by `dashboard.admin`,
`dashboard.teacher` and `dashboard.student`. Code: `apps/backend/src/dashboard/`. Each role has a
folder with a raw-SQL repository. List shapes and caps are in Swagger.

## Rules shared with other modules (change them together)

- The SQL **restates the scope rules**: the active delivery assignment (admin and teacher
  repositories) and the active student enrollment (student repository). If `src/access/` changes,
  change these too ([Access & scope](./access.md#where-each-rule-lives)).
- Student progress uses `releasedStudentLessonFilter` / `servableContentSql`. Assignment visibility uses
  `studentVisibleAssignmentSql`. Student numbers therefore match the learning and progress views.
  Never hand-write status predicates; use `entitlement/status-rules.ts`.
- `releasedLessons` and `totalLessons` on teacher deliveries match the release outline: ACTIVE student
  lessons in ACTIVE modules (`releasableLessonSql`, the twin of `getLessonReleaseIneligibilityReason`).
- "Valid subscription" means the entitlement gate evaluated with the database `business_today()`.
  Reporting windows (expiring in 30 days, expired in the last 60 days, setup grace of 7 days) are
  extra conditions on top of that gate. They do not decide validity.

## Behaviour that surprises people

- **Inactive schools are left out** of every school-scoped list and count. Asset and storage-cleanup
  alerts are platform-wide.
- **Expiring alerts skip gapless renewals.** A term is not "expiring" when the next term starts the
  day after it ends (`renewedWithoutGapSql`). A renewal after a gap still alerts.
- **Incomplete setup has one item per delivery** with one `reason`. `NO_TEACHER` with
  `hasActiveStudents: false` means both are missing.
- **A problem asset may still be served.** `hasLiveFile` is true when an earlier READY file stays live
  while the latest upload failed or is stuck.
- **To-grade ignores assignment visibility.** Submitted work stays in the teacher's to-grade list
  even after the assignment is unpublished or its lesson is un-released, because it still needs a
  grade. Auto-graded multiple-choice work is never listed.
- **Unreleased-anchor assignments are not "due".** A published assignment anchored to an unreleased
  lesson, or to a module with no released student lesson, does not appear in the teacher's due-soon and overdue lists or the student's list, because
  students cannot see it yet.
- **Student progress never shows 100% for unfinished work.** Completions are limited to the current
  released set, so un-releasing cannot push progress over 100%, and rounding never makes an
  incomplete course read 100%. Expired access shows zero progress and no next lesson.
- **Hidden auto-graded scores** (before the due date) are left out of recent
  grades, the same as in learning ([Assignments](./assignments.md#answer-privacy)).
- **Teacher work lists need course access today.** To-grade, assignments and students-attention leave
  out deliveries without a current subscription, because grading and publishing are refused there. The
  deliveries list keeps them, with `subscriptionActive: false` and their `ungradedSubmissions`. Student
  lists drop them too.
- **Teacher counts follow the enrollment, not the account.** A student with an inactive account still
  counts, as on the grading, assignment and progress pages. Only students-attention skips them: they
  can't sign in to catch up.
- **To-grade has two shapes.** `assignments` has one item per assignment. `items` (one per submission)
  is deprecated: remove it once the frontend no longer reads it. `total` counts submissions. The teacher
  sidebar shows it next to Assignments. The student sidebar does the same with the `total` of open work.
- **Students-attention can carry both reasons.** `lastActivityAt` is also set on an overdue row when the
  student is inactive. It is the last lesson completion or the enrollment date, not a sign-in.
- **Student courses carry open work.** `assignmentsToDo` and `nextDueAt` use the same rule as the
  student's assignment list (visible, not submitted) but are not capped at 10. `nextDueAt` can be in
  the past, because late work is accepted. Ended access gives 0 and `null`.
- **Student courses are ordered by last use:** the latest completion of a lesson that is still released,
  newest first. Courses without one come last, by title. The dashboard's "Continue" relies on this
  order. Opening a lesson is not stored, so it does not count.
- **All cutoffs use one request timestamp** computed in the service. An assignment due exactly at
  request time counts as overdue.
- **Nudges:** `NOTHING_RELEASED` fires when students are enrolled but can open no lesson. A released
  lesson that was archived later still counts, because students can still open it.
  `RUNNING_OUT` fires when 80% or more of student/lesson pairs are complete and a lesson
  that can be released is still unreleased.
