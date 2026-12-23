# Frontend

React 19 + TypeScript + Vite SPA. Setup and run commands are in the
[repository README](../../README.md).

## Config

`VITE_API_URL` in `apps/frontend/.env` is the backend origin only, without `/api/v1`, for example
`http://localhost:3333`. `lib/api-client.ts` adds the prefix. Restart the dev server after you
change it. Staging builds set it to the Foundation `AppUrl` output.

## Tests

`pnpm --filter frontend test` runs Vitest with jsdom and Testing Library. The tests need no backend:
mock the feature's API module instead of `fetch`. Test files sit next to the code (`*.test.ts(x)`).
Shared setup is in `src/test/setup.ts`. Before a PR, run `lint`, `typecheck`, `build` and `test`.

## Conventions

- Call the backend only through `apiFetch` (`lib/api-client.ts`). It sends the httpOnly session
  cookie. Pass `skipAuthHandlers: true` when a 401 is an expected answer (login, `/auth/me`). Otherwise the global "session expired" redirect in `app/session-handlers.ts` fires.
- Route paths live only in `lib/paths.ts` (`PATHS`). Admin routes start with `/steamx/admin`.
- Server state uses TanStack Query, with query keys in each feature's `queries.ts`. Forms use
  React Hook Form with a Zod schema.
- Lists are paginated, searched and filtered by the API (`{ items, page, limit, total }`, see
  `lib/pagination.ts`). Never filter a page on the client.
- Admin list pages keep search, filters, sort and page in the URL with `useUrlListParams`. Directories,
  panels and dialogs use `useListParams` instead.
- Tests of anything with `UnsavedChangesGuard` need a data router: wrap them in `test/TestRouter`.
- Branch on the error `code`, never on the message. Codes: [API error codes](../../docs/api/error-codes.md).
- If a list returns 403 after you pull new migrations, restart the API. Permission grants load once
  at startup.
