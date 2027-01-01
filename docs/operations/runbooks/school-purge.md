# School purge runbook

Purge removes a school permanently. The only undo is a database restore, and none has been tested
([Infrastructure](../infrastructure.md#data-protection-and-backups)). The API rules and errors are in
[Schools](../../schools.md). The design is in [Decisions](../../architecture/decisions.md#operations).

## What it deletes

All of the school's users, profiles, class sections, subscriptions, deliveries, stints, releases,
taught marks, enrollments, completions, assignments, submissions and files, its audit entries, then the
school row. One `school.purged` audit entry is written afterwards. Central content (courses, lessons, assets, templates) and platform staff are kept. The school code and the SteamX
IDs become reusable afterwards.

## Steps

1. Deactivate the school. Confirm every subscription has ended by the business date
   (`business_today()`, Asia/Kolkata). Purge refuses while any subscription is unexpired.
2. An Admin runs the purge with the exact school code.
3. If the browser shows a gateway error, the purge may still have committed. It can run for up to
   10 minutes, longer than CloudFront's 30-second origin timeout (the ALB's 60 s idle timeout is never reached first). Check whether the school still exists before you
   retry. A retry after a committed purge returns 404.
4. After 75 minutes, confirm the S3 cleanup has drained:

   ```sql
   SELECT * FROM storage_cleanup_queue WHERE done_at IS NULL;
   ```

   Deleted S3 objects stay as noncurrent versions for 30 days, and RDS backups keep the data for
   their retention period.

## Database grant

The migration revokes `EXECUTE` on `purge_school(uuid)` from `PUBLIC`. The app's database role needs
an explicit grant. No infra step provisions it yet, so a human must run it at environment setup:

```sql
GRANT EXECUTE ON FUNCTION public.purge_school(uuid) TO <app_role>;
```

Grant only the app role, never a broad role. If the grant is missing, the API still starts. It logs
`Database role cannot execute public.purge_school(uuid)` at `error`, and purge returns
`403 SCHOOL_PURGE_PERMISSION_REQUIRED` until the grant exists. No restart is needed after
granting; the check runs on each purge.
