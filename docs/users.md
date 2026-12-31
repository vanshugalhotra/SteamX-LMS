# Users

Accounts for Admin (`PLATFORM_STAFF`, no school), Teacher (`SCHOOL_STAFF`) and Student (`STUDENT`).
Students and teachers have a profile row. See Swagger at `/api/docs` for fields and limits, and
[Access & scope](./access.md) for the shared visibility rules.

## Who reaches whom

- Admin reaches every user, including other admins: update, status, rename, reset and delete all
  work on admin accounts.
- A teacher can create students in their own school and reset passwords only for managed students.
  Managed means the student has an ACTIVE enrollment in an ACTIVE delivery the teacher is actively
  assigned to. Every other user route returns 403 to teachers.
- Foreign, invisible and missing users all return 404.

## Create

- The school comes from the actor: teachers are pinned to their own school, and admins must pass
  `schoolId`. An inactive school returns 409 `SCHOOL_INACTIVE`. A student's `classSectionId` must
  belong to that school (404 otherwise).
- School users get a generated SteamX ID: `<SCHOOLCODE>-<4-8 name letters><3 digits>`. It is retried
  up to 3 times on a collision, then 409 `STEAMX_ID_UNAVAILABLE`. Admins choose their own ID
  (`^[A-Z0-9][A-Z0-9._-]{2,31}$`, 409 `STEAMX_ID_TAKEN` when used).
- New accounts must change their password at first login.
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

## Stored rules

`user_type` and `school_id` never change (trigger). The profile row must match the type (deferred
trigger). Students have no email. Email is stored lower-case, and email and SteamX ID are unique
(409 `EMAIL_TAKEN` / `STEAMX_ID_TAKEN`).

## Admin screens

- **Password slip** (create and reset): the password is shown once. Closing it or leaving the page
  before copy, print or download asks first.
- **Same-name warning** when adding a teacher or student is a hint from `GET /users` and never blocks.
  Teachers adding a student don't get it, because they can't list users.
- **Edit pages**: the form saves details and status. Rename, password reset and delete sit in cards
  below it and apply at once. On your own account only rename is offered.
- **Row menu** on the lists: edit, reset password, activate or deactivate. Your own row has only edit.
- **Status counts** on the teacher, student and admin lists follow the school and class filters, not the search.
- **Credential resets** lists teachers, students or admins, one tab each. The tab counts follow the
  school and status filters, not the search. Admins have no school filter, and your own row has no reset.
- **Class filter** on Students works only together with a school.

## List

`GET /users`: `q` matches name, SteamX ID or email; filters `schoolId` (admins), `role`, `status` and
`classSectionId` (student's current class); sort `name` (default), `steamxId` or `created`. Filters
narrow the caller's visibility and never widen it. Each item has `mustChangePassword`, which is true for
new accounts and after a reset, so it does not mean "never signed in". Shared rules for `q`, `sort` and `order` are in [Architecture](./architecture/architecture.md#list-queries).
