# Backend environment

Backend configuration is loaded by Nest's `ConfigModule` and validated once at startup.
Invalid configuration fails fast with one aggregated error; values are never included in
validation messages. Fixed application behavior lives in
[app-constants.ts](../../apps/backend/src/config/app-constants.ts).

## Required in production

| variable                 | default | what it does                                  | set in production                                    |
| ------------------------ | ------- | --------------------------------------------- | ---------------------------------------------------- |
| `DATABASE_URL`           | none    | PostgreSQL connection URL                     | Entry point builds it from ECS RDS credential fields |
| `AUTH_JWT_SECRET`        | none    | Signs session JWTs; at least 32 characters    | ECS secret                                           |
| `CORS_ORIGINS`           | none    | Comma-separated allowed origins (OriginGuard) | CDK plain ECS environment                            |
| `AWS_REGION`             | none    | AWS SDK region                                | CDK plain ECS environment                            |
| `S3_MEDIA_BUCKET`        | none    | Media object bucket                           | CDK plain ECS environment                            |
| `S3_UPLOADS_BUCKET`      | none    | Upload object bucket                          | CDK plain ECS environment                            |
| `MEDIACONVERT_ROLE_ARN`  | none    | Role used for HLS jobs                        | CDK plain ECS environment                            |
| `MEDIA_BASE_URL`         | none    | HTTPS origin used for signed playback URLs    | CDK plain ECS environment                            |
| `CLOUDFRONT_KEY_PAIR_ID` | none    | Public CloudFront key-pair ID                 | CDK plain ECS environment                            |
| `CLOUDFRONT_PRIVATE_KEY` | none    | Private key used to sign playback cookies     | ECS secret                                           |

## Optional

| variable                    | default       | what it does                                                                                   | set in production                |
| --------------------------- | ------------- | ---------------------------------------------------------------------------------------------- | -------------------------------- |
| `NODE_ENV`                  | `development` | Runtime mode; production enables secure auth cookies                                           | CDK plain ECS environment        |
| `GIT_SHA`                   | `dev`         | Image tag (commit SHA), added to every log line as `version`                                   | Docker build argument            |
| `PORT`                      | `3333`        | HTTP listen port                                                                               | CDK plain ECS environment        |
| `LOG_LEVEL`                 | `info`        | Pino log threshold                                                                             | CDK plain ECS environment        |
| `DB_POOL_MAX`               | `10`          | Maximum Prisma PostgreSQL pool size                                                            | Not set                          |
| `THROTTLE_USER_PER_MIN`     | `120`         | Per-user request limit ([rate-limiting strategy](../architecture/rate-limiting-strategy.md))   | Not set                          |
| `THROTTLE_IP_PER_MIN`       | `300`         | Per-IP request limit ([rate-limiting strategy](../architecture/rate-limiting-strategy.md))     | Not set                          |
| `THROTTLE_LOGIN_PER_MIN`    | `10`          | Credential-attempt limit ([rate-limiting strategy](../architecture/rate-limiting-strategy.md)) | Not set                          |
| `AUTH_TOKEN_TTL_SECONDS`    | `86400`       | Session JWT and cookie lifetime, maximum seven days                                            | Not set                          |
| `SWAGGER_ENABLED`           | `false`       | Enables the Swagger page                                                                       | CDK plain ECS environment        |
| `CLEANUP_ENABLED`           | `true`        | Enables the storage cleanup worker                                                             | Not set                          |
| `MEDIACONVERT_POLL_ENABLED` | `true`        | Enables MediaConvert status polling                                                            | Not set                          |
| `AWS_ACCESS_KEY_ID`         | none          | Local-only static AWS access key; rejected in production                                       | Not set on ECS                   |
| `AWS_SECRET_ACCESS_KEY`     | none          | Local-only static AWS secret; rejected in production                                           | Not set on ECS                   |
| `ADMIN_STEAMX_ID`           | none          | One-time platform-admin identifier used by the admin setup command                             | ECS task override only for setup |
| `ADMIN_PASSWORD`            | none          | One-time platform-admin password used by the admin setup command                               | ECS task override only for setup |
| `ADMIN_NAME`                | none          | Optional display name for the initial platform admin                                           | ECS task override only for setup |

Outside production the AWS values are optional. They fall back to placeholders (`ap-south-1`,
`steamx-local-media`/`-uploads`, `https://media.example.test`), so the API starts but S3,
MediaConvert and playback calls fail until real values are set. Locally, prefer `AWS_PROFILE` over
static keys. Video playback works only on the deployed CloudFront domain.

Production also rejects: `CORS_ORIGINS` entries that are not HTTPS or are localhost, a `.test`
`MEDIA_BASE_URL`, an invalid PEM in `CLOUDFRONT_PRIVATE_KEY`, and any static `AWS_ACCESS_KEY_ID`.

## Container entrypoint only

`docker-entrypoint.sh` reads these. The app does not.

| variable                                           | what it does                                                                                                                                  |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` | Builds `DATABASE_URL` (database `steamx`, `sslmode=verify-full`) and overwrites any value already set. ECS injects these from the RDS secret. |
| `SKIP_MIGRATIONS`                                  | `true` skips `prisma migrate deploy` at start                                                                                                 |

## Tests

Backend tests read the committed `apps/backend/.env.test`. Its `DATABASE_URL` must name a database
ending in `_test`, or the suites refuse to run. Test setup fakes the AWS and CloudFront values and
turns the jobs and throttling off.

## Constants, not environment

The fixed values for database timeouts, upload and asset limits, cleanup timing, media cookies,
HLS renditions, and video-processing timeout live in
[app-constants.ts](../../apps/backend/src/config/app-constants.ts).

## Adding a new variable

1. Add it to the Zod schema and production rules if applicable.
2. Add it to `apps/backend/.env.example`.
3. Update this document and CDK/task environment if production needs it.
