# Users

Accounts for Admin (`PLATFORM_STAFF`, no school), Teacher (`SCHOOL_STAFF`) and Student (`STUDENT`).
Students and teachers have a profile row. See Swagger at `/api/docs` for fields and limits, and
[Access & scope](./access.md) for the shared visibility rules.

## Who may do what

| Route                            | Permission              | Holders        |
| -------------------------------- | ----------------------- | -------------- |
| `POST /users/admins`             | `user.manage.admin`     | Admin          |
| `POST /users/teachers`           | `user.create.teacher`   | Admin          |
| `POST /users/students`           | `user.create.student`   | Admin, Teacher |
| `GET /users`, `GET /users/:id`   | `user.read`             | Admin          |
| `PATCH /users/:id`               | `user.update`           | Admin          |
| `PATCH /users/:id/status`        | `user.deactivate`       | Admin          |
| `DELETE /users/:id`              | `user.deactivate`       | Admin          |
| `PATCH /users/:id/steamx-id`     | `user.steamx-id.update` | Admin          |
| `POST /users/:id/reset-password` | `user.password.reset`   | Admin, Teacher |

The update, status, rename, reset and delete routes apply to admin accounts too, not only to
school users. Delete also asserts platform staff in the service.

**Which records:** an admin reaches every user. A teacher reaches themself and their managed
students: students with an ACTIVE enrollment in an ACTIVE delivery the teacher is actively
assigned to. A teacher can therefore reset only those students' passwords. Students manage no
accounts (403). Foreign, invisible and missing users all return 404.

## Create

- The school comes from the actor: teachers are pinned to their own school, and admins must pass
  `schoolId`. An inactive school returns 409 `SCHOOL_INACTIVE`. A student's `classSectionId` must
  belong to that school (404 otherwise).
- School users get a generated SteamX ID: `<SCHOOLCODE>-<4-8 name letters><3 digits>`. It is retried
  up to 3 times on a collision, then 409 `STEAMX_ID_UNAVAILABLE`. Admins choose their own ID
  (`^[A-Z0-9][A-Z0-9._-]{2,31}$`, 409 `STEAMX_ID_TAKEN` when used).
- New accounts must change their password at first login. A password containing the SteamX ID is
  rejected (400 `PASSWORD_POLICY`).
- An optional client `id` makes create retry-safe: a repeat returns 409 `DUPLICATE_REQUEST`, and no
  second row is created (see [Retry safety](./api/retry-safety.md)).

## Change

- **Update**: name, email (not for students), `primaryAssignment` (teachers), and `guardianName`
  and `classSectionId` (students). A field for the wrong type returns 400 `FIELD_NOT_APPLICABLE`.
  Moving a student to another class does not change their delivery enrollments.
- **Status**: `ACTIVE` or `INACTIVE`, effective on the next request. Self-change returns 400
  `CANNOT_DEACTIVATE_SELF`. Deactivating the only active admin returns 409
  `LAST_ADMIN_CANNOT_BE_DEACTIVATED`. The check locks the admin rows, so two admins deactivating each
  other at once leave one active.
- **SteamX ID rename**: the DB trigger blocks `steamx_id` changes except inside this route's
  transaction. A school user's new ID must keep the school-code format.
- **Password reset**: sets `mustChangePassword` and bumps `passwordChangedAt`, which signs out
  existing sessions. A self-reset returns 400 `CANNOT_RESET_OWN_PASSWORD`; use change-password.
- **Delete**: only for accounts with no history. FK `RESTRICT` returns 409 `USER_HAS_HISTORY`, so set
  such users `INACTIVE` instead. Self-delete returns 400 `CANNOT_DELETE_SELF`, and deleting the last
  active admin returns 409 `LAST_ADMIN_CANNOT_BE_DELETED`. A freed SteamX ID can be reused.

## Database rules

`user_type` and `school_id` are immutable, and the profile must match the user type (deferred
trigger). Students have no email. Email is stored lower-case, and both email and SteamX ID are
unique. A duplicate email on teacher/admin create or update returns 409 `EMAIL_TAKEN`.

## Audit logging

Create, update, status change (old and new status), SteamX ID rename, password reset and delete
are logged with `actorId` and the target `userId`. Passwords and hashes are never logged.
