# Access layer

`apps/backend/src/access/` is the one place that answers "may this actor touch this record?".
Reviewers can audit every scope decision by reading this folder.

## Permission vs scope

- **Permission** (route guard, `@RequirePermission(...)`): may this role perform this action?
  Coarse, carries no record. Lives in `auth/`; see [Auth & tenancy](./auth-tenancy.md).
  `assertPlatformStaff(actor)` (`auth/assert-platform-staff.ts`) is a permission check too: a
  role test with no record, used inside services that are platform-only.
- **Scope** (`src/access/`): may this actor touch this record? Services and repositories ask
  `access/` and never re-derive the answer.

Content state (is a lesson released, published, visible to students; asset URL signing) is not
scope. Those predicates stay in their features (`learning`, `assets`) and call `access/` only for
the actor part.

## Vocabulary

- **Active delivery assignment:** a `DeliveryTeacher` row with `removedAt = null`.
- **Managed student:** a student with an ACTIVE enrollment in an ACTIVE delivery where the teacher
  has an active delivery assignment. (Not implemented yet.)
- **Out of scope returns 404**, so existence is never revealed. **Wrong role or expired
  subscription returns 403.** Order: 401, 403, 404.

## Where each rule lives

| Rule                         | File                         | Shape                                                        |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------ |
| School scope                 | `school-scope.ts`            | `resolveSchoolScope` (404) + `schoolFilter`                  |
| User visibility              | `user-visibility.ts`         | `userVisibility(actor)` Prisma predicate                     |
| Active delivery assignment   | `delivery-visibility.ts`     | `activeDeliveryAssignment`, `deliveryVisibility(actor)`      |
| Delivery loader (staff)      | `delivery-access.service.ts` | `DeliveryAccessService.load` (403 student, 404 out of scope) |
| Course / subscription access | `course-access.service.ts`   | `CourseAccessService` (403 `SUBSCRIPTION_EXPIRED`)           |

Query filters (`schoolFilter`, `userVisibility`, `deliveryVisibility`) return Prisma `where`
fragments to spread into repository queries. Assertions and loaders throw the typed 403/404
themselves, so callers never choose the status code.
Rules fail closed: each user type is handled explicitly (`deliveryVisibility` throws 403 for
students), and repository methods take the visibility predicate as a required argument.

The dashboard's raw SQL cannot use a Prisma predicate; it restates the active-delivery-assignment
rule with a comment pointing back to `delivery-visibility.ts`. Change both together.

## Rules for this folder

- `access/` imports only Prisma, config, `common/` and the `AuthContext` type; never a feature
  module. `access-boundary.spec.ts` fails if that breaks.
- Nest services are provided by `AccessModule`; feature modules import it.
- A new actor rule (for example managed students) is a new file or function here; existing rules
  stay untouched.
