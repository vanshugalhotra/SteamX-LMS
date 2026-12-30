# Testing

| Suite      | Command (root)         | Location                        | Checks                                            |
| ---------- | ---------------------- | ------------------------------- | ------------------------------------------------- |
| Unit       | `pnpm test:unit`       | `apps/backend/src/**/*.spec.ts` | Pure logic, plus guard specs that scan the source |
| Database   | `pnpm test:db`         | `apps/backend/test/db/`         | Constraints, triggers, SQL functions              |
| End-to-end | `pnpm test:e2e`        | `apps/backend/test/e2e/`        | HTTP through the Nest app: guards, scope, flows   |
| Invariants | `pnpm test:invariants` | `apps/backend/test/invariants/` | Rules that span modules and every route           |
| Frontend   | `pnpm test:frontend`   | `apps/frontend/src/**/*.test.*` | Business rules and user flows with a mocked API   |

`pnpm test` runs all of them. Lint and typecheck: `pnpm lint`, `pnpm typecheck`.

## Setup

DB-backed suites use a real PostgreSQL database configured in `apps/backend/.env.test`
([Environment](../operations/environment.md#tests)). They refuse any database whose name does not
end in `_test`. They apply migrations themselves. S3 is the only fake (`test/support/in-memory-storage.service.ts`).

## Rules

- Never mock the database. Test behaviour, not implementation.
- New constraint or trigger → db test. New route → e2e test, plus a row in `ACCESS_MATRIX` or a
  reasoned `NO_RECORD_SCOPE` entry. `route-policy-coverage.spec.ts` fails without one
  ([Access matrix](../access.md#access-matrix)).
- Every bug fix gets a test that fails without the fix.
- Frontend: test a rule or a result the user depends on (access, saving, submitting, grading, lost work).
  No tests for looks, wording, layout, focus, or loading and empty screens, and no second test for a
  shared component's behaviour on each page.
- Must stay covered: login, cross-school isolation, role permissions, subscription gating, and
  submit-and-grade.
- Guard specs (`*-boundary.spec.ts`, `entitlement-guard.spec.ts`, `sql-status-literal-guard.spec.ts`)
  fail when code restates a shared rule. Fix the code, not the guard
  ([Entitlements](../entitlements.md#rule-catalog)).

Manual testing data: [Testing seed data](./testing-seed-data.md). It is for a fresh development
database, not the test database.
