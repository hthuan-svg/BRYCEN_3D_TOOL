"""Cross-process lease locks for scenes stored in shared local folders."""
import json
import os
import time
import uuid
from pathlib import Path


class SceneLockError(PermissionError):
    pass


class SceneLockManager:
    def __init__(self, lease_seconds=120, clock=time.time):
        self.lease_seconds = lease_seconds
        self.clock = clock

    @staticmethod
    def lock_path(root):
        return Path(root).resolve() / 'bpo3d_annotation.lock'

    @staticmethod
    def legacy_lock_path(root):
        return Path(root).resolve() / '.basicai_annotation.lock'

    def _check_legacy(self, root, token):
        path = self.legacy_lock_path(root)
        value, age = self._read(path)
        if value is not None and not self._expired(age) and value.get('token') != token:
            return {'editable': False, 'owner': value.get('owner') or 'Người dùng khác',
                    'reason': 'Phiên công cụ cũ đang giữ quyền chỉnh sửa.', 'lock_file': path.name}
        return None

    def _read(self, path):
        try:
            stat = path.stat()
        except FileNotFoundError:
            return None, None
        try:
            value = json.loads(path.read_text('utf8'))
            if not isinstance(value, dict) or not isinstance(value.get('token'), str):
                value = {}
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            value = {}
        return value, max(0, self.clock() - stat.st_mtime)

    def _expired(self, age):
        return age is not None and age > self.lease_seconds

    def _take_over_expired(self, path):
        stale = path.with_name(path.name + '.stale-' + uuid.uuid4().hex)
        try:
            path.rename(stale)
        except FileNotFoundError:
            return True
        except OSError:
            return False
        try:
            stale.unlink(missing_ok=True)
        except OSError:
            pass
        return True

    def acquire(self, root, token, owner):
        if not isinstance(token, str) or not token:
            raise ValueError('Mã phiên khóa không hợp lệ')
        path = self.lock_path(root)
        try:
            legacy = self._check_legacy(root, token)
        except OSError as error:
            return {'editable': False, 'owner': '', 'reason': str(error), 'lock_file': path.name}
        if legacy:
            return legacy
        for _ in range(4):
            try:
                descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o666)
            except FileExistsError:
                try:existing, age = self._read(path)
                except OSError as error:
                    return {'editable': False, 'owner': '', 'reason': str(error), 'lock_file': path.name}
                if existing is None:continue
                if existing and existing.get('token') == token and not self._expired(age):
                    if existing.get('owner')!=owner:
                        return self.update_owner(root,token,owner)
                    try:os.utime(path, None)
                    except OSError as error:
                        return {'editable': False, 'owner': owner, 'reason': str(error), 'lock_file': path.name}
                    return {'editable': True, 'owner': owner, 'lock_file': path.name}
                if not self._expired(age):
                    return {'editable': False, 'owner': (existing or {}).get('owner') or 'Người dùng khác',
                            'lock_file': path.name}
                if not self._take_over_expired(path):
                    return {'editable': False, 'owner': 'Không thể thu hồi khóa hết hạn',
                            'reason': 'Không có quyền cập nhật file khóa', 'lock_file': path.name}
                continue
            except OSError as error:
                return {'editable': False, 'owner': '', 'reason': str(error), 'lock_file': path.name}
            try:
                payload = json.dumps({
                    'schemaVersion': 1,
                    'token': token,
                    'owner': owner,
                    'created_at': self.clock(),
                }, ensure_ascii=False).encode('utf8')
                with os.fdopen(descriptor, 'wb') as lock_file:
                    lock_file.write(payload)
                    lock_file.flush()
                    os.fsync(lock_file.fileno())
            except OSError:
                path.unlink(missing_ok=True)
                raise
            return {'editable': True, 'owner': owner, 'lock_file': path.name}
        return {'editable': False, 'owner': 'Một người dùng khác đang mở cảnh',
                'lock_file': path.name}

    def heartbeat(self, root, token):
        path = self.lock_path(root)
        if self._check_legacy(root, token):
            raise SceneLockError('Phiên công cụ cũ đang giữ quyền chỉnh sửa.')
        try:value, age = self._read(path)
        except OSError as error:raise SceneLockError('Không thể đọc file khóa: ' + str(error)) from error
        if not value or value.get('token') != token or self._expired(age):
            raise SceneLockError('Quyền chỉnh sửa cảnh đã hết hạn hoặc thuộc người dùng khác')
        try:os.utime(path, None)
        except OSError as error:raise SceneLockError('Không thể gia hạn quyền chỉnh sửa: ' + str(error)) from error
        return {'editable': True, 'owner': value.get('owner', ''), 'lock_file': path.name}

    def update_owner(self, root, token, owner):
        if not isinstance(owner, str) or not owner.strip():
            raise ValueError('Tên account giữ khóa không hợp lệ')
        owner=owner.strip()[:120]
        path=self.lock_path(root)
        if self._check_legacy(root,token):
            raise SceneLockError('Phiên công cụ cũ đang giữ quyền chỉnh sửa.')
        try:value,age=self._read(path)
        except OSError as error:raise SceneLockError('Không thể đọc file khóa: '+str(error)) from error
        if not value or value.get('token')!=token or self._expired(age):
            raise SceneLockError('Không thể cập nhật account: quyền khóa đã hết hạn hoặc thuộc người dùng khác')
        value['owner']=owner
        temporary=path.with_name(path.name+'.tmp-'+uuid.uuid4().hex)
        try:
            descriptor=os.open(temporary,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o666)
            with os.fdopen(descriptor,'wb') as lock_file:
                lock_file.write(json.dumps(value,ensure_ascii=False).encode('utf8'))
                lock_file.flush()
                os.fsync(lock_file.fileno())
            current,current_age=self._read(path)
            if not current or current.get('token')!=token or self._expired(current_age):
                raise SceneLockError('Không thể cập nhật account: quyền khóa đã thay đổi')
            os.replace(temporary,path)
        except OSError as error:
            temporary.unlink(missing_ok=True)
            raise SceneLockError('Không thể cập nhật account giữ khóa: '+str(error)) from error
        except SceneLockError:
            temporary.unlink(missing_ok=True)
            raise
        return {'editable':True,'owner':owner,'lock_file':path.name}

    def require(self, root, token):
        path = self.lock_path(root)
        if self._check_legacy(root, token):
            raise SceneLockError('Phiên công cụ cũ đang giữ quyền chỉnh sửa.')
        try:value, age = self._read(path)
        except OSError as error:raise SceneLockError('Không thể đọc file khóa: ' + str(error)) from error
        if not value or value.get('token') != token or self._expired(age):
            raise SceneLockError('Cảnh đang ở chế độ chỉ xem; không có quyền lưu dữ liệu')

    def active_lock(self, root):
        try:legacy, legacy_age = self._read(self.legacy_lock_path(root))
        except OSError as error:raise SceneLockError('Không thể đọc file khóa: ' + str(error)) from error
        if legacy and not self._expired(legacy_age):
            return legacy
        try:value, age = self._read(self.lock_path(root))
        except OSError as error:raise SceneLockError('Không thể đọc file khóa: ' + str(error)) from error
        return value if value and not self._expired(age) else None

    def release(self, root, token):
        path = self.lock_path(root)
        try:value, _ = self._read(path)
        except OSError:return {'released': False}
        if not value or value.get('token') != token:
            return {'released': False}
        try:path.unlink(missing_ok=True)
        except OSError:return {'released': False}
        return {'released': True}
