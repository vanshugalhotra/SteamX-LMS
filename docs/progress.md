# Progress

Read-only teacher and admin view of how each enrolled student is doing in a delivery. Code is in
`apps/backend/src/progress/`. Scope rules are in [Access & scope](./access.md); the visibility rules
it reuses are in [Entitlements](./entitlements.md).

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
  views use: PUBLISHED, and either unanchored, anchored to a servable released lesson, or anchored to a
  module that holds one.
  Each one is not submitted, submitted or graded. The detail route adds `submissionId` to submitted
  work, so staff can open that student's answers directly.
- **Average grade**: graded work only, each assignment weighted equally, rounded to two decimals.
  The level comes from the shared grade scale.

- **Temporary password** (list only): `mustChangePassword` is true until the student sets their own
  password, also after a reset. The password itself is never returned.

## Queries

The list takes `q` (student name or SteamX ID), `status`, `classSectionId` and `sort`: `name`
(default), `class` or `completion` (released lessons completed, least first by default).

The list runs three raw queries however large the page: the page with its filtered total in one
query, then one grouped query each for lesson counts and assignment counts, limited to the page's
students. The page query counts completed lessons for the whole filtered roster, so `completion`
sorts before paging; it uses the same released-lesson rule as the lesson counts. `test/e2e/teacher-progress.e2e-spec.ts` checks the query count, scope and the visibility
rules.
