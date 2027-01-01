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
- **Assignments**: `countedAssignmentSql`. An assignment counts for a student who can see it
  (PUBLISHED, and either unanchored, anchored to a servable released lesson, or anchored to a module
  that holds one), or who has a grade for it. Unreleasing or unpublishing therefore never takes an
  earned grade out of a staff average. Student views still hide that work, so a student's own average
  can differ until they keep their submissions too.
  Each one is not submitted, submitted or graded. The detail route adds `submissionId` to submitted
  work, so staff can open that student's answers directly.
- **Average grade**: graded work only, each assignment weighted equally, rounded to two decimals.
  The level comes from the shared grade scale. Missing work does not lower it.
- **Detail only**: each assignment has its `feedback`, and `gradeOpenToStudent`, which is false for a
  multiple-choice score before the due date. `openGradeAverage` leaves those scores out.
- **Temporary password** (list only): `mustChangePassword` is true until the student sets their own
  password, also after a reset. The password itself is never returned.

## Grade table

`GET /deliveries/:id/grades` (code in `delivery-grades/`) lists active students by name with one cell
per counted assignment, the average and the graded and missing counts. Missing means not submitted and
past the due date. `classSectionId` limits the students and every average. The class average is the
average of the student averages. Students are paginated, but each request reads the whole delivery,
because the averages cover all pages. It includes multiple-choice scores before the due date.

## Printed reports

Teachers print, or save as PDF from the browser's print window (`PrintButton`); nothing is generated
on the server. All three use the layout of every printed report (`ReportPage`): school and logo, key
numbers, then the table. The admin [School report](./school-report.md) uses it too.

- **Report card** of one student, on the student's page. It can be handed out, so it uses
  `gradeOpenToStudent` and `openGradeAverage`.
- **Course grades**, on the Grades tab: the grade table, in landscape, eight assignments per table.
- **Assignment grades**, on the submissions page.

## Queries

The list takes `q` (student name or SteamX ID), `status`, `classSectionId` and `sort`: `name`
(default), `class` or `completion` (released lessons completed, least first by default).

The list runs three raw queries however large the page: the page with its filtered total in one
query, then one grouped query each for lesson counts and assignment counts, limited to the page's
students. The page query counts completed lessons for the whole filtered roster, so `completion`
sorts before paging; it uses the same released-lesson rule as the lesson counts. `test/e2e/teacher-progress.e2e-spec.ts` checks the query count, scope and the visibility
rules.
