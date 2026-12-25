#!/usr/bin/env bash
set -euo pipefail

cd /app

CREATEDB_COMMAND="${CREATEDB_COMMAND:-createdb}"
PG_RESTORE_COMMAND="${PG_RESTORE_COMMAND:-pg_restore}"
WORKSPACE_DIR="/app/workspace"

usage() {
    cat <<'EOF'
Usage: deploy/restore.sh --confirm [--target-db NAME] <db_backup.dump> <workspace_backup.tar.gz>

Restores the database into a NEW database (default: brycen_restore_<timestamp>)
so the current database is never overwritten, then extracts the workspace
archive into /app/workspace. Stop the app/nginx containers before restoring.

Database admin credentials come from MIGRATION_DATABASE_URL (preferred) or
DATABASE_URL. Workspace entries must stay relative to /app/workspace.
EOF
}

CONFIRM=0
TARGET_DB=""
DB_BACKUP=""
WS_BACKUP=""

while [ "$#" -gt 0 ]; do
    case "$1" in
        --confirm)
            CONFIRM=1
            shift
            ;;
        --target-db)
            if [ "$#" -lt 2 ]; then
                echo "Missing value for --target-db" >&2
                usage >&2
                exit 2
            fi
            TARGET_DB="$2"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        --)
            shift
            break
            ;;
        -*)
            echo "Unknown option: $1" >&2
            usage >&2
            exit 2
            ;;
        *)
            if [ -z "$DB_BACKUP" ]; then
                DB_BACKUP="$1"
            elif [ -z "$WS_BACKUP" ]; then
                WS_BACKUP="$1"
            else
                echo "Unexpected extra argument: $1" >&2
                usage >&2
                exit 2
            fi
            shift
            ;;
    esac
done

if [ "$CONFIRM" -ne 1 ]; then
    echo "Refusing to restore without --confirm." >&2
    exit 1
fi

if [ -z "$DB_BACKUP" ] || [ -z "$WS_BACKUP" ]; then
    echo "Database backup and workspace archive are required." >&2
    usage >&2
    exit 2
fi

if [ ! -s "$DB_BACKUP" ]; then
    echo "Database backup not found or empty: $DB_BACKUP" >&2
    exit 1
fi
if [ ! -s "$WS_BACKUP" ]; then
    echo "Workspace archive not found or empty: $WS_BACKUP" >&2
    exit 1
fi

if [ -z "$TARGET_DB" ]; then
    TARGET_DB="brycen_restore_$(date -u +%Y%m%dT%H%M%SZ | tr -d ':')"
fi

# Validate archive members before extracting anything into the workspace.
python - "$WS_BACKUP" <<'PY'
import sys
from app.migration_runner import validate_workspace_archive

validate_workspace_archive(sys.argv[1])
PY

# Restore DB into a fresh database via createdb + psql.
# Since pg_dump now uses --format=plain, all dumps are plain-text SQL.
python - "$DB_BACKUP" "$TARGET_DB" "$CREATEDB_COMMAND" <<'PY'
import sys
from pathlib import Path
from app.migration_runner import resolve_database_url, restore_database

target = restore_database(
    resolve_database_url(),
    Path(sys.argv[1]),
    sys.argv[2],
    createdb_command=sys.argv[3],
)
print(f"Restored database: {target}")
PY

mkdir -p "$WORKSPACE_DIR"
tar -C /app/workspace -xzf "$WS_BACKUP" --no-same-owner --no-same-permissions
echo "Restored workspace into /app/workspace"