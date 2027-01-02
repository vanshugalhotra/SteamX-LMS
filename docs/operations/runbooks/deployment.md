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
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/ap-south-1 -c env=staging
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/us-east-1 -c env=staging
# Create the CloudFront signing secret first: cloudfront-media-signing-key.md
pnpm infra:deploy --staging all            # add --local-dev for direct S3/MediaConvert access from a laptop
# Set ADMIN_STEAMX_ID, ADMIN_PASSWORD (optional ADMIN_NAME) in apps/backend/.env, then:
pnpm infra:create-admin --staging
```

Confirm the SNS subscription email that each `STEAMX_ALERT_EMAILS` address receives
([Alarms](./alarms.md#setup)). Then set the GitHub `staging` environment variables `AWS_BACKEND_ROLE_ARN` and
`AWS_FRONTEND_ROLE_ARN` from the Foundation outputs `BackendDeployRoleArn` and
`FrontendDeployRoleArn`. Create the account-wide GitHub OIDC provider once if it is missing:

```powershell
aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com
```

## Manual commands

Every command names its environment with one flag (`--staging`, or any name in
`infra/lib/environments`); there is no default. Read-only previews: `pnpm infra:synth --<env>` and
`pnpm infra:diff --<env> [stack]`. Each prints what it will do and the account
your AWS credentials belong to, then asks you to type the environment name.

| Command                                                  | Use                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm infra:deploy --<env> [all\|cert\|foundation\|app]` | Infra changes. Refuses uncommitted or untracked files (the image is tagged with the HEAD sha). On a `protectData` env, HEAD must also be the tip of `origin/main`. `app` builds and pushes the image if it is not in ECR, then runs `cdk deploy`; it replaces the task definition CI registered and starts RDS if it is stopped. |
| `pnpm infra:stop --<env>`                                | Show the [maintenance page](./maintenance.md), scale ECS to 0, mute the `api-not-running` alarm, and stop RDS. The site is down. The ALB, secrets, WAF and storage keep billing. RDS restarts by itself after 7 days.                                                                                                            |
| `pnpm infra:start --<env>`                               | Start RDS, restore autoscaling, wait until the service is stable, and unmute the alarm. Maintenance stays on until you turn it off.                                                                                                                                                                                              |
| `pnpm infra:maintenance --<env> on\|off\|status`         | Show or remove the maintenance page ([Maintenance mode](./maintenance.md)).                                                                                                                                                                                                                                                      |
| `pnpm infra:destroy --<env>`                             | Destroy App and stop RDS; data is kept. Use this for pauses longer than a few days.                                                                                                                                                                                                                                              |
| `pnpm infra:destroy-data --<env>`                        | Destroy Foundation: **all data**, plus the signing secret. Refuses while App exists, and on any `protectData` env.                                                                                                                                                                                                               |
| `pnpm infra:destroy-all --<env>`                         | Also destroy EdgeProtection and Cert. Refuses on any `protectData` env.                                                                                                                                                                                                                                                          |
| `pnpm infra:create-admin --<env> [--reset]`              | Run admin-create as a one-off ECS task ([Admin recovery](./admin-recovery.md)).                                                                                                                                                                                                                                                  |

## Rollback

- If a new task fails its health check, the circuit breaker rolls back by itself, and the old tasks
  keep serving.
- To go back by hand, run **Actions → Backend deploy (staging)** with `image_tag` set to an earlier
  full commit SHA (`git rev-parse <commit>`). The image must still be in ECR. Images built before
  the switch to full SHAs keep their short tag; copy it from ECR.
- Before a risky migration, take a manual snapshot ([Backup and restore](./backup-restore.md#use-case-5-before-a-risky-migration)).
- If a migration fails, the old tasks keep serving. Fix forward with a new migration. If Prisma
  recorded the migration as failed, use ECS Exec in a running task and run
  `prisma migrate resolve --rolled-back <name>` or `--applied <name>`, whichever matches the real
  database state. Never edit migration history.
- A new release must keep working while old tasks run against the new schema: expand first,
  contract in a later release.

## Release checklist

- **One-time, next staging infra deploy:** Foundation now owns the API log group
  `/steamx/<env>/api` (it was in App). Run `pnpm infra:destroy --staging` first, then `pnpm infra:deploy --staging all`;
  otherwise Foundation fails with "already exists" and rolls back. Remove this line afterwards.
- A release that adds or changes `purge_school(uuid)` needs the app role grant described in the
  [school purge runbook](./school-purge.md).
- A new environment variable: add it to the CDK task definition before you deploy the code that
  requires it ([Environment](../environment.md)).
