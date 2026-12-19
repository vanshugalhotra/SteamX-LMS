# Backup and restore runbook

Use this to recover database data (bad data change, failed migration, purge by mistake) or a deleted
S3 file. A restore always creates a **new** instance beside the live one. Never restore over, rename,
or delete the live `steamx` instance during recovery. Settings: [Infrastructure](../infrastructure.md#data-protection-and-backups).

## What exists

| Copy                  | Kept for                                                                          | Restores to                               |
| --------------------- | --------------------------------------------------------------------------------- | ----------------------------------------- |
| RDS automated backups | `dbBackupRetentionDays` (staging 1 day)                                           | Any second in that window (point-in-time) |
| RDS manual snapshots  | Until someone deletes them, even after the instance is gone                       | The moment the snapshot was taken         |
| RDS final snapshot    | Taken when CloudFormation deletes the instance, only if `dbFinalSnapshotOnDelete` | The moment of deletion                    |
| S3 object versions    | 30 days after a file is deleted or replaced (pending submission uploads: 1 day)   | Any earlier version of that file          |

Not regenerable: original asset uploads (`media/assets/<id>/<fileId>/original/...`) and submission
files (`uploads`). Regenerable: the SPA (re-run the frontend deploy) and HLS output (re-upload the
original file).

## Before you start

- AWS CLI v2, the [Session Manager plugin](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html)
  (needed for ECS Exec) and a bash shell (Git Bash on Windows). Commands below are bash.
- Your AWS identity needs: `rds:CreateDBSnapshot`, `rds:RestoreDBInstanceFromDBSnapshot`,
  `rds:RestoreDBInstanceToPointInTime`, `rds:AddTagsToResource`, `rds:Describe*`,
  `rds:DeleteDBInstance`, `rds:DeleteDBSnapshot`, `rds:DeleteDBInstanceAutomatedBackup`,
  `ecs:ListTasks`, `ecs:ExecuteCommand`, `ecs:UpdateService`, `ecs:DescribeServices`,
  `cloudformation:DescribeStacks`, `secretsmanager:GetSecretValue`, `secretsmanager:PutSecretValue`,
  and for S3 `s3:ListBucketVersions`, `s3:GetObjectVersion`, `s3:DeleteObjectVersion`, `s3:PutObject`.
  CDK defines no role for this; an account admin has all of them.
- Write down the start time of every phase. RTO below comes from these timings.

```bash
export AWS_REGION=ap-south-1 MSYS_NO_PATHCONV=1   # MSYS_NO_PATHCONV stops Git Bash rewriting /bin/sh
ENV=staging; SRC=steamx; CLUSTER=steamx-$ENV; FOUNDATION=SteamxStagingFoundation
q() { aws rds describe-db-instances --db-instance-identifier "$1" --query "DBInstances[0].$2" --output text; }
SUBNETS=$(q $SRC DBSubnetGroup.DBSubnetGroupName)
SG=$(q $SRC "VpcSecurityGroups[0].VpcSecurityGroupId")
PARAMS=$(q $SRC "DBParameterGroups[0].DBParameterGroupName")
CLASS=$(q $SRC DBInstanceClass)
SRC_HOST=$(q $SRC Endpoint.Address)
echo "$SUBNETS $SG $PARAMS $CLASS $SRC_HOST"
```

The restored instance must use the same subnet group (isolated subnets), security group (reachable
only from API tasks) and parameter group (`rds.force_ssl`). The restore flags below pass all three.

## 1. Restore from a snapshot

Take a manual snapshot (drill, or before a risky migration), or pick an existing one:

```bash
SNAP=steamx-manual-$(date -u +%Y%m%d-%H%M)
aws rds create-db-snapshot --db-instance-identifier $SRC --db-snapshot-identifier $SNAP
aws rds wait db-snapshot-available --db-snapshot-identifier $SNAP
# Existing snapshots:
aws rds describe-db-snapshots --db-instance-identifier $SRC \
  --query "DBSnapshots[].[DBSnapshotIdentifier,SnapshotType,SnapshotCreateTime,Status]" --output table
```

Restore it into a new instance:

```bash
NEW=steamx-restore-$(date -u +%m%d-%H%M)
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier $NEW --db-snapshot-identifier $SNAP \
  --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
  --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az --tags Key=purpose,Value=restore
aws rds wait db-instance-available --db-instance-identifier $NEW   # gives up after 30 min; run it again
NEW_HOST=$(q $NEW Endpoint.Address); echo $NEW_HOST
```

Encryption, database name and credentials come from the snapshot, so the API's existing username
and password work on the new instance.

## 2. Restore to a point in time

```bash
aws rds describe-db-instance-automated-backups --db-instance-identifier $SRC \
  --query "DBInstanceAutomatedBackups[0].RestoreWindow"     # earliest and latest restorable time
NEW=steamx-pitr-$(date -u +%m%d-%H%M)
aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier $SRC \
  --target-db-instance-identifier $NEW --restore-time 2026-12-19T08:15:00Z \
  --db-instance-class $CLASS --db-subnet-group-name $SUBNETS --vpc-security-group-ids $SG \
  --db-parameter-group-name $PARAMS --no-publicly-accessible --no-multi-az --tags Key=purpose,Value=restore
aws rds wait db-instance-available --db-instance-identifier $NEW
NEW_HOST=$(q $NEW Endpoint.Address); echo $NEW_HOST
```

- Times are UTC (IST minus 5:30). Pick a moment just before the bad change; check logs for it.
  `--use-latest-restorable-time` instead of `--restore-time` takes the newest point (about 5 minutes
  behind live).
- If the source instance was deleted with retained backups (`protectData: true`), use
  `--source-db-instance-automated-backups-arn` from `aws rds describe-db-instance-automated-backups`
  instead of `--source-db-instance-identifier`.

## 3. Verify the restored instance

The database is private, so use ECS Exec into a running API task. The task already has the database
user and password (`DB_USERNAME`, `DB_PASSWORD`), the RDS CA bundle and the `pg` driver, and the
database security group admits it. No psql and no image change are needed.

```bash
TASK=$(aws ecs list-tasks --cluster $CLUSTER --service-name api --query "taskArns[0]" --output text)
aws ecs execute-command --cluster $CLUSTER --task $TASK --container api --interactive --command "/bin/sh"
```

If the service is at 0 tasks, run `pnpm staging:start` first. In the task shell, check `echo $DB_HOST`
prints the live endpoint, then paste:

```sh
cat > /tmp/restore-check.cjs <<'EOF'
// Read-only counts used to compare a restored database with its source.
const { Client } = require('/app/node_modules/pg');
const TABLES = ['users', 'schools', 'deliveries', 'delivery_enrollments', 'submissions', 'assets',
  'lesson_blocks', 'storage_cleanup_queue'];
(async () => {
  const client = new Client({ host: process.argv[2] || process.env.DB_HOST, port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: 'steamx', ssl: true });
  await client.connect();
  await client.query('BEGIN READ ONLY');
  console.log('host', process.argv[2] || process.env.DB_HOST, 'at', new Date().toISOString());
  for (const table of TABLES) {
    const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table}`);
    console.log(table.padEnd(24), rows[0].n);
  }
  const latest = await client.query(`SELECT migration_name, finished_at FROM _prisma_migrations
    WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`);
  const unfinished = await client.query(`SELECT count(*)::int AS n FROM _prisma_migrations
    WHERE finished_at IS NULL AND rolled_back_at IS NULL`);
  console.log('latest migration', latest.rows[0]?.migration_name, latest.rows[0]?.finished_at?.toISOString());
  console.log('unfinished migrations', unfinished.rows[0].n);
  await client.query('ROLLBACK');
  await client.end();
})().catch((error) => { console.error(error.message); process.exit(1); });
EOF
node /tmp/restore-check.cjs                       # live instance
node /tmp/restore-check.cjs <NEW_HOST>            # restored instance
```

Pass when: both connect over TLS, the latest migration matches, unfinished migrations is 0, and the
counts match (snapshot restore with no writes since), or differ only by writes made after the restore
point. Type `exit` to leave the shell.

## 4. Point the API at the restored instance (cut-over) and roll back

The API builds its connection from the `host` and `port` in the database secret when a task starts.

1. Note the live host for rollback: `echo $SRC_HOST`.
2. Get the secret: `aws cloudformation describe-stacks --stack-name $FOUNDATION --query "Stacks[0].Outputs[?OutputKey=='DatabaseCredentialsSecretArn'].OutputValue" --output text`.
3. In the console, **Secrets Manager → that secret → Retrieve secret value → Edit**, change only
   `host` to `$NEW_HOST`, and save. Do not change username or password.
4. Start new tasks: `aws ecs update-service --cluster $CLUSTER --service api --force-new-deployment`,
   then `aws ecs wait services-stable --cluster $CLUSTER --services api`. New tasks run
   `prisma migrate deploy` against the restored database on start. If you restored to before a bad
   migration, redeploy the previous image instead (see section 6) or the migration runs again.
5. Login check: sign in at `https://learn.<domain>` with a known account and open a lesson. ECS Exec
   into a new task and confirm `echo $DB_HOST` shows `$NEW_HOST`.

Old tasks keep writing to the old instance until they stop, so writes made after the restore point
stay only there. **Rollback:** put `host` back to `$SRC_HOST` and repeat step 4.

The restored instance is not managed by CDK. Run no Foundation deploy until it is made permanent: in
a quiet window, rename the old instance to `steamx-old` and the restored one to `steamx`
(`aws rds modify-db-instance --new-db-instance-identifier ... --apply-immediately`), set the secret
`host` back to the `steamx` endpoint, force a new deployment, then run `pnpm staging:deploy foundation`
and check the instance matches the config (backup retention, window, deletion protection).

## 5. Clean up

Delete scratch instances and snapshots when you are done; they bill like the live instance. Run the
first two commands once per scratch instance (the snapshot restore and the point-in-time restore).

```bash
aws rds delete-db-instance --db-instance-identifier $NEW --skip-final-snapshot --delete-automated-backups
aws rds wait db-instance-deleted --db-instance-identifier $NEW
aws rds delete-db-snapshot --db-snapshot-identifier $SNAP
# Confirm: only steamx, no manual snapshots you made, no leftover retained backups.
aws rds describe-db-instances --query "DBInstances[].DBInstanceIdentifier" --output text
aws rds describe-db-snapshots --snapshot-type manual --query "DBSnapshots[].DBSnapshotIdentifier" --output text
aws rds describe-db-instance-automated-backups --query "DBInstanceAutomatedBackups[].[DBInstanceIdentifier,Status]" --output text
```

## 6. Before a risky migration, and after a failed one

A migration is risky if it drops or renames anything, rewrites data, or adds a constraint existing
rows might break. Migrations run when the container starts and are not rolled back automatically.

- **Before:** take a manual snapshot named `steamx-premigrate-<migration>` (section 1) and wait until
  it is available, then merge. Delete it once the release has run cleanly for a week.
- **Failed, nothing applied:** the old tasks keep serving. Follow the
  [deployment rollback](./deployment.md#rollback): `prisma migrate resolve --rolled-back <name>` and
  fix forward with a new migration.
- **Failed half-way, or applied but wrong:** restore the pre-migration snapshot beside (section 1),
  verify it (section 3), set the secret `host` to it (section 4, steps 1-3), then run **Actions →
  Backend deploy** with `image_tag` set to the last good SHA. Those tasks find their migrations
  already applied and start. Writes since the snapshot are lost unless copied by hand.

## S3: recover a deleted or overwritten file

The app never overwrites keys and deletes only through the cleanup queue, so a delete adds a delete
marker and the old version stays for 30 days.

```bash
BUCKET=$(aws cloudformation describe-stacks --stack-name $FOUNDATION --query "Stacks[0].Outputs[?OutputKey=='UploadsBucketName'].OutputValue" --output text)
KEY=submissions/<schoolId>/<submissionId>/<itemId>/<uuid>.pdf
aws s3api list-object-versions --bucket $BUCKET --prefix "$KEY" \
  --query "{versions:Versions[].[VersionId,IsLatest,LastModified],markers:DeleteMarkers[].[VersionId,IsLatest]}"
aws s3api delete-object --bucket $BUCKET --key "$KEY" --version-id <delete-marker-version-id>   # deleted
aws s3api copy-object --bucket $BUCKET --key "$KEY" --copy-source "$BUCKET/$KEY?versionId=<old-version-id>"   # overwritten
```

Removing the delete marker makes the previous version current again; download it to check. For a
whole prefix (an asset, a school's submissions):

```bash
aws s3api list-object-versions --bucket $BUCKET --prefix "$PREFIX" \
  --query "DeleteMarkers[?IsLatest].[Key,VersionId]" --output text |
while read -r key version; do
  [ "$key" = "None" ] && continue
  aws s3api delete-object --bucket $BUCKET --key "$key" --version-id "$version"
done
```

After a database restore, rows may point at files the cleanup drain deleted after the restore point.
On the **old** instance, `SELECT object_key, is_prefix FROM storage_cleanup_queue WHERE done_at > '<restore time>'`
lists them; undelete each with the commands above.

After 30 days the old version is removed by the lifecycle rule and the file is gone for good.
Downloads of it then fail even if the database row exists.

## What cannot be recovered

- Database changes older than the backup window, unless a manual snapshot covers them.
- Writes made after the chosen restore point (they stay on the old instance; copy by hand).
- S3 versions more than 30 days old, pending uploads more than 1 day old, and a purged school's files
  after 30 days. A purged school needs both a database restore within the window and S3 undelete.
- Anything removed with `protectData: false` by `staging:destroy-data`: the instance is deleted with
  no final snapshot and its automated backups, and buckets are emptied, versions included.
- A region-wide loss: there are no cross-region copies (excluded by the SRS).

## RTO and RPO (from the staging drill)

| Measure | Value                                                                                   |
| ------- | --------------------------------------------------------------------------------------- |
| RPO     | Point-in-time: about 5 minutes of writes. Snapshot only: everything since the snapshot. |
| RTO     | _Fill in from the drill: access + restore + verify + cut-over._                         |

## Drill record

Run on staging: sections 1, 3, 2, 3, 4 (login and rollback), 5, then the S3 recovery on a test file.

| Item                                 | Value                    |
| ------------------------------------ | ------------------------ |
| Date (UTC) / operator                | _to fill_                |
| Get access (credentials, ECS Exec)   | _min_                    |
| Manual snapshot                      | _min_                    |
| Restore from snapshot                | _min_                    |
| Verify counts (source vs restored)   | _min, result_            |
| Point-in-time restore                | _min, restore time used_ |
| Cut-over, login check, rollback      | _min, result_            |
| Cleanup confirmed (section 5 output) | _yes/no_                 |
| S3 delete and recover                | _min, result_            |
| Problems and fixes to this runbook   | _notes_                  |
