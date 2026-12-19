# SteamX LMS

A multi-school LMS. SteamX authors one central curriculum. Schools get access to courses through
subscriptions, teachers run courses for their students, and students learn and submit work.
NestJS + Prisma/PostgreSQL API (`apps/backend`), React/Vite SPA (`apps/frontend`), AWS CDK (`infra/`).

## Run locally

Needs Node 24+, pnpm 12.8.1 and PostgreSQL. Run from the repository root.

```sql
CREATE ROLE steamx_local LOGIN PASSWORD 'choose-a-local-password';
CREATE DATABASE steamx_lms OWNER steamx_local;
CREATE DATABASE steamx_lms_test OWNER steamx_local;
```

```powershell
pnpm install
Copy-Item apps/backend/.env.example apps/backend/.env    # then fill in DATABASE_URL, AUTH_JWT_SECRET, ADMIN_*
Copy-Item apps/frontend/.env.example apps/frontend/.env
pnpm --filter @steamx/backend prisma:generate
pnpm --filter @steamx/backend migrate:dev
pnpm --filter @steamx/backend admin:create               # first admin; must change password at first login

pnpm --filter @steamx/backend start:dev                  # API on :3333
pnpm --filter frontend dev                               # SPA on :5173
```

- Variables: [docs/operations/environment.md](./docs/operations/environment.md). `CORS_ORIGINS` must
  include `http://localhost:5173`, or every write fails with `403 ORIGIN_NOT_ALLOWED`.
- The API lives under `/api/v1`. Health checks are at `/health/live` and `/health/ready`. Swagger is
  at `/api/docs` when `SWAGGER_ENABLED=true`.
- Seed data for manual testing: [docs/testing/testing-seed-data.md](./docs/testing/testing-seed-data.md).

## Test

```powershell
pnpm test                 # backend unit, db, e2e, invariants, then frontend
pnpm lint; pnpm typecheck; pnpm build
```

Backend db and e2e tests need a real PostgreSQL database whose name ends in `_test`. See
[docs/testing/testing.md](./docs/testing/testing.md).

## Docs

[docs/README.md](./docs/README.md) is the index.
