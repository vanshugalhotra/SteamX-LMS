# Database

The tables are in `apps/backend/prisma/schema.prisma`. Its header lists the global SQL rules
(G1-G6). Triggers and functions live in the raw SQL of `prisma/migrations/`. This page covers what
you need to know before you change either.

## Gotchas

- **Deferred checks fail at commit, not at the statement.** The subscription overlap exclusion
  constraint and the user ↔ profile triggers are deferred. Inside a transaction, the error appears
  on commit.
- **Business date.** `business_today()` returns the date in `Asia/Kolkata`. TS reads it through
  `CourseEntitlementService.businessToday()` and never builds dates itself
  ([Entitlements](../entitlements.md#rule-catalog)).
- **Immutable columns** are enforced by triggers: school code, user type and school, the
  school/course/year of subscriptions, deliveries, enrollments and releases, curriculum
  `course_id`, asset type, and block lesson/type. Treat them as part of the key.
- **SteamX ID changes** are blocked unless the transaction sets `steamx.allow_steamx_id_change`.
  Only the rename route does this.
- **Purge bypass.** Completions and other history rows are insert-only or delete-guarded. Only
  `purge_school()` deletes them: it sets `steamx.purge` for its own transaction. `audit_logs` rows can
  also be deleted once they are 2 years old.
- **Statement timeout.** The runtime pool has a 15 s `statement_timeout`. A long operation must
  `SET LOCAL statement_timeout` inside its transaction, as purge does (10 min). Migrations use their
  own connection and are not affected.
- **Trigger errors become API errors** through message matching in the services. If you change a
  trigger's message, check its mapping ([Entitlements](../entitlements.md#known-gaps)).

## Migrations

```powershell
pnpm --filter @steamx/backend migrate:dev --name <name>   # create and apply locally
pnpm --filter @steamx/backend migrate:status
pnpm --filter @steamx/backend exec prisma migrate reset   # local only: drops all data, then run admin:create
```

- Never edit an applied migration; add a new one.
- Migrations run when each container starts, while old tasks still serve traffic. Make the change
  additive first, and drop or rename in a later release.
- Roles, permissions and grants are seeded by the `reference_data` migration. There is no
  `prisma db seed`. Restart the API after you change grants.
- Add a db test (`apps/backend/test/db/`) for every new constraint or trigger.

Recovering from a failed migration in staging: see [Deployment](../operations/runbooks/deployment.md#rollback).
