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

## Stop staging (save cost)

```powershell
pnpm --dir infra staging:stop
```

Scales ECS to 0 and stops RDS. This leaves the App stack and ALB running, so
`staging:stop` does not eliminate all cost.

> [!NOTE]
> AWS automatically restarts stopped RDS instances after 7 days. If staging stays unused
> longer, re-run `staging:stop` or accept the brief cost.

## Staging states and cost

The staging configuration in [staging.ts](../../../infra/lib/environments/staging.ts) uses
`ap-south-1`, one ECS task at minimum (`0.5` vCPU and `1` GB memory), RDS
`db.t4g.micro` with 20 GB GP3 storage and 1-day automated backups, and no NAT gateway or
VPC endpoints ([network.ts](../../../infra/lib/constructs/network.ts)). Public IPv4 charges apply
to the ALB nodes and Fargate task public IPs; S3, ECR, CloudWatch, and usage-based services depend
on actual stored or transferred bytes.

| State                | ALB | Public IPv4                                             | Fargate                 | RDS compute                     | RDS storage/backups                  | Secrets Manager               | ECR           | CloudWatch logs       | WAF                                       | CloudFront         | S3         |
| -------------------- | --- | ------------------------------------------------------- | ----------------------- | ------------------------------- | ------------------------------------ | ----------------------------- | ------------- | --------------------- | ----------------------------------------- | ------------------ | ---------- |
| Running              | Yes | ALB nodes + 1 task public IP; scale-up may add task IPs | 1 task, 0.5 vCPU / 1 GB | db.t4g.micro, 730-hour estimate | 20 GB GP3; backups/usage variable    | Yes                           | Yes           | Yes                   | Yes                                       | Yes                | Yes        |
| Stopped              | Yes | ALB node IP(s); no task IP                              | No running task         | None while stopped              | 20 GB GP3; backups/usage variable    | Yes                           | Yes           | Retained 1-month logs | Yes                                       | Yes                | Yes        |
| App destroyed        | No  | None                                                    | No App resources        | None while stopped by destroy   | 20 GB GP3; backups/usage variable    | Foundation secrets remain     | Yes           | App log group removed | Yes                                       | Yes                | Yes        |
| Foundation destroyed | No  | None                                                    | No App resources        | No RDS                          | No RDS; staging has no retained data | Signing/other secrets removed | No repository | No App log group      | EdgeProtection remains unless destroy-all | CloudFront removed | No buckets |

### Estimated 730-hour prices

All amounts below are estimates from AWS public on-demand pricing, looked up on
2026-12-12. They are not account invoices. Use AWS Cost Explorer for actuals.

| Item                          | Official on-demand price                                                    | 730-hour estimate                                     |
| ----------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------- |
| ALB hourly charge             | $0.0239/hour                                                                | $17.45/month; LCU processing is extra                 |
| Public IPv4                   | $0.005/hour per in-use address                                              | $3.65/month per address                               |
| Fargate ARM64 0.5 vCPU + 1 GB | $0.011915/hour CPU + $0.002610/hour memory                                  | $10.60/month for one steady task                      |
| RDS db.t4g.micro              | $0.021/hour                                                                 | $15.33/month while running                            |
| RDS GP3 storage               | $0.131/GB-month                                                             | $2.62/month at 20 GB                                  |
| Secrets Manager               | $0.40/secret/month; API calls extra                                         | $1.60/month for four staged secrets                   |
| ECR private storage           | $0.10/GB-month                                                              | image-size-dependent                                  |
| CloudWatch Logs storage       | $0.03/GB-month                                                              | log-volume-dependent; 1-month API log retention       |
| CloudWatch Logs ingestion     | $0.67/GB                                                                    | log-volume-dependent                                  |
| WAF through 2027-01-31        | $5/ACL/month + $1/rule/month + $0.60/M requests                             | About $9/month before requests for this four-rule ACL |
| S3 Standard storage           | $0.023-$0.025/GB-month in the Mumbai public list                            | stored-byte-dependent                                 |
| CloudFront                    | Pay-as-you-go; 1 TB/month and 10M HTTP requests are in the Always Free Tier | usage/region-dependent                                |

CloudFront request, transfer, WAF request, ALB LCU, S3 request/transfer, backup, and ECR image
sizes are not fixed from repository configuration. Fargate scales to at most two tasks by
`apiScaling.maxTasks`; the estimate above is for one task.

Official pages:
[ELB](https://aws.amazon.com/elasticloadbalancing/pricing/),
[Fargate](https://aws.amazon.com/fargate/pricing/),
[RDS PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/),
[VPC/Public IPv4](https://aws.amazon.com/vpc/pricing/),
[Secrets Manager](https://aws.amazon.com/secrets-manager/pricing/),
[ECR](https://aws.amazon.com/ecr/pricing/),
[CloudWatch](https://aws.amazon.com/cloudwatch/pricing/),
[AWS WAF](https://aws.amazon.com/waf/pricing/),
[CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/),
[S3](https://aws.amazon.com/s3/pricing/).

## Restart staging

```powershell
pnpm --dir infra staging:start
```

Starts RDS, waits for available, restores ECS autoscaling, waits for service stable.
Use `pnpm --dir infra staging:status` to inspect CloudFormation, ECS, RDS, and the deployed image tag.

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

### Staging command mapping

- **Up:** `pnpm staging:deploy app` (or `pnpm --dir infra staging:deploy app`). It starts RDS if
  stopped and waits for it to become available before `cdk deploy`; migrations run at ECS task
  startup. After App destruction, the Foundation RDS database is retained, so the admin and
  migrations/reference data persist; no seed or `staging:create-admin` is needed.
- **Down:** `pnpm staging:destroy`. It destroys App and initiates RDS stop.
- **Stop:** `pnpm staging:stop`. It leaves App/ALB and Foundation resources present.
- **Start:** `pnpm staging:start`. It starts RDS and restores ECS.
- **Status:** `pnpm staging:status`. It prints stack status, ECS counts, RDS status, image tag, and
  one derived state.
- **Foundation destroyed:** run `staging:create-admin` only after Foundation/App have been recreated;
  Foundation destruction removes the database and therefore the admin.

Use `staging:stop` only for a short pause. It leaves the ALB and its public IPv4 address billing,
and RDS automatically restarts after 7 days. Use `staging:destroy` for a longer pause.

## Cold-start times

Every lifecycle command prints its total elapsed time at the end.

| command                                                    | What it waits for                                                         | measured         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------- |
| Down then up (`staging:destroy` then `staging:deploy app`) | App destruction, RDS stopped/started/available, image deploy, ECS rollout | not yet measured |
| Stop then start (`staging:stop` then `staging:start`)      | ECS desired count zero, RDS stop/start/available, ECS stable              | not yet measured |
| RDS start                                                  | RDS `db-instance-available` waiter                                        | not yet measured |
| ECS stable                                                 | ECS `services-stable` waiter after desired count restore/deploy           | not yet measured |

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
