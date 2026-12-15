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

| Rule                                      | TS                                                                                                                | DB pair                                                                                                                                                                |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course accessible today                   | `courseAccessSql`, `CourseEntitlementService.assertCourseAccessible` / `getCourseAccessibility`                   | `has_course_access` and the triggers on enrollments, releases, completions and submissions                                                                             |
| Current subscription row and its cap      | `subscriptionStatusSql(ACTIVE)`, `subscriptionStatusWhere`, `deriveSubscriptionStatus`, `getCurrentDeliveryLimit` | `guard_delivery_subscription`. This trigger writes the date window inline instead of calling `has_course_access`. Listed, not changed (that would be a schema change). |
| Retention, which is _not_ the access rule | none                                                                                                              | `purge_school`: `end_date >= business_today()`                                                                                                                         |

The date window (`start_date <= date <= end_date`, both inclusive) is written once in
`subscription-term.ts`, in three syntaxes (TS, Prisma `where`, raw SQL), plus `has_course_access` in
the database. `businessToday()` is the one TS reader of the business date.

- **Pair or row?** `courseAccessSql(alias)` asks about a school–course pair. `subscriptionStatusSql(alias, status)`
  asks about one subscriptions row; use it when the query needs that row's id, `end_date` or
  `max_deliveries`. Filtering rows by the pair check would also return the pair's expired rows.
- **Reporting windows** (expiring in N days, recently expired, setup grace) stay in the dashboard as
  extra conditions on top of the gate, each commented as reporting, not validity.
- **Guard.** `entitlement-guard.spec.ts` scans `src/` and `scripts/` (not `test/`, whose DB tests
  call `has_course_access` directly) and fails on a direct `has_course_access(` call, a SQL
  `start_date`/`end_date` comparison against a plain date, or a Prisma `startDate`/`endDate` range filter.

### Known behavior: template visibility after expiry

Teachers can see templates of an ACTIVE delivery even after the subscription has expired
(`access/template-visibility.ts` checks no subscription). Not touched: expired schools will later be
hidden from users.

### To migrate

- School and user active checks.
- Delivery usability for writes.
- The missing school check on delivery reactivation.
- Trigger-message to error mapping, done in 3 places: `deliveries.service.ts` and
  `delivery-releases.service.ts` map to 403 `SUBSCRIPTION_EXPIRED`. `submission-errors.ts`
  (`isSubmissionGuardViolation`) groups an expired subscription with the other submission guard
  failures, and `student-submissions.service.ts` returns **404 `NOT_FOUND`** for all of them. Normally
  the pre-check in `LearningAccessService` returns 403 first, so the 404 only happens if the term
  lapses between the pre-check and the insert.
- Enrollments: the service has no mapping for the trigger's `delivery_enrollments require current
course access` error. It reaches the global filter's generic Prisma mapping (status not checked).
  The 403 pre-check in `assertEnrollmentWritesAllowed` normally fires first.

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
