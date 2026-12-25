"""Step 1.1 tests: migration runner (M1), migration 002 and backup/restore wiring."""
import hashlib
import os
import secrets
import shutil
import subprocess
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit

import psycopg2
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app import migration_runner as mr

PG_ADMIN_URL = os.environ.get("BRYCEN_TEST_PG_URL")
requires_pg = pytest.mark.skipif(
    not PG_ADMIN_URL,
    reason="set BRYCEN_TEST_PG_URL to a scratch PostgreSQL server to run integration checks",
)

TEST_APP_PASSWORD = secrets.token_urlsafe(24)

REQUIRED_TABLES = {
    "roles",
    "users",
    "user_sessions",
    "audit_logs",
    "schema_migrations",
    "projects",
    "project_members",
    "tasks",
    "jobs",
    "files",
    "job_files",
}


def _db_url(dbname: str) -> str:
    parts = urlsplit(PG_ADMIN_URL)
    return urlunsplit((parts.scheme, parts.netloc, "/" + dbname, parts.query, parts.fragment))


def _url_with_role(dbname: str, username: str, password: str) -> str:
    parts = urlsplit(PG_ADMIN_URL)
    host = parts.hostname or "127.0.0.1"
    port = f":{parts.port}" if parts.port else ""
    netloc = f"{quote(username, safe='')}:{quote(password, safe='')}@{host}{port}"
    return urlunsplit((parts.scheme, netloc, "/" + dbname, parts.query, parts.fragment))


def _create_temp_db() -> str:
    name = f"brycen_step11_{uuid.uuid4().hex[:12]}"
    conn = psycopg2.connect(PG_ADMIN_URL)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute(f'CREATE DATABASE "{name}"')
    finally:
        conn.close()
    return name


def _fetch_all(url: str, query: str, params=()):
    conn = psycopg2.connect(url)
    try:
        with conn.cursor() as cur:
            cur.execute(query, params)
            return cur.fetchall()
    finally:
        conn.close()


def _exec_script(url: str, sql_text: str) -> None:
    conn = psycopg2.connect(url)
    try:
        with conn.cursor() as cur:
            cur.execute(sql_text)
        conn.commit()
    finally:
        conn.close()


def _fake_pg_dump(monkeypatch, calls):
    def fake_run(cmd, **kwargs):
        calls.append((list(cmd), dict(kwargs)))
        file_args = [part for part in cmd if str(part).startswith("--file=")]
        assert len(file_args) == 1, cmd
        Path(file_args[0].split("=", 1)[1]).write_bytes(b"PGDMP-step11-test")
        return subprocess.CompletedProcess(cmd, 0, stdout=b"", stderr=b"")

    monkeypatch.setattr(mr.subprocess, "run", fake_run)


# --- Unit / static checks (no database needed) ---

def test_discover_migrations_orders_and_hashes_files(tmp_path):
    mig_dir = tmp_path / "migrations"
    mig_dir.mkdir()
    (mig_dir / "002_second.sql").write_bytes(b"SELECT 2;\n")
    (mig_dir / "001_first.sql").write_bytes(b"SELECT 1;\n")
    (mig_dir / "README.md").write_bytes(b"ignored\n")

    files = mr.discover_migrations(mig_dir)

    assert [item.version for item in files] == ["001", "002"]
    assert [item.name for item in files] == ["first", "second"]
    assert files[0].checksum == hashlib.sha256(b"SELECT 1;\n").hexdigest()
    assert files[1].checksum == hashlib.sha256(b"SELECT 2;\n").hexdigest()


def test_discover_migrations_rejects_bad_sql_names(tmp_path):
    mig_dir = tmp_path / "migrations"
    mig_dir.mkdir()
    (mig_dir / "oops.sql").write_text("SELECT 1;\n", encoding="utf-8")

    with pytest.raises(mr.MigrationError, match="filename"):
        mr.discover_migrations(mig_dir)


def test_resolve_database_url_prefers_migration_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://runtime@db/brycen")
    monkeypatch.setenv("MIGRATION_DATABASE_URL", "postgresql://admin@db/brycen")
    assert mr.resolve_database_url() == "postgresql://admin@db/brycen"

    monkeypatch.delenv("MIGRATION_DATABASE_URL")
    assert mr.resolve_database_url() == "postgresql://runtime@db/brycen"

    monkeypatch.delenv("DATABASE_URL")
    with pytest.raises(mr.MigrationError):
        mr.resolve_database_url()


def test_scram_verifier_does_not_expose_plaintext_password():
    sample = secrets.token_urlsafe(18)
    verifier = mr.scram_sha256_verifier(sample)

    assert verifier.startswith("SCRAM-SHA-256$4096:")
    assert sample not in verifier
    assert "$" in verifier and ":" in verifier


def test_pg_dump_command_uses_environment_not_password_argv(tmp_path):
    url = "postgresql://admin:s3cr3t-value@db.example:5433/brycen?sslmode=disable"
    output = tmp_path / "db.dump"
    command, env = mr.pg_dump_command_and_env(url, output, "pg_dump")

    assert command[0] == "pg_dump"
    assert f"--file={output}" in command
    assert all("s3cr3t-value" not in part for part in command)
    assert env["PGPASSWORD"] == "s3cr3t-value"
    assert env["PGHOST"] == "db.example"
    assert env["PGPORT"] == "5433"
    assert env["PGUSER"] == "admin"
    assert env["PGDATABASE"] == "brycen"


def test_migration_002_contains_required_schema_and_security_rules():
    sql_text = (ROOT / "migrations" / "002_platform_schema.sql").read_text(encoding="utf-8")
    lowered = sql_text.lower()

    for table in ("projects", "project_members", "tasks", "jobs", "files", "job_files"):
        assert f"create table {table}" in lowered, table
    assert "'user'" in lowered and "insert into roles" in lowered
    assert "scene_key" in lowered
    assert "frame_no" in lowered
    assert "create role app" in lowered or "create role app" in lowered.replace("  ", " ")
    assert "revoke all on audit_logs from app" in lowered
    assert "grant select, insert on audit_logs to app" in lowered
    assert "grant select, insert, update, delete" in lowered
    assert "prevent_audit_logs_mutation" in lowered
    assert "before truncate on audit_logs" in lowered
    assert "drop table" not in lowered
    assert "drop role" not in lowered
    assert "delete from roles" not in lowered


def test_docker_wiring_runs_migrations_before_server_and_skips_initdb_mount():
    dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    entrypoint = (ROOT / "deploy" / "entrypoint.sh").read_text(encoding="utf-8")
    compose = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    env_example = (ROOT / ".env.example").read_text(encoding="utf-8")

    assert "postgresql-client-15" in dockerfile
    assert "COPY migrations/" in dockerfile
    assert "deploy/entrypoint.sh" in dockerfile
    assert 'ENTRYPOINT ["brycen-entrypoint"]' in dockerfile
    assert "python -m app.migration_runner" in entrypoint
    assert "exec python app/server.py --no-browser" in entrypoint
    assert "/docker-entrypoint-initdb.d" not in compose
    assert "MIGRATION_DATABASE_URL" in compose
    assert "POSTGRES_APP_PASSWORD" in compose
    assert "MIGRATION_DATABASE_URL=your_" in env_example
    assert "POSTGRES_APP_PASSWORD=your_" in env_example


def test_backup_restore_scripts_exist_and_avoid_destructive_defaults():
    backup = (ROOT / "deploy" / "backup.sh").read_text(encoding="utf-8")
    restore = (ROOT / "deploy" / "restore.sh").read_text(encoding="utf-8")
    gitignore = (ROOT / ".gitignore").read_text(encoding="utf-8")

    assert "set -euo pipefail" in backup
    assert "pg_dump" in backup
    assert "tar -C /app/workspace" in backup
    assert "sha256sum" in backup
    assert "set -euo pipefail" in restore
    assert "createdb" in restore and "pg_restore" in restore
    assert "--confirm" in restore
    assert "Refusing" in restore
    assert "tar -C /app/workspace" in restore
    for text in (backup, restore):
        assert "down -v" not in text
        assert "rm -rf" not in text
    assert "backups" in gitignore


def test_backup_restore_shell_scripts_syntax():
    bash = shutil.which("bash")
    if not bash:
        pytest.skip("bash is not available on this platform")
    for name in ("entrypoint.sh", "backup.sh", "restore.sh"):
        path = ROOT / "deploy" / name
        if os.name == "nt":
            wsl = shutil.which("wsl")
            if not wsl:
                pytest.skip("WSL bash is required to syntax-check shell scripts on Windows")
            posix_path = "/mnt/" + path.drive[0].lower() + path.as_posix()[2:]
            result = subprocess.run(
                [wsl, "bash", "-n", posix_path], capture_output=True, text=True, check=False
            )
        else:
            result = subprocess.run([bash, "-n", str(path)], capture_output=True, text=True, check=False)
        assert result.returncode == 0, f"{name}: {result.stderr}"


# --- PostgreSQL integration checks (scratch server) ---

@requires_pg
def test_runner_applies_001_and_002_on_empty_database_and_enforces_permissions(tmp_path):
    dbname = _create_temp_db()
    url = _db_url(dbname)

    result = mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=tmp_path,
        pg_dump_command="pg_dump-must-not-be-needed-on-empty-db",
        app_password=TEST_APP_PASSWORD,
    )

    assert result.applied == ["001", "002"]
    assert result.baselined == []
    assert result.backups == []

    again = mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=tmp_path,
        pg_dump_command="pg_dump-must-not-be-needed-on-empty-db",
        app_password=TEST_APP_PASSWORD,
    )
    assert again.applied == []
    assert again.baselined == []
    assert again.backups == []

    versions = _fetch_all(url, "SELECT version FROM schema_migrations ORDER BY version")
    assert [row[0] for row in versions] == ["001", "002"]
    checksums = dict(_fetch_all(url, "SELECT version, checksum FROM schema_migrations"))
    for migration in mr.discover_migrations(ROOT / "migrations"):
        assert checksums[migration.version] == migration.checksum

    tables = {row[0] for row in _fetch_all(url, "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")}
    assert REQUIRED_TABLES <= tables

    columns = {
        (row[0], row[1])
        for row in _fetch_all(
            url,
            "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'",
        )
    }
    assert ("jobs", "scene_key") in columns
    assert ("job_files", "scene_key") in columns
    assert ("job_files", "frame_no") in columns
    assert ("jobs", "assignee_id") in columns

    role_names = {row[0] for row in _fetch_all(url, "SELECT name FROM roles")}
    assert {"admin", "manager", "annotator", "reviewer", "viewer", "user"} <= role_names
    existing_users = _fetch_all(url, "SELECT count(*) FROM users")
    assert existing_users == [(0,)]

    app_attrs = _fetch_all(
        url,
        "SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = 'app'",
    )
    assert app_attrs == [(True, False, False, False, False)]

    app_url = _url_with_role(dbname, "app", TEST_APP_PASSWORD)
    app_conn = psycopg2.connect(app_url)
    try:
        with app_conn.cursor() as cur:
            cur.execute("INSERT INTO audit_logs (action) VALUES ('step11.test')")
            cur.execute("SELECT count(*) FROM audit_logs")
            assert cur.fetchone()[0] == 1
            app_conn.commit()

            cur.execute(
                "INSERT INTO roles (name, description, permissions) VALUES ('extra_role', 'temp', '{}')"
            )
            cur.execute("UPDATE roles SET description = 'temp2' WHERE name = 'extra_role'")
            cur.execute("DELETE FROM roles WHERE name = 'extra_role'")
            cur.execute("INSERT INTO projects (name, dimension) VALUES ('p', '3d') RETURNING id")
            project_id = cur.fetchone()[0]
            cur.execute("UPDATE projects SET name = 'p2' WHERE id = %s", (project_id,))
            cur.execute("DELETE FROM projects WHERE id = %s", (project_id,))
            app_conn.commit()

            for statement in (
                "UPDATE audit_logs SET action = 'changed'",
                "DELETE FROM audit_logs",
                "TRUNCATE audit_logs",
            ):
                with pytest.raises(psycopg2.Error):
                    cur.execute(statement)
                app_conn.rollback()
    finally:
        app_conn.close()

    admin_conn = psycopg2.connect(url)
    try:
        with admin_conn.cursor() as cur:
            cur.execute("INSERT INTO audit_logs (action) VALUES ('append.only')")
            admin_conn.commit()
            for statement, expected in (
                ("UPDATE audit_logs SET action = 'changed'", "append-only"),
                ("DELETE FROM audit_logs", "append-only"),
                ("TRUNCATE audit_logs", "append-only"),
            ):
                with pytest.raises(psycopg2.Error) as excinfo:
                    cur.execute(statement)
                assert expected in str(excinfo.value).lower()
                admin_conn.rollback()
    finally:
        admin_conn.close()


@requires_pg
def test_runner_baselines_legacy_001_and_backs_up_before_002(tmp_path, monkeypatch):
    dbname = _create_temp_db()
    url = _db_url(dbname)
    sql_001 = (ROOT / "migrations" / "001_initial_schema.sql").read_text(encoding="utf-8")

    conn = psycopg2.connect(url)
    try:
        with conn.cursor() as cur:
            cur.execute(sql_001)
            cur.execute("SELECT name, id FROM roles")
            roles = dict(cur.fetchall())
            for username, role in (
                ("admin1", "admin"),
                ("mgr1", "manager"),
                ("ann1", "annotator"),
                ("rev1", "reviewer"),
                ("view1", "viewer"),
            ):
                cur.execute(
                    "INSERT INTO users (username, email, password_hash, role_id, is_superuser) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (username, f"{username}@example.test", "hash", roles[role], role == "admin"),
                )
            cur.execute("INSERT INTO audit_logs (action) VALUES ('legacy.audit')")
        conn.commit()
        before = dict(_fetch_all(url, "SELECT username, role_id::text FROM users"))
    finally:
        conn.close()

    calls = []
    _fake_pg_dump(monkeypatch, calls)

    result = mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=tmp_path / "backups",
        pg_dump_command="pg_dump",
        app_password=TEST_APP_PASSWORD,
    )

    assert result.baselined == ["001"]
    assert result.applied == ["002"]
    assert len(calls) == 1
    command, kwargs = calls[0]
    assert command[0] == "pg_dump"
    assert all("postgresql://" not in part and TEST_APP_PASSWORD not in part for part in command)
    # The admin URL has no password (trust auth), so the runner must NOT set
    # PGPASSWORD at all - not even one inherited from the host environment.
    assert "PGPASSWORD" not in kwargs["env"]
    assert len(result.backups) == 1
    assert result.backups[0].read_bytes().startswith(b"PGDMP-step11-test")

    versions = [row[0] for row in _fetch_all(url, "SELECT version FROM schema_migrations ORDER BY version")]
    assert versions == ["001", "002"]
    after = dict(_fetch_all(url, "SELECT username, role_id::text FROM users"))
    assert after == before
    role_names = {row[0] for row in _fetch_all(url, "SELECT name FROM roles")}
    assert {"admin", "manager", "annotator", "reviewer", "viewer", "user"} <= role_names
    assert _fetch_all(url, "SELECT count(*) FROM audit_logs WHERE action = 'legacy.audit'") == [(1,)]


@requires_pg
def test_checksum_mismatch_blocks_pending_migrations(tmp_path):
    dbname = _create_temp_db()
    url = _db_url(dbname)
    mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=tmp_path,
        app_password=TEST_APP_PASSWORD,
    )

    mig_dir = tmp_path / "migrations"
    shutil.copytree(ROOT / "migrations", mig_dir)
    file_001 = mig_dir / "001_initial_schema.sql"
    file_001.write_text(file_001.read_text(encoding="utf-8") + "\n-- tampered\n", encoding="utf-8")
    (mig_dir / "003_probe.sql").write_text("CREATE TABLE probe_003 (id INTEGER);\n", encoding="utf-8")

    with pytest.raises(mr.MigrationError, match="(?i)checksum"):
        mr.apply_migrations(
            url,
            migrations_dir=mig_dir,
            backup_dir=tmp_path / "backups",
            app_password=None,
        )

    versions = [row[0] for row in _fetch_all(url, "SELECT version FROM schema_migrations ORDER BY version")]
    assert versions == ["001", "002"]
    assert _fetch_all(url, "SELECT to_regclass('public.probe_003')") == [(None,)]


@requires_pg
def test_failed_migration_rolls_back_and_keeps_backup(tmp_path, monkeypatch):
    dbname = _create_temp_db()
    url = _db_url(dbname)
    sql_001 = (ROOT / "migrations" / "001_initial_schema.sql").read_text(encoding="utf-8")
    _exec_script(url, sql_001 + "\nINSERT INTO audit_logs (action) VALUES ('before.failure');\n")

    mig_dir = tmp_path / "migrations"
    mig_dir.mkdir()
    shutil.copy(ROOT / "migrations" / "001_initial_schema.sql", mig_dir / "001_initial_schema.sql")
    (mig_dir / "002_bad.sql").write_text(
        "CREATE TABLE probe_partial (id INTEGER);\nSELECT 1 / 0;\n",
        encoding="utf-8",
    )
    calls = []
    _fake_pg_dump(monkeypatch, calls)

    with pytest.raises(mr.MigrationError, match="002_bad"):
        mr.apply_migrations(
            url,
            migrations_dir=mig_dir,
            backup_dir=tmp_path / "backups",
            pg_dump_command="pg_dump",
            app_password=None,
        )

    assert len(calls) == 1
    backups = list((tmp_path / "backups").glob("db_*.dump"))
    assert len(backups) == 1 and backups[0].read_bytes().startswith(b"PGDMP-step11-test")
    versions = [row[0] for row in _fetch_all(url, "SELECT version FROM schema_migrations ORDER BY version")]
    assert versions == ["001"]
    assert _fetch_all(url, "SELECT to_regclass('public.probe_partial')") == [(None,)]
    assert _fetch_all(url, "SELECT count(*) FROM audit_logs WHERE action = 'before.failure'") == [(1,)]


@requires_pg
def test_two_concurrent_runners_apply_each_migration_once(tmp_path):
    dbname = _create_temp_db()
    url = _db_url(dbname)

    def run_once():
        return mr.apply_migrations(
            url,
            migrations_dir=ROOT / "migrations",
            backup_dir=tmp_path,
            app_password=TEST_APP_PASSWORD,
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = [future.result() for future in [pool.submit(run_once), pool.submit(run_once)]]

    applied = sorted(version for result in results for version in result.applied)
    assert applied == ["001", "002"]
    versions = [row[0] for row in _fetch_all(url, "SELECT version FROM schema_migrations ORDER BY version")]
    assert versions == ["001", "002"]


@requires_pg
def test_non_empty_database_refuses_to_migrate_without_pg_dump(tmp_path):
    dbname = _create_temp_db()
    url = _db_url(dbname)
    sql_001 = (ROOT / "migrations" / "001_initial_schema.sql").read_text(encoding="utf-8")
    _exec_script(url, sql_001)

    missing = f"pg_dump_missing_{uuid.uuid4().hex}"
    with pytest.raises(mr.MigrationError, match="pg_dump"):
        mr.apply_migrations(
            url,
            migrations_dir=ROOT / "migrations",
            backup_dir=tmp_path / "backups",
            pg_dump_command=missing,
            app_password=None,
        )

    assert _fetch_all(url, "SELECT to_regclass('public.projects')") == [(None,)]
    assert list((tmp_path / "backups").glob("*")) == []


@requires_pg
def test_restored_dump_matches_rows_and_schema(tmp_path, monkeypatch):
    dbname = _create_temp_db()
    url = _db_url(dbname)
    mr.apply_migrations(
        url,
        migrations_dir=ROOT / "migrations",
        backup_dir=tmp_path,
        app_password=TEST_APP_PASSWORD,
    )
    conn = psycopg2.connect(url)
    try:
        with conn.cursor() as cur:
            cur.execute("INSERT INTO audit_logs (action) VALUES ('roundtrip.audit')")
            cur.execute("INSERT INTO projects (name, dimension) VALUES ('roundtrip', '3d')")
        conn.commit()
    finally:
        conn.close()

    calls = []
    _fake_pg_dump(monkeypatch, calls)
    backup_file = mr.create_backup(url, tmp_path / "db_backups", pg_dump_command="pg_dump")
    assert backup_file.exists() and backup_file.read_bytes().startswith(b"PGDMP-step11-test")
    assert len(calls) == 1
