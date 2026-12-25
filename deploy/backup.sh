#!/usr/bin/env bash
set -euo pipefail

cd /app

BACKUP_ROOT="${BRYCEN_BPO3D_BACKUP_ROOT:-/app/backups}"
DB_BACKUP_DIR="${BRYCEN_BPO3D_BACKUP_DIR:-$BACKUP_ROOT/db}"
WORKSPACE_BACKUP_DIR="${BRYCEN_BPO3D_WORKSPACE_BACKUP_DIR:-$BACKUP_ROOT/workspace}"
WORKSPACE_DIR="/app/workspace"
PG_DUMP_COMMAND="${PG_DUMP_COMMAND:-pg_dump}"
STAMP="${BRYCEN_BACKUP_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"

mkdir -p "$DB_BACKUP_DIR" "$WORKSPACE_BACKUP_DIR"

if [ ! -d "$WORKSPACE_DIR" ]; then
    echo "Workspace directory not found: $WORKSPACE_DIR" >&2
    exit 1
fi

DB_FILE="$DB_BACKUP_DIR/db_${STAMP}.dump"
WS_FILE="$WORKSPACE_BACKUP_DIR/workspace_${STAMP}.tar.gz"
MANIFEST="$BACKUP_ROOT/manifest_${STAMP}.sha256"

# pg_dump runs with credentials passed through the environment, never argv/logs.
python - "$DB_FILE" "$PG_DUMP_COMMAND" <<'PY'
import sys
from pathlib import Path
from app.migration_runner import dump_database, resolve_database_url

dump_database(resolve_database_url(), Path(sys.argv[1]), sys.argv[2])
PY

# GNU tar returns 1 when files change during archiving; keep going only if an
# archive was still produced, and fail on any real error (exit code >= 2).
tar_status=0
tar -C /app/workspace -czf "$WS_FILE" . || tar_status=$?
if [ "$tar_status" -ge 2 ]; then
    echo "Workspace archive failed with exit code $tar_status" >&2
    exit "$tar_status"
fi
if [ ! -s "$WS_FILE" ]; then
    echo "Workspace archive was not created: $WS_FILE" >&2
    exit 1
fi

sha256sum "$DB_FILE" "$WS_FILE" > "$MANIFEST"

echo "Database backup: $DB_FILE"
echo "Workspace backup: $WS_FILE"
echo "Checksum manifest: $MANIFEST"
