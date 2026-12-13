# School purge runbook

Deactivate the school first and confirm all subscriptions are expired by the school's business date. Purging is for the end of the school's retention period; the two-year window is policy only and no automatic purge exists.

The purge is irreversible except through a database backup/PITR restore. It deletes the school's users, profiles, class sections, subscriptions, deliveries, releases, enrollments, teachers, completions, assignments, items, options, submissions, answers, files, and the school row. It does not delete courses, modules, lessons, lesson blocks, assets, asset files, or assignment templates. Platform staff are retained.

School code and SteamX IDs become reusable after purge. Confirm the request code matches exactly; the API requires `school.purge`, currently granted only to the admin role.

The database migration revokes `EXECUTE` from `PUBLIC`. A production deployment must provision and grant execute to the separate least-privilege application role, for example:

```sql
GRANT EXECUTE ON FUNCTION purge_school(uuid) TO <prod_app_role>;
```

Do not grant execute to the function owner or an overly broad role. There is no role-provisioning step in the current infrastructure, so this grant must be performed for the real app role during production setup.

Confirm S3 cleanup has drained by checking pending queue rows:

```sql
SELECT *
FROM storage_cleanup_queue
WHERE done_at IS NULL;
```
