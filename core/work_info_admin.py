"""[PHASE:P6] Authenticated, conserved transfers of real per-frame work credit."""
import copy
import datetime as dt
import hashlib
import hmac
import json
import secrets
import threading
import time
from collections import Counter

from core.work_info import WorkInfo, LOCATIONS
from review_error_storage import file_lock


class AdminSessions:
    def __init__(self, clock=time.monotonic, ttl=900):
        self.clock, self.ttl = clock, ttl
        self.sessions = {}
        self.lock = threading.Lock()

    def login(self, username, password, scene_id):
        if not (isinstance(username, str) and isinstance(password, str)
                and hmac.compare_digest(username.encode(), b'admin')
                and hmac.compare_digest(password.encode(), b'admin')):
            raise PermissionError('Sai tài khoản hoặc mật khẩu Admin')
        with self.lock:
            self.sessions = {k: v for k, v in self.sessions.items() if v[1] > self.clock()}
            if len(self.sessions) >= 256:
                raise PermissionError('Hãy đăng nhập lại Admin')
            token = secrets.token_urlsafe(32)
            self.sessions[token] = (scene_id, self.clock() + self.ttl)
        return {'admin_token': token, 'expires_in': self.ttl}

    def require(self, token, scene_id):
        with self.lock:
            value = self.sessions.get(token) if isinstance(token, str) else None
            if not value or value[0] != scene_id or value[1] <= self.clock():
                raise PermissionError('Hãy đăng nhập lại Admin')


def _digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                    separators=(',', ':')).encode()).hexdigest()


def _totals(data):
    counts = Counter(dict.fromkeys(('tags', 'skip_tags', 'adds', 'deletes', 'edits', 'checked'), 0))
    for row in WorkInfo.rows(data).values():
        for key in ('tags', 'skip_tags', 'adds', 'deletes', 'edits', 'checked'):
            counts[key] += len(row[key])
    return dict(counts)


def transfer(store, scene, request, *, commit=False, actor='admin'):
    """Move ledger records, never annotation geometry, counts or elapsed time.

    The revision excludes timer sessions so normal time saves do not invalidate a
    preview. Source records, inventory and previous transfers are still checked.
    """
    source = request.get('from_account')
    location, name = request.get('to_location'), request.get('to_name')
    if (location not in LOCATIONS or not isinstance(name, str) or not name.strip()
            or len(name.strip()) > 80 or any(ord(c) < 32 for c in name) or ' · ' in name):
        raise ValueError('Account nhận không hợp lệ')
    target = location + ' · ' + name.strip()
    if not isinstance(source, str) or not source or source == target:
        raise ValueError('Hãy chọn hai Account khác nhau')
    day = request.get('day')
    try:
        if dt.date.fromisoformat(day).isoformat() != day:
            raise ValueError()
    except (TypeError, ValueError):
        raise ValueError('Ngày công không hợp lệ') from None
    kind = request.get('kind')
    if kind not in ('annotations', 'checked', 'skipped'):
        raise ValueError('Loại tag không hợp lệ')
    filters = {}
    for key in ('ids', 'classes'):
        value = request.get(key, [])
        if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
            raise ValueError('Bộ lọc không hợp lệ')
        filters[key] = set(value)
    start, end, limit = (request.get(k) for k in ('frame_start', 'frame_end', 'limit'))
    for value in (start, end, limit):
        if value is not None and (type(value) is not int or value < 1):
            raise ValueError('Frame hoặc số tag không hợp lệ')
    if start and end and start > end:
        raise ValueError('Frame hoặc số tag không hợp lệ')
    note = request.get('note', '')
    if not isinstance(note, str) or len(note) > 1000:
        raise ValueError('Ghi chú quá dài')
    with file_lock(store.path):
        data = store._load()
        inventory = WorkInfo.inventory(scene)
        order = scene.get('frame_order') or sorted({frame for frame, _ in inventory})
        positions = {int(frame): index + 1 for index, frame in enumerate(order)}
        inventory_signature = sorted((f, i, v['label'], v['class'], positions.get(f)) for (f, i), v in inventory.items())
        revision = _digest([data['tags'], data['review'], data.get('objects', {}),
                            data.get('admin_history', []), inventory_signature])
        if commit and request.get('revision') != revision:
            raise ValueError('Dữ liệu đã thay đổi; hãy xem trước lại')
        candidates = []
        group = 'tags' if kind == 'annotations' else 'review'
        for key, record in data[group].items():
            if record['account'] != source or record['date'] != day:
                continue
            if group == 'tags' and record.get('action') == 'delete':
                continue
            if group == 'review' and record['status'] != kind:
                continue
            frames = [record['frame']] if group == 'tags' else record['frames']
            for frame in frames:
                current = inventory.get((int(frame), str(record['id'])))
                if not current:
                    continue
                if (filters['ids'] and current['label'] not in filters['ids']
                        or filters['classes'] and current['class'] not in filters['classes']
                        or start and positions[int(frame)] < start or end and positions[int(frame)] > end):
                    continue
                candidates.append({'record': key, 'id': str(record['id']), 'frame': int(frame),
                                   'label': current['label'], 'class': current['class'], 'tool_frame': positions[int(frame)]})
        candidates.sort(key=lambda r: (r['frame'], r['label'], r['id']))
        if len({(r['frame'], r['id']) for r in candidates}) != len(candidates):
            raise ValueError('Tag trùng trong dữ liệu nguồn; không thể chuyển giao')
        if limit is not None:
            if limit > len(candidates):
                raise ValueError('Số tag yêu cầu vượt quá số tag thực tế')
            candidates = candidates[:limit]
        if not candidates:
            raise ValueError('Không có tag thực tế phù hợp để chuyển giao')
        updated = copy.deepcopy(data)
        if group == 'tags':
            for entry in candidates:
                original = updated['tags'].pop(entry['record'])
                dest = json.dumps([day, target, entry['frame'], original['id']], ensure_ascii=False)
                if dest in updated['tags'] or any(r['date'] == day and r['account'] == target
                        and r['frame'] == entry['frame'] and str(r['id']) == entry['id']
                        for r in updated['tags'].values()):
                    raise ValueError('Account nhận đã có tag này; không thể đếm trùng')
                original['account'] = target
                updated['tags'][dest] = original
                obj = updated.get('objects', {}).get(json.dumps([entry['frame'], entry['id']]))
                if original.get('added', original.get('action') == 'add') and obj and obj.get('creator') == source:
                    obj['creator'] = target
        else:
            by_record = {}
            for entry in candidates:
                by_record.setdefault(entry['record'], []).append(entry['frame'])
            for key, frames in by_record.items():
                original = updated['review'].pop(key)
                moved = set(frames)
                remaining = [f for f in original['frames'] if f not in moved]
                if remaining:
                    updated['review'][key] = {**original, 'frames': remaining}
                dest = json.dumps(['admin', original['id'], target, day, kind], ensure_ascii=False)
                previous = updated['review'].get(dest)
                if previous:
                    if moved & set(previous['frames']):
                        raise ValueError('Account nhận đã có tag này; không thể đếm trùng')
                    frames = sorted(set(previous['frames']) | moved)
                updated['review'][dest] = {**original, 'account': target, 'frames': frames}
        before_totals, after_totals = _totals(data), _totals(updated)
        if before_totals != after_totals:
            raise ValueError('Chuyển giao gây trùng số liệu; hãy điều chỉnh lựa chọn')
        result = {'revision': revision, 'count': len(candidates), 'scene_tags': len(inventory),
                  'from_account': source, 'to_account': target, 'day': day, 'kind': kind,
                  'tags': candidates, 'totals_before': before_totals, 'totals_after': after_totals}
        if commit:
            audit = {**result, 'id': secrets.token_hex(16), 'at': dt.datetime.now().astimezone().isoformat(timespec='seconds'),
                     'actor': actor, 'note': note}
            updated.setdefault('admin_history', []).append(audit)
            store._save(updated)
            return {**result, 'ok': True, 'history_id': audit['id']}
        return result
