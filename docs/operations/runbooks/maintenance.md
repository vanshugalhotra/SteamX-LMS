# Maintenance mode runbook

Shows a maintenance page to everyone except holders of the bypass link. CloudFront answers by itself,
so it works while the API and the database are down. Normal deploys do not need it: old tasks keep
serving until the new ones are healthy.

## Commands

| Command                                       | Result                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm infra:maintenance --<env> on`           | Maintenance on, no timer. Prints the bypass link                                    |
| `pnpm infra:maintenance --<env> on --for 90m` | Same, with a countdown (`m` or `h`, up to 24h). Run `on` again to change or drop it |
| `pnpm infra:maintenance --<env> status`       | On or off, the end time and the bypass link                                         |
| `pnpm infra:maintenance --<env> off`          | Reopens the site                                                                    |

Changes reach users within seconds. The timer is only an estimate: **it never reopens the site**. At
zero the page says it is taking longer than expected. Allow a margin when you set it.

## Steps

1. Pick a late-night IST time and tell the schools a day or two before.
2. Do not merge unrelated work to `main` until you are done: it deploys by itself.
3. Run `on --for <time>` and open the bypass link. It sets a cookie and shows you the real site.
4. Do the work:
   - **Migration that locks big tables:** deploy as usual. Do not scale the API to 0: the migration
     runs when the new container starts, and the deploy workflow skips a service at 0.
   - **Restore:** follow [Backup and restore](./backup-restore.md).
   - **Database resize:** change `dbInstanceType` and run `pnpm infra:deploy --<env> foundation`.
   - **`infra:stop`** turns maintenance on by itself. `infra:start` does not turn it off.
5. Through the bypass link, check login, a lesson and a submission.
6. Run `off`.

## What users see

| Request                | During maintenance                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------- |
| A page                 | 503 with `infra/lib/edge/maintenance.html`; it reloads itself when the site is back |
| `/api/*`               | 503 `MAINTENANCE`; an open tab reloads into the maintenance page on its next call   |
| JS, CSS and `/media/*` | Unchanged, so an open video may keep playing                                        |

The whole page, drawing included, is inside the function, so it needs no other file.
Function code is limited to 10 KB and the page uses almost all of it: a test fails when it is over.
Changing the page needs a Foundation deploy.

The page keeps the address, so people return to where they were. Typed student answers survive the
reload as a draft; most other forms make the browser ask before leaving. Uploads in progress stop.

## How it works

The flag is one key, `maintenance`, in a CloudFront KeyValueStore (Foundation stack). The functions
`spa-rewrite.js` and `api-maintenance.js` read it on each page and API request. A missing or
unreadable flag means the site works normally. `off` deletes the key, so old bypass links stop
working. The link only skips the maintenance page: login and all permissions still apply.

KeyValueStore is not in CloudFront's Free flat-rate plan; pay-as-you-go and Pro have it.
