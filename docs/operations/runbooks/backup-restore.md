# Backup and restore runbook

How to recover the database or S3 files. A database restore always creates a **new** instance next
to the live `steamx` one. Never overwrite, rename or delete the live instance while recovering.

## Index

| Situation                                                        | Use case                                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Someone deleted or broke data; put the database back to a moment | [1. Restore the database to a point in time](#use-case-1-restore-the-database-to-a-point-in-time) |
| Go back to a manual snapshot (e.g. taken before a migration)     | [2. Restore the database from a snapshot](#use-case-2-restore-the-database-from-a-snapshot)       |
| The app is down and the `steamx` database instance is gone       | [3. The live database was deleted](#use-case-3-the-live-database-was-deleted)                     |
| Look at old data without changing the live app                   | [4. Look up old data without switching](#use-case-4-look-up-old-data-without-switching)           |
| A risky migration is about to ship                               | [5. Before a risky migration](#use-case-5-before-a-risky-migration)                               |
| A migration failed during deploy                                 | [6. After a failed migration](#use-case-6-after-a-failed-migration)                               |
| A file (submission, asset) was deleted or overwritten            | [7. Recover an S3 file](#use-case-7-recover-an-s3-file)                                           |

Common parts used by several use cases: [Prerequisites](#prerequisites) ·
[Take a manual snapshot](#take-a-manual-snapshot) · [Open a shell in the API task](#open-a-shell-in-the-api-task) ·
[Verify a database](#verify-a-database) · [Run a read-only query](#run-a-read-only-query) ·
[Switch the API to another instance](#switch-the-api-to-another-instance) ·
[Match the config after a restore](#match-the-config-after-a-restore) ·
[Delete a database instance](#delete-a-database-instance) · [Delete a manual snapshot](#delete-a-manual-snapshot)

## Common

### Prerequisites

**Tools:** AWS CLI v2, the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)
(for ECS Exec) and a bash shell (Git Bash on Windows).

**AWS permissions:** an account admin has everything. A narrower identity needs:

| Area            | Actions                                                                                                                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RDS             | `CreateDBSnapshot`, `RestoreDBInstanceFromDBSnapshot`, `RestoreDBInstanceToPointInTime`, `ModifyDBInstance`, `AddTagsToResource`, `RemoveTagsFromResource`, `Describe*`, `DeleteDBInstance`, `DeleteDBSnapshot`, `DeleteDBInstanceAutomatedBackup` |
| ECS             | `ListTasks`, `ExecuteCommand`, `UpdateService`, `DescribeServices`                                                                                                                                                                                 |
| Secrets Manager | `GetSecretValue`, `PutSecretValue`                                                                                                                                                                                                                 |
| CloudFormation  | `DescribeStacks`, `DescribeStackResources`                                                                                                                                                                                                         |
| S3              | `ListBucketVersions`, `GetObjectVersion`, `DeleteObjectVersion`, `PutObject`                                                                                                                                                                       |

**Shell setup.** Run once per terminal; every command below uses these variables. The last block reads
settings from the live instance that a restore does not copy by itself: subnets, security group and
parameter group (so the API can reach it and TLS stays enforced), plus storage autoscaling cap and
environment tag (so the restored instance matches the CDK config). If `steamx` no longer exists, use the setup in
[use case 3](#use-case-3-the-live-database-was-deleted) instead.

```bash
export AWS_REGION=ap-south-1
export MSYS_NO_PATHCONV=1          # Git Bash only: stops it rewriting "/bin/sh" into a Windows path
SRC=steamx                         # live database instance
CLUSTER=steamx-staging
FOUNDATION=SteamxStagingFoundation

q() { aws rds describe-db-instances --db-instance-identifier "$1" --query "DBInstances[0].$2" --output text; }
SUBNETS=$(q $SRC DBSubnetGroup.DBSubnetGroupName)
SG=$(q $SRC "VpcSecurityGroups[0].VpcSecurityGroupId")
PARAMS=$(q $SRC "DBParameterGroups[0].DBParameterGroupName")
CLASS=$(q $SRC DBInstanceClass)
MAX_STORAGE=$(q $SRC MaxAllocatedStorage)
ENV_TAG=$(q $SRC "TagList[?Key=='environment'].Value | [0]")
SRC_HOST=$(q $SRC Endpoint.Address)
echo "$SUBNETS | $SG | $PARAMS | $CLASS | $MAX_STORAGE | $ENV_TAG | $SRC_HOST"   # none may be empty or None
```

### Take a manual snapshot

> ⚠️ **Brief pause:** on our single-AZ database, a snapshot freezes database I/O for a few seconds
> up to a few minutes when it starts. Requests may be slow or time out during it. Prefer a
> low-traffic time.

```bash
SNAP=steamx-manual-$(date -u +%Y%m%d-%H%M)
aws rds create-db-snapshot --db-instance-identifier $SRC --db-snapshot-identifier $SNAP
aws rds wait db-snapshot-available --db-snapshot-identifier $SNAP
echo $SNAP
```

List existing snapshots: `aws rds describe-db-snapshots --db-instance-identifier $SRC --query "DBSnapshots[].[DBSnapshotIdentifier,SnapshotType,SnapshotCreateTime]" --output table`.

### Open a shell in the API task

The database is private. Reach it from inside a running API task, which already has the
credentials, the RDS certificate and the `pg` driver. No psql needed. If `TASK` is `None`, run
`pnpm infra:start --staging` first.

```bash
TASK=$(aws ecs list-tasks --cluster $CLUSTER --service-name api --query "taskArns[0]" --output text)
aws ecs execute-command --cluster $CLUSTER --task $TASK --container api --interactive --command "/bin/sh"
```

Variables from your laptop (`$NEW_HOST`, `$SRC_HOST`) do not exist in the task shell. Where a
command says `<NEW_HOST>` or `<SRC_HOST>`, paste the full endpoint printed by `echo $NEW_HOST` on your
laptop, e.g. `steamx-restore-1219-1527.c5oeyc6kc1q5.ap-south-1.rds.amazonaws.com`, not the instance
name. Type `exit` to leave.

### Verify a database

1. [Open a shell in the API task](#open-a-shell-in-the-api-task) and confirm `echo $DB_HOST` prints
   a hostname.
2. Paste:

   ```sh
   cat > /tmp/restore-check.cjs <<'EOF'
   // Read-only counts used to compare a restored database with its source.
   const { Client } = require('/app/node_modules/pg');
   const TABLES = ['users', 'schools', 'deliveries', 'delivery_enrollments', 'submissions', 'assets',
     'lesson_blocks', 'storage_cleanup_queue'];
   (async () => {
     const host = process.argv[2] || process.env.DB_HOST;
     const client = new Client({ host, port: Number(process.env.DB_PORT), user: process.env.DB_USERNAME,
       password: process.env.DB_PASSWORD, database: 'steamx', ssl: true });
     await client.connect();
     await client.query('BEGIN READ ONLY');
     console.log('host', host, 'at', new Date().toISOString());
     for (const table of TABLES) {
       const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table}`);
       console.log(table.padEnd(24), rows[0].n);
     }
     const latest = await client.query(`SELECT migration_name FROM _prisma_migrations
       WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`);
     const unfinished = await client.query(`SELECT count(*)::int AS n FROM _prisma_migrations
       WHERE finished_at IS NULL AND rolled_back_at IS NULL`);
     console.log('latest migration', latest.rows[0]?.migration_name);
     console.log('unfinished migrations', unfinished.rows[0].n);
     await client.query('ROLLBACK');
     await client.end();
   })().catch((error) => { console.error(error.message); process.exit(1); });
   EOF
   node /tmp/restore-check.cjs               # the database the API uses now
   node /tmp/restore-check.cjs <NEW_HOST>    # restored instance: full endpoint
   ```

3. Pass when both runs connect, the latest migration is the same, unfinished migrations is 0, and
   counts match or differ only by writes made after the restore point.

### Run a read-only query

For looking up rows on any instance. The query runs inside a read-only transaction, so it cannot
change data.

1. [Open a shell in the API task](#open-a-shell-in-the-api-task).
2. Create the script once per shell:

   ```sh
   cat > /tmp/query.cjs <<'EOF'
   // Runs one read-only SQL query against the given host and prints the rows.
   const { Client } = require('/app/node_modules/pg');
   const [host, sql] = process.argv.slice(2);
   (async () => {
     const client = new Client({ host, port: Number(process.env.DB_PORT), user: process.env.DB_USERNAME,
       password: process.env.DB_PASSWORD, database: 'steamx', ssl: true });
     await client.connect();
     await client.query('BEGIN READ ONLY');
     const { rows } = await client.query(sql);
     console.table(rows);
     await client.query('ROLLBACK');
     await client.end();
   })().catch((error) => { console.error(error.message); process.exit(1); });
   EOF
   ```

3. Run a query (host first, SQL in double quotes, values in single quotes):

   ```sh
   node /tmp/query.cjs <NEW_HOST> "SELECT * FROM schools WHERE id = '<school id>'"
   ```

### Switch the API to another instance

The API reads the database `host` from its secret when a task starts. Change the host, then restart
the tasks. Set `TARGET_HOST` to where the API should point:

- switching to the restored instance: `TARGET_HOST=$NEW_HOST`
- switching back to the live instance: `TARGET_HOST=$SRC_HOST`

> ⚠️ **No downtime, but split writes:** the restart is rolling. For a few minutes old tasks (old
> database) and new tasks (`$TARGET_HOST`) serve together, so some writes land on each database.
> Writes on the database you leave are not copied over. Prefer a low-traffic time.

1. Find the secret:

   ```bash
   aws cloudformation describe-stacks --stack-name $FOUNDATION \
     --query "Stacks[0].Outputs[?OutputKey=='DatabaseCredentialsSecretArn'].OutputValue" --output text
   echo $TARGET_HOST   # must not be empty
   ```

2. AWS console → **Secrets Manager** → the secret from step 1 → **Retrieve secret value** →
   **Edit** → set `host` to the value of `echo $TARGET_HOST` → **Save**. Change nothing else.
3. Restart the API:

   ```bash
   aws ecs update-service --cluster $CLUSTER --service api --force-new-deployment
   aws ecs wait services-stable --cluster $CLUSTER --services api
   ```

4. Check: sign in at `https://learn.<domain>`, open a lesson. In a new task shell,
   `echo $DB_HOST` shows `$TARGET_HOST`.

New tasks run `prisma migrate deploy` on start, so a restored database gets any migration it is
missing. If that migration is the problem, use [use case 6](#use-case-6-after-a-failed-migration).

### Match the config after a restore

Run this when a restored instance becomes the live `steamx`. The restore commands in this runbook
already copy storage autoscaling, copy-tags and the tags, and the snapshot keeps backup retention and
windows. Two things are left: the temporary `purpose` tag, and deletion protection (restores start
with it off; not set at restore so unused copies stay easy to delete). No downtime.

> Do not use `pnpm infra:deploy --staging foundation` for this: CDK only changes resources when the template
> changes, so it does nothing. `cdk deploy --revert-drift` fixes tags only, misses storage
> autoscaling, and also rewrites unrelated CloudFront settings (tested on staging, 2026-12-19).

1. Remove the restore tag, and in protected environments turn deletion protection on:

   ```bash
   aws rds remove-tags-from-resource --resource-name $(q steamx DBInstanceArn) --tag-keys purpose
   # Only where protectData is true (production):
   aws rds modify-db-instance --db-instance-identifier steamx --deletion-protection --apply-immediately
   ```

2. Check against the config in `infra/lib/environments/<env>.ts` (`dbMaxAllocatedStorageGb`,
   `dbBackupRetentionDays`, `dbBackupWindowUtc`, `protectData`):

   ```bash
   aws rds describe-db-instances --db-instance-identifier steamx --query "DBInstances[0].{maxStorage:MaxAllocatedStorage,retention:BackupRetentionPeriod,window:PreferredBackupWindow,deletionProtection:DeletionProtection,copyTags:CopyTagsToSnapshot,tags:TagList}"
   ```

   A value differs? Fix it with `aws rds modify-db-instance --db-instance-identifier steamx --apply-immediately`
   plus the matching flag (`--max-allocated-storage`, `--backup-retention-period`,
   `--preferred-backup-window`, `--copy-tags-to-snapshot`). These changes cause no downtime.

### Delete a database instance

Set `TO_DELETE` to the instance identifier (not the endpoint), then pick one option.

```bash
TO_DELETE=<instance identifier>
echo $TO_DELETE
```

> ⚠️ **Before you delete:**
>
> - Never delete the instance the API uses. In a task shell, `echo $DB_HOST` must **not** start
>   with `$TO_DELETE.`.
> - If AWS refuses because of deletion protection, stop. Protection is on purpose (production).
> - Without a final snapshot or kept backups, the data is gone for good.

| Option                    | Usually for                                                                                       | Command                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Delete everything      | An unused restored instance (you only looked at it, or switched back)                             | `aws rds delete-db-instance --db-instance-identifier $TO_DELETE --skip-final-snapshot --delete-automated-backups`                                              |
| B. Keep a final snapshot  | An instance with data you may want later, e.g. `steamx-old` after a restore was made permanent    | `aws rds delete-db-instance --db-instance-identifier $TO_DELETE --final-db-snapshot-identifier $TO_DELETE-final-$(date -u +%Y%m%d) --delete-automated-backups` |
| C. Keep automated backups | You may still need a point-in-time restore of it; backups stay until their retention days run out | `aws rds delete-db-instance --db-instance-identifier $TO_DELETE --skip-final-snapshot`                                                                         |

Then wait and confirm. `$TO_DELETE` must be gone from the instance list. With option C it shows
as `retained` in the backup list; otherwise it is gone there too.

```bash
aws rds wait db-instance-deleted --db-instance-identifier $TO_DELETE
aws rds describe-db-instances --query "DBInstances[].DBInstanceIdentifier" --output text
aws rds describe-db-instance-automated-backups --query "DBInstanceAutomatedBackups[].[DBInstanceIdentifier,Status,DbiResourceId]" --output text
```

To remove retained backups later (option C): `aws rds delete-db-instance-automated-backup --dbi-resource-id <DbiResourceId>`.
A final snapshot (option B) is removed with [Delete a manual snapshot](#delete-a-manual-snapshot).

### Delete a manual snapshot

```bash
aws rds describe-db-snapshots --snapshot-type manual \
  --query "DBSnapshots[].[DBSnapshotIdentifier,DBInstanceIdentifier,SnapshotCreateTime]" --output table
SNAP_TO_DELETE=<snapshot identifier>
aws rds delete-db-snapshot --db-snapshot-identifier $SNAP_TO_DELETE
aws rds wait db-snapshot-deleted --db-snapshot-identifier $SNAP_TO_DELETE
```

> ⚠️ **Before you delete:**
>
> - Only manual snapshots. Never touch **automated** ones (named `rds:...`, type `automated`):
>   RDS removes them itself, and point-in-time restore depends on them.
> - Keep a `steamx-premigrate-*` snapshot until its release has run cleanly for a week.
> - Keep a final snapshot of a deleted live instance unless you are sure it is not needed.
> - Deleting a snapshot is permanent.

## Use case 1: Restore the database to a point in time

When data was deleted or broken and the whole database should go back to just before it. Everything
written after that moment is lost from the app (it stays on the old instance).

1. Run [Prerequisites](#prerequisites).
2. Find the moment just before the bad change (logs, user report). Times are UTC (IST minus 5:30).
   Check it is inside the restore window:

   ```bash
   aws rds describe-db-instance-automated-backups --db-instance-identifier $SRC \
     --query "DBInstanceAutomatedBackups[0].RestoreWindow"
   ```

3. Restore to a new instance:

   ```bash
   NEW=steamx-pitr-$(date -u +%m%d-%H%M)
   aws rds restore-db-instance-to-point-in-time \
     --source-db-instance-identifier $SRC --target-db-instance-identifier $NEW \
     --restore-time 2026-12-19T08:15:00Z \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG Key=purpose,Value=restore
   aws rds wait db-instance-available --db-instance-identifier $NEW   # times out after 30 min: run again
   NEW_HOST=$(q $NEW Endpoint.Address); echo $NEW_HOST
   ```

4. [Verify a database](#verify-a-database): compare `$SRC_HOST` and `$NEW_HOST`.
5. [Switch the API](#switch-the-api-to-another-instance) with `TARGET_HOST=$NEW_HOST`.
6. Recover files deleted since the restore point. [Run a read-only query](#run-a-read-only-query) on
   the **old** instance, then undelete each key with [use case 7](#use-case-7-recover-an-s3-file):

   ```sh
   node /tmp/query.cjs <SRC_HOST> "SELECT object_key, is_prefix FROM storage_cleanup_queue WHERE done_at > '2026-12-19T08:15:00Z'"
   ```

7. **If something is wrong:** [switch the API](#switch-the-api-to-another-instance) back with
   `TARGET_HOST=$SRC_HOST`, then [delete the restored instance](#delete-a-database-instance) with
   `TO_DELETE=$NEW`, option A. Stop here.
8. **Make it permanent.** Rename so the restored instance becomes `steamx`, which CDK and the
   alarms track by name. Until this is done, run no Foundation deploy.

   > ⚠️ **Downtime.** The first rename does not affect the API. The second rename removes the
   > hostname the API uses (`$NEW_HOST`), so **the app is down from the second rename until the
   > restart below finishes**. Not measured yet; expect several minutes. Do it at a low-traffic
   > time and tell users first.

   ```bash
   # A rename applies about a minute later; the until-loop waits for the new name to exist.
   aws rds modify-db-instance --db-instance-identifier $SRC --new-db-instance-identifier steamx-old --apply-immediately
   until aws rds describe-db-instances --db-instance-identifier steamx-old >/dev/null 2>&1; do sleep 15; done
   aws rds wait db-instance-available --db-instance-identifier steamx-old
   aws rds modify-db-instance --db-instance-identifier $NEW --new-db-instance-identifier $SRC --apply-immediately
   until aws rds describe-db-instances --db-instance-identifier $SRC >/dev/null 2>&1; do sleep 15; done
   aws rds wait db-instance-available --db-instance-identifier $SRC
   ```

   Then:
   1. [Switch the API](#switch-the-api-to-another-instance) with `TARGET_HOST=$SRC_HOST` (the
      `steamx` endpoint now belongs to the restored instance).
   2. [Match the config after a restore](#match-the-config-after-a-restore).

9. **Cleanup: delete the old instance, not the restored one.** After a week without problems,
   [delete a database instance](#delete-a-database-instance) with `TO_DELETE=steamx-old`. Use option
   B if you may want the writes it holds from after the restore point, otherwise option A.

## Use case 2: Restore the database from a snapshot

When you need the exact state of a manual snapshot (pre-migration snapshot, or a point older than
the restore window). Everything written after the snapshot is lost from the app.

1. Run [Prerequisites](#prerequisites).
2. Pick the snapshot and set it:

   ```bash
   aws rds describe-db-snapshots --db-instance-identifier $SRC \
     --query "DBSnapshots[].[DBSnapshotIdentifier,SnapshotType,SnapshotCreateTime]" --output table
   SNAP=<snapshot id>
   ```

3. Restore to a new instance:

   ```bash
   NEW=steamx-restore-$(date -u +%m%d-%H%M)
   aws rds restore-db-instance-from-db-snapshot \
     --db-instance-identifier $NEW --db-snapshot-identifier $SNAP \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG Key=purpose,Value=restore
   aws rds wait db-instance-available --db-instance-identifier $NEW   # times out after 30 min: run again
   NEW_HOST=$(q $NEW Endpoint.Address); echo $NEW_HOST
   ```

4. [Verify a database](#verify-a-database): compare `$SRC_HOST` and `$NEW_HOST`.
5. [Switch the API](#switch-the-api-to-another-instance) with `TARGET_HOST=$NEW_HOST`.
6. Recover files deleted since the snapshot: step 6 of [use case 1](#use-case-1-restore-the-database-to-a-point-in-time),
   with the snapshot time.
7. **If something is wrong:** [switch the API](#switch-the-api-to-another-instance) back with
   `TARGET_HOST=$SRC_HOST`, then [delete the restored instance](#delete-a-database-instance) with
   `TO_DELETE=$NEW`, option A. Stop here.
8. **Make it permanent:** step 8 of [use case 1](#use-case-1-restore-the-database-to-a-point-in-time)
   (renames, switch back to `$SRC_HOST`, match the config).
9. **Cleanup.** After a week without problems:
   1. [Delete a database instance](#delete-a-database-instance) with `TO_DELETE=steamx-old`
      (option B to keep its later writes, otherwise A).
   2. If the snapshot is no longer needed, [delete it](#delete-a-manual-snapshot) with
      `SNAP_TO_DELETE=$SNAP`.

## Use case 3: The live database was deleted

> ⚠️ **Downtime:** the app is down from the deletion until the restore and restart below finish.

### Check that it is really deleted

```bash
export AWS_REGION=ap-south-1 MSYS_NO_PATHCONV=1
aws rds describe-db-instances --db-instance-identifier steamx --query "DBInstances[0].DBInstanceStatus" --output text
```

| Result               | Meaning                                                                              |
| -------------------- | ------------------------------------------------------------------------------------ |
| `DBInstanceNotFound` | Deleted. Continue below.                                                             |
| `deleting`           | Being deleted; it cannot be stopped. Wait until `DBInstanceNotFound`, then continue. |
| `stopped`            | Not deleted. Run `pnpm infra:start --staging`.                                       |
| `available`          | The database is fine. Look elsewhere ([Alarms](./alarms.md)).                        |

Also check the Foundation stack still exists:
`aws cloudformation describe-stacks --stack-name SteamxStagingFoundation --query "Stacks[0].StackStatus"`.
If it is gone, stop: rebuilding the stack is not covered here; escalate to the infra owner.

Who deleted it and when: CloudTrail console → **Event history** → Event name `DeleteDBInstance`.

### Find what can be restored

Best option first:

```bash
# a) Retained automated backups: point-in-time restore up to a few minutes before deletion
aws rds describe-db-instance-automated-backups --db-instance-identifier steamx \
  --query "DBInstanceAutomatedBackups[].[Status,RestoreWindow.LatestTime,DBInstanceAutomatedBackupsArn]" --output text
# b) Final snapshot (taken on deletion where dbFinalSnapshotOnDelete is true) and manual snapshots
aws rds describe-db-snapshots --db-instance-identifier steamx --snapshot-type manual \
  --query "DBSnapshots[].[DBSnapshotIdentifier,SnapshotCreateTime]" --output table
```

Nothing in either list (normal for staging, which deletes backups with the instance): the data is
lost. Rebuilding staging empty is a decision for the infra owner.

### Restore under the same name

The name `steamx` is free now. Restoring under it gives the old endpoint back, so the secret needs
no change.

1. Read the network settings from the stack (the live instance is gone, so the normal setup fails):

   ```bash
   FOUNDATION=SteamxStagingFoundation; CLUSTER=steamx-staging
   r() { aws cloudformation describe-stack-resources --stack-name $FOUNDATION --query "StackResources[?$1].PhysicalResourceId" --output text; }
   SUBNETS=$(r "ResourceType=='AWS::RDS::DBSubnetGroup'")
   PARAMS=$(r "ResourceType=='AWS::RDS::DBParameterGroup'")
   SG=$(r "ResourceType=='AWS::EC2::SecurityGroup' && contains(LogicalResourceId,'DatabaseSecurityGroup')")
   # From infra/lib/environments/<env>.ts: dbInstanceType (with "db." in front), dbMaxAllocatedStorageGb, envName
   CLASS=db.t4g.micro; MAX_STORAGE=25; ENV_TAG=staging
   q() { aws rds describe-db-instances --db-instance-identifier "$1" --query "DBInstances[0].$2" --output text; }
   echo "$SUBNETS | $SG | $PARAMS | $CLASS"   # none of these may be empty
   ```

2. Restore with **one** of these:

   ```bash
   # a) From retained automated backups (ARN from the list above)
   aws rds restore-db-instance-to-point-in-time \
     --source-db-instance-automated-backups-arn <arn> --target-db-instance-identifier steamx \
     --use-latest-restorable-time \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG

   # b) From a snapshot
   aws rds restore-db-instance-from-db-snapshot \
     --db-instance-identifier steamx --db-snapshot-identifier <snapshot id> \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG
   ```

3. Wait: `aws rds wait db-instance-available --db-instance-identifier steamx` (times out after
   30 min: run again).
4. Restart the API so it reconnects:

   ```bash
   aws ecs update-service --cluster $CLUSTER --service api --force-new-deployment
   aws ecs wait services-stable --cluster $CLUSTER --services api
   ```

5. [Verify a database](#verify-a-database) (first run only; there is no second instance to compare
   with), then sign in at `https://learn.<domain>` and open a lesson.
6. [Match the config after a restore](#match-the-config-after-a-restore). Turn on deletion
   protection now even on staging if you want to stop it happening again before the cause is fixed.
7. **Cleanup.** Keep the snapshot or retained backups you restored from for a week, then remove them
   with [Delete a manual snapshot](#delete-a-manual-snapshot) or
   `aws rds delete-db-instance-automated-backup --dbi-resource-id <id>`.

## Use case 4: Look up old data without switching

When you need to see or copy what some rows looked like earlier, e.g. a lesson a teacher deleted
by mistake. The live app is not touched.

1. Run [Prerequisites](#prerequisites).
2. Restore a copy with **one** of these:

   ```bash
   NEW=steamx-lookup-$(date -u +%m%d-%H%M)
   # a) At a moment (UTC, inside the restore window)
   aws rds restore-db-instance-to-point-in-time \
     --source-db-instance-identifier $SRC --target-db-instance-identifier $NEW \
     --restore-time 2026-12-19T08:15:00Z \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG Key=purpose,Value=restore
   # b) From a snapshot
   aws rds restore-db-instance-from-db-snapshot \
     --db-instance-identifier $NEW --db-snapshot-identifier <snapshot id> \
     --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
     --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az \
     --max-allocated-storage $MAX_STORAGE --copy-tags-to-snapshot \
     --tags Key=project,Value=steamx Key=environment,Value=$ENV_TAG Key=purpose,Value=restore
   ```

   ```bash
   aws rds wait db-instance-available --db-instance-identifier $NEW   # times out after 30 min: run again
   NEW_HOST=$(q $NEW Endpoint.Address); echo $NEW_HOST
   ```

3. Look up the rows: [Run a read-only query](#run-a-read-only-query) with `<NEW_HOST>`. Run the
   same query with `<SRC_HOST>` to see what changed.
4. Put the data back through the app (admin or teacher screens), or with a reviewed script or
   migration. Never edit live tables by hand.
5. **Cleanup.** [Delete a database instance](#delete-a-database-instance) with `TO_DELETE=$NEW`,
   option A.

## Use case 5: Before a risky migration

A migration is risky if it drops or renames anything, rewrites data, or adds a constraint existing
rows may break. Migrations run when the container starts and are not rolled back automatically.

1. Run [Prerequisites](#prerequisites).
2. [Take a manual snapshot](#take-a-manual-snapshot), using
   `SNAP=steamx-premigrate-<migration name>` instead of the default name. Wait until it is available.
3. Merge and let the deploy run. Watch it finish (Actions → Backend deploy; ECS service stable).
4. If the migration fails, go to [use case 6](#use-case-6-after-a-failed-migration).
5. **Cleanup.** After the release has run cleanly for a week,
   [delete the snapshot](#delete-a-manual-snapshot) with `SNAP_TO_DELETE=steamx-premigrate-<migration name>`.

## Use case 6: After a failed migration

The old tasks keep serving while the new ones fail. Check the API logs for the migration error first.

**Nothing was applied** (the migration failed before changing anything):

1. [Open a shell in the API task](#open-a-shell-in-the-api-task) and mark it rolled back. The shell
   has no `DATABASE_URL` (the entrypoint builds it only for the app), so build it first:

   ```sh
   cd /app
   export DATABASE_URL="postgresql://$(node -p 'encodeURIComponent(process.env.DB_USERNAME)'):$(node -p 'encodeURIComponent(process.env.DB_PASSWORD)')@$DB_HOST:$DB_PORT/steamx?sslmode=verify-full"
   ./node_modules/.bin/prisma migrate resolve --rolled-back <name>
   exit
   ```

2. Fix forward with a new migration ([deployment rollback](./deployment.md#rollback)). No cleanup.

**Half-applied, or applied but wrong:**

1. Run [Prerequisites](#prerequisites).
2. Set `SNAP=steamx-premigrate-<migration name>` (from [use case 5](#use-case-5-before-a-risky-migration)).
   No snapshot? Use [use case 1](#use-case-1-restore-the-database-to-a-point-in-time) step 3 with a
   time just before the deploy.
3. Restore it: step 3 of [use case 2](#use-case-2-restore-the-database-from-a-snapshot).
4. [Verify a database](#verify-a-database).
5. Set `TARGET_HOST=$NEW_HOST` and change the secret `host` (steps 1-2 of
   [Switch the API](#switch-the-api-to-another-instance)), but **do not** force a new deployment.
6. Run **Actions → Backend deploy** with `image_tag` set to the last good SHA. Its tasks find their
   migrations already applied and start on the restored database. Then do the check in step 4 of
   [Switch the API](#switch-the-api-to-another-instance).
7. Writes since the snapshot are lost unless copied by hand from the old instance.
8. **Make it permanent and clean up:** steps 8 and 9 of [use case 1](#use-case-1-restore-the-database-to-a-point-in-time).

## Use case 7: Recover an S3 file

A delete only hides a file behind a delete marker. The old version stays for **30 days**, then it is
gone for good. No cleanup is needed.

1. Set the region and bucket (`MediaBucketName` for asset files, `UploadsBucketName` for submissions):

   ```bash
   export AWS_REGION=ap-south-1
   BUCKET=$(aws cloudformation describe-stacks --stack-name SteamxStagingFoundation \
     --query "Stacks[0].Outputs[?OutputKey=='UploadsBucketName'].OutputValue" --output text)
   ```

2. See the file's versions:

   ```bash
   KEY=submissions/<schoolId>/<submissionId>/<itemId>/<uuid>.pdf
   aws s3api list-object-versions --bucket $BUCKET --prefix "$KEY" \
     --query "{versions:Versions[].[VersionId,LastModified],markers:DeleteMarkers[].VersionId}"
   ```

3. Bring it back.
   - Deleted: remove the delete marker.

     ```bash
     aws s3api delete-object --bucket $BUCKET --key "$KEY" --version-id <marker-version-id>
     ```

   - Overwritten: copy the old version back on top.

     ```bash
     aws s3api copy-object --bucket $BUCKET --key "$KEY" --copy-source "$BUCKET/$KEY?versionId=<old-version-id>"
     ```

   - A whole folder (an asset, a school's submissions):

     ```bash
     PREFIX=submissions/<schoolId>/
     aws s3api list-object-versions --bucket $BUCKET --prefix "$PREFIX" \
       --query "DeleteMarkers[?IsLatest].[Key,VersionId]" --output text |
     while read -r key version; do
       [ "$key" = "None" ] && continue
       aws s3api delete-object --bucket $BUCKET --key "$key" --version-id "$version"
     done
     ```

4. Check: `aws s3 cp s3://$BUCKET/$KEY ./check-file`.

## Reference

### What is backed up

| Copy                  | Kept for                                                        | Restores to                 |
| --------------------- | --------------------------------------------------------------- | --------------------------- |
| RDS automated backups | `dbBackupRetentionDays` (staging 1 day)                         | Any second in that window   |
| RDS manual snapshots  | Until deleted, even after the instance is gone                  | When the snapshot was taken |
| RDS final snapshot    | Taken when CloudFormation deletes the instance (protected envs) | The moment of deletion      |
| S3 versions           | 30 days after delete or overwrite (pending uploads: 1 day)      | Any earlier version         |

Settings per environment: [Infrastructure](../infrastructure.md#data-protection-and-backups).

### What cannot be recovered

- Database changes older than the backup window, unless a manual snapshot covers them.
- Writes made after the chosen restore point.
- S3 versions older than 30 days, including a purged school's files.
- Anything removed by `infra:destroy-data` while `protectData` is false (no final snapshot;
  backups and bucket versions are deleted).
- A region-wide outage: there are no cross-region copies.

Not regenerable: original asset uploads and submission files. Regenerable: the SPA (re-run the
frontend deploy) and HLS video (re-upload the original).

### RTO and RPO (measured on staging)

| Measure                 | Value                                                    |
| ----------------------- | -------------------------------------------------------- |
| RPO (data you can lose) | Point-in-time: ~5 minutes. Snapshot: since the snapshot. |
| RTO (time to be back)   | _to be filled from the staging restore timings_          |
