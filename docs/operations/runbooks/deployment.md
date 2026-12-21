# Deployment runbook (staging)

Needs the AWS CLI for the target account, Docker with buildx, pnpm and Node 24+. Infra scripts read
settings from the repository-root `.env`. What gets deployed: [Infrastructure](../infrastructure.md).

## Normal path

- **Backend:** merge to `main`. After CI passes, `.github/workflows/backend-deploy.yml` builds the
  ARM64 image for that commit, pushes it to ECR and updates ECS. Migrations run when the container
  starts. If the App stack is down or the service is at `desiredCount: 0`, the workflow pushes the
  image but skips the deploy and says which command to run. Bring staging up, then re-run it.
- **Frontend:** after CI passes on `main`, `frontend-deploy.yml` builds that commit. It syncs `dist/` to
  `media/spa/` with `--delete` and invalidates CloudFront. A tab that is already open may hit a 404
  on a deleted chunk; reloading fixes it.

## First deploy (new account)

```powershell
pnpm infra:install
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/ap-south-1
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/us-east-1
# Create the CloudFront signing secret first: cloudfront-media-signing-key.md
pnpm staging:deploy all            # add --local-dev for direct S3/MediaConvert access from a laptop
# Set ADMIN_STEAMX_ID, ADMIN_PASSWORD (optional ADMIN_NAME) in apps/backend/.env, then:
pnpm staging:create-admin
```

Confirm the SNS subscription email that each `STEAMX_ALERT_EMAILS` address receives
([Alarms](./alarms.md#setup)). Then set the GitHub `staging` environment variables `AWS_BACKEND_ROLE_ARN` and
`AWS_FRONTEND_ROLE_ARN` from the Foundation outputs `BackendDeployRoleArn` and
`FrontendDeployRoleArn`. Create the account-wide GitHub OIDC provider once if it is missing:

```powershell
aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com
```

## Manual commands

| Command                                            | Use                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm staging:deploy [all\|cert\|foundation\|app]` | Infra changes. `app` builds and pushes the image from your local checkout, then runs `cdk deploy`. It refuses to run with uncommitted or untracked files, because the image is tagged with the HEAD sha. It replaces the task definition CI registered. It also starts RDS if it is stopped. |
| `pnpm staging:stop`                                | Scale ECS to 0, mute the `api-not-running` alarm, and stop RDS. The ALB, secrets, WAF and storage keep billing. RDS restarts by itself after 7 days.                                                                                                                                         |
| `pnpm staging:start`                               | Start RDS, restore autoscaling, wait until the service is stable, and unmute the alarm.                                                                                                                                                                                                      |
| `pnpm staging:destroy`                             | Destroy App and stop RDS. Use this for pauses longer than a few days.                                                                                                                                                                                                                        |
| `pnpm staging:destroy-data`                        | Destroy Foundation: **all data**, plus the signing secret. Refuses while App exists or `protectData` is true.                                                                                                                                                                                |
| `pnpm staging:destroy-all`                         | Also destroy EdgeProtection and Cert.                                                                                                                                                                                                                                                        |
| `pnpm --dir infra staging:media:smoke`             | Check that signed-cookie media access works.                                                                                                                                                                                                                                                 |
| `pnpm staging:create-admin [--reset]`              | Run admin-create as a one-off ECS task ([Admin recovery](./admin-recovery.md)).                                                                                                                                                                                                              |

Destructive commands ask for confirmation.

## Rollback

- If a new task fails its health check, the circuit breaker rolls back by itself, and the old tasks
  keep serving.
- To go back by hand, run **Actions → Backend deploy (staging)** with `image_tag` set to an earlier
  short SHA. The image must still be in ECR.
- Before a risky migration, take a manual snapshot ([Backup and restore](./backup-restore.md#use-case-5-before-a-risky-migration)).
- If a migration fails, the old tasks keep serving. Fix forward with a new migration. If Prisma
  recorded the migration as failed, use ECS Exec in a running task and run
  `prisma migrate resolve --rolled-back <name>` or `--applied <name>`, whichever matches the real
  database state. Never edit migration history.
- A new release must keep working while old tasks run against the new schema: expand first,
  contract in a later release.

## Release checklist

- **One-time, next staging infra deploy:** Foundation now owns the API log group
  `/steamx/<env>/api` (it was in App). Run `pnpm staging:destroy` first, then `pnpm staging:deploy all`;
  otherwise Foundation fails with "already exists" and rolls back. Remove this line afterwards.
- A release that adds or changes `purge_school(uuid)` needs the app role grant described in the
  [school purge runbook](./school-purge.md).
- A new environment variable: add it to the CDK task definition before you deploy the code that
  requires it ([Environment](../environment.md)).
