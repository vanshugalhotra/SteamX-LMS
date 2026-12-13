# Access control

This guide explains route authorization and school scoping; use it when adding a protected route
or changing who can see a resource.

## Request authorization

For HTTP requests, the global guards run in this order:

1. `OriginGuard` requires a configured Origin for POST, PUT, PATCH, and DELETE.
2. `AuthGuard` checks the session cookie and reloads current user, role, and school state.
3. `PermissionGuard` requires `@Public`, `@AuthenticatedOnly`, or `@RequirePermission`.

Missing route-policy metadata fails with 403. Permission grants are loaded at startup, so restart
the API after changing grants. State-changing requests without an allowed Origin fail before
authentication. Health routes are public.

## Sessions and account state

- Login sets the `steamx_session` JWT cookie. It is `httpOnly`, `SameSite=Lax`, and `Secure` in
  production; its lifetime is `AUTH_TOKEN_TTL_SECONDS` (default 86,400).
- Every protected request loads current account and school status. Deactivation applies on the next
  request.
- Password changes invalidate tokens issued before `passwordChangedAt`. Token timestamps use
  whole seconds, so a token issued in the same second may remain valid.
- New and reset accounts must change their password before using protected routes. The auth profile
  and logout routes remain available.

## Permission, school scope, and visibility

Roles (`admin`, `teacher`, `student`) receive named permissions through `role_permissions`.
Permission names are defined in `apps/backend/src/auth/permissions.ts`; default grants are seeded
by migrations.

Resolve school scope from the authenticated actor and apply it with the target ID in the repository
query. Do not fetch a record and check its school afterward. Foreign or invisible resources return
the same 404 as missing resources.

| Route group                           | Admin                                              | Teacher                                   | Student                                                              | Extra conditions                                                                                                                                                                                                                                          |
| ------------------------------------- | -------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignment templates                  | Manage and read with `assignment.template.manage`. | Denied by default.                        | Denied.                                                              | Templates are global curriculum content.                                                                                                                                                                                                                  |
| Delivery assignment management        | Denied.                                            | Manage with `assignment.manage`.          | Denied.                                                              | Teacher must have an active assignment to the delivery. Writes also need an active delivery and current course subscription. Publishing needs a due date, a valid blueprint, and a released student-facing lesson when anchored.                          |
| Student assignment reads and grades   | Denied.                                            | Denied.                                   | Read with `learning.read`.                                           | Active enrollment, active delivery, current course subscription, and `PUBLISHED` assignment. Lesson anchors must be active or archived `STUDENT` lessons released to that delivery. Only the caller's submission is returned.                             |
| Student submission and file access    | Denied.                                            | Denied.                                   | Submit with `submission.submit`; read/download with `learning.read`. | Same enrollment, delivery, subscription, and publication checks. Uploads must match a file-upload item. Download is limited to the caller's own submission file.                                                                                          |
| Teacher submission review and grading | Denied by default.                                 | Review and grade with `submission.grade`. | Denied.                                                              | Teacher must have an active assignment to the delivery. Reads are scoped to that delivery and do not require a current subscription. Grading requires an active delivery and current subscription; teacher file downloads require a current subscription. |
| Teacher delivery progress             | Read with `delivery.read`.                         | Read with `delivery.read`.                | Denied.                                                              | Teacher must have an active assignment to the delivery. Admin access follows platform school scope. The requested student must have an enrollment record in that delivery. Progress reads do not require a current subscription.                          |

Admin account management uses `user.manage.admin` for `POST /api/v1/users/admins`. Existing
admin-target routes use `user.read`, `user.update`, `user.deactivate`,
`user.password.reset`, and `user.steamx-id.update` as applicable. Admin targets have no school and
no profile row. The caller may not deactivate or reset its own password, and may not delete itself.
Deleting the last active admin is rejected; inactive admins may be deleted while another active
admin remains.

School-owned workflows that require an active school use `ActiveSchoolService`. Authentication
rejects school users while their school is inactive; it does not change their stored user status.
School users are scoped to their authenticated school and generally see only their own user record;
platform staff can select any school and read all user records.

Student learning routes need current course access. Platform staff bypass subscription checks for
reads, but subscription-gated writes still require an active term. Curriculum and asset-management
data are global; curriculum authoring still requires platform staff. Asset access uses a visible
lesson reference and returns a temporary URL.

See [database constraints](./database.md) and [API test cases](../testing/api-testing.md) for
persistence and route-level rules.

## Adding a protected route

1. Declare the route policy.
2. Resolve school scope from the authenticated actor, not an untrusted school ID.
3. Apply target ID, scope, and visibility in the same repository query.
4. Return 404 for foreign and missing resources alike.
5. Add an end-to-end test for the in-scope and cross-school cases.
