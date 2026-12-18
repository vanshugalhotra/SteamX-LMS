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
| School purgeable, which is _not_ access     | none                                                                                                                   |                                                                                             | `purge_school`: `end_date >= business_today()`                                                                                                                         |

The date window (`start_date <= date <= end_date`, both inclusive) is written once in
`subscription-term.ts`, in three syntaxes (TS, Prisma `where`, raw SQL), plus `has_course_access` in
the database. `businessToday()` is the one TS reader of the business date. Pass its `YYYY-MM-DD` string as is:
`subscriptionStatusWhere(status, today)` converts it for Prisma, and `businessDateSql(today)` turns it into
the `at` argument of the SQL helpers. Callers never build the date value themselves.

- **Pair or row?** `courseAccessSql(alias)` asks about a school–course pair. `subscriptionStatusSql(alias, status)`
  asks about one subscriptions row; use it when the query needs that row's id, `end_date` or
  `max_deliveries`. Filtering rows by the pair check would also return the pair's expired rows.
- **Reporting windows** (expiring in N days, recently expired, setup grace) stay in the dashboard as
  extra conditions on top of the gate, each commented as reporting, not validity.
- **Renewed without a gap.** `renewedWithoutGapSql(alias)` is true when the next term starts the day after
  the row's `end_date`. The dashboard's expiring alerts skip such terms.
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

A released lesson is accessible while it is ACTIVE, or ARCHIVED after it was released. Archiving never
takes it away; only un-releasing does.

- **Releasable** (new release allowed): lesson ACTIVE, module ACTIVE, audience STUDENT.
  `getLessonReleaseIneligibilityReason`; DB: `guard_delivery_lesson_release`.
- **Servable** (existing release still counts): released; lesson, module and course ACTIVE or ARCHIVED;
  audience STUDENT. `releasedStudentLessonFilter` (`entitlement/learning-visibility.ts`); DB:
  `guard_lesson_completion`.
- **Student-visible assignment**: PUBLISHED, and a lesson anchor is servable in the assignment's delivery.
  `studentVisibleAssignmentSql(alias)` for any query; `studentAssignmentVisibilityWhere` wraps it for one
  delivery. Used by learning, progress and the student and teacher dashboards.
- **Grade visible to its student**: a teacher grade always shows; an auto-graded score shows once
  resubmission is off or the due date has passed (`revealCorrectness`, so the score cannot reveal answers
  early). `showStudentGrade` (mappers) and `studentGradeVisibleSql` (queries) sit side by side in
  `entitlement/learning-visibility.ts`; `test/db/grade-visibility.db-spec.ts` proves they agree. No DB pair.

Differences:

- An ARCHIVED lesson cannot be newly released, but one released earlier stays accessible and keeps
  counting in progress.
- The teacher's release outline shows only ACTIVE lessons, so an archived released lesson is not listed there.
- Lesson content and the completion trigger check the lesson's status only, not its module or course.
  The curriculum triggers keep a released lesson's parents non-DRAFT.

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
- Trigger-message to error mapping, done in 5 places: `deliveries.service.ts`,
  `delivery-releases.service.ts`, `delivery-enrollments.service.ts`, `learning.service.ts` (lesson
  completion; its other trigger rejections stay 404) and `student-submissions.service.ts` (via
  `submission-errors.ts`; its other trigger rejections stay 404, resubmission-disabled is 409) map to
  403 `SUBSCRIPTION_EXPIRED`. These are reached only if state changes between the pre-check and the write.
- Enrollments: `delivery-enrollments.service.ts` maps the enrollment trigger's three rejections
  (student, delivery, course access) to 409 `STUDENT_NOT_ACTIVE`, 409 `DELIVERY_NOT_ACTIVE` and 403
  `SUBSCRIPTION_EXPIRED`. They are reached only when state changes after the pre-checks; the trigger's
  `STUDENT_NOT_ACTIVE` has no `details.studentIds` because the trigger does not name the student.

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
