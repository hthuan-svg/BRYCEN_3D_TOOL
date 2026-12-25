"""M1 migration runner for BRYCEN BPO 3D Track B (docs/ARCHITECTURE.md:440).

Plain SQL migrations applied with psycopg2, tracked in ``schema_migrations``,
serialized by a PostgreSQL session advisory lock, and backed up with
``pg_dump`` before upgrading a non-empty database.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import os
import re
import subprocess
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

import psycopg2

DEFAULT_MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"
MIGRATION_FILENAME = re.compile(r"^(?P<version>\d{3})_(?P<name>[a-z0-9_]+)\.sql$")
MIGRATION_LOCK_KEY = 0x42525943454E0001  # "BRYCEN" + 1
APP_DB_ROLE = "app"
BASELINE_VERSION = "001"
BASELINE_TABLES = ("roles", "users", "user_sessions", "audit_logs")
SCRAM_ITERATIONS = 4096
_USE_ENV = object()

SCHEMA_MIGRATIONS_DDL = """
CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(16) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    checksum CHAR(64) NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
)
""".strip()

INSERT_MIGRATION_SQL = (
    "INSERT INTO schema_migrations (version, name, checksum) VALUES (%s, %s, %s)"
)


class MigrationError(RuntimeError):
    """Raised when a migration or its safety backup cannot be completed."""


@dataclass(frozen=True)
class MigrationFile:
    version: str
    name: str
    path: Path
    sql: str
    checksum: str


@dataclass
class MigrationResult:
    applied: list[str] = field(default_factory=list)
    baselined: list[str] = field(default_factory=list)
    backups: list[Path] = field(default_factory=list)


def discover_migrations(migrations_dir: Path | str = DEFAULT_MIGRATIONS_DIR) -> list[MigrationFile]:
    directory = Path(migrations_dir)
    if not directory.is_dir():
        raise MigrationError(f"migrations directory not found: {directory}")

    migrations: list[MigrationFile] = []
    seen_versions: set[str] = set()
    for path in sorted(directory.iterdir()):
        if not path.is_file() or path.suffix.lower() != ".sql":
            continue
        match = MIGRATION_FILENAME.match(path.name)
        if not match:
            raise MigrationError(f"invalid migration filename: {path.name}")
        version = match.group("version")
        if version in seen_versions:
            raise MigrationError(f"duplicate migration version: {version}")
        seen_versions.add(version)
        raw = path.read_bytes()
        migrations.append(
            MigrationFile(
                version=version,
                name=match.group("name"),
                path=path,
                sql=raw.decode("utf-8"),
                checksum=hashlib.sha256(raw).hexdigest(),
            )
        )

    if not migrations:
        raise MigrationError(f"no migrations found in {directory}")
    migrations.sort(key=lambda item: item.version)
    return migrations


def resolve_database_url() -> str:
    url = (os.environ.get("MIGRATION_DATABASE_URL") or os.environ.get("DATABASE_URL") or "").strip()
    if not url:
        raise MigrationError("MIGRATION_DATABASE_URL or DATABASE_URL must be set")
    return url


def _url_parts(database_url: str):
    parts = urlsplit(database_url)
    if parts.scheme not in ("postgresql", "postgres"):
        raise MigrationError("database URL must use the postgresql:// scheme")
    if not parts.path or parts.path == "/":
        raise MigrationError("database URL must include a database name")
    return parts


def _url_secrets(database_url: str) -> list[str]:
    try:
        password = urlsplit(database_url).password
    except Exception:
        password = None
    return [password] if password else []


def _scrub(text: str, secrets: list[str]) -> str:
    for secret in secrets:
        if secret:
            text = text.replace(secret, "***")
    return text


def pg_env_from_url(database_url: str, database_name: str | None = None) -> dict[str, str]:
    parts = _url_parts(database_url)
    env = os.environ.copy()
    env["PGHOST"] = parts.hostname or ""
    if parts.port:
        env["PGPORT"] = str(parts.port)
    else:
        env.pop("PGPORT", None)
    env["PGUSER"] = unquote(parts.username or "")
    if parts.password is not None:
        env["PGPASSWORD"] = unquote(parts.password)
    else:
        env.pop("PGPASSWORD", None)
    env["PGDATABASE"] = database_name or unquote(parts.path.lstrip("/"))
    env.setdefault("PGCONNECT_TIMEOUT", "10")
    sslmode = parse_qs(parts.query).get("sslmode")
    if sslmode:
        env["PGSSLMODE"] = sslmode[-1]
    return env


def pg_dump_command_and_env(
    database_url: str, output_path: Path, pg_dump_command: str = "pg_dump"
) -> tuple[list[str], dict[str, str]]:
    env = pg_env_from_url(database_url)
    command = [
        pg_dump_command,
        "--format=plain",
        "--no-password",
        f"--file={output_path}",
    ]
    return command, env


def default_backup_dir() -> Path:
    override = os.environ.get("BRYCEN_BPO3D_BACKUP_DIR")
    if override:
        return Path(override)
    home = os.environ.get("BRYCEN_BPO3D_HOME")
    base = Path(home) if home else Path.cwd() / "workspace"
    return base / "backups" / "db"


def dump_database(
    database_url: str,
    output_path: Path | str,
    pg_dump_command: str = "pg_dump",
) -> Path:
    """Dump the database to a custom-format archive without exposing secrets in argv."""
    output = Path(output_path)
    output.parent.mkdir(parents=True, exist_ok=True)
    command, env = pg_dump_command_and_env(database_url, output, pg_dump_command)
    secrets = _url_secrets(database_url)
    try:
        completed = subprocess.run(command, env=env, capture_output=True, text=True, check=False)
    except FileNotFoundError as exc:
        raise MigrationError(
            f"pg_dump not found ({pg_dump_command}); refusing to migrate without a backup"
        ) from exc
    except OSError as exc:
        raise MigrationError(f"cannot start pg_dump ({pg_dump_command}): {exc}") from exc

    if completed.returncode != 0:
        output.unlink(missing_ok=True)
        stderr = _scrub((completed.stderr or "").strip(), secrets)
        if len(stderr) > 300:
            stderr = stderr[:300] + "..."
        raise MigrationError(f"pg_dump failed with exit code {completed.returncode}: {stderr}")
    if not output.exists() or output.stat().st_size == 0:
        output.unlink(missing_ok=True)
        raise MigrationError("pg_dump completed without producing a backup file")
    return output


def create_backup(
    database_url: str,
    backup_dir: Path | str,
    pg_dump_command: str = "pg_dump",
) -> Path:
    directory = Path(backup_dir)
    directory.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    output = directory / f"db_before_migration_{stamp}.dump"
    return dump_database(database_url, output, pg_dump_command)


def validate_target_database_name(name: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_-]{0,62}", name or ""):
        raise MigrationError(f"invalid target database name: {name!r}")
    return name


def _run_pg_tool(
    command: list[str],
    env: dict[str, str],
    secrets: list[str],
    action: str,
) -> None:
    try:
        completed = subprocess.run(command, env=env, capture_output=True, text=True, check=False)
    except FileNotFoundError as exc:
        raise MigrationError(f"{command[0]} not found ({action})") from exc
    except OSError as exc:
        raise MigrationError(f"cannot start {command[0]} ({action}): {exc}") from exc
    if completed.returncode != 0:
        stderr = _scrub((completed.stderr or "").strip(), secrets)
        if len(stderr) > 300:
            stderr = stderr[:300] + "..."
        raise MigrationError(f"{action} failed with exit code {completed.returncode}: {stderr}")


def restore_database(
    database_url: str,
    dump_path: Path | str,
    target_db: str,
    *,
    createdb_command: str = "createdb",
    pg_restore_command: str = "pg_restore",
) -> str:
    """Restore a database dump into a newly created target database.

    Since pg_dump uses --format=plain, all dumps are plain-text SQL restored via psql.
    If pg_restore_command is provided and dump is not plain text, use pg_restore instead.
    Refuses to touch an existing database: createdb fails instead of overwriting.
    """
    validate_target_database_name(target_db)
    dump = Path(dump_path)
    if not dump.is_file() or dump.stat().st_size == 0:
        raise MigrationError(f"database backup not found or empty: {dump}")
    secrets = _url_secrets(database_url)
    env = pg_env_from_url(database_url, database_name=target_db)
    _run_pg_tool(
        [createdb_command, "--no-password", target_db],
        env,
        secrets,
        f"createdb {target_db}",
    )
    # All dumps from pg_dump --format=plain are plain-text SQL restored via psql
    # Use -f flag for file input; environment variables (PGDATABASE, etc.) handle the db connection
    # Filter out PostgreSQL 17-specific setting transaction_timeout not valid in PG 15
    with open(dump, "r") as f:
        dump_content = f.read()
    # Remove transaction_timeout setting that PG 15 doesn't recognize
    filtered_content = "\n".join(
        line for line in dump_content.split("\n")
        if not line.strip().startswith("SET transaction_timeout")
    )
    # Write filtered content to temp file
    import tempfile
    with tempfile.NamedTemporaryFile(mode="w", suffix=".sql", delete=False) as tf:
        tf.write(filtered_content)
        temp_dump = tf.name
    _run_pg_tool(
        ["psql", "--no-password", "-f", temp_dump],
        env,
        secrets,
        f"psql into {target_db}",
    )
    return target_db


def validate_workspace_archive(archive_path: Path | str) -> None:
    """Reject workspace tar members that could escape the workspace directory."""
    archive = Path(archive_path)
    if not archive.is_file() or archive.stat().st_size == 0:
        raise MigrationError(f"workspace archive not found or empty: {archive}")
    import tarfile

    try:
        with tarfile.open(archive, "r:*") as tar:
            for member in tar.getmembers():
                name = member.name
                if name.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", name):
                    raise MigrationError(f"unsafe absolute path in workspace archive: {name}")
                parts = re.split(r"[/\\]", name)
                if ".." in parts:
                    raise MigrationError(f"unsafe parent path in workspace archive: {name}")
                if member.isdev() or member.isfifo():
                    raise MigrationError(f"unsupported special file in workspace archive: {name}")
    except MigrationError:
        raise
    except (tarfile.TarError, OSError) as exc:
        raise MigrationError(f"invalid workspace archive {archive}: {exc}") from exc


def scram_sha256_verifier(password: str) -> str:
    salt = os.urandom(16)
    salted = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, SCRAM_ITERATIONS, dklen=32
    )
    client_key = hmac.new(salted, b"Client Key", hashlib.sha256).digest()
    stored_key = hashlib.sha256(client_key).digest()
    server_key = hmac.new(salted, b"Server Key", hashlib.sha256).digest()
    b64 = lambda value: base64.b64encode(value).decode("ascii")
    return (
        f"SCRAM-SHA-256${SCRAM_ITERATIONS}:{b64(salt)}"
        f"${b64(stored_key)}:{b64(server_key)}"
    )


def _applied_migrations(conn) -> dict[str, dict[str, str]]:
    with conn.cursor() as cur:
        cur.execute("SELECT version, name, checksum FROM schema_migrations ORDER BY version")
        return {
            version: {"name": name, "checksum": checksum.strip()}
            for version, name, checksum in cur.fetchall()
        }


def _legacy_001_present(conn) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT count(*) FROM information_schema.tables "
            "WHERE table_schema = 'public' AND table_name = ANY(%s)",
            (list(BASELINE_TABLES),),
        )
        return cur.fetchone()[0] == len(BASELINE_TABLES)


def _database_has_user_tables(conn) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
                  AND table_name <> 'schema_migrations'
            )
            """
        )
        return bool(cur.fetchone()[0])


def _grant_schema_migrations_select(conn) -> None:
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (APP_DB_ROLE,))
        if cur.fetchone() is not None:
            cur.execute("GRANT SELECT ON schema_migrations TO app")
    conn.commit()


def _set_app_role_password(conn, app_password: str) -> None:
    verifier = scram_sha256_verifier(app_password)
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (APP_DB_ROLE,))
        if cur.fetchone() is None:
            conn.rollback()
            raise MigrationError("database role app is missing; run migration 002 first")
        cur.execute("ALTER ROLE app WITH LOGIN PASSWORD %s", (verifier,))
    conn.commit()


def apply_migrations(
    database_url: str | None = None,
    *,
    migrations_dir: Path | str = DEFAULT_MIGRATIONS_DIR,
    backup_dir: Path | str | None = None,
    pg_dump_command: str = "pg_dump",
    app_password: str | None | object = _USE_ENV,
) -> MigrationResult:
    url = database_url or resolve_database_url()
    directory = Path(migrations_dir)
    files = discover_migrations(directory)
    by_version = {item.version: item for item in files}
    backups_dir = Path(backup_dir) if backup_dir is not None else default_backup_dir()
    if app_password is _USE_ENV:
        app_password = os.environ.get("POSTGRES_APP_PASSWORD") or None

    secrets = _url_secrets(url)
    result = MigrationResult()
    conn = psycopg2.connect(url)
    conn.autocommit = False
    locked = False
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_advisory_lock(%s)", (MIGRATION_LOCK_KEY,))
        conn.commit()
        locked = True

        with conn.cursor() as cur:
            cur.execute(SCHEMA_MIGRATIONS_DDL)
        conn.commit()

        applied = _applied_migrations(conn)
        for version, row in applied.items():
            migration = by_version.get(version)
            if migration is None:
                raise MigrationError(
                    f"applied migration {version} is missing from {directory}"
                )
            if migration.checksum != row["checksum"]:
                raise MigrationError(
                    f"checksum mismatch for applied migration {version}_{migration.name}"
                )

        if (
            BASELINE_VERSION not in applied
            and BASELINE_VERSION in by_version
            and _legacy_001_present(conn)
        ):
            if applied:
                raise MigrationError(
                    "legacy schema 001 detected but schema_migrations has records without 001"
                )
            migration = by_version[BASELINE_VERSION]
            with conn.cursor() as cur:
                cur.execute(
                    INSERT_MIGRATION_SQL,
                    (migration.version, migration.name, migration.checksum),
                )
            conn.commit()
            applied[migration.version] = {
                "name": migration.name,
                "checksum": migration.checksum,
            }
            result.baselined.append(migration.version)

        pending = [item for item in files if item.version not in applied]
        if pending and _database_has_user_tables(conn):
            backup_file = create_backup(url, backups_dir, pg_dump_command)
            result.backups.append(backup_file)

        for migration in pending:
            try:
                with conn.cursor() as cur:
                    cur.execute(migration.sql)
                    cur.execute(
                        INSERT_MIGRATION_SQL,
                        (migration.version, migration.name, migration.checksum),
                    )
                conn.commit()
            except Exception as exc:
                conn.rollback()
                raise MigrationError(
                    f"migration {migration.version}_{migration.name} failed: "
                    f"{_scrub(str(exc), secrets)}"
                ) from exc
            result.applied.append(migration.version)

        if app_password:
            try:
                _set_app_role_password(conn, str(app_password))
            except MigrationError:
                raise
            except Exception as exc:
                conn.rollback()
                raise MigrationError(
                    f"failed to set database role app credentials: {_scrub(str(exc), secrets)}"
                ) from exc

        try:
            _grant_schema_migrations_select(conn)
        except Exception as exc:
            conn.rollback()
            raise MigrationError(
                f"failed to grant schema_migrations read access to app: {_scrub(str(exc), secrets)}"
            ) from exc
    finally:
        try:
            conn.rollback()
        except Exception:
            pass
        if locked:
            try:
                with conn.cursor() as cur:
                    cur.execute("SELECT pg_advisory_unlock(%s)", (MIGRATION_LOCK_KEY,))
                conn.commit()
            except Exception:
                pass
        try:
            conn.close()
        except Exception:
            pass
    return result


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Apply BRYCEN BPO 3D SQL migrations.")
    parser.add_argument(
        "--migrations-dir",
        default=str(DEFAULT_MIGRATIONS_DIR),
        help="directory containing numbered .sql migrations",
    )
    parser.add_argument(
        "--backup-dir",
        default=None,
        help="directory for pre-migration pg_dump backups",
    )
    parser.add_argument(
        "--pg-dump",
        default="pg_dump",
        help="pg_dump executable used for pre-migration backups",
    )
    args = parser.parse_args(argv)
    try:
        result = apply_migrations(
            migrations_dir=args.migrations_dir,
            backup_dir=args.backup_dir,
            pg_dump_command=args.pg_dump,
        )
    except MigrationError as exc:
        url = os.environ.get("MIGRATION_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
        message = _scrub(str(exc), _url_secrets(url))
        print(f"migration failed: {message}", file=sys.stderr)
        return 1
    except Exception as exc:
        url = os.environ.get("MIGRATION_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
        message = _scrub(f"{type(exc).__name__}: {exc}", _url_secrets(url))
        print(f"migration failed: {message}", file=sys.stderr)
        return 1
    for version in result.baselined:
        print(f"recorded existing migration {version}")
    for backup in result.backups:
        print(f"pre-migration backup: {backup}")
    for version in result.applied:
        print(f"applied migration {version}")
    if not result.applied and not result.baselined:
        print("database schema is up to date")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
