# Backend

Local setup and tests are in the [repository README](../../README.md). Configuration is described in
[Environment](../../docs/operations/environment.md).

## Container image

Build from the repository root. Deployed tasks run on ARM64.

```sh
docker buildx build --platform linux/arm64 -f apps/backend/Dockerfile --build-arg GIT_SHA=<sha> -t steamx-api --load .
```

The entrypoint (`docker-entrypoint.sh`) is written for ECS:

- It **overwrites `DATABASE_URL`**. It builds the URL from `DB_HOST`, `DB_PORT`, `DB_USERNAME` and
  `DB_PASSWORD`, with database name `steamx` and `sslmode=verify-full`. A container started with only
  `apps/backend/.env` will not reach your local database.
- It runs `prisma migrate deploy` before every start, unless `SKIP_MIGRATIONS=true`.
- Any arguments run as a one-off command after migrations. This is how
  `node dist/scripts/admin-create.js` runs as an ECS task.

The image includes the RDS CA bundle at `/app/certs/rds-global-bundle.pem`. `NODE_EXTRA_CA_CERTS`
and `SSL_CERT_FILE` point to it. Pass secrets at runtime and never bake them into the image.
