"""Manual Review issues, per-frame resolution and portable XML handoff."""
import copy
from contextlib import contextmanager
import datetime
import hashlib
import json
import math
import os
import re
import sys
import tempfile
import threading
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path
from review_error_storage import atomic_json, file_lock

CONFIG_PATH = Path(__file__).resolve().parent / 'error.json'


def valid_error_type(value):
    return isinstance(value, str) and bool(value.strip()) and value == value.strip() and len(value) <= 120


def error_config():
    try:
        config = json.loads(CONFIG_PATH.read_text(encoding='utf-8-sig'))
    except (OSError, ValueError) as exc:
        raise ValueError('Không đọc được error.json. Kiểm tra file JSON và mở lại tool: ' + str(exc)) from exc
    if not isinstance(config, dict):
        raise ValueError('error.json phải có types và default.')
    types = config.get('types')
    if not isinstance(types, list) or not 1 <= len(types) <= 100 or any(not valid_error_type(t) for t in types) or len(set(types)) != len(types):
        raise ValueError('error.json: types cần 1–100 tên lỗi khác nhau, không rỗng, tối đa 120 ký tự mỗi tên.')
    default = config.get('default', types[0])
    if default not in types:
        raise ValueError('error.json: default phải trùng một tên trong types.')
    return {'types': types, 'default': default}


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def local_now():
    return datetime.datetime.now().astimezone()


def identity(scene):
    name = str(scene.get('since') or scene['name'])
    match = re.search(r'\d{8}_\d{6}_\d{6}_\d{10}', name)
    return {'since': match[0] if match else name, 'task': str(scene.get('task') or ''), 'source': str(scene.get('review_error_source') or 'local')}


def vector(value, positive=False):
    if not isinstance(value, list) or len(value) != 3 or any(isinstance(x, bool) or not isinstance(x, (float, int)) or not math.isfinite(x) or (positive and x <= 0) for x in value):
        raise ValueError('Tọa độ vùng lỗi không hợp lệ')
    return value


def target_check(target):
    if not isinstance(target, dict) or target.get('kind') not in ('object', 'region'):
        raise ValueError('Đối tượng lỗi không hợp lệ')
    for field in ('center', 'rotation'):
        vector(target.get(field))
    vector(target.get('size'), True)
    if target['kind'] == 'region' and any(target['rotation']):
        raise ValueError('Vùng point phiên bản 1 sử dụng khung theo trục tọa độ 3D')
    if target['kind'] == 'object' and (not isinstance(target.get('id'), str) or not isinstance(target.get('label'), str)):
        raise ValueError('Thiếu ID đối tượng')


class ErrorStore:
    def __init__(self, root):
        self.root = Path(root) / 'review_errors'

    def path(self, scene):
        key = hashlib.sha256(json.dumps(identity(scene), sort_keys=True).encode()).hexdigest()
        return self.root / (key + '.json')

    def lock(self, scene):
        return file_lock(self.path(scene))

    def save(self, scene, data):
        atomic_json(self.path(scene), data, backup_count=3)

    def save_snapshot(self, scene, data):
        self.save(scene, data)

    def _read(self, scene):
        path = self.path(scene)
        if not path.exists():
            return {'version': 1, 'identity': identity(scene), 'revision': 0, 'issues': []}
        data = json.loads(path.read_text('utf8'))
        if data.get('version') != 1 or data.get('identity') != identity(scene) or not isinstance(data.get('issues'), list):
            raise ValueError('Tiến trình Error không hợp lệ; giữ nguyên file để khôi phục')
        for issue in data['issues']:
            issue.setdefault('approved', [])
            for event in issue.get('history', []):
                if 'state' not in event:
                    event['state'] = ('fixed' if event.get('fixed') is True else
                                      'open' if event.get('fixed') is False and event.get('action') == 'status' else None)
                change = event.get('status_change')
                if isinstance(change, dict) and 'state' not in change and type(change.get('fixed')) is bool:
                    change['state'] = 'fixed' if change['fixed'] else 'open'
        return data

    def get(self, scene):
        with self.lock(scene):
            return self._read(scene)

    def mutate(self, scene, body):
        with self.lock(scene):
            data = self._read(scene)
            if body.get('revision') != data['revision']:
                raise ValueError('Tiến trình Error đã thay đổi. Đóng bảng và mở lại Error trước khi lưu.')
            action = body.get('action')
            if action == 'save':
                self.save_snapshot(scene, data)
                return data
            actor = str(body.get('actor', '')).strip()[:120]
            stamp = now()
            if action == 'create':
                target = copy.deepcopy(body.get('target'))
                target_check(target)
                if body.get('scope') not in ('single', 'range', 'all'):
                    raise ValueError('Phạm vi lỗi không hợp lệ')
                if body.get('type') not in error_config()['types']:
                    raise ValueError('Loại lỗi không hợp lệ')
                frames = body.get('frames')
                if not isinstance(frames, list) or not frames or len(frames) != len(set(frames)) or any(type(f) is not int or f not in scene['frame_order'] for f in frames):
                    raise ValueError('Phạm vi frame không hợp lệ')
                if body['scope'] == 'single' and len(frames) != 1:
                    raise ValueError('Lỗi một frame phải có đúng một frame')
                if frames != [f for f in scene['frame_order'] if f in set(frames)]:
                    raise ValueError('Thứ tự frame không hợp lệ')
                if target['kind'] == 'object':
                    track = next((t for t in scene['tracks'] if t['id'] == target['id']), None)
                    if not track or str(track['label']) != target['label']:
                        raise ValueError('Đối tượng không thuộc cảnh')
                issue = {'id': str(uuid.uuid4()), 'type': body['type'], 'target': target,
                         'scope': body.get('scope', 'single'), 'frames': frames,
                         'fixed': [], 'approved': [], 'comments': [], 'history': [], 'created_at': stamp}
                data['issues'].append(issue)
            elif action == 'import':
                validate_filename(identity(scene)['since'],body.get('filename'))
                data['issues'] = self.parse_xml(scene, body.get('xml', ''))
                issue = None
            else:
                issue = next((x for x in data['issues'] if x['id'] == body.get('id')), None)
                if issue is None:
                    raise ValueError('Không tìm thấy lỗi')
                edited_comment = None
                deleted_comment = None
                if action == 'delete':
                    data['issues'] = [item for item in data['issues'] if item['id'] != issue['id']]
                    issue = None
                elif action == 'edit':
                    frames = body.get('frames')
                    if (body.get('type') not in error_config()['types'] and body.get('type') != issue['type']) or body.get('scope') not in ('single', 'range', 'all'):
                        raise ValueError('Loại lỗi hoặc phạm vi không hợp lệ')
                    if not isinstance(frames, list) or not frames or any(type(f) is not int or f not in scene['frame_order'] for f in frames) or frames != [f for f in scene['frame_order'] if f in set(frames)]:
                        raise ValueError('Phạm vi frame không hợp lệ')
                    if body['scope'] == 'single' and len(frames) != 1:
                        raise ValueError('Lỗi một frame phải có đúng một frame')
                    before = {key: copy.deepcopy(issue[key]) for key in ('type', 'scope', 'frames', 'fixed', 'approved', 'comments')}
                    issue.update(type=body['type'], scope=body['scope'], frames=frames,
                                 fixed=[f for f in issue['fixed'] if f in frames],
                                 approved=[f for f in issue['approved'] if f in frames])
                elif action == 'edit-comment':
                    comment_id = body.get('comment_id')
                    edited_comment = next((comment for comment in issue['comments']
                                           if comment['id'] == comment_id), None)
                    if edited_comment is None:
                        raise ValueError('Không tìm thấy comment')
                elif action == 'delete-comment':
                    comment_id = body.get('comment_id')
                    deleted_comment = next((comment for comment in issue['comments']
                                            if comment['id'] == comment_id), None)
                    if deleted_comment is None:
                        raise ValueError('Không tìm thấy comment')
                    issue['comments'].remove(deleted_comment)
                elif action == 'status':
                    state = body.get('state')
                    if state is None and type(body.get('fixed')) is bool:
                        state = 'fixed' if body['fixed'] else 'open'
                    if state not in ('open', 'fixed', 'approved') or body.get('scope') not in ('frame', 'all'):
                        raise ValueError('Trạng thái lỗi không hợp lệ')
                    affected = issue['frames'] if body['scope'] == 'all' else [body.get('frame')]
                    if any(f not in issue['frames'] for f in affected):
                        raise ValueError('Frame không thuộc lỗi này')
                    fixed, approved = set(issue['fixed']), set(issue['approved'])
                    fixed.difference_update(affected); approved.difference_update(affected)
                    if state == 'fixed': fixed.update(affected)
                    elif state == 'approved': approved.update(affected)
                    issue['fixed'], issue['approved'] = sorted(fixed), sorted(approved)
                elif action != 'comment':
                    raise ValueError('Thao tác Error không hợp lệ')
            if issue is not None:
                change = body.get('status_change')
                if action in ('create', 'edit') and change is not None:
                    if not isinstance(change, dict):
                        raise ValueError('Trạng thái không hợp lệ')
                    change_state = change.get('state')
                    if change_state is None and type(change.get('fixed')) is bool:
                        change_state = 'fixed' if change['fixed'] else 'open'
                    if change.get('scope') not in ('frame', 'all') or change_state not in ('open', 'fixed', 'approved'):
                        raise ValueError('Trạng thái không hợp lệ')
                    affected = issue['frames'] if change['scope'] == 'all' else [change.get('frame')]
                    if any(type(f) is not int or f not in issue['frames'] for f in affected):
                        raise ValueError('Frame Fixed phải thuộc phạm vi lỗi')
                    fixed, approved = set(issue['fixed']), set(issue['approved'])
                    fixed.difference_update(affected); approved.difference_update(affected)
                    if change_state == 'fixed': fixed.update(affected)
                    elif change_state == 'approved': approved.update(affected)
                    issue['fixed'], issue['approved'] = sorted(fixed), sorted(approved)
                    change = {**change, 'state': change_state}
                text = str(body.get('comment') or '').strip()
                if len(text) > 10000:
                    raise ValueError('Comment quá dài (tối đa 10000 ký tự)')
                if action == 'comment' and not text:
                    raise ValueError('Hãy nhập comment')
                comment_before = None
                if action == 'edit-comment':
                    comment_before = edited_comment['text']
                    edited_comment['text'] = text
                elif action == 'edit' and issue['comments']:
                    issue['comments'][-1] = {'id': str(uuid.uuid4()), 'at': stamp, 'actor': actor, 'text': text}
                elif text:
                    issue['comments'].append({'id': str(uuid.uuid4()), 'at': stamp, 'actor': actor, 'text': text})
                event_state = state if action == 'status' else None
                issue['history'].append({'id': str(uuid.uuid4()), 'at': stamp, 'actor': actor, 'action': action,
                                         'frames': affected if action == 'status' else issue['frames'],
                                         'fixed': event_state == 'fixed' if action == 'status' else None,
                                         'state': event_state})
                if action == 'edit':
                    issue['history'][-1]['before'] = before
                elif action == 'edit-comment':
                    issue['history'][-1].update(comment_id=edited_comment['id'], before=comment_before)
                elif action == 'delete-comment':
                    issue['history'][-1].update(comment_id=deleted_comment['id'], before=copy.deepcopy(deleted_comment))
                if change is not None and action in ('create', 'edit'):
                    issue['history'][-1]['status_change'] = copy.deepcopy(change)
            data['revision'] += 1
            self.save(scene, data)
            return data

    def export(self, scene):
        return self.export_document(scene, self.get(scene))

    @staticmethod
    def export_document(scene, data, exported_at=None):
        exported_at = exported_at or local_now()
        root = ET.Element('brycen-review-errors', version='1', revision=str(data.get('revision', 0)),
                          exported_at=exported_at.isoformat(), **identity(scene))
        ET.SubElement(root, 'frame-order').text = json.dumps(scene['frame_order'])
        for issue in data['issues']:
            el = ET.SubElement(root, 'issue', id=issue['id'], type=issue['type'], scope=issue['scope'], created_at=issue['created_at'])
            target = issue['target']
            node = ET.SubElement(el, 'target', **{key: str(target[key]) for key in ('kind', 'id', 'label', 'class') if key in target})
            for field in ('center', 'size', 'rotation'):
                ET.SubElement(node, field).text = json.dumps(target[field])
            frames = ET.SubElement(el, 'frames')
            for f in issue['frames']:
                status = 'approved' if f in issue.get('approved', []) else 'fixed' if f in issue['fixed'] else 'open'
                ET.SubElement(frames, 'frame', number=str(f), status=status)
            comments = ET.SubElement(el, 'comments')
            for c in issue['comments']:
                ET.SubElement(comments, 'comment', **{k: c[k] for k in ('id', 'at', 'actor')}).text = c['text']
            history = ET.SubElement(el, 'history')
            for event in issue['history']:
                ET.SubElement(history, 'event', **{k: event[k] for k in ('id', 'at', 'actor', 'action')}).text = json.dumps({k: v for k, v in event.items() if k not in ('id', 'at', 'actor', 'action')}, ensure_ascii=False)
        ET.indent(root)
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', identity(scene)['since']).strip(' .') or 'scene'
        return {'xml': ET.tostring(root, encoding='unicode', xml_declaration=True),
                'filename': name + '_' + exported_at.strftime('%Y%m%d-%H%M%S') + '_errors.xml'}

    @staticmethod
    def parse_xml(scene, text):
        if not isinstance(text, str) or len(text.encode('utf8')) > 16 * 1024 * 1024 or re.search(r'<!\s*(DOCTYPE|ENTITY)', text, re.I):
            raise ValueError('XML quá lớn hoặc không hợp lệ')
        try:
            root = ET.fromstring(text)
            if root.tag != 'brycen-review-errors' or root.get('version') != '1' or any(root.get(k) != v for k, v in identity(scene).items()):
                raise ValueError('XML không đúng scene/task hoặc phiên bản')
            if json.loads(root.findtext('frame-order', 'null')) != scene['frame_order']:
                raise ValueError('Danh sách frame XML khác dữ liệu đang mở')
            result, ids = [], set()
            for el in root.findall('issue'):
                uid = str(uuid.UUID(el.attrib['id']))
                if uid in ids or not valid_error_type(el.get('type')) or el.get('scope') not in ('single', 'range', 'all'):
                    raise ValueError('Lỗi XML bị trùng ID hoặc sai loại/phạm vi')
                ids.add(uid)
                node = el.find('target')
                target = dict(node.attrib)
                for field in ('center', 'size', 'rotation'):
                    target[field] = json.loads(node.findtext(field))
                target_check(target)
                frames, fixed, approved = [], [], []
                for f in el.findall('frames/frame'):
                    number = int(f.attrib['number'])
                    if number not in scene['frame_order'] or number in frames or f.get('status') not in ('fixed', 'open', 'approved'):
                        raise ValueError('Frame/trạng thái trong XML không hợp lệ')
                    frames.append(number)
                    if f.get('status') == 'fixed': fixed.append(number)
                    if f.get('status') == 'approved': approved.append(number)
                if not frames: raise ValueError('Lỗi XML thiếu frame')
                comments = [{'id': c.attrib['id'], 'at': c.attrib['at'], 'actor': c.attrib['actor'], 'text': c.text or ''} for c in el.findall('comments/comment')]
                history = []
                for e in el.findall('history/event'):
                    payload = json.loads(e.text)
                    if e.get('action') not in ('create', 'comment', 'status', 'edit', 'edit-comment', 'delete-comment') or not isinstance(payload.get('frames'), list) or any(f not in scene['frame_order'] for f in payload['frames']) or (payload.get('fixed') is not None and type(payload['fixed']) is not bool) or payload.get('state') not in (None, 'open', 'fixed', 'approved'):
                        raise ValueError('Lịch sử XML không hợp lệ')
                    history.append({**{k: e.attrib[k] for k in ('id', 'at', 'actor', 'action')}, 'frames': payload['frames'], 'fixed': payload['fixed'], 'state': payload.get('state')})
                    for key in ('before', 'status_change', 'comment_id'):
                        if key in payload:
                            history[-1][key] = payload[key]
                if not history: raise ValueError('XML thiếu lịch sử lỗi')
                result.append({'id': uid, 'type': el.attrib['type'], 'scope': el.attrib['scope'], 'created_at': el.attrib['created_at'], 'target': target, 'frames': frames, 'fixed': sorted(fixed), 'approved': sorted(approved), 'comments': comments, 'history': history})
            return result
        except (ET.ParseError, KeyError, TypeError, AttributeError, json.JSONDecodeError) as exc:
            raise ValueError('XML Error không hợp lệ: ' + str(exc)) from exc


class SessionErrorStore(ErrorStore):
    """Browser scene-session state; XML is the only portable saved copy."""
    _documents = {}
    _pending = {}
    _mutex = threading.RLock()
    _flush_mutex = threading.Lock()

    def __init__(self, root, session, backup_root=None, source_root=None):
        super().__init__(root)
        self.source_root = Path(source_root) if source_root is not None else None
        self.backup_root = Path(backup_root) if backup_root is not None else Path(root) / 'Backup'
        try:
            self.session = str(uuid.UUID(session))
        except (ValueError, TypeError, AttributeError) as exc:
            raise ValueError('Phiên Error không hợp lệ; hãy mở lại dữ liệu.') from exc

    def key(self, scene):
        if self.source_root is not None:
            return (str(self.source_root.resolve()), json.dumps(identity(scene), sort_keys=True))
        return (str(self.root.resolve()), self.session, json.dumps(identity(scene), sort_keys=True))

    def lock(self, scene):
        if self.source_root is not None:
            return self._source_lock(scene)
        return self._mutex

    @contextmanager
    def _source_lock(self, scene):
        path = self._source_path(scene)
        with file_lock(path):
            for legacy in (self._previous_data_path(scene), self._legacy_source_path(scene)):
                if path.exists():
                    break
                if legacy.is_file():
                    with file_lock(legacy):
                        if path.exists() or not legacy.is_file():
                            continue
                        try:
                            path.parent.mkdir(parents=True, exist_ok=True)
                            legacy.replace(path)
                        except OSError as error:
                            raise ValueError(f'Cannot move Error XML into {path.parent}: {error}') from error
                        break
            yield

    def _source_path(self, scene):
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', identity(scene)['since']).strip(' .') or 'scene'
        return self.source_root / '00.Data' / (name + '_errors.xml')

    def _previous_data_path(self, scene):
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', identity(scene)['since']).strip(' .') or 'scene'
        return self.source_root / 'Data' / (name + '_errors.xml')

    def _legacy_source_path(self, scene):
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', identity(scene)['since']).strip(' .') or 'scene'
        return self.source_root / (name + '_errors.xml')

    def _read(self, scene):
        if self.source_root is not None:
            path = self._source_path(scene)
            if path.is_file():
                text = path.read_text(encoding='utf-8')
                issues = self.parse_xml(scene, text)
                try:
                    revision = ET.fromstring(text).get('revision', '0')
                    if not re.fullmatch(r'\d+', revision):
                        raise ValueError
                except (ET.ParseError, ValueError):
                    raise ValueError('Revision trong Error XML không hợp lệ')
                return {'version': 1, 'identity': identity(scene), 'revision': int(revision), 'issues': issues}
            return {'version': 1, 'identity': identity(scene), 'revision': 0, 'issues': []}
        return copy.deepcopy(self._documents.get(self.key(scene),
            {'version': 1, 'identity': identity(scene), 'revision': 0, 'issues': []}))

    def save(self, scene, data):
        snapshot=copy.deepcopy(data)
        if self.source_root is not None:
            from core.xml_snapshot import write_xml
            document = self.export_document(scene, snapshot)
            write_xml(self._source_path(scene), document['xml'])
        self._documents[self.key(scene)] = snapshot
        # Export needs scene identity and frame order, not heavy point/track data.
        context={k:copy.deepcopy(scene[k]) for k in ('name','since','task','review_error_source','frame_order') if k in scene}
        pending_key=(str(self.backup_root.resolve()),identity(scene)['since'])
        self._pending[pending_key]=(self,context,snapshot)

    def save_snapshot(self, scene, data):
        # A newly opened, not-yet-imported session must not erase an older XML.
        if self.source_root is not None and data['revision'] == 0:
            if any(path.is_file() for path in (
                    self._source_path(scene), self._previous_data_path(scene),
                    self._legacy_source_path(scene))):
                return
        self.save(scene, data)

    @classmethod
    def flush_backups(cls):
        failures=[]
        with cls._flush_mutex:
            with cls._mutex:pending=list(cls._pending.items())
            for key,item in pending:
                store,scene,data=item
                try:store.backup(scene,data)
                except Exception as exc:
                    failures.append(str(exc));continue
                with cls._mutex:
                    if cls._pending.get(key) is item:cls._pending.pop(key,None)
        return failures

    def backup(self, scene, data):
        # Other review pages may have saved a newer XML since this worker queued its snapshot.
        if self.source_root is not None:
            with self.lock(scene):
                return self._backup_document(scene,self._read(scene))
        return self._backup_document(scene,data)

    def _backup_document(self, scene, data):
        """Atomically replace this since's single daily XML snapshot."""
        exported_at = local_now()
        document = self.export_document(scene, data, exported_at)
        folder = self.backup_root / exported_at.strftime('%Y%m%d')
        temporary = None
        try:
            folder.mkdir(parents=True, exist_ok=True)
            with file_lock(self.backup_root / '.xml-backup'):
                destination = folder / document['filename']
                since_name=document['filename'][:-len('_YYYYMMDD-HHMMSS_errors.xml')]
                previous_pattern=re.compile(re.escape(since_name)+r'_\d{8}-\d{6}(?:_\d+)?_errors\.xml')
                with tempfile.NamedTemporaryFile(mode='w', encoding='utf8', newline='\n',
                                                 prefix='.xml-', suffix='.tmp', dir=folder,
                                                 delete=False) as handle:
                    temporary = Path(handle.name)
                    handle.write(document['xml'])
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temporary, destination)
                temporary = None
                # Keep yesterday/other scenes. Remove older copies only after
                # today's replacement has been safely written.
                for previous in folder.iterdir():
                    if previous!=destination and previous.is_file() and previous_pattern.fullmatch(previous.name):previous.unlink()
                if os.name != 'nt':
                    directory = os.open(folder, os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0))
                    try:
                        os.fsync(directory)
                    finally:
                        os.close(directory)
            return destination
        except OSError as exc:
            raise ValueError('Cannot save XML backup to ' + str(folder) + ': ' + str(exc)) from exc
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)


class XMLBackupWorker:
    def __init__(self, interval=600):
        self.interval=interval
        self.stop=threading.Event()
        self.thread=threading.Thread(target=self._run,name='Error XML backup',daemon=True)

    def _flush(self):
        for error in SessionErrorStore.flush_backups():print(error,file=sys.stderr,flush=True)

    def _run(self):
        while not self.stop.wait(self.interval):self._flush()

    def start(self):
        self.thread.start()

    def close(self):
        self.stop.set()
        self.thread.join()
        self._flush()

from core.error_import import validate_filename
