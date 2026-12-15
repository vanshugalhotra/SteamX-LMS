# Access & scope

The single source of truth for "may this actor touch this record?". Rules live in
`apps/backend/src/access/`; the access matrix (`apps/backend/test/support/access-matrix.ts`) checks
them on every scoped route. Other docs link here rather than restating these rules.

## Permission vs scope

- **Permission** (route guard, `@RequirePermission(...)`): may this role call this action at all?
  Carries no record. Grants are listed in [Auth & tenancy](./auth-tenancy.md).
  `assertPlatformStaff(actor)` is a permission check too: a role test with no record.
- **Scope** (`src/access/`): may this actor touch this record? Services and repositories ask
  `access/` and never re-derive the answer.

Both always apply: a route needs the permission and the record must be in scope. Content state
(released, published, audience, asset signing) is not scope; it stays in `learning` and `assets`.

## Vocabulary

- **Active delivery assignment:** a `DeliveryTeacher` row with `removedAt = null`.
- **Managed student:** a student with an ACTIVE enrollment in an ACTIVE delivery where the teacher
  has an active delivery assignment. Enrolling grants it; removing the enrollment ends it.
- **Enrollable student:** any ACTIVE student in the delivery's school. Only for choosing whom to
  enroll; minimal fields (`enrollableStudentSelect`: id, name, SteamX ID, class section).
- **Visible template:** for a teacher, an ACTIVE template whose course is the course of an ACTIVE
  delivery where they have an active delivery assignment.

## What each actor can see

| Records                                    | Admin                 | Teacher                                                                                     | Student                           |
| ------------------------------------------ | --------------------- | ------------------------------------------------------------------------------------------- | --------------------------------- |
| Delivery, enrollments, releases, progress  | All                   | Deliveries with an active delivery assignment                                               | 403                               |
| Delivery assignments, submissions, grading | 403 (teacher-only)    | Same deliveries                                                                             | 403                               |
| Enrollment picker                          | Delivery's school     | Enrollable students of own school                                                           | 403                               |
| Users                                      | All, via `GET /users` | Resets passwords of managed students only; every other user route is admin-only (403)       | 403                               |
| Create student                             | Any school            | Own school only (foreign `schoolId` or `classSectionId` is 404); **creating never enrolls** | 403                               |
| Assignment templates                       | All                   | Read visible templates, full blueprint with answer keys (agreed); writes 403                | 403                               |
| Class sections                             | All                   | Read own school; writes 403                                                                 | 403                               |
| Learning (outline, lessons, assignments)   | 403                   | Lesson content of assigned deliveries (preview)                                             | Deliveries with ACTIVE enrollment |

A teacher's student list is `GET /deliveries/:id/enrollments`. A new student is pickable but not
resettable until enrolled; removing an enrollment ends reset scope but not pickability. A student
with no enrollment is visible to admins only.

## 404 vs 403

- **403**: the role may never do this (missing permission, a student on a staff route), decided
  before any record lookup. Also `SUBSCRIPTION_EXPIRED` once an in-scope record's course has no
  current subscription.
- **404**: the record is missing or out of scope (another school, a delivery without an active
  assignment, an unmanaged student). Never reveals existence.
- Order: 401, 403, 404. Known deviation: student-only learning reads (progress, grades, assignment
  list/detail, own file download) load the delivery first, so an assigned teacher gets 403 and
  other teachers 404. The matrix records this as `STUDENT_READ_AFTER_DELIVERY_LOAD`.

## Where each rule lives

| Rule                         | File                         | Shape                                                                 |
| ---------------------------- | ---------------------------- | --------------------------------------------------------------------- |
| School scope                 | `school-scope.ts`            | `resolveSchoolScope` (404) + `schoolFilter`                           |
| Active delivery assignment   | `delivery-visibility.ts`     | `activeDeliveryAssignment`, `deliveryVisibility(actor)` (403 student) |
| Managed / enrollable student | `user-visibility.ts`         | `managedStudents`, `userManageVisibility`, `enrollableStudents`       |
| User read                    | `user-visibility.ts`         | `userVisibility(actor)`                                               |
| Template visibility          | `template-visibility.ts`     | `templateVisibility(actor)` (403 student)                             |
| Delivery loader (staff)      | `delivery-access.service.ts` | `DeliveryAccessService.load` (403 student, 404 out of scope)          |

Each rule is one Prisma `where` fragment used both as the list filter and, with `{ id }` added, as
the 404 check, so list and lookup cannot disagree. Combine fragments with `AND`; a spread lets a
later `OR` overwrite one. Rules fail closed: each user type is handled explicitly.
The dashboard's raw SQL restates the active-delivery-assignment rule; change both together.

Subscription access is entitlement, not scope: it moved to `src/entitlement/` as
`CourseEntitlementService` (403 `SUBSCRIPTION_EXPIRED`); see [Entitlements](./entitlements.md).

`access/` imports only Prisma, config, `common/` and the `AuthContext` type, never a feature module
(`access-boundary.spec.ts` enforces it). A new actor rule is a new function here.

## Access matrix

`test/e2e/access-matrix.e2e-spec.ts` runs seven fixed actors (admin; teacher with an active
assignment to delivery 1; teacher removed from it; teacher of another delivery and course; teacher
of school B; student enrolled; student with a REMOVED enrollment) against every row and asserts
only the status. `route-policy-coverage.spec.ts` (unit suite) fails when a route that is not
`@Public` or `@AuthenticatedOnly` is in neither `ACCESS_MATRIX` nor `NO_RECORD_SCOPE`, and when
either names a route that no longer exists.

### Adding a scoped route

1. Pick the permission key; never add a role check in the controller.
2. Load the record through an `access/` rule (`DeliveryAccessService.load`, a visibility fragment,
   `resolveSchoolScope`); out of scope is 404, wrong role is 403.
3. If no existing rule fits, add one to `src/access/` with a unit or db test.
4. Write the feature e2e test for behavior and response bodies.
5. Add a row to `ACCESS_MATRIX` with a preset (`deliveryScoped`, `schoolScoped`, `adminOnly`, ...)
   or an explicit status per actor. A global resource with no record scope goes in
   `NO_RECORD_SCOPE` with a reason instead.
