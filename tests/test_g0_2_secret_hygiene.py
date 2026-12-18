"""Regression tests for G0.2 secret cleanup and progress archiving."""

from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]

SECRET_FILES = [
    "add_column.sh",
    "check_db.sh",
    "diag_click_starvation.py",
    "diag_gpu.py",
    "diag_login_storage.py",
    "diag_mode_picker.py",
    "diag_scene_lock.py",
    "remote_debug_sessions.py",
    "remote_rebuild.py",
    "remote_run_test.py",
    "remote_test_protected.py",
    "scripts_tmp_seed_admin.py",
    "test_auth.sh",
    "test_auth_full.py",
    "test_auth_full.sh",
    "test_browse.ps1",
    "test_jwt_gate.py",
    "test_refresh.py",
    "test_refresh.sh",
    "test_session_401.py",
    "test_ui_gate.py",
    "tests_legacy/test_f18_work_info_admin.py",
]

PLACEHOLDER = re.compile(
    r"(?i)(?:change_me|change-me|your_|placeholder|redacted|"
    r"\$\{[^}]+\}|\$env:|os\.getenv|os\.environ|getenv|"
    r"secret[_-]?from[_-]?environment)"
)


def test_repo_ignores_runtime_secret_and_data_directories():
    gitignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
    entries = {line.strip().rstrip("/") for line in gitignore.splitlines()}
    assert {".env", "uploads", "workspace"} <= entries


def test_progress_is_archived_and_current_file_is_short():
    progress = ROOT / "docs/PROGRESS.md"
    archive = ROOT / "docs/PROGRESS_ARCHIVE.md"
    assert archive.exists()
    assert len(progress.read_text(encoding="utf-8").splitlines()) <= 40
    assert "PROGRESS_ARCHIVE.md" in progress.read_text(encoding="utf-8")


def test_sensitive_files_read_credentials_from_environment():
    hardcoded_password = re.compile(
        r"(?i)(?:password|passwd|admin_password)\s*=\s*['\"][^'\"]+['\"]"
    )
    hardcoded_token = re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}")

    for relative_path in SECRET_FILES:
        text = (ROOT / relative_path).read_text(encoding="utf-8")
        assert not hardcoded_token.search(text), relative_path
        for match in hardcoded_password.finditer(text):
            assert PLACEHOLDER.search(match.group(0)), (
                f"{relative_path} contains a non-placeholder credential"
            )


def test_notes_and_progress_do_not_document_secret_values():
    for relative_path in ("docs/NOTES.md", "docs/PROGRESS.md"):
        text = (ROOT / relative_path).read_text(encoding="utf-8")
        assert not re.search(
            r"(?i)(?:password|mật khẩu)\s*[=:].{0,20}(?:[A-Za-z0-9!@#$%^&*_-]{8,})",
            text,
        ), relative_path
