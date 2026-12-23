# Auth & tenancy

Code: `apps/backend/src/auth/`. The guard order is in
[Architecture](./architecture/architecture.md#request-pipeline). Which records an actor may touch is
in [Access & scope](./access.md).

## Sessions

- The `steamx_session` cookie holds an HS256 JWT with only `sub`, `iat` and `exp`. The cookie is
  httpOnly and `SameSite=Lax`, and `Secure` in production. Its lifetime is `AUTH_TOKEN_TTL_SECONDS`.
- Every protected request reloads the user, role, school status and `passwordChangedAt`. A missing,
  expired, inactive or revoked session gets `401 AUTHENTICATION_FAILED`, with the same response as
  bad credentials. The real reason is only logged.
- Login always runs Argon2id, with a dummy hash for unknown IDs, so response timing does not reveal
  which IDs exist.
- Changing or resetting a password bumps `passwordChangedAt`. That revokes older tokens. Nothing
  else does.

## Permissions

- Roles `admin`, `teacher` and `student` get their permission keys from `role_permissions`, seeded
  by the `reference_data` migration. That migration is the list of grants.
- Grants are cached at startup. **Restart the API after a migration changes grants.** If no grants
  load, every check denies, and `No role-permission mappings loaded` is logged at `error`.
- Some routes also assert `PLATFORM_STAFF` in the service, such as school create/delete/purge,
  subscriptions and user delete. A customized grant then still cannot let school staff do these.
- Permission keys decide **actions**. Scope decides **records**. A teacher holding
  `user.password.reset` can still reset only managed students.

## Gotchas

- **Same-second tokens survive.** `passwordChangedAt` is floored to whole seconds to match `iat`. A
  token issued in the same second as a password change stays valid.
- **Deactivation does not revoke.** Inactive users and schools are blocked by the live lookup. If
  they are reactivated within the token lifetime, their old cookies work again.
- **Logout needs a valid session.** A rejected session gets 401, and the cookie stays in the
  browser. Logout never revokes a copied JWT.
- **Forced password change.** New and reset accounts get `403 PASSWORD_CHANGE_REQUIRED` on every
  route except `/auth/me`, `/auth/logout` and `/auth/change-password`
  (`@AllowWhenPasswordChangeRequired()`).

## Password policy

One policy for every account and every way a password is set: create, reset, change, setup CLI
and admin recovery. Production code hashes only through `PasswordService.hashNewPassword`, which
checks the policy first (`common/validators/password-policy.ts`).

- 8-100 characters, with a lowercase letter, an uppercase letter, a number and a special character
  (anything that is not an ASCII letter, digit or whitespace).
- No leading or trailing whitespace, must not contain the SteamX ID, not on the blocklist. The
  blocklist ignores case and special characters, so `Password@123` counts as `password123`.
- Violations return 400 `PASSWORD_POLICY` with every violated rule in `details`. The frontend
  checklist mirrors these rules; the backend is the authority.
- Existing passwords stay valid; the policy applies when a password is set.

## First admin and recovery

`pnpm --filter @steamx/backend admin:create` creates the first platform admin from `ADMIN_STEAMX_ID`,
`ADMIN_PASSWORD` and optionally `ADMIN_NAME`. Running it again does nothing. To reset a password, see
[Admin recovery](./operations/runbooks/admin-recovery.md).
