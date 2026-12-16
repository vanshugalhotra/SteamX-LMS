# Entitlements

`apps/backend/src/entitlement/` answers one kind of question: **is this record usable right now,
regardless of who asks?** A service asks a named question and never works out the answer itself.

Adding an endpoint? Start with the [checklist](./architecture/request-checks.md#adding-a-new-endpoint);
how permission, scope and entitlement fit together is on the same page.

## Boundary

Entitlement has no actor. A rule that needs the actor is scope and belongs in `src/access/`.
`src/entitlement/` imports only Prisma, config and `common/`; it never imports a feature module,
`src/access/` or auth (`entitlement-boundary.spec.ts`). Features depend on both; the two never
depend on each other.

## Error convention: reads hide, writes explain

| Situation                                        | Response                               |
| ------------------------------------------------ | -------------------------------------- |
| Subscription not current                         | 403 `SUBSCRIPTION_EXPIRED`, everywhere |
| Write blocked by record state                    | 409 with a specific code               |
| Student-facing read of something not usable      | 404                                    |
| Inactive user or school, at login or any request | 401 generic                            |

## Rule catalog

| Rule                                        | TS                                                                                                                     | Callers map to                                                                              | DB pair                                                                                                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course accessible today                     | `courseAccessSql`, `CourseEntitlementService.assertCourseAccessible` / `isCourseAccessible` / `getCourseAccessibility` | 403 `SUBSCRIPTION_EXPIRED`                                                                  | `has_course_access` and the triggers on enrollments, releases, completions and submissions                                                                             |
| Current subscription row and its cap        | `subscriptionStatusSql(ACTIVE)`, `subscriptionStatusWhere`, `deriveSubscriptionStatus`, `getCurrentDeliveryLimit`      | (used by other rules)                                                                       | `guard_delivery_subscription`. This trigger writes the date window inline instead of calling `has_course_access`. Listed, not changed (that would be a schema change). |
| Account usable                              | `accountBlocker` (`account-rules.ts`)                                                                                  | 401 generic; `AUTH_FAILURE_REASON` is logged only                                           | **none**: login and AuthGuard are TS-only                                                                                                                              |
| School usable                               | `schoolBlocker`                                                                                                        | 409 `SCHOOL_INACTIVE` (`resolveActiveSchool`, subscription grant/renew)                     | **none**                                                                                                                                                               |
| Teacher or student assignable               | `assigneeBlocker`                                                                                                      | 409 `TEACHER_NOT_ACTIVE` / `STUDENT_NOT_ACTIVE`                                             | enrollments trigger (`ACTIVE student`); **none** for teachers                                                                                                          |
| Course usable for grants and deliveries     | `courseBlocker`                                                                                                        | 409 `COURSE_NOT_ACTIVE`                                                                     | subscriptions and deliveries triggers (`ACTIVE course`)                                                                                                                |
| Delivery usable (writes and learning reads) | `DeliveryEntitlementService.getDeliveryBlocker`, `assertDeliveryWritable`; `deliveryStatusBlocker` for the status part | writes: 409 `DELIVERY_NOT_ACTIVE` / 403; learning: 404 / 403                                | enrollments and releases triggers (`ACTIVE delivery`, course access)                                                                                                   |
| Delivery activatable (create, reactivate)   | `DeliveryEntitlementService.getActivationBlocker`: school, course status, course access, cap, in that order            | 409 `SCHOOL_INACTIVE` / `COURSE_NOT_ACTIVE` / `DELIVERY_LIMIT_REACHED` (with used/max), 403 | `guard_delivery_subscription` (course, subscription, cap under a row lock); **none** for the school                                                                    |
| Retention, which is _not_ the access rule   | none                                                                                                                   |                                                                                             | `purge_school`: `end_date >= business_today()`                                                                                                                         |

The date window (`start_date <= date <= end_date`, both inclusive) is written once in
`subscription-term.ts`, in three syntaxes (TS, Prisma `where`, raw SQL), plus `has_course_access` in
the database. `businessToday()` is the one TS reader of the business date.

- **Pair or row?** `courseAccessSql(alias)` asks about a school–course pair. `subscriptionStatusSql(alias, status)`
  asks about one subscriptions row; use it when the query needs that row's id, `end_date` or
  `max_deliveries`. Filtering rows by the pair check would also return the pair's expired rows.
- **Reporting windows** (expiring in N days, recently expired, setup grace) stay in the dashboard as
  extra conditions on top of the gate, each commented as reporting, not validity.
- **Reasons, not exceptions.** Account and delivery rules return a reason; each caller maps it to its
  documented response. `assertDeliveryWritable` is the one shared mapping, because every delivery write
  maps the same way. The pure rules in `account-rules.ts` have no DB access, so they also run inside the
  locked transactions in subscriptions and enrollments.
- **Guards.** `entitlement-guard.spec.ts` scans `src/` and `scripts/` (not `test/`, whose DB tests
  call `has_course_access` directly) and fails on a direct `has_course_access(` call, a SQL
  `start_date`/`end_date` comparison against a plain date, or a Prisma `startDate`/`endDate` range filter.
  `entitlement-status-guard.spec.ts` scans the migrated callers for inline negative school, user or
  delivery status checks; it does not see Prisma `where` filters or raw SQL.
  `sql-status-literal-guard.spec.ts` scans `src/` and `scripts/` for a quoted status value used as a raw
  SQL predicate (see "Shared status rules").

## Shared status rules

`status-rules.ts` holds the status groups more than one feature relies on. In raw SQL, every status value
is a bind taken from the generated enum and cast explicitly (`${EnrollmentStatus.ACTIVE}::enrollment_status`),
so renaming an enum value breaks compilation instead of leaving a stale string in SQL.

| Export                       | Meaning                                                                                                      | Used by                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `SERVABLE_CONTENT_STATUSES`  | Content the learning views may serve: ACTIVE or ARCHIVED (students also need audience STUDENT and a release) | `learning-access.repository` (lesson and asset `in` filters)                                       |
| `servableContentSql(alias)`  | The same rule for a lessons, modules or courses row in raw SQL                                               | `learning-visibility.ts` (so learning, progress and student dashboards), dashboard student courses |
| `activeEnrollmentSql(alias)` | The enrollment is ACTIVE                                                                                     | dashboard (teacher and student CTEs, setup incomplete), grading submission list                    |
| `activeDeliverySql(alias)`   | The delivery is ACTIVE; SQL side of `deliveryStatusBlocker`                                                  | dashboard, subscription list `activeDeliveries`                                                    |
| `activeSchoolSql(alias)`     | The school is ACTIVE; SQL side of `schoolBlocker`                                                            | dashboard (teacher, student and admin attention lists)                                             |
| `activeUserSql(alias)`       | The user is ACTIVE; SQL side of the user part of `accountBlocker` / `assigneeBlocker`                        | dashboard (students, teachers), last-admin lock in `users.repository`                              |

- **Shared rule or one-off?** Add an export only for a group with business meaning or more than one
  user. A single-feature status (submission SUBMITTED/GRADED, assignment DRAFT/PUBLISHED, asset file
  FAILED/PROCESSING) stays at its call site as `${Enum.X}::type`.
- **Prisma filters** such as `status: DeliveryStatus.ACTIVE` stay as they are: Prisma types them as the
  enum, so a rename already fails to compile.
- **Not covered:** `user_type` and `lesson_audience` literals in raw SQL (not statuses), response labels
  built in SQL (`'OVERDUE'`, `'NO_TEACHER'`), and Swagger enum lists in DTOs.
- **Proof:** `status-rules.spec.ts` asserts each fragment's SQL and binds; `test/db/status-rules.db-spec.ts`
  seeds every enum value and checks each fragment selects the same rows as the literal it replaced.

## Released lesson accessibility

**Rule.** A lesson released to a delivery stays accessible to its students while the lesson is ACTIVE,
or ARCHIVED after it was released. Archiving never takes a released lesson away; only un-releasing does.

| Concept        | Question                              | Condition                                                                          | TS                                                                                      | DB                                                                             |
| -------------- | ------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Releasable** | May a new release row be created?     | lesson ACTIVE, module ACTIVE, audience STUDENT                                     | `getLessonReleaseIneligibilityReason` (`delivery-release-eligibility.ts`)               | `guard_delivery_lesson_release` (same, plus delivery ACTIVE and course access) |
| **Servable**   | Does an existing release still count? | release row exists; lesson, module and course ACTIVE or ARCHIVED; audience STUDENT | `releasedStudentLessonFilter` (`learning-visibility.ts`, built on `servableContentSql`) | `guard_lesson_completion` (lesson ACTIVE or ARCHIVED, STUDENT, released)       |

| Place                                                          | Concept    | Code                                                                                                  |
| -------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------- |
| Release outline (`releasable`, `releaseState`), release module | Releasable | `DeliveryReleasesService.findMany`, `releaseModule`                                                   |
| Release one lesson                                             | Releasable | `DeliveryReleasesService.assertLessonReleasable`                                                      |
| Student lesson content and completion                          | Servable   | `LearningAccessRepository.findLesson` (lesson status, audience, release)                              |
| Learning course list, student progress, student outline        | Servable   | `LearningAccessRepository.findStudentCourseLessonCounts`, `findStudentProgress`, `findStudentOutline` |
| Student-visible assignments anchored to a lesson               | Servable   | `studentAssignmentVisibilityWhere`                                                                    |
| Teacher progress list and student detail                       | Servable   | `ProgressRepository.findLessonCounts`, `findStudentLessons`                                           |
| Student dashboard (courses, assignments)                       | Servable   | `DashboardRepository.findStudentCourses`, `findStudentAssignments`                                    |
| Teacher dashboard (average progress, students needing help)    | Servable   | `DashboardRepository.findTeacherDeliveries`, `getTeacherStudentsAttention`                            |

- **Releasable is stricter than servable on purpose.** An ARCHIVED lesson cannot be newly released,
  but one released earlier keeps counting in progress totals and completions, so a course whose released
  lessons are all completed stays at 100% after one of them is archived.
- **The release outline shows only ACTIVE modules and lessons.** A released lesson that is later archived
  disappears from the teacher's release outline and its `releasedCount`, while students still see it.
- **Student lesson content checks the lesson only**, not its module and course; the lists and counts
  check all three. This relies on the curriculum triggers: content never returns to DRAFT, an ACTIVE
  lesson needs an ACTIVE module, and archiving a course or module archives its ACTIVE children.
- **The completion trigger checks the lesson only**, not module or course status; the TS path goes
  through `findLesson` first.
- **Un-releasing removes the lesson from every count** but keeps its completion rows; releasing it
  again restores them.
- **There is no module-level release view or flag.** The release outline computes `releaseState` from
  releasable lessons on each read.

## Deliberate differences

- **Inactive accounts get 401**, not 409: login and every request return the same generic 401, so a
  client cannot tell an inactive user or school from bad credentials.
- **Lesson completion needs an ACTIVE delivery in TS only.** It goes through learning access; the
  `lesson_completions` trigger checks enrollment, release and course access, not delivery status.
- **Unrelease is not gated**: a lesson can be unreleased after the subscription expires or the delivery
  goes INACTIVE.
- **Templates stay visible after expiry.** Teachers see templates of an ACTIVE delivery even after the
  subscription has expired (`access/template-visibility.ts` checks no subscription). Not touched:
  expired schools will later be hidden from users.
- **Teacher assignment checks only `deliveryStatusBlocker`**, not course access. Kept as is in ENT-2:
  using the full "delivery usable" rule would add a new 403 when assigning to a delivery whose
  subscription has lapsed.
- **Grading file download checks only course access**, not delivery status. Kept as is in ENT-2:
  using the full rule would add a new 409 when downloading from an INACTIVE delivery.
- **School status is not part of "delivery usable".** School users of an inactive school already get
  401; only admins could still write. Activation (create and reactivate) does check the school.

### To migrate

- Admin writes to an inactive school's deliveries (enrollments, releases, assignments, grading) are
  still allowed. Adding the school to "delivery usable" would return 409 `SCHOOL_INACTIVE` there.
- Trigger-message to error mapping, done in 3 places: `deliveries.service.ts` and
  `delivery-releases.service.ts` map to 403 `SUBSCRIPTION_EXPIRED`. `submission-errors.ts`
  (`isSubmissionGuardViolation`) groups an expired subscription with the other submission guard
  failures, and `student-submissions.service.ts` returns **404 `NOT_FOUND`** for all of them. Normally
  the pre-check in `LearningAccessService` returns 403 first, so the 404 only happens if the term
  lapses between the pre-check and the insert.
- Enrollments: the service has no mapping for the trigger's `delivery_enrollments require current
course access` error. It reaches the global filter's generic Prisma mapping (status not checked).
  The 403 pre-check in `assertDeliveryWritable` normally fires first.

## How to add an entitlement rule

1. Confirm it is entitlement (no actor) and appears in more than one place or carries business
   meaning. A one-off status check inside a single feature can stay there.
2. Add the named question to `src/entitlement/`: a pure function or SQL/Prisma fragment for the
   rule, and a service method only if it needs the database.
3. Pick the error from the convention above; don't invent a new code for an existing situation.
4. Pair it with its DB trigger or constraint, if one exists, and add a row to the catalog.
5. Move every caller to it and delete the restated logic; extend the guard if the rule has a
   recognizable restated shape.
6. Add unit tests for the fragment and a db test that the TS rule and the trigger agree.
