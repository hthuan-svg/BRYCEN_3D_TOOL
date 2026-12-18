"""Local, idempotent work-time totals exported as a readable tab-separated text file."""
import datetime
import json
import re
import threading
from pathlib import Path


class WorkTimeLog:
    def __init__(self, work_dir):
        self.work_dir = Path(work_dir)
        self.state_path = self.work_dir / 'work_time_state.json'
        self.tag_counts_path = self.work_dir / 'work_time_tag_counts.json'
        self.text_path = self.work_dir / 'work_time.txt'
        self.lock = threading.RLock()

    @staticmethod
    def _format_duration(seconds):
        hours, remainder = divmod(seconds, 3600)
        minutes, seconds = divmod(remainder, 60)
        return f'{hours:02d}:{minutes:02d}:{seconds:02d}'

    @staticmethod
    def _scene_root(root):
        return str(Path(root).resolve())

    @staticmethod
    def _folder_name(root):
        folder = Path(root).name.strip().replace('\t', ' ').replace('\r', ' ').replace('\n', ' ')
        if not folder:
            folder = str(root).strip().replace('\t', ' ').replace('\r', ' ').replace('\n', ' ')
        if not folder:
            raise ValueError('Không xác định được tên folder')
        return folder

    @staticmethod
    def _validate_account_mode(account, mode):
        if not isinstance(account, str) or not account.strip():
            raise ValueError('Không xác định được account người dùng')
        account = account.strip().replace('\t', ' ').replace('\r', ' ').replace('\n', ' ')
        if mode not in ('Review', 'Annotation'):
            raise ValueError('Trạng thái làm việc không hợp lệ')
        return account, mode

    def _read_state(self):
        try:
            state = json.loads(self.state_path.read_text(encoding='utf8'))
        except FileNotFoundError:
            return {}
        except (OSError, json.JSONDecodeError) as error:
            raise OSError(f'Không đọc được dữ liệu thời gian làm việc: {error}') from error
        if not isinstance(state, dict):
            raise OSError('Dữ liệu thời gian làm việc không hợp lệ')
        return state

    def _read_tag_counts(self):
        try:
            counts = json.loads(self.tag_counts_path.read_text(encoding='utf8'))
        except FileNotFoundError:
            return {}
        except (OSError, json.JSONDecodeError) as error:
            raise OSError(f'Không đọc được số lượng tag: {error}') from error
        if not isinstance(counts, dict):
            raise OSError('Dữ liệu số lượng tag không hợp lệ')
        return counts

    def _migrate_legacy(self, state, account, mode, root, folder):
        changed = False
        scene_root = self._scene_root(root)
        for record in state.values():
            if not isinstance(record, dict):
                continue
            if 'account' not in record:
                record['account'] = account
                record['mode'] = mode
                if record.get('folder') == folder:
                    record['root'] = scene_root
                changed = True
            record.setdefault('mode', mode)
            record.setdefault('first_date', record.get('date', ''))
        return changed

    def _first_date(self, state, scene_root, folder, fallback):
        dates = []
        for record in state.values():
            if not isinstance(record, dict) or record.get('folder') != folder:
                continue
            if record.get('root') not in (None, '', scene_root):
                continue
            date = record.get('first_date') or record.get('date')
            if isinstance(date, str) and date:
                dates.append(date)
        return min(dates, default=fallback)

    def record(self, session_id, root, seconds, revision, now=None, account='Không xác định', mode='Annotation'):
        if not isinstance(session_id, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', session_id):
            raise ValueError('Mã phiên làm việc không hợp lệ')
        if isinstance(seconds, bool) or not isinstance(seconds, int) or not 0 <= seconds <= 604800:
            raise ValueError('Thời gian làm việc không hợp lệ')
        if isinstance(revision, bool) or not isinstance(revision, int) or revision < 1:
            raise ValueError('Phiên bản thời gian không hợp lệ')
        account, mode = self._validate_account_mode(account, mode)
        folder = self._folder_name(root)
        scene_root = self._scene_root(root)
        with self.lock:
            state = self._read_state()
            migrated = self._migrate_legacy(state, account, mode, root, folder)
            previous = state.get(session_id)
            if previous and revision <= previous['revision']:
                if migrated:
                    self._atomic_write(self.state_path, json.dumps(state, ensure_ascii=False, indent=2) + '\n')
                self._write_text(state, self._read_tag_counts())
                return self._result(state, session_id)
            date = previous['date'] if previous else (now or datetime.datetime.now().astimezone()).date().isoformat()
            first_date = self._first_date(state, scene_root, folder, date)
            state[session_id] = {
                'date': date,
                'first_date': first_date,
                'folder': previous['folder'] if previous else folder,
                'root': previous.get('root', scene_root) if previous else scene_root,
                'account': previous.get('account', account) if previous else account,
                'mode': previous.get('mode', mode) if previous else mode,
                'seconds': seconds,
                'revision': revision,
            }
            self.work_dir.mkdir(parents=True, exist_ok=True)
            self._atomic_write(self.state_path, json.dumps(state, ensure_ascii=False, indent=2) + '\n')
            self._write_text(state, self._read_tag_counts())
            return self._result(state, session_id)

    def summary(self, root, account, mode='Annotation'):
        account, mode = self._validate_account_mode(account, mode)
        folder = self._folder_name(root)
        scene_root = self._scene_root(root)
        with self.lock:
            state = self._read_state()
            if self._migrate_legacy(state, account, mode, root, folder):
                self.work_dir.mkdir(parents=True, exist_ok=True)
                self._atomic_write(self.state_path, json.dumps(state, ensure_ascii=False, indent=2) + '\n')
            self._write_text(state, self._read_tag_counts())
            # [PHASE:P6] Keep the folder timer cumulative when operator profiles change.
            total = sum(
                record.get('seconds', 0)
                for record in state.values()
                if isinstance(record, dict)
                and record.get('folder') == folder
                and record.get('root') in (None, '', scene_root)
            )
            first_date = self._first_date(state, scene_root, folder, '')
            return {'account': account, 'total_seconds': total, 'first_date': first_date}

    def record_tag_activity(self, root, account, mode, counts, now=None):
        account, mode = self._validate_account_mode(account, mode)
        if not isinstance(counts, dict):
            raise ValueError('Số lượng tag không hợp lệ')
        values = {}
        for action in ('add', 'edit', 'delete'):
            value = counts.get(action, 0)
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                raise ValueError('Số lượng tag không hợp lệ')
            values[action] = value
        if not any(values.values()):
            return
        folder = self._folder_name(root)
        scene_root = self._scene_root(root)
        date = (now or datetime.datetime.now().astimezone()).date().isoformat()
        key = json.dumps([date, scene_root, account, mode], ensure_ascii=False, separators=(',', ':'))
        with self.lock:
            state = self._read_state()
            tag_counts = self._read_tag_counts()
            previous = tag_counts.get(key, {})
            tag_counts[key] = {
                'date': date,
                'root': scene_root,
                'folder': folder,
                'account': account,
                'mode': mode,
                **{
                    action: previous.get(action, 0) + values[action]
                    for action in ('add', 'edit', 'delete')
                },
            }
            self.work_dir.mkdir(parents=True, exist_ok=True)
            self._atomic_write(self.tag_counts_path, json.dumps(tag_counts, ensure_ascii=False, indent=2) + '\n')
            self._write_text(state, tag_counts)

    def _result(self, state, session_id):
        record = state.get(session_id, {})
        return {
            'ok': True,
            'file': str(self.text_path),
            'total_seconds': record.get('seconds', 0),
        }

    def _write_text(self, state, tag_counts=None):
        totals = {}
        for record in state.values():
            if not isinstance(record, dict):
                continue
            folder = record['folder']
            root = record.get('root') or folder
            scene_key = root, folder
            key = record['date'], scene_key, record.get('account', 'Không xác định'), record.get('mode', 'Annotation')
            totals[key] = totals.get(key, 0) + record['seconds']
        daily_tags = {}
        for record in (tag_counts or {}).values():
            if not isinstance(record, dict):
                continue
            scene_key = record.get('root') or record.get('folder', '')
            key = record.get('date', ''), (scene_key, record.get('folder', '')), record.get('account', 'Không xác định'), record.get('mode', 'Annotation')
            daily_tags[key] = {
                action: record.get(action, 0)
                for action in ('add', 'edit', 'delete')
            }
        lines = ['Ngày\tTên folder\tThời gian làm việc\tAccount\tTrạng thái\tAdd\tEdit\tDelete']
        for key in sorted(totals.keys() | daily_tags.keys()):
            date, scene_key, account, mode = key
            seconds = totals.get(key, 0)
            _, folder = scene_key
            counts = daily_tags.get(key, {})
            lines.append(
                f'{date}\t{folder}\t{self._format_duration(seconds)}\t{account}\t{mode}'
                f'\t{counts.get("add", 0)}\t{counts.get("edit", 0)}\t{counts.get("delete", 0)}'
            )
        self.work_dir.mkdir(parents=True, exist_ok=True)
        self._atomic_write(self.text_path, '\n'.join(lines) + '\n')

    @staticmethod
    def _atomic_write(path, content):
        temporary = path.with_suffix(path.suffix + '.tmp')
        temporary.write_text(content, encoding='utf8')
        temporary.replace(path)
