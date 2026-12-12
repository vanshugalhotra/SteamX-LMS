# AWS infrastructure

CDK app in `infra/`. Region: `ap-south-1`.

## Stacks

| Stack                 | Region       | Contains                                                                          |
| --------------------- | ------------ | --------------------------------------------------------------------------------- |
| `<Env>Cert`           | `us-east-1`  | ACM certificate for `learn.<domain>` (CloudFront requires us-east-1)              |
| `<Env>EdgeProtection` | `us-east-1`  | CloudFront-scope WAF web ACL                                                      |
| `<Env>Foundation`     | `ap-south-1` | VPC, RDS, secrets, S3 buckets, ECR, CloudFront, budget; optional local-dev access |
| `<Env>App`            | `ap-south-1` | ECS cluster, Fargate service, ALB, Route53 `origin` record, log group             |

Foundation depends on Cert and EdgeProtection. App depends on Foundation. Foundation never
references App. Destroying App leaves the SPA working but API calls return 502. Destroying
Foundation deletes all data.

## protectData flag

| Resource             | `false` (staging)                              | `true` (future prod)                        |
| -------------------- | ---------------------------------------------- | ------------------------------------------- |
| RDS                  | DESTROY, no deletion protection, 1-day backups | RETAIN, deletion protection, 14-day backups |
| S3 buckets           | DESTROY + autoDeleteObjects                    | RETAIN                                      |
| ECR / Secrets / Logs | DESTROY                                        | RETAIN                                      |

## Storage

Two private, versioned, HTTPS-only S3 buckets:

- **media** — SPA build (`spa/`) and curriculum assets (`assets/<assetId>/<fileId>/...`)
- **uploads** — student submissions (`submissions/<schoolId>/...`)

Noncurrent versions expire after 30 days. Incomplete multipart uploads abort after 1 day.

Local-development access is opt-in and disabled by default. Enable it with
`pnpm --dir infra staging:deploy foundation --local-dev` (or
`pnpm --dir infra staging:deploy all --local-dev`).
This adds localhost origins to bucket CORS and creates the `steamx-<env>-local-dev` IAM user, scoped
to both buckets and MediaConvert jobs using the Default queue. CDK does not create access keys;
create them manually in the AWS console. The user has no signing-secret access. For direct CDK
commands, pass `-c localDev=true`.

Disabling local development on an existing Foundation stack removes that IAM user. Remove any
manually created access keys before deploying with the flag off; deployment does not delete keys.

## Web delivery

| Path       | Origin                           | Notes                                                         |
| ---------- | -------------------------------- | ------------------------------------------------------------- |
| Default    | `media` bucket `spa/` via OAC    | Extension-less paths rewrite to `/index.html`                 |
| `/media/*` | `media` bucket `assets/` via OAC | Signed cookies; function only allows lowercase UUID HLS paths |
| `/api/*`   | ALB `origin.<domain>`            | All methods, uncached, `X-Origin-Verify` header               |

The distribution's WAF ACL blocks AWS IP-reputation matches and per-IP rate excesses for login,
API, and optionally the entire distribution. Staging remains on CloudFront pay-as-you-go because
the Free plan does not support this ACL's byte-match rules; production Pro is planned. See the
[edge protection runbook](./edge-protection.md) for thresholds, plan details, and production
hardening.

The `/media/*` behavior uses a trusted key group and a cookie-free cache key. Its viewer-request
function allows only HLS paths and strips `/media`; OAC grants this distribution access to
`assets/*` only. The function still blocks `original/` requests with a valid cookie.

The Foundation stack creates a MediaConvert role trusted by `mediaconvert.amazonaws.com`, restricted
to this account, with read access to `media/assets/*` and write access to
`media/assets/*/hls/*`. The App task role can create jobs on the regional Default queue, inspect
jobs, and pass only this role to MediaConvert.

Video uploads go to `assets/<assetId>/<fileId>/original`. The backend creates an idempotent
MediaConvert job using the file ID as its client request token; the file remains `PROCESSING`.
MediaConvert writes a flat HLS group under `assets/<assetId>/<fileId>/hls/`, including
`index.m3u8`. An in-process poller checks up to 20 oldest processing videos every 30 seconds by
default. It conditionally changes completed jobs to `READY` and failed/canceled or timed-out jobs
to `FAILED`; duplicate polls are safe. Processing jobs time out after 120 minutes by default.
Stale-file cleanup does not delete `PROCESSING` files.

The ECS task uses the MediaConvert role and the CloudFront key-pair ID for job creation and
playback. The private key remains a Secrets Manager secret and is injected as a container secret.
Deploy Foundation and App infrastructure before deploying the backend version that requires these
settings.

| Backend setting                      | Value                                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| `AWS_REGION`                         | Required in production; defaults to `ap-south-1` locally                                     |
| `S3_MEDIA_BUCKET`                    | Required in production; defaults to `steamx-local-media` locally                             |
| `S3_UPLOADS_BUCKET`                  | Required in production; defaults to `steamx-local-uploads` locally                           |
| `MEDIACONVERT_ROLE_ARN`              | Required in production; local video processing needs Foundation `MediaConvertRoleArn` output |
| `MEDIA_BASE_URL`                     | Required in production; playback needs Foundation `AppUrl`, the deployed CloudFront origin   |
| `CLOUDFRONT_KEY_PAIR_ID`             | Required in production; playback needs Foundation `MediaSigningPublicKeyId` output           |
| `CLOUDFRONT_PRIVATE_KEY`             | Required in production; injected into ECS from Secrets Manager                               |
| `VIDEO_HLS_SEGMENT_SECONDS`          | `6` seconds; allowed range 2–10                                                              |
| `VIDEO_HLS_RENDITIONS`               | `720,480`; supported heights are 1080, 720, 480, and 360                                     |
| `MEDIACONVERT_POLL_ENABLED`          | `true`                                                                                       |
| `MEDIACONVERT_POLL_INTERVAL_SECONDS` | `30`; minimum 5                                                                              |
| `VIDEO_PROCESSING_TIMEOUT_MINUTES`   | `120`                                                                                        |
| `MEDIA_COOKIE_TTL_SECONDS`           | `7200`; maximum 86400                                                                        |

Local development can start without AWS settings; the defaults are placeholders and AWS-backed
operations need real bucket names and credentials from the AWS SDK credential chain. Set applicable
values from Foundation outputs when using S3, MediaConvert, or CloudFront locally. Production
gets the listed resource settings from the ECS task definition and AWS credentials from its task
role; static access keys are not required. The private key must not be committed or stored in a
plain-text `.env`; use the
[signing-key runbook](./runbooks/cloudfront-media-signing-key.md) for secret handling. Playback
only works on the deployed CloudFront domain.

For a READY video, either authorized asset-access endpoint returns the CloudFront HLS playlist URL
and sets `CloudFront-Policy`, `CloudFront-Signature`, and `CloudFront-Key-Pair-Id` cookies scoped to
that video's HLS path. The cookie policy expires with the response's `expiresAt`; no S3 URL is
issued for video playback.

## Verified behavior

The recorded staging smoke result confirms the signed-cookie policy Resource
`https://<host>/media/<assetId>/<fileId>/hls/*`, matching the original viewer URL.
`infra/scripts/media-smoke.ts` probes this form first and falls back to the rewritten URI only if
that probe fails; its printed result reports which form passed. CloudFront validates the cookie
before running the function. Staging uses CloudFront pay-as-you-go; see the
[edge protection runbook](./edge-protection.md) for plan details and verification.

`staging:destroy` keeps Foundation; data-destroy commands remove it and the separately managed
signing secret.

For four-state cost tables, 730-hour estimates, public IPv4, and cold-start guidance, see
[Staging states and cost](./runbooks/deployment.md#staging-states-and-cost).

## Frontend deployment

Staging frontend deploys on frontend-related changes merged to `main`; GitHub Actions also supports
manual dispatch. The workflow builds and deploys independently and does not wait for the CI workflow.
Backend-only changes do not trigger a frontend deployment.
The deployment syncs `dist/` to `media/spa/` with `--delete`, removing old hashed assets. An open
tab requesting a removed chunk can see a 404 and should reload after CloudFront invalidation.
The GitHub `staging` environment should allow `main` and define `AWS_FRONTEND_ROLE_ARN` from Foundation's
`FrontendDeployRoleArn` output. The workflow reads `MediaBucketName`, `DistributionId`, and `AppUrl`
from Foundation. The fixed role ARN survives Foundation recreation; the role can manage only
`media/spa/`, invalidate the staging distribution, and describe Foundation (no object reads,
curriculum `assets/`, or uploads access).

The GitHub OIDC provider is account-wide and must be created once outside CDK-managed stacks; the
Foundation stack imports it once and shares that provider object between both deploy roles. This
keeps it available when Foundation is destroyed and avoids trying to create a second account-wide
provider. The frontend environment variable is `AWS_FRONTEND_ROLE_ARN`, set to
`FrontendDeployRoleArn`.
`VITE_API_URL` is currently set to `AppUrl` at build time until relative API URLs are supported
(FE-INFRA).

## Backend deployment

The normal staging backend deploy path is `.github/workflows/backend-deploy.yml`: it runs after
successful CI for a push to `main`, or by manual dispatch. Manual dispatch can select an existing
ECR `image_tag` for rollback. The workflow skips the ECS update when the App stack is absent or the
API service has `desiredCount: 0`; bring staging up with `staging:deploy app` or `staging:start`,
then re-run it. CI-created ECS task definitions are outside CloudFormation, so the next
`staging:deploy app` replaces the current task definition with the image built from that checkout.

Set the GitHub `staging` environment variable `AWS_BACKEND_ROLE_ARN` to Foundation's
`BackendDeployRoleArn` output. The fixed `steamx-staging-backend-deploy` role can push images only
to the API ECR repository, register task definitions, update only the `api` service, pass only App
roles matching the App stack name prefix to ECS tasks, and describe the Foundation and App stacks.
It cannot access S3 or CloudFront, or assume CDK bootstrap roles. The frontend's separate role uses
`AWS_FRONTEND_ROLE_ARN`.

## Runtime overload settings

The staging CDK database class is `db.t4g.micro`. Production has no database class defined in
`infra/`; `db.t4g.small` is only the existing architecture proposal. Do not infer PostgreSQL
`max_connections` from either class. Run `SHOW max_connections;` in a staging database session and
provide the observed value before setting any connection budget.

The runtime Prisma pool defaults to a 15-second `statement_timeout`, configurable with
`DB_STATEMENT_TIMEOUT_MS`. This applies only to the API's runtime pool, not entrypoint migrations.
Long admin operations must issue their own `SET LOCAL statement_timeout` within the transaction.
In-memory rate counters are per task and reset when a task restarts or deploys.

## Migrations

Migrations run automatically at container startup (`docker-entrypoint.sh` → `prisma migrate
deploy`). No-op when nothing is pending. Prisma acquires a PostgreSQL advisory lock to handle
concurrent attempts during rolling deploys. Set `SKIP_MIGRATIONS=true` to skip.

**Rule:** migrations must be backward-compatible — expand first, contract in a later release.

If migration startup fails, ECS circuit-breaker rollback leaves the old tasks serving. Fix forward
with a new migration. If Prisma recorded a failed migration, use ECS Exec and
`prisma migrate resolve` with `--rolled-back` or `--applied` according to the actual database
state.

## Production status

Production is not built. Its defined prerequisites are a reviewer-protected `production` GitHub
environment with its own deploy role, plus a pre-deploy RDS snapshot and 14-day point-in-time
recovery at production go-live (INFRA-16).

## Lifecycle scripts

All in `infra/scripts/`, exposed via `pnpm` scripts. TypeScript + tsx, works on Windows.

| Command                                       | What it does                                                                                                                                                                                                                                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staging:deploy [all\|cert\|foundation\|app]` | Deploy the requested stack(s). Foundation deploys EdgeProtection before associating the WAF ACL. App: builds ARM64 image → pushes to ECR → `cdk deploy`. Starts RDS if stopped. Use for infra changes and manual deploys; CI is the normal backend code deploy path. |
| `staging:start`                               | Start RDS, restore ECS autoscaling, wait for stable.                                                                                                                                                                                                                 |
| `staging:stop`                                | Scale ECS to 0, stop RDS.                                                                                                                                                                                                                                            |
| `staging:destroy`                             | Destroy App stack, stop RDS. Requires confirmation.                                                                                                                                                                                                                  |
| `staging:destroy-data`                        | Destroy Foundation (all data). Requires `protectData: false`, App already destroyed, and confirmation phrase.                                                                                                                                                        |
| `staging:destroy-all`                         | Destroy Foundation, EdgeProtection, and Cert. Same guards as destroy-data.                                                                                                                                                                                           |
| `staging:media:smoke`                         | Upload temporary test objects and verify protected media access; deletes the exact object versions it created.                                                                                                                                                       |
| `staging:create-admin [--reset]`              | Run admin-create as a one-off ECS task using credentials from `apps/backend/.env`.                                                                                                                                                                                   |
