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
  has an active delivery assignment. Enrolling grants it; removing the enrollment ends it.
- **Enrollable student:** any ACTIVE student in the delivery's school (a teacher's own school;
  for admins, the delivery's school). Only for choosing whom to enroll; minimal fields only
  (`enrollableStudentSelect`: id, name, SteamX ID, class section). Never used for general user queries.
- **Visible template:** for a teacher, an ACTIVE template whose course matches a course of an ACTIVE
  delivery where they have an active delivery assignment.
- **Out of scope returns 404**, so existence is never revealed. **Wrong role or expired
  subscription returns 403.** Order: 401, 403, 404.

## Where each rule lives

| Rule                         | File                         | Shape                                                                                   |
| ---------------------------- | ---------------------------- | --------------------------------------------------------------------------------------- |
| School scope                 | `school-scope.ts`            | `resolveSchoolScope` (404) + `schoolFilter`                                             |
| Active delivery assignment   | `delivery-visibility.ts`     | `activeDeliveryAssignment`, `hasActiveDeliveryAssignment`, `deliveryVisibility(actor)`  |
| Managed students             | `user-visibility.ts`         | `managedStudents(teacherId)`                                                            |
| User read / manage           | `user-visibility.ts`         | `userVisibility(actor)`, `userManageVisibility(actor)` (403 student)                    |
| Enrollable students          | `user-visibility.ts`         | `enrollableStudents(actor, deliverySchoolId)` (403 student) + `enrollableStudentSelect` |
| Template visibility          | `template-visibility.ts`     | `templateVisibility(actor)` (403 student)                                               |
| Delivery loader (staff)      | `delivery-access.service.ts` | `DeliveryAccessService.load` (403 student, 404 out of scope)                            |
| Course / subscription access | `course-access.service.ts`   | `CourseAccessService` (403 `SUBSCRIPTION_EXPIRED`)                                      |

Who sees what:

| Actor   | Users (read / manage)                                      | Enrollable students | Templates         |
| ------- | ---------------------------------------------------------- | ------------------- | ----------------- |
| Admin   | All                                                        | Delivery's school   | All               |
| Teacher | No seeded `user.read`; if granted, self + managed students | Own school, ACTIVE  | Visible templates |
| Student | Self / 403                                                 | 403                 | 403               |

Each rule is one Prisma `where` fragment that serves as both the query filter and the assertion:
the assertion is the same fragment with `{ id }` added, and no row means 404. So the list and the
single-record check can never disagree. Wrong role throws 403 inside the rule itself, before any
lookup. Combine fragments with `AND`; spreading lets a later `OR` (such as a search) overwrite one.
Loaders (`DeliveryAccessService`, `CourseAccessService`) throw the typed 403/404 themselves.

Template visibility decides which templates a teacher may list, read and copy. Teachers read the
full blueprint of a visible template, answer keys included (`GET /assignment-templates/:id`): this is
deliberate and confirmed by the client. Template writes stay platform-only (`assertPlatformStaff`).
List filters (`courseId`, `status`, ...) are combined with the rule using `AND`, so they only narrow it.
Rules fail closed: each user type is handled explicitly (`deliveryVisibility` throws 403 for
students), and repository methods take the visibility predicate as a required argument.

Where each rule is used for students:

| Route                                     | Rule                   | Teacher sees                                                    |
| ----------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| `POST /users/students`                    | School scope           | Own school only; creating never enrolls                         |
| `POST /users/:id/reset-password`          | `userManageVisibility` | Managed students only, else 404                                 |
| `GET /deliveries/:id/enrollable-students` | `enrollableStudents`   | ACTIVE same-school students, minus those ACTIVE in the delivery |
| `GET /deliveries/:id/enrollments`         | Delivery loader        | The delivery's enrollments (the teacher's student list)         |

Consequences: a newly created student is pickable but not resettable until enrolled. Removing an
enrollment takes the student out of the teacher's reset scope but not out of the picker. A student
with no enrollment anywhere is visible to admins only, through `GET /users`.

The dashboard's raw SQL cannot use a Prisma predicate; it restates the active-delivery-assignment
rule with a comment pointing back to `delivery-visibility.ts`. Change both together.

## Rules for this folder

- `access/` imports only Prisma, config, `common/` and the `AuthContext` type; never a feature
  module. `access-boundary.spec.ts` fails if that breaks.
- Nest services are provided by `AccessModule`; feature modules import it.
- A new actor rule (for example managed students) is a new file or function here; existing rules
  stay untouched.
