"""Direct report edits are conserved allocations backed by actual ledger events."""
import copy
import datetime as dt
import json
import secrets
from collections import defaultdict, Counter
from core.work_info import WorkInfo, LOCATIONS
from core.work_info_admin import _digest, _totals
from review_error_storage import file_lock

COLS = ('adds', 'deletes', 'edits', 'checked', 'skip')
FLAGS = ('added', 'deleted', 'edited')


def edit_rows(data):
    return [{'account': account, 'day': day, 'ms': round(row['seconds'] * 1000),
             **{key: len(row['skip_tags'] if key == 'skip' else row[key]) for key in COLS}}
            for (account, day), row in sorted(WorkInfo.rows(data).items())]


def edit_table(store, scene, request, commit=False):
    incoming = request.get('rows')
    if not isinstance(incoming, list) or len(incoming) > 10000 or (not incoming and not request.get('deleted_rows') and not request.get('deleted_users')):
        raise ValueError('Bảng chỉnh sửa không hợp lệ')
    with file_lock(store.path):
        data = store._load(); updated = copy.deepcopy(data)
        before = {(r['account'], r['day']): r for r in edit_rows(data)}
        deleted_users = request.get('deleted_users', [])
        deleted_rows = request.get('deleted_rows', [])
        if (not isinstance(deleted_users, list) or any(not isinstance(a, str) for a in deleted_users)
                or not isinstance(deleted_rows, list) or len(deleted_rows) > 10000):
            raise ValueError('Yêu cầu xóa công không hợp lệ')
        known_accounts = {a for a, _ in before} | {r.get('account') for r in data.get('legacy', [])}
        if any(a not in known_accounts for a in deleted_users):raise ValueError('Yêu cầu xóa công không hợp lệ')
        removed = {key for key in before if key[0] in deleted_users}
        for row in deleted_rows:
            if not isinstance(row, dict) or not isinstance(row.get('account'), str) or not isinstance(row.get('day'), str):
                raise ValueError('Yêu cầu xóa công không hợp lệ')
            key = row['account'], row['day']
            if key not in before:raise ValueError('Yêu cầu xóa công không hợp lệ')
            removed.add(key)
        prior_deleted = {tuple(key) for key in data.get('admin_deleted_rows', [])}
        wanted = copy.deepcopy(before); time_edits = {}; seen = set()
        for row in incoming:
            if not isinstance(row, dict):raise ValueError('Bảng chỉnh sửa không hợp lệ')
            account, day = row.get('account'), row.get('day')
            if not isinstance(account, str) or not isinstance(day, str):raise ValueError('Account nhận không hợp lệ')
            loc, sep, name = account.partition(' · ')
            if (account, day) not in before and (not sep or loc not in LOCATIONS or not name.strip() or len(name) > 80
                    or ' · ' in name or any(ord(c) < 32 for c in name)):
                raise ValueError('Account nhận không hợp lệ')
            try:
                if dt.date.fromisoformat(day).isoformat() != day:raise ValueError()
            except (ValueError, TypeError):raise ValueError('Ngày công không hợp lệ') from None
            key = account, day
            if key in seen:raise ValueError('Bảng chỉnh sửa không hợp lệ')
            seen.add(key)
            current = wanted.setdefault(key, {'account': account, 'day': day, 'ms': 0, **dict.fromkeys(COLS, 0)})
            for col in COLS:
                value = row.get(col)
                if type(value) is not int or not 0 <= value <= 100000000:raise ValueError('Số liệu không hợp lệ')
                current[col] = value
            if 'ms' in row:
                if type(row['ms']) is not int or not 0 <= row['ms'] <= 864000000:raise ValueError('Số liệu không hợp lệ')
                time_edits[key] = row['ms'];current['ms'] = row['ms']
        for key in removed:
            wanted[key].update({**dict.fromkeys(COLS, 0), 'ms': 0})
            time_edits[key] = 0
        days = {day for _, day in wanted}
        for day in days:
            for col in COLS:
                old = sum(r[col] for (a, d), r in before.items() if d == day)
                new = sum(r[col] for (a, d), r in wanted.items() if d == day)
                if old != new:raise ValueError('Tổng tag phải giữ nguyên; hãy cân đối số liệu giữa các User')
        inventory = WorkInfo.inventory(scene)
        revision = _digest([data['tags'], data['review'], data.get('objects', {}), data.get('admin_history', []),
                            data.get('admin_time_adjustments', {}), data.get('admin_deleted_rows', []), scene.get('frame_order'),
                            sorted((f, i, o['class'], o['label']) for (f, i), o in inventory.items()),
                            [(a, d, before.get((a, d), {}).get('ms', 0)) for a, d in sorted(time_edits) if (a, d) not in removed]])
        if commit and request.get('revision') != revision:raise ValueError('Dữ liệu đã thay đổi; hãy xem trước lại')
        delta = {key: {col: r[col] - before.get(key, {}).get(col, 0) for col in COLS} for key, r in wanted.items()}
        movements = []
        targets = defaultdict(list)
        for key in sorted(wanted):targets[key[1]].append(key)
        occupied = Counter((r['account'], r['date'], int(r['frame']), str(r['id'])) for r in updated['tags'].values())
        order = scene.get('frame_order') or sorted({f for f, _ in inventory})
        positions = {int(f): i + 1 for i, f in enumerate(order)}
        def evidence(record, frame):
            return {'id': str(record['id']), 'frame': int(frame), 'tool_frame': positions.get(int(frame), int(frame)),
                    'label': str(record['label']), 'class': record['class']}
        def move(source, target, kind, tag):
            movements.append({'from_account': source[0], 'to_account': target[0], 'day': source[1], 'kind': kind, 'tag': tag})
        # Keep the flags of a real annotation record together (e.g. Add + Delete).
        records = sorted(updated['tags'].items(), key=lambda pair: (-sum(bool(pair[1].get(f, pair[1].get('action') == a)) for f, a in zip(FLAGS, ('add', 'delete', 'edit'))), pair[1]['date'], pair[1]['account'], int(pair[1]['frame']), str(pair[1]['id'])))
        for record_key, record in records:
            source = record['account'], record['date']
            vector = [col for col, flag, action in zip(COLS, FLAGS, ('add', 'delete', 'edit')) if record.get(flag, record.get('action') == action)]
            if not vector or not all(delta[source][col] < 0 for col in vector):continue
            if record.get('action') != 'delete' and (int(record['frame']), str(record['id'])) not in inventory:continue
            for target in targets[source[1]]:
                if not all(delta[target][col] > 0 for col in vector):continue
                dest = json.dumps([target[1], target[0], record['frame'], record['id']], ensure_ascii=False)
                destination = (target[0], target[1], int(record['frame']), str(record['id']))
                if dest in updated['tags'] or occupied[destination]:continue
                occupied[(source[0], source[1], int(record['frame']), str(record['id']))] -= 1
                occupied[destination] += 1
                del updated['tags'][record_key];record['account'] = target[0];updated['tags'][dest] = record
                for col in vector:delta[source][col] += 1;delta[target][col] -= 1
                origin = updated.get('objects', {}).get(json.dumps([int(record['frame']), str(record['id'])]))
                if 'adds' in vector and origin and origin.get('creator') == source[0]:origin['creator'] = target[0]
                move(source, target, 'annotations', evidence(record, record['frame']));break
        for record_key, record in sorted(updated['review'].items(), key=lambda p: (p[1]['date'], p[1]['account'], str(p[1]['id']), p[0])):
            col = 'checked' if record['status'] == 'checked' else 'skip' if record['status'] == 'skipped' else None
            if not col:continue
            source = record['account'], record['date']
            remaining = list(record['frames'])
            for frame in record['frames']:
                if delta[source][col] >= 0:break
                if (int(frame), str(record['id'])) not in inventory:continue
                target = next((k for k in targets[source[1]] if delta[k][col] > 0), None)
                if target is None:break
                dest = json.dumps(['admin', record['id'], target[0], target[1], record['status']], ensure_ascii=False)
                moved = updated['review'].get(dest, {**record, 'account': target[0], 'frames': []})
                if frame in moved['frames']:continue
                moved['frames'].append(frame);updated['review'][dest] = moved
                remaining.remove(frame);delta[source][col] += 1;delta[target][col] -= 1
                move(source, target, record['status'], evidence(record, frame))
            if remaining:updated['review'][record_key] = {**record, 'frames': remaining}
            else:updated['review'].pop(record_key, None)
        if any(value for row in delta.values() for value in row.values()):
            raise ValueError('Các chỉ tiêu đang liên kết cùng tag hoặc không có đủ tag thực tế; hãy kiểm tra lại')
        if _totals(data) != _totals(updated):raise ValueError('Chuyển giao gây trùng số liệu; hãy điều chỉnh lựa chọn')
        adjustments = updated.setdefault('admin_time_adjustments', {})
        for key, milliseconds in time_edits.items():
            old = before.get(key, {}).get('ms', 0);offset_key = json.dumps(list(key), ensure_ascii=False)
            adjustments[offset_key] = adjustments.get(offset_key, 0) + milliseconds - old
        # Remove only contribution-free remnants; real event credit has already
        # been conserved/reassigned above. Raw timer sessions stay monotonic.
        archived = []
        for group in ('tags', 'review'):
            for key, record in list(updated[group].items()):
                if (record['account'], record['date']) not in removed:continue
                if group == 'tags' and any(record.get(flag, record.get('action') == action) for flag, action in zip(FLAGS, ('add', 'delete', 'edit'))):
                    raise ValueError('Tổng tag phải giữ nguyên; hãy cân đối số liệu giữa các User')
                if group == 'review' and record['status'] != 'unmarked' and record.get('frames'):
                    raise ValueError('Tổng tag phải giữ nguyên; hãy cân đối số liệu giữa các User')
                archived.append({'group': group, 'record': record})
                del updated[group][key]
        updated['admin_deleted_rows'] = [list(key) for key in sorted(prior_deleted | removed)]
        removed_legacy = [r for r in updated.get('legacy', []) if r.get('account') in deleted_users
                          or (r.get('account'), str(r.get('date', '')).replace('/', '-')[:10]) in removed]
        updated['legacy'] = [r for r in updated.get('legacy', []) if r not in removed_legacy]
        after = edit_rows(updated)
        changes = [r for r in after if r != before.get((r['account'], r['day']))]
        changes.extend({**wanted[key], 'deleted': True} for key in sorted(removed))
        if not movements and not (removed - prior_deleted) and not any(time_edits[k] != before.get(k, {}).get('ms', 0) for k in time_edits):raise ValueError('Chưa có chỉnh sửa')
        result = {'revision': revision, 'action': 'table-edit', 'rows_before': list(before.values()), 'rows_after': after,
                  'changes': changes, 'deleted_rows': [before[k] for k in sorted(removed)], 'deleted_users': deleted_users,
                  'archived_credit': archived, 'archived_legacy': removed_legacy, 'movements': movements, 'count': len(movements), 'scene_tags': len(inventory),
                  'tags': [r['tag'] for r in movements], 'totals_before': _totals(data), 'totals_after': _totals(updated)}
        if commit:
            updated.setdefault('admin_history', []).append({**result, 'id': secrets.token_hex(16), 'actor': 'admin',
                'at': dt.datetime.now().astimezone().isoformat(timespec='seconds')})
            store._save(updated)
            return {**result, 'ok': True}
        return result
