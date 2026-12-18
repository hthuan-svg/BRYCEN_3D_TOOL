"""Shared local persistence helpers."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading
import time
from typing import Any


_PATH_LOCKS = tuple(threading.RLock() for _ in range(64))
_LOCK_STATE = threading.local()


# [PHASE:P5] Serialize Annotation sidecar access across threads and processes.
@contextmanager
def file_lock(path: str | Path, timeout: float = 30.0):
    """Serialize access to a data path across threads and local processes."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    key = os.path.normcase(str(path.resolve()))
    local_lock = _PATH_LOCKS[hash(key) % len(_PATH_LOCKS)]
    with local_lock:
        held = getattr(_LOCK_STATE, 'held', {})
        if key in held:
            held[key] += 1
            try:
                yield
            finally:
                held[key] -= 1
            return

        lock_path = path.with_name(path.name + '.lock')
        with lock_path.open('a+b') as handle:
            if handle.seek(0, os.SEEK_END) == 0:
                handle.write(b'\0')
                handle.flush()
            handle.seek(0)
            deadline = time.monotonic() + timeout
            if os.name == 'nt':
                import msvcrt

                while True:
                    try:
                        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                        break
                    except OSError:
                        if time.monotonic() >= deadline:
                            raise TimeoutError(f'Timed out waiting for file lock: {path}')
                        time.sleep(0.05)
            else:
                import fcntl

                while True:
                    try:
                        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                        break
                    except BlockingIOError:
                        if time.monotonic() >= deadline:
                            raise TimeoutError(f'Timed out waiting for file lock: {path}')
                        time.sleep(0.05)

            held[key] = 1
            _LOCK_STATE.held = held
            try:
                yield
            finally:
                del held[key]
                handle.seek(0)
                if os.name == 'nt':
                    msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
                else:
                    fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def _validate_backup_count(backup_count: int) -> None:
    if isinstance(backup_count, bool) or not isinstance(backup_count, int) or backup_count < 0:
        raise ValueError('backup_count must be a non-negative integer')


def rotate_backups(path: str | Path, backup_count: int) -> None:
    path = Path(path)
    _validate_backup_count(backup_count)
    if not backup_count or not path.is_file():
        return

    backup_temp = None
    try:
        with tempfile.NamedTemporaryFile(
            mode='wb',
            prefix=path.name + '.',
            suffix='.bak.tmp',
            dir=path.parent,
            delete=False,
        ) as handle:
            backup_temp = Path(handle.name)
            with path.open('rb') as source:
                shutil.copyfileobj(source, handle)
            handle.flush()
            os.fsync(handle.fileno())

        for index in range(backup_count, 1, -1):
            previous = path.with_name(f'{path.name}.bak.{index - 1}')
            destination = path.with_name(f'{path.name}.bak.{index}')
            if previous.is_file():
                os.replace(previous, destination)
        os.replace(backup_temp, path.with_name(f'{path.name}.bak.1'))
        backup_temp = None
    finally:
        if backup_temp is not None:
            try:
                backup_temp.unlink()
            except FileNotFoundError:
                pass


def atomic_json(path: str | Path, data: Any, backup_count: int = 0, *, indent=2) -> None:
    # [PHASE:P5] Use unique same-directory temps so replacement remains atomic.
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    _validate_backup_count(backup_count)
    serialized = json.dumps(data, ensure_ascii=False, indent=indent,separators=(',',':') if indent is None else None)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(
            mode='w',
            encoding='utf8',
            prefix=path.name + '.',
            suffix='.tmp',
            dir=path.parent,
            delete=False,
        ) as handle:
            temp = Path(handle.name)
            handle.write(serialized)
            handle.flush()
            os.fsync(handle.fileno())
        rotate_backups(path, backup_count)
        os.replace(temp, path)
        temp = None
    finally:
        if temp is not None:
            try:
                temp.unlink()
            except FileNotFoundError:
                pass

