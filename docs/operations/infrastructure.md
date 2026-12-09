# AWS infrastructure

CDK app in `infra/`. Region: `ap-south-1`.

## Stacks

| Stack             | Region       | Contains                                                                   |
| ----------------- | ------------ | -------------------------------------------------------------------------- |
| `<Env>Cert`       | `us-east-1`  | ACM certificate for `learn.<domain>` (CloudFront requires us-east-1)       |
| `<Env>Foundation` | `ap-south-1` | VPC, RDS, secrets, S3 buckets, ECR, CloudFront, local-dev IAM user, budget |
| `<Env>App`        | `ap-south-1` | ECS cluster, Fargate service, ALB, Route53 `origin` record, log group      |

App depends on Foundation. Foundation never references App. Destroying App leaves the SPA
working but API calls return 502. Destroying Foundation deletes all data.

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

The `steamx-<env>-local-dev` IAM user has scoped access to both buckets. CDK does not create
access keys; create them manually in the AWS console.

## Web delivery

| Path        | Origin                           | Notes                                                         |
| ----------- | -------------------------------- | ------------------------------------------------------------- |
| Default     | `media` bucket `spa/` via OAC    | Extension-less paths rewrite to `/index.html`                 |
| `/media/*`  | `media` bucket `assets/` via OAC | Signed cookies; function only allows lowercase UUID HLS paths |
| `/api/*`    | ALB `origin.<domain>`            | All methods, uncached, `X-Origin-Verify` header               |
| `/health/*` | ALB `origin.<domain>`            | GET/HEAD, uncached                                            |

The media behavior uses the same distribution and a trusted key group. Its cache policy does not
include cookies; CloudFront validates the signed cookie before serving a cached object. The
viewer-request function strips `/media`, so `/media/<assetId>/<fileId>/hls/<path>` maps to
`assets/<assetId>/<fileId>/hls/<path>`. The function rejects other paths, encoded characters,
double slashes, dot segments, and case variants. Bucket policy grants this distribution only
`spa/*` and `assets/*`; the protected media origin has access to `assets/*` only.

The staging smoke test confirmed that the signed-cookie `Resource` is matched against the original
viewer URL, not the rewritten URI. INFRA-13 must sign a per-file policy for
`https://learn.version26.in/media/<assetId>/<fileId>/hls/*` (use the corresponding app hostname in
each environment). The smoke test also confirmed signature validation runs before the
viewer-request function: an unsigned malformed request has no function marker, while a request with
a valid broad cookie for a disallowed `original/` path is rejected with the function marker. Thus
the function remains the barrier that prevents signed viewers from reaching originals.

The public key is part of the Foundation stack. The private key is deliberately not managed by
CDK; create it in Secrets Manager using the [media signing key runbook](./runbooks/cloudfront-media-signing-key.md).
No ECS task role has access to it in INFRA-12. `staging:destroy` removes only the App stack and
leaves the distribution intact; `staging:destroy-data` and `staging:destroy-all` remove the
distribution, key group, public key, and the separately managed signing secret.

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

| Command                                       | What it does                                                                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staging:deploy [all\|cert\|foundation\|app]` | Deploy the requested stack(s). App: builds ARM64 image → pushes to ECR → `cdk deploy`. Starts RDS if stopped. Use for infra changes and manual deploys; CI is the normal backend code deploy path. |
| `staging:start`                               | Start RDS, restore ECS autoscaling, wait for stable.                                                                                                                                               |
| `staging:stop`                                | Scale ECS to 0, stop RDS.                                                                                                                                                                          |
| `staging:destroy`                             | Destroy App stack, stop RDS. Requires confirmation.                                                                                                                                                |
| `staging:destroy-data`                        | Destroy Foundation (all data). Requires `protectData: false`, App already destroyed, and confirmation phrase.                                                                                      |
| `staging:destroy-all`                         | Destroy Foundation + Cert. Same guards as destroy-data.                                                                                                                                            |
| `staging:media:smoke`                         | Upload temporary test objects and verify protected media access; deletes the exact object versions it created.                                                                                     |
| `staging:create-admin [--reset]`              | Run admin-create as a one-off ECS task using credentials from `apps/backend/.env`.                                                                                                                 |
