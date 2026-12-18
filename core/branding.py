"""Canonical BRYCEN names and read/migration support for previous installations."""
import os
from pathlib import Path

SOURCE_MARKER = '.brycen-bpo3D_source.json'
LEGACY_SOURCE_MARKER = '.basicai_source.json'
QA_SCHEMA = 'brycen-bpo3D-qa-progress'
LEGACY_QA_SCHEMA = 'basicai-3d-qa-progress'
ENV_ALIASES = {
    'BRYCEN_BPO3D_HOME': 'BASICAI_REVIEW_HOME',
    'BRYCEN_BPO3D_PORT': 'BASICAI_REVIEW_PORT',
    'BRYCEN_BPO3D_USER_ID': 'BASICAI_USER_ID',
}


def env_value(name, default=None, environ=None):
    environ = os.environ if environ is None else environ
    if name in environ:
        return environ[name]
    legacy = ENV_ALIASES.get(name)
    return environ.get(legacy, default) if legacy else default


def source_marker(folder):
    """Prefer canonical metadata; atomically migrate the old filename if writable.

    Existing canonical files always win. Read-only sources remain readable through
    the legacy filename; source values/identity are never changed during migration.
    """
    folder = Path(folder)
    current, old = folder / SOURCE_MARKER, folder / LEGACY_SOURCE_MARKER
    if current.is_file() or not old.is_file():
        return current
    try:
        from review_error_storage import file_lock
        with file_lock(current):
            if not current.is_file() and old.is_file():
                old.rename(current)
        return current
    except OSError:
        return current if current.is_file() else old
