# Auth & Tenancy

Cookie-based session authentication, default-deny RBAC, and school tenant isolation (`apps/backend/src/auth/**`).
To protect a route, declare `@RequirePermission(...)`, `@AuthenticatedOnly()`, or `@Public()`, resolve tenant scope with `resolveSchoolScope()` or `SchoolsService.resolveActiveSchool()`, and check endpoints in Swagger at `/api/docs` (when `SWAGGER_ENABLED=true`).

## Key rules

- **Guard chain (`app.module.ts`):** `OriginGuard` (checks `Origin` against `CORS_ORIGINS` on `POST`/`PUT`/`PATCH`/`DELETE`) → `ThrottlerGuard` → `AuthGuard` → `PermissionGuard` (fails closed with `403` if route policy metadata is missing).
- **Session & live checks (`auth.guard.ts`):** `steamx_session` holds an HS256 JWT (`exp`/`iat`/`sub` only). Every protected request reloads user status, role, school status, and `passwordChangedAt` from PostgreSQL, returning `401 AUTHENTICATION_FAILED` for missing, expired, inactive, or revoked sessions.
- **Permissions (`permissions.ts`, `permissions.service.ts`):** roles (`admin`, `teacher`, `student`) map to migration-seeded `role_permissions`, cached in memory at startup (`onModuleInit`).
- **Tenancy (`access/school-scope.ts`, `auth/assert-platform-staff.ts`):** `PLATFORM_STAFF` (`schoolId = null`) can query across schools or target a requested `schoolId`; school users (`SCHOOL_STAFF`, `STUDENT`) are pinned to `auth.schoolId` and receive `404 NOT_FOUND` on any foreign or missing school ID. Pass `schoolFilter(scope)` into repository `where` clauses. All actor-vs-record rules live in `src/access/`; see [Access layer](./access.md).

### Seeded permission grants

The reference-data migration is the source of truth for these role grants:

| Permission key               | Description                                     | Granted to       |
| ---------------------------- | ----------------------------------------------- | ---------------- |
| `asset.read`                 | Read asset file state                           | Admin            |
| `asset.write`                | Create assets and upload asset files            | Admin            |
| `assignment.manage`          | Create and manage assignments for deliveries    | Teacher          |
| `assignment.template.manage` | Create and manage assignment templates          | Admin            |
| `assignment.template.read`   | View assignment templates                       | Admin, Teacher   |
| `classsection.manage`        | Create, update, and delete class sections       | Admin            |
| `classsection.read`          | View class sections                             | Admin, Teacher   |
| `curriculum.read`            | View global curriculum content                  | Admin            |
| `curriculum.write`           | Create and manage global curriculum content     | Admin            |
| `dashboard.admin`            | View the admin dashboard summary                | Admin            |
| `dashboard.student`          | View the student dashboard                      | Student          |
| `dashboard.teacher`          | View the teacher dashboard                      | Teacher          |
| `delivery.manage`            | Create deliveries and change delivery status    | Admin            |
| `delivery.read`              | View deliveries                                 | Admin, Teacher   |
| `enrollment.manage`          | Enroll students and manage delivery enrollments | Admin, Teacher   |
| `learning.read`              | Read assigned learning deliveries and lessons   | Teacher, Student |
| `lesson.complete`            | Complete released student lessons               | Student          |
| `release.manage`             | Release and un-release lessons for deliveries   | Admin, Teacher   |
| `school.manage`              | Create and manage schools                       | Admin            |
| `school.purge`               | Permanently purge inactive schools              | Admin            |
| `school.read`                | View schools                                    | Admin            |
| `subscription.manage`        | Grant and manage school course subscriptions    | Admin            |
| `submission.grade`           | Review and grade assignment submissions         | Teacher          |
| `submission.submit`          | Submit and resubmit assignment answers          | Student          |
| `user.create.student`        | Create student users                            | Admin, Teacher   |
| `user.create.teacher`        | Create teacher users                            | Admin            |
| `user.deactivate`            | Change school user status                       | Admin            |
| `user.manage.admin`          | Create and manage platform admin users          | Admin            |
| `user.password.reset`        | Reset a user password                           | Admin, Teacher   |
| `user.read`                  | View users within the actor's scope             | Admin            |
| `user.steamx-id.update`      | Rename a user SteamX ID                         | Admin            |
| `user.update`                | Update school user details                      | Admin            |

Permission keys describe which **actions** a role may call; which **records** are allowed is
decided by `src/access/`. The enrollment picker (`GET /deliveries/:id/enrollable-students`)
deliberately has no permission key of its own and uses `enrollment.manage`.

Teacher student management (records per [Access layer](./access.md)):

- `POST /users/students`: school comes from the teacher; a foreign `schoolId` or `classSectionId`
  is 404. Creating a student does **not** enroll them; enrolling is `POST /deliveries/:id/enrollments`.
- `POST /users/:id/reset-password`: managed students only. Removing an enrollment takes the student
  out of the teacher's reset scope but not out of the picker.
- Teachers have no `user.read`: their student list is `GET /deliveries/:id/enrollments`. Students
  with no enrollment are visible to admins only, through `GET /users`.
- Rename SteamX ID, status, update, delete, `GET /users` and teacher/admin creation stay admin-only
  by permission key (403 for teachers).

Teacher reads of shared data:

- `GET /assignment-templates` and `GET /assignment-templates/:id` use `assignment.template.read`.
  Teachers see ACTIVE templates of courses of ACTIVE deliveries they are assigned to (else 404),
  including the full blueprint with answer keys, on purpose. Template writes keep
  `assignment.template.manage` (admin-only).
- `GET /class-sections` and `GET /class-sections/:id` use `classsection.read`; teachers see their own
  school only (another school's section is 404). Writes keep `classsection.manage`.

## Main flows

- **Session endpoints (`auth.controller.ts`):**
  - `POST /api/v1/auth/login` (`@Public()`): normalizes SteamX ID, runs Argon2id verification (with dummy hash for unknown IDs), sets `httpOnly`, `SameSite=Lax`, `Secure`-in-prod cookie and `Cache-Control: no-store`.
  - `POST /api/v1/auth/logout` (`@AuthenticatedOnly()`): clears the browser cookie; does not revoke a copied JWT.
  - `GET /api/v1/auth/me` (`@AuthenticatedOnly()`): returns `AuthProfile` with `Cache-Control: no-store`.
  - `POST /api/v1/auth/change-password` (`@AuthenticatedOnly()`): verifies current password, enforces `password-policy.ts`, updates `passwordChangedAt`, clears `mustChangePassword`, and issues a fresh cookie.
- **Admin bootstrap & recovery:** `pnpm --filter @steamx/backend admin:create` creates the initial platform admin in a serializable transaction (idempotent on repeat runs); see [Admin recovery](./operations/runbooks/admin-recovery.md) for `--reset`.
- **Related references:** [Rate-limiting strategy](./architecture/rate-limiting-strategy.md), [API error codes](./api/error-codes.md), and [Database rules](./architecture/database.md).

## Gotchas

- **Same-second revocation:** `AuthGuard` floors `passwordChangedAt` to whole seconds to match JWT `iat`, so a token issued in the exact same second as a password change stays valid.
- **Deactivation does not bump `passwordChangedAt`:** deactivated users/schools are blocked immediately by live DB checks, but reactivating within `AUTH_TOKEN_TTL_SECONDS` (default 24h, max 7d) restores prior cookies.
- **Logout needs an active session:** because `logout` is `@AuthenticatedOnly()`, a rejected session gets `401` and leaves the `httpOnly` cookie in the browser.
- **Restart after grant changes:** `PermissionsService` loads grants once at startup and denies all checks if empty; restart the API after migrating `role_permissions`.
- **Forced password change:** accounts with `mustChangePassword = true` receive `403 PASSWORD_CHANGE_REQUIRED` everywhere except routes marked `@AllowWhenPasswordChangeRequired()` (`/auth/logout`, `/auth/me`, `/auth/change-password`).
