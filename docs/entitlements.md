# Entitlements

`apps/backend/src/entitlement/` answers one kind of question: **is this record usable right now,
regardless of who asks?** A service asks a named question and never works out the answer itself.

## Three layers

| Layer       | Question                                 | Home                                     |
| ----------- | ---------------------------------------- | ---------------------------------------- |
| Permission  | May this role call this action?          | Route guard and permission keys          |
| Scope       | May this actor touch this record?        | `src/access/` ([access.md](./access.md)) |
| Entitlement | Is this record usable now, whoever asks? | `src/entitlement/` (this page)           |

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
- Status constants and hard-coded status strings in SQL and Prisma filters (ENT-3).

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
