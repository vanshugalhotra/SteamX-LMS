#!/bin/sh
set -e

# Compose DATABASE_URL from ECS-injected credential fields (from the RDS Secrets Manager secret).
# This keeps the URL in sync with credential rotation — no separate URL secret needed.
# verify-full checks the server certificate and host name (CA bundle: NODE_EXTRA_CA_CERTS in the Dockerfile).
DB_USERNAME_ENCODED=$(node -e "process.stdout.write(encodeURIComponent(process.env.DB_USERNAME ?? ''))")
DB_PASSWORD_ENCODED=$(node -e "process.stdout.write(encodeURIComponent(process.env.DB_PASSWORD ?? ''))")
export DATABASE_URL="postgresql://${DB_USERNAME_ENCODED}:${DB_PASSWORD_ENCODED}@${DB_HOST}:${DB_PORT}/steamx?sslmode=verify-full"

if [ "$SKIP_MIGRATIONS" != "true" ]; then
  echo "Running database migrations..."
  ./node_modules/.bin/prisma migrate deploy
  echo "Migrations complete."
else
  echo "SKIP_MIGRATIONS is set, skipping migrations."
fi

if [ "$#" -gt 0 ]; then
  echo "Starting one-off command..."
  exec "$@"
fi

echo "Starting application..."
exec node dist/main.js
