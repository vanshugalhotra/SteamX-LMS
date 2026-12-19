# AWS infrastructure

CDK app in `infra/`. Only **staging** exists (`infra/lib/environments/staging.ts`, `ap-south-1`).
Production is not defined yet. How to deploy and operate it: [Deployment runbook](./runbooks/deployment.md).

![AWS architecture](../architecture/aws_architecture.jpg)

The diagram is the target design. The S3 gateway endpoint is not built: tasks reach S3 through their
public IP.

## Stacks

| Stack                 | Region       | Contains                                                                                     |
| --------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| `<Env>Cert`           | `us-east-1`  | ACM certificate for CloudFront (CloudFront requires us-east-1)                               |
| `<Env>EdgeProtection` | `us-east-1`  | CloudFront-scope WAF web ACL                                                                 |
| `<Env>Foundation`     | `ap-south-1` | VPC, RDS, secrets, S3 buckets, ECR, CloudFront, deploy roles, budget, alert topic, DB alarms |
| `<Env>App`            | `ap-south-1` | ECS cluster, Fargate service, ALB, Route53 `origin` record, logs, API alarms                 |

Foundation never references App. Destroying App leaves the SPA up, but API calls return 502.
Destroying Foundation deletes all data.

## Network

- Two AZs with no NAT gateway. The ALB and Fargate tasks are in public subnets; tasks get public IPs
  for outbound traffic only. RDS is single-AZ in isolated subnets.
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

- Do not add distribution-level custom error responses. They would turn API and media errors into
  `index.html`.
- The cookie policy resource is the viewer URL `https://<host>/media/<assetId>/<fileId>/hls/*`.
  This was verified by `pnpm --dir infra staging:media:smoke`. Playback works only on the
  deployed domain.
- The WAF is described in [Rate limiting](../architecture/rate-limiting-strategy.md) and
  [Edge protection](./edge-protection.md).

## Compute and roles

- ECS service `api`: ARM64, 0.5 vCPU / 1 GB, 1-2 tasks scaling at 60% CPU. Deployments are rolling
  (100%/200%) with a circuit breaker that rolls back. The ALB health check is `/health/live`.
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

| Resource               | `protectData: false` (staging)  | `protectData: true`         |
| ---------------------- | ------------------------------- | --------------------------- |
| RDS                    | DESTROY, no deletion protection | RETAIN, deletion protection |
| S3, ECR, secrets, logs | DESTROY (buckets auto-emptied)  | RETAIN                      |

- RDS automated backups: `dbBackupRetentionDays` per environment (staging: 1 day).
- S3 buckets are versioned. A delete only adds a delete marker, and noncurrent versions expire
  after 30 days. Pending submission uploads expire after 1 day.
- **No restore procedure has been written or tested.** A purge, or a bad data change, can only be
  undone by restoring RDS to a new instance and pointing the app at it. Plan this before
  production. Production prerequisites (INFRA-16): a reviewer-protected `production` GitHub
  environment with its own deploy role, a snapshot before each deploy, and 14-day point-in-time
  recovery.

## Monitoring

Six CloudWatch alarms email the SNS topic `steamx-<env>-alerts` (addresses from
`STEAMX_ALERT_EMAILS`), plus the monthly budget (`monthlyBudgetUsd`; 50% and 80% actual, 100%
forecast, published to the same topic). Thresholds live in `alarms` in the environment config. No
dashboards, error-tracking service, tracing or outside-in uptime check. What each alarm means and
what to do: [Alarms runbook](./runbooks/alarms.md).

## Not built yet

The production environment.
