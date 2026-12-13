# Deployment runbook

Prerequisites: AWS CLI configured for the target account, Docker with buildx, pnpm, Node ≥24.

Infra commands load settings from the repository-root `.env` file; no per-shell environment setup is needed.

## Deploy from scratch (new account)

```powershell
# 1. Install infra dependencies
pnpm infra:install

# 2. Bootstrap CDK in both regions
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/ap-south-1
pnpm --dir infra exec cdk bootstrap aws://ACCOUNT_ID/us-east-1

# 3. Deploy all stacks
pnpm --dir infra staging:deploy all

# 4. Set ADMIN_STEAMX_ID and ADMIN_PASSWORD in apps/backend/.env,
#    optionally set ADMIN_NAME, then create the first staging admin.
pnpm staging:create-admin
```

If local development needs direct S3 or MediaConvert access, use this instead of step 3:

```powershell
pnpm --dir infra staging:deploy all --local-dev
```

The flag is off by default. It adds localhost bucket CORS origins and creates a scoped
`steamx-<env>-local-dev` IAM user. CDK does not create access keys; create them manually in the AWS
console. For backend operations against AWS, set the relevant Foundation bucket outputs and region
in the local backend environment. Static access keys are optional; use the AWS SDK credential chain
(for example, `AWS_PROFILE`) when possible:

```text
S3_MEDIA_BUCKET=<MediaBucketName>
S3_UPLOADS_BUCKET=<UploadsBucketName>
AWS_REGION=ap-south-1
```

Without those values, the backend starts with local placeholder bucket names and does not have
working access to deployed AWS resources. Set MediaConvert and CloudFront settings only when using
those features locally. Production's ECS task definition supplies the AWS and playback settings, and
the task role supplies AWS credentials; no static AWS keys are needed. The CloudFront private key is
injected from Secrets Manager rather than stored in a plain-text `.env`.

## Deploy a backend code change

CI is the normal staging backend deployment path. After a successful CI run for a push to `main`,
the backend workflow checks out that exact commit, builds and pushes its ARM64 image if needed,
then deploys and verifies it. A manual run is available from **Actions → Backend deploy (staging)**.
An optional `image_tag` must already exist in ECR and is intended for a rollback.

The workflow pushes or reuses the image even when it cannot deploy. If the App stack is down or
the ECS service has `desiredCount: 0`, it skips deployment and reports which command to run:
`pnpm staging:deploy app` for a down App stack, or `pnpm staging:start` for stopped staging.
Re-run the workflow after bringing staging up.

`staging:deploy app` is the manual path for App-stack infrastructure changes and deploying the
backend image built from the current local checkout. It does not configure local-development IAM
access or bucket CORS; use `staging:deploy foundation --local-dev` for those:

```powershell
pnpm --dir infra staging:deploy app
```

This builds an ARM64 Docker image, tags it with the short git SHA, pushes to ECR (skips if the tag
already exists), then runs `cdk deploy`. CI-deployed task definitions are outside CloudFormation;
the next `staging:deploy app` replaces the CI task definition with the image tag from that local
checkout. Migrations run automatically at container startup.

### Release checklist: school purge

For a release that adds or updates `purge_school(uuid)`, verify the production app database role
has execute permission before serving traffic:

```sql
GRANT EXECUTE ON FUNCTION public.purge_school(uuid) TO <prod_app_role>;
```

The application fails startup if the connected role cannot execute `purge_school`. If a purge
request returns `SCHOOL_PURGE_PERMISSION_REQUIRED`, stop traffic and apply the grant with the
database administrator role, then restart or redeploy.

## Deploy frontend

1. Check for the account-wide GitHub OIDC provider:
   ```powershell
   aws iam list-open-id-connect-providers --query "OpenIDConnectProviderList[].Arn" --output text
   ```
   If `arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com` is absent,
   create it once:
   ```powershell
   aws iam create-open-id-connect-provider --url https://token.actions.githubusercontent.com --client-id-list sts.amazonaws.com --region us-east-1
   ```
2. Merge frontend changes to `main` to deploy to staging.
3. For a manual deploy, get `MediaBucketName`, `DistributionId`, and `AppUrl` from Foundation,
   then run:
   ```powershell
   $env:VITE_API_URL = "<AppUrl>"
   pnpm --dir apps/frontend build
   $MediaBucketName = "<MediaBucketName>"
   $DistributionId = "<DistributionId>"
   aws s3 sync apps/frontend/dist "s3://$MediaBucketName/spa/" --delete --cache-control "no-cache" --region ap-south-1
   aws cloudfront create-invalidation --distribution-id <DistributionId> --paths "/*"
   ```

## Stop staging

```powershell
pnpm --dir infra staging:stop
```

Scales ECS to 0 and stops RDS. The ALB and its public IPv4 addresses keep billing while
stopped, along with Secrets Manager secrets, ECR, WAF/CloudFront, RDS storage and backups,
S3 and CloudWatch storage. RDS automatically restarts after 7 days.

Use `staging:destroy` for anything longer than a short pause. Check AWS Cost Explorer for
actual costs.

## Restart staging

```powershell
pnpm --dir infra staging:start
```

Starts RDS, waits for available, restores ECS autoscaling, waits for service stable.

## Tear down staging

```powershell
# Remove the App stack (ECS, ALB) and stop RDS
pnpm --dir infra staging:destroy

# Remove Foundation (database, buckets, secrets — permanent data loss)
pnpm --dir infra staging:destroy-data

# Remove the Cert stack too (optional, usually leave it)
pnpm --dir infra staging:destroy-all
```

Each destructive step requires confirmation. `destroy-data` refuses if the App stack still exists
or `protectData` is true.

## Staging command mapping

- **Up:** `pnpm staging:deploy app`
- **Down:** `pnpm staging:destroy`

## Rollback a bad deploy

ECS deployment circuit breaker is enabled — if the new task fails health checks, ECS
automatically rolls back to the previous task definition.

For a manual rollback, run **Backend deploy (staging)** with `image_tag` set to the previous
commit's short SHA. The image must still exist in ECR.

If a migration makes startup fail, the circuit breaker rolls back the deployment and old tasks
continue serving. Fix forward with a new backward-compatible migration. If Prisma recorded a failed
migration, use ECS Exec in a running API task to run `prisma migrate resolve --rolled-back
<migration_name>` or `prisma migrate resolve --applied <migration_name>`, choosing the option
that matches the actual database state. Do not edit migration history to conceal a partial change.
Migrations must remain backward-compatible: expand first, contract in a later release.

## Production status

Production is not deployed or configured. At go-live, create a reviewer-protected `production`
GitHub environment and its own deploy role. Add a pre-deploy RDS snapshot and 14-day point-in-time
recovery as tracked by INFRA-16.

## Password reset for an admin

See [admin-recovery.md](admin-recovery.md).
