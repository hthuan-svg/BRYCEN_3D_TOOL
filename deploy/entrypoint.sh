#!/usr/bin/env bash
set -euo pipefail

cd /app

echo "Applying database migrations..."
python -m app.migration_runner

# The long-running server only needs the least-privilege DATABASE_URL role.
unset MIGRATION_DATABASE_URL POSTGRES_PASSWORD POSTGRES_APP_PASSWORD || true

exec python app/server.py --no-browser
