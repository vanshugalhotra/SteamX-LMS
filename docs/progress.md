# Progress

Read-only teacher and admin view of how each enrolled student is doing in a delivery. Code is in
`apps/backend/src/progress/`. Scope rules are in [Access & scope](./access.md); the visibility rules
it reuses are in [Entitlements](./entitlements.md).

## Routes

| Route (`/deliveries/:id/progress/...`) | Notes                                                                                              |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `GET students`                         | Paginated (`limit` max 100). `status` filters enrollments, default ACTIVE. Sorted by name, then id |
| `GET students/:studentId`              | One student's released lessons and assignment states                                               |

Both routes send `Cache-Control: private, no-store`.

## Access

- Requires `delivery.read`. Students get 403 before any lookup.
- The delivery is loaded with `DeliveryAccessService.load`: admins see any delivery, teachers only
  deliveries with an active delivery assignment. Missing, foreign or unassigned deliveries are 404.
- The detail route needs an enrollment row (any status) for the student in this delivery and
  school, otherwise 404.
- No current-subscription check: these are staff-only reads and stay available after expiry.

## What is counted

- **Lessons**: released lessons that pass `releasedStudentLessonFilter` (audience STUDENT; lesson,
  module and course ACTIVE or ARCHIVED). Completions of unreleased lessons stay in the database but
  are not counted. The totals match the student's own `GET /learning/deliveries/:id/progress`.
- **Assignments**: those that pass `studentAssignmentVisibilityWhere`, the same rule the student
  views use: PUBLISHED, and either not lesson-anchored or anchored to a servable released lesson.
  Each one is not submitted, submitted or graded.
- **Average grade**: graded work only, each assignment weighted equally, rounded to two decimals.
  The level comes from the shared grade scale.

## Detail fields

- Lessons: module title, lesson title, `completed`, `completedAt`, in module and lesson position
  order.
- Assignments: title, due date, state, `submittedAt`, `gradePercent` and level.
  `isOverdue` is true only when nothing was submitted and the due date has passed. `isLate` compares
  a submission with its due-date snapshot; for unsubmitted work it is true once the due date has
  passed, the same as `isOverdue`.
- Never returned: answers, answer keys, feedback, rubric levels, files or storage keys.

## Queries

The list runs three raw queries however large the page: the page with its filtered total in one
query, then one grouped query each for lesson counts and assignment counts, limited to the page's
students. `test/e2e/teacher-progress.e2e-spec.ts` checks the query count, scope and the visibility
rules.
