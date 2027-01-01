# Audit log

Records who changed what: every change an admin or teacher makes, with the old and new values.
Admins read it on the Audit log page, or at `GET /audit-logs` (`audit.read`, platform staff only). Code: `apps/backend/src/audit/`.

## What is recorded

- Users, schools, class sections, subscriptions, deliveries (teachers, students, releases, taught lessons), courses,
  modules, lessons, assets, assignment templates, assignments and grades. The full list of actions is
  `audit-actions.ts`.
- `changes` holds only the fields that changed: `{ "endDate": { "old": "2026-12-31", "new": "2027-03-31" } }`.
  A create has only new values. An update that changes nothing is not recorded.
- A delete has only old values. Deleted courses, modules, lessons, assets and assignment templates
  keep just their name (an asset also its type).
- `details` holds other names and counts, such as the delivery or the enrolled students.
- Lists can be filtered by `event`: `added`, `modified` or `deleted` (`audit-events.ts`). It is about the
  record itself, so removing a student from a delivery modifies the delivery.
- `actorRole` (`admin` or `teacher`) filters by the role of the person who made the change, and `actorId` by
  one person. An admin releasing a lesson counts as an admin change.
- A video upload is recorded before encoding, with `details.recordedBeforeEncoding`. Encoding can still
  fail; the asset page shows the real state.
- Names of the person and the record are copied, so an entry stays readable after either is deleted.
- `requestId` finds the matching lines in the [application logs](./operations/runbooks/log-lookup.md#1-reference-id).

## What is not recorded

- Reads, logins, a user's own password change, and student work (submissions keep their own times).
- Reordering modules or lessons.
- Passwords. A reset is recorded without the value.
- Lesson content. A save records the version and block count, because old content is not kept anywhere.
- Records archived because their course or module was archived. Only the parent has an entry.
- `admin-create` script runs, which have no signed-in user.

## Rules

- `AuditService.record()` runs after the change is committed and never throws. If saving the entry
  fails, the change stands and `Audit entry not saved` is logged at `error`. A crash between the two
  loses the entry; this was accepted to keep the services simple.
- Entries cannot be edited, and cannot be deleted before they are 2 years old
  (`trg_audit_logs_keep_history`).
- A [school purge](./operations/runbooks/school-purge.md) deletes the school's entries, because they
  hold names of its users. Only the `school.purged` entry stays.

## Adding an action

1. Add it to `AUDIT_ACTIONS` as `target.what_happened`.
2. Read the old values before the write, then call `record()` next to the success log line.
3. Build `changes` with `auditChanges(before, after)`. Choose fields by hand: no passwords, storage
   keys or signed URLs.

## Deleting old entries

Nothing deletes entries automatically. When the table should be trimmed, run:

```powershell
pnpm --filter @steamx/backend audit:cleanup
```

It deletes entries older than 2 years and prints how many. The age is fixed, so it cannot delete newer
ones. The command uses `apps/backend/.env`; never point it at staging. On staging, run
`node dist/scripts/audit-cleanup.js` as a one-off ECS task, as `infra/scripts/create-admin.ts` does for
`admin-create`. There is no `infra:` command for it yet.
