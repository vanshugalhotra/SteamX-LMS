# AWS infrastructure

CDK app in `infra/`, `ap-south-1`. Two environments, each in its own AWS account and hosted zone:
**staging** (`version26.in`, deployed) and **production** (`thesteamx.com`, app at
`learn.thesteamx.com`, not deployed yet). Configs are in `infra/lib/environments/`. How to deploy
and operate them: [Deployment runbook](./runbooks/deployment.md).

Production is sized for the first 2-10 schools and is single-AZ on purpose: RDS `t4g.micro` (storage up to 50 GB) with no standby,
1-2 API tasks, 14 days of PITR, 90-day logs. Its `account` and `mediaSigningPublicKeyPem` stay empty until the production account exists.

![AWS architecture](../architecture/aws_architecture.jpg)

The diagram is the target design. The S3 gateway endpoint is not built: tasks reach S3 through their
public IP.

## Stacks

| Stack                 | Region       | Contains                                                                                                                    |
| --------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `<Env>Cert`           | `us-east-1`  | ACM certificate for CloudFront (CloudFront requires us-east-1)                                                              |
| `<Env>EdgeProtection` | `us-east-1`  | CloudFront-scope WAF web ACL                                                                                                |
| `<Env>Foundation`     | `ap-south-1` | VPC, RDS, secrets, S3 buckets, ECR, CloudFront, deploy roles, budget, alert topic, DB alarms, API and PostgreSQL log groups |
| `<Env>App`            | `ap-south-1` | ECS cluster, Fargate service, ALB, Route53 `origin` record, API alarms                                                      |

Foundation never references App. Destroying App leaves the SPA up, but API calls return 502.
Destroying Foundation deletes all data.

## Network

- Two AZs with no NAT gateway. The ALB and Fargate tasks are in public subnets; tasks get public IPs
  for outbound traffic only. RDS is in isolated subnets; Multi-AZ is `dbMultiAz` (off on both environments).
- Security-group chain: the ALB accepts 443 only from the CloudFront origin-facing prefix list,
  and its listener also requires the secret `X-Origin-Verify` header. Tasks accept traffic only
  from the ALB, and RDS accepts traffic only from the tasks.
- No bastion. Use ECS Exec for database debugging.
- Trade-offs accepted for the scale: single-AZ RDS (recovery can take hours), no NAT (tasks rely on
  tight security groups), and no RDS Proxy (connections = tasks × `DB_POOL_MAX`).

## CloudFront paths

| Path       | Origin                         | Notes                                                                                                                                                       |
| ---------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default    | `media` bucket `spa/` (OAC)    | Paths without an extension are rewritten to `/index.html`                                                                                                   |
| `/media/*` | `media` bucket `assets/` (OAC) | Needs signed cookies. The viewer-request function allows only lowercase-UUID HLS paths and strips `/media`. `original/` is blocked even with a valid cookie |
| `/api/*`   | ALB `origin.<domain>`          | Uncached, all methods, adds `X-Origin-Verify`                                                                                                               |

- Page and `/api/*` requests also check the maintenance flag first
  ([Maintenance mode](./runbooks/maintenance.md)).
- Do not add distribution-level custom error responses. They would turn API and media errors into
  `index.html`.
- The cookie policy resource is the viewer URL `https://<host>/media/<assetId>/<fileId>/hls/*`.
  This was verified on staging. Playback works only on the
  deployed domain.
- The WAF is described in [Rate limiting](../architecture/rate-limiting-strategy.md) and
  [Edge protection](./edge-protection.md).

## Compute and roles

- ECS service `api`: ARM64, 0.5 vCPU / 1 GB, scaling at 60% CPU (1-2 tasks on both environments). Deployments are rolling
  (100%/200%) with a circuit breaker that rolls back. The ALB and ECS health
  checks use `/health/live`. `/health/ready` checks the database and is for manual diagnosis only.
  Do not use it as a health check: a database outage would make ECS replace every task.
- The task role can write only `media/assets/*` and `uploads/submissions/*`. It can create
  MediaConvert jobs on the Default queue and pass only the Foundation MediaConvert role. That role
  reads `media/assets/*` and writes only `media/assets/*/hls/*`.
- The CloudFront signing private key is a Secrets Manager secret injected as
  `CLOUDFRONT_PRIVATE_KEY`. It is created outside CDK ([signing-key runbook](./runbooks/cloudfront-media-signing-key.md)).
- GitHub Actions uses OIDC roles with no static keys. The frontend role (`AWS_FRONTEND_ROLE_ARN`)
  can write only `media/spa/` and invalidate the distribution. The backend role
  (`AWS_BACKEND_ROLE_ARN`) can push to the API ECR repo and update only the `api` service. The
  account-wide OIDC provider is created once outside CDK, so destroying Foundation keeps it.
- Opt-in local-dev access (`--local-dev`) adds localhost CORS on the buckets and a scoped
  `steamx-<env>-local-dev` IAM user. CDK creates no access keys. Delete any keys you made by hand
  before you turn the flag off.

## Data protection and backups

| Setting (environment config)           | Staging       | Production                                      |
| -------------------------------------- | ------------- | ----------------------------------------------- |
| `protectData`                          | `false`       | `true`                                          |
| `dbBackupRetentionDays` (= PITR reach) | 1             | 14 (INFRA-16; the CDK test requires at least 7) |
| `dbBackupWindowUtc`                    | `19:00-19:30` | `19:00-19:30` (00:30 IST)                       |
| `dbFinalSnapshotOnDelete`              | `false`       | `true` (synth fails without it when protected)  |

| Resource               | `protectData: false` (staging)  | `protectData: true`                                              |
| ---------------------- | ------------------------------- | ---------------------------------------------------------------- |
| RDS                    | DESTROY, no deletion protection | Deletion protection; final snapshot if deleted; backups retained |
| S3, ECR, secrets, logs | DESTROY (buckets auto-emptied)  | RETAIN                                                           |

- The maintenance window is fixed at Sunday 20:00-20:30 UTC; the backup window must not overlap it.
- S3 buckets are versioned. A delete only adds a delete marker, and noncurrent versions expire
  after 30 days. Pending submission uploads expire after 1 day.
- Restores always go to a new instance; the [Backup and restore runbook](./runbooks/backup-restore.md)
  covers point-in-time and snapshot restores, S3 undelete, pre-migration snapshots, and RTO/RPO.
- Other production prerequisites (INFRA-16): a reviewer-protected `production` GitHub environment
  with its own deploy role, and a snapshot before each deploy (manual today: "Before a risky migration" in the runbook).

## Monitoring

Eight CloudWatch alarms email the SNS topic `steamx-<env>-alerts` (addresses from
`STEAMX_ALERT_EMAILS`), plus the monthly budget (`monthlyBudgetUsd`; 50% and 80% actual, 100%
forecast, published to the same topic). Thresholds live in `alarms` in the environment config. No
dashboards, error-tracking service, tracing or outside-in uptime check. What each alarm means and
what to do: [Alarms runbook](./runbooks/alarms.md).

## Database logs

RDS exports the PostgreSQL log to `/aws/rds/instance/steamx/postgresql` (same retention as the API
logs). Statements slower than 1 s are logged without their bind values (`log_parameter_max_length=0`).

## Not built yet

The production deployment. Before the first deploy: create the account, fill in `account`, create the
signing key ([runbook](./runbooks/cloudfront-media-signing-key.md)) and paste its public key, create
the `thesteamx.com` hosted zone in that account, add a reviewer-protected `production` GitHub
environment, and work through "Before production" in [Edge protection](./edge-protection.md).
