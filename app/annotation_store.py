"""Annotation edits for downloaded and user-selected local datasets.

Downloaded datasets: workspace/edits/<scene review_key>/result/<10-digit frame>.json
Selected local datasets: write result/<original file name>.json in place, with a
first-write backup under workspace/edits/<scene review_key>/source-backups/.
Each file keeps the BRYCEN BPO 3D shape: a list with ONE document
{version,dataId,sourceId,...,instances[],segments[],entities[],relations[]}.
Python 3.10+, standard library only.
"""
import copy
from core.class_policy import assert_attribute_only, object_key
import json
import math
import shutil
import threading
import time
import uuid
import zipfile
from datetime import datetime
from pathlib import Path

import backup
import scene as scene_module
from core.annotation_geometry import align_box_center, box_axes
from core.annotation_tracks import merge_track_instances, nearest_track_frame, split_track_instances

SKELETON = {
    'version': '1.0', 'dataId': None, 'sourceId': None, 'sourceType': 'TASK',
    'sourceName': '', 'validity': 'UNKNOWN', 'classifications': [],
    'instances': [], 'segments': [], 'entities': [], 'relations': [],
}

TEMPLATE = {
    'trackId': None, 'trackName': None, 'groups': [],
    'contour': {'center3D': {}, 'pointN': 0, 'points': [], 'rotation3D': {},
                'sensorDistance': 0, 'size3D': {}},
    'modelConfidence': None, 'modelClass': '', 'classVersion': 1, 'isValid': None,
    'note': None, 'start': None, 'end': None, 'deviceName': 'lidar_point_cloud_0',
    'deviceFrame': None, 'bevFrameName': None, 'index': None, 'role': None,
    'content': None, 'id': None, 'type': '3D_BOX', 'classId': None, 'className': None,
    'classNumber': None, 'classValues': [], 'createdAt': None, 'createdBy': 0,
}


def _vec3(value, name, positive=False):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ValueError(f'{name} phải là 3 số')
    out = [float(v) for v in value]
    if not all(math.isfinite(v) for v in out):
        raise ValueError(f'{name} có giá trị không hợp lệ')
    if positive and min(out) <= 0:
        raise ValueError(f'{name} phải > 0')
    return out


class AnnotationStore:
    def __init__(self, work, ontology, user_id=0):
        self.dir = Path(work) / 'edits'
        self.ontology = ontology
        self.by_name = {c['name'].casefold(): c for c in ontology['classes']}
        self.user_id = user_id
        self.lock = threading.RLock()
        self._learned = {}

    # ---- paths -------------------------------------------------------
    def _original_name(self, scene, frame):
        item = scene['frames'][str(int(frame))]
        return Path(item['result']).name if item.get('result') else f'{int(frame)}.json'

    def _name(self, scene, frame):
        original = Path(self._original_name(scene, frame))
        if original.stem.isdigit():
            return f'{int(original.stem):010d}.json'
        return original.name

    def _source_original_path(self, scene, frame):
        item = scene['frames'][str(int(frame))]
        return Path(item['result']) if item.get('result') else Path(scene['root']) / 'result' / self._original_name(scene, frame)

    def edit_path(self, scene, frame):
        if scene.get('_save_annotations_in_source'):
            source = self._source_original_path(scene, frame)
            return source.with_name(self._name(scene, frame))
        return self.dir / scene['review_key'] / 'result' / self._name(scene, frame)

    def legacy_edit_path(self, scene, frame):
        return self.dir / scene['review_key'] / 'result' / self._original_name(scene, frame)

    def source_backup_path(self, scene, frame):
        return self.dir / scene['review_key'] / 'source-backups' / 'result' / self._name(scene, frame)

    def _legacy_source_backup_path(self, scene, frame):
        return self.dir / scene['review_key'] / 'source-backups' / 'result' / self._original_name(scene, frame)

    def _source_backup_candidates(self, scene, frame):
        candidates = [
            self.source_backup_path(scene, frame),
            self._legacy_source_backup_path(scene, frame),
            self.dir / scene['review_key'] / 'source-backups' / 'result' / f'{int(frame)}.json',
        ]
        return list(dict.fromkeys(candidates))

    def _find_source_backup(self, scene, frame):
        return next((path for path in self._source_backup_candidates(scene, frame) if path.is_file()), None)

    def source_write_state_path(self, scene, frame):
        return self.dir / scene['review_key'] / 'source-write-state' / f'{int(frame)}.json'

    def _read_path(self, scene, frame, file_snapshots=None):
        def is_file(path):
            if file_snapshots is not None and path in file_snapshots:
                return file_snapshots[path] is not None
            return path.is_file()

        path = self.edit_path(scene, frame)
        if scene.get('_save_annotations_in_source'):
            original = self._source_original_path(scene, frame)
            if is_file(self.source_write_state_path(scene, frame)):
                if is_file(path):
                    return path
                if is_file(original):
                    return original
                return path
            legacy = self.legacy_edit_path(scene, frame)
            if is_file(legacy):
                return legacy
            if is_file(path):
                return path
            return original if is_file(original) else None
        elif is_file(path):
            return path
        legacy = self.legacy_edit_path(scene, frame)
        if is_file(legacy):
            return legacy
        original = scene['frames'][str(int(frame))].get('result')
        return Path(original) if original else None

    @staticmethod
    def _atomic_bytes(path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(path.suffix + '.tmp')
        temporary.write_bytes(data)
        temporary.replace(path)

    @staticmethod
    def _snapshot_file_data(path, file_snapshots=None):
        if file_snapshots is not None and path in file_snapshots:
            return file_snapshots[path]
        return path.read_bytes() if path.is_file() else None

    def _write_docs(self, scene, frame, path, docs, file_snapshots=None):
        self._check_class_policy(scene, frame, docs, file_snapshots)
        path.parent.mkdir(parents=True, exist_ok=True)
        if scene.get('_save_annotations_in_source'):
            state_path = self.source_write_state_path(scene, frame)
            backup_path = self.source_backup_path(scene, frame)
            source_path = self._source_original_path(scene, frame)
            target_original = self._snapshot_file_data(path, file_snapshots)
            source_original = (target_original if source_path == path
                               else self._snapshot_file_data(source_path, file_snapshots))
            original = target_original if target_original is not None else source_original
            created = original is None
            prior_state = self._snapshot_file_data(state_path, file_snapshots)
            if prior_state is not None:
                state = json.loads(prior_state.decode('utf8'))
                if state.get('schemaVersion') != 1 or not isinstance(state.get('created'), bool):
                    raise ValueError(f'Trạng thái ghi annotation không hợp lệ ở frame {frame}')
                created = state['created']
                if not created and self._find_source_backup(scene, frame) is None:
                    raise ValueError(f'Không tìm thấy bản backup annotation frame {frame}')
            elif original is not None and self._find_source_backup(scene, frame) is None:
                backup_path.parent.mkdir(parents=True, exist_ok=True)
                temporary = backup_path.with_suffix(backup_path.suffix + '.tmp')
                try:
                    temporary.write_bytes(original)
                    temporary.replace(backup_path)
                except OSError:
                    temporary.unlink(missing_ok=True)
                    raise
            try:
                backup.atomic_json(path, docs)
                backup.atomic_json(state_path, {'schemaVersion': 1, 'created': created})
                if source_path != path and source_original is not None:
                    source_path.unlink()
                scene['frames'][str(int(frame))]['result'] = str(path)
            except Exception:
                if target_original is None:
                    path.unlink(missing_ok=True)
                else:
                    self._atomic_bytes(path, target_original)
                if source_path != path and original is not None:
                    self._atomic_bytes(source_path, original)
                    scene['frames'][str(int(frame))]['result'] = str(source_path)
                if prior_state is None:
                    state_path.unlink(missing_ok=True)
                else:
                    self._atomic_bytes(state_path, prior_state)
                raise
            return
        backup.atomic_json(path, docs)

    def _check_class_policy(self, scene, frame, docs, file_snapshots=None):
        policy=getattr(self,'lock_policy',lambda scene:{'classes':getattr(self,'locked_classes',lambda:[])(),'ids':[]})(scene)
        locked=policy['classes']
        if not locked and not policy['ids']:
            return
        original = self._docs(scene, frame, file_snapshots)
        resolve = lambda item: (self._cls_of(item) or {}).get('name', item.get('className', ''))
        assert_attribute_only(
            [i for document in original for i in document.get('instances', [])],
            [i for document in docs for i in document.get('instances', [])], locked, resolve, policy['ids'],
        )

    def _source_state_snapshots(self, scene, frames, file_snapshots=None):
        if not scene.get('_save_annotations_in_source'):
            return []
        paths = {self.source_write_state_path(scene, frame) for frame in frames}
        snapshots = []
        for path in paths:
            data = self._snapshot_file_data(path, file_snapshots)
            snapshots.append((path, data is not None, data))
        return snapshots

    def _source_file_snapshots(self, scene, frames, file_snapshots=None):
        if not scene.get('_save_annotations_in_source'):
            return []
        snapshots = []
        for frame in set(frames):
            item = scene['frames'][str(int(frame))]
            path = self._source_original_path(scene, frame)
            data = self._snapshot_file_data(path, file_snapshots)
            snapshots.append((int(frame), path, data is not None, data, item.get('result')))
        return snapshots

    def _snapshot_paths_for_frames(self, scene, frames):
        paths = set()
        for frame in frames:
            edit_path = self.edit_path(scene, frame)
            legacy_path = self.legacy_edit_path(scene, frame)
            paths.update((edit_path, legacy_path))
            if (scene.get('_save_annotations_in_source')
                    or (not edit_path.is_file() and not legacy_path.is_file())):
                paths.add(self._source_original_path(scene, frame))
            if scene.get('_save_annotations_in_source'):
                paths.add(self.source_write_state_path(scene, frame))
        return paths

    def _restore_source_file_snapshots(self, scene, snapshots):
        errors = []
        for frame, original_path, existed, data, result_path in reversed(snapshots):
            try:
                target = self.edit_path(scene, frame)
                if target != original_path:
                    target.unlink(missing_ok=True)
                if existed:
                    self._atomic_bytes(original_path, data)
                scene['frames'][str(frame)]['result'] = result_path
            except OSError as error:
                errors.append(f'{original_path}: {error}')
        if errors:
            raise OSError('Không thể khôi phục tên file result: ' + '; '.join(errors))

    @staticmethod
    def _restore_state_snapshots(snapshots):
        for path, existed, data in reversed(snapshots):
            if existed:
                AnnotationStore._atomic_bytes(path, data)
            elif path.exists():
                path.unlink()

    def _clear_legacy_edits(self, scene, frames):
        for frame in frames:
            legacy = self.legacy_edit_path(scene, frame)
            if legacy != self.edit_path(scene, frame):
                legacy.unlink(missing_ok=True)

    def _restore_source(self, scene, frame):
        path = self.edit_path(scene, frame)
        source_path = self._source_original_path(scene, frame)
        if not path.is_file() and source_path.is_file():
            path = source_path
        state_path = self.source_write_state_path(scene, frame)
        if state_path.is_file():
            state = json.loads(state_path.read_text('utf8'))
            if state.get('schemaVersion') != 1 or not isinstance(state.get('created'), bool):
                raise ValueError(f'Trạng thái ghi annotation không hợp lệ ở frame {frame}')
            if state['created']:
                path.unlink(missing_ok=True)
            else:
                backup_path = self._find_source_backup(scene, frame)
                if backup_path is None:
                    raise ValueError(f'Không tìm thấy bản backup annotation frame {frame}')
                self._atomic_bytes(path, backup_path.read_bytes())
            state_path.unlink()
        self.legacy_edit_path(scene, frame).unlink(missing_ok=True)

    # [PHASE:P6] Keep UI Key markers separate from exported BRYCEN BPO 3D annotations.
    def key_path(self, scene):
        return self.dir / scene['review_key'] / 'annotation_keys.json'

    # [PHASE:P6] Persist Fixed track state separately from exported annotations.
    def fixed_path(self, scene):
        return self.dir / scene['review_key'] / 'annotation_fixed_tracks.json'

    def rotation_lock_path(self, scene):
        return self.dir / scene['review_key'] / 'annotation_rotation_lock.json'

    def annotation_rotation_lock(self, scene):
        with self.lock:
            path = self.rotation_lock_path(scene)
            if not path.is_file():
                return {'schemaVersion': 1, 'pitchRollLocked': False}
            data = json.loads(path.read_text('utf8'))
            if (not isinstance(data, dict) or data.get('schemaVersion') != 1
                    or not isinstance(data.get('pitchRollLocked'), bool)):
                raise ValueError('Dữ liệu khóa Pitch/Roll không hợp lệ')
            return {'schemaVersion': 1, 'pitchRollLocked': data['pitchRollLocked']}

    def set_annotation_rotation_lock(self, scene, locked):
        if not isinstance(locked, bool):
            raise ValueError('Trạng thái khóa Pitch/Roll không hợp lệ')
        with self.lock:
            data = {'schemaVersion': 1, 'pitchRollLocked': locked}
            backup.atomic_json(self.rotation_lock_path(scene), data)
            return data

    def annotation_fixed_tracks(self, scene):
        with self.lock:
            path = self.fixed_path(scene)
            if not path.is_file():
                return {'schemaVersion': 1, 'tracks': [], 'ranges': {}}
            data = json.loads(path.read_text('utf8'))
            if (not isinstance(data, dict) or data.get('schemaVersion') != 1
                    or not isinstance(data.get('tracks'), list)
                    or any(not isinstance(track_id, str) or not track_id for track_id in data['tracks'])):
                raise ValueError('Dữ liệu Fixed annotation không hợp lệ')
            ranges = self._normalize_fixed_ranges(scene, data.get('ranges', {}))
            return {
                'schemaVersion': 1,
                'tracks': list(dict.fromkeys(data['tracks'])),
                'ranges': ranges,
            }

    def _normalize_fixed_ranges(self, scene, ranges):
        if not isinstance(ranges, dict):
            raise ValueError('Phạm vi Fixed annotation không hợp lệ')
        frame_index = {frame: index for index, frame in enumerate(scene['frame_order'])}
        normalized = {}
        for track_id, intervals in ranges.items():
            if not isinstance(track_id, str) or not track_id or not isinstance(intervals, list):
                raise ValueError('Phạm vi Fixed annotation không hợp lệ')
            bounds = []
            for interval in intervals:
                if not isinstance(interval, dict):
                    raise ValueError('Khoảng Fixed annotation không hợp lệ')
                start, end = interval.get('start'), interval.get('end')
                if (isinstance(start, bool) or not isinstance(start, int) or start not in frame_index
                        or isinstance(end, bool) or not isinstance(end, int) or end not in frame_index
                        or frame_index[start] > frame_index[end]):
                    raise ValueError('Khoảng Fixed annotation không hợp lệ')
                bounds.append((frame_index[start], frame_index[end]))
            merged = []
            for start, end in sorted(bounds):
                if merged and start <= merged[-1][1] + 1:
                    merged[-1] = (merged[-1][0], max(merged[-1][1], end))
                else:
                    merged.append((start, end))
            if merged:
                normalized[track_id] = [
                    {'start':scene['frame_order'][start], 'end':scene['frame_order'][end]}
                    for start, end in merged
                ]
        return normalized

    def _write_fixed_state(self, scene, tracks, ranges):
        if (not isinstance(tracks, list)
                or any(not isinstance(track_id, str) or not track_id for track_id in tracks)
                or len(set(tracks)) != len(tracks)):
            raise ValueError('Dữ liệu Fixed annotation không hợp lệ')
        normalized_ranges = self._normalize_fixed_ranges(scene, ranges)
        backup.atomic_json(self.fixed_path(scene), {
            'schemaVersion': 1, 'tracks': list(tracks), 'ranges': normalized_ranges,
        })

    def _fixed_frames_for_track(self, scene, track_id, source_frame=None):
        track_frames = self._frames_with(scene, track_id)
        state = self.annotation_fixed_tracks(scene)
        if track_id in state['tracks']:
            return track_frames
        if source_frame is None:
            ranges = state['ranges'].get(track_id, [])
        else:
            order = {frame: index for index, frame in enumerate(scene['frame_order'])}
            if source_frame not in order:
                return []
            source_index = order[source_frame]
            ranges = [
                interval for interval in state['ranges'].get(track_id, [])
                if order[interval['start']] <= source_index <= order[interval['end']]
            ]
        if not ranges:
            return []
        order = {frame: index for index, frame in enumerate(scene['frame_order'])}
        return [
            frame for frame in track_frames
            if any(order[interval['start']] <= order[frame] <= order[interval['end']] for interval in ranges)
        ]

    @staticmethod
    def _compress_fixed_frames(scene, frames):
        selected = set(frames)
        indexes = sorted(
            index for index, frame in enumerate(scene['frame_order'])
            if frame in selected
        )
        ranges = []
        for index in indexes:
            if ranges and index == ranges[-1][1] + 1:
                ranges[-1] = (ranges[-1][0], index)
            else:
                ranges.append((index, index))
        return [
            {'start':scene['frame_order'][start], 'end':scene['frame_order'][end]}
            for start, end in ranges
        ]

    def annotation_keys(self, scene):
        with self.lock:
            path = self.key_path(scene)
            if not path.is_file():
                return {'keys': {}}
            data = json.loads(path.read_text('utf8'))
            if not isinstance(data, dict) or data.get('schemaVersion') != 1 or not isinstance(data.get('keys'), dict):
                raise ValueError('Dữ liệu Key annotation không hợp lệ')
            return {'keys': data['keys']}

    def set_annotation_key(self, scene, track_id, frame, value):
        return self.set_annotation_keys(scene, track_id, [frame], value)

    def set_annotation_keys(self, scene, track_id, frames, value):
        if not isinstance(track_id, str) or not track_id:
            raise ValueError('Thiếu ID annotation')
        if not isinstance(frames, list) or not frames:
            raise ValueError('Cần ít nhất một frame')
        if any(isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order'] for frame in frames):
            raise ValueError('Frame không thuộc cảnh')
        if not isinstance(value, bool):
            raise ValueError('Key phải là true hoặc false')
        with self.lock:
            state = self.annotation_keys(scene)
            track_keys = state['keys'].setdefault(track_id, {})
            for frame in frames:
                track_keys[str(frame)] = value
            path = self.key_path(scene)
            path.parent.mkdir(parents=True, exist_ok=True)
            backup.atomic_json(path, {'schemaVersion': 1, 'keys': state['keys']})
            return state

    def set_annotation_key_states(self, scene, key_states):
        if not isinstance(key_states, list):
            raise ValueError('key_states phải là danh sách')
        seen = set()
        for item in key_states:
            if not isinstance(item, dict):
                raise ValueError('Trạng thái Key không hợp lệ')
            track_id, frame, value = item.get('track_id'), item.get('frame'), item.get('key')
            if not isinstance(track_id, str) or not track_id:
                raise ValueError('Thiếu ID annotation')
            if isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order']:
                raise ValueError('Frame không thuộc cảnh')
            if not isinstance(value, bool):
                raise ValueError('Key phải là true hoặc false')
            key = (track_id, frame)
            if key in seen:
                raise ValueError('Trạng thái Key bị lặp')
            seen.add(key)
        if not key_states:
            return self.annotation_keys(scene)
        with self.lock:
            state = self.annotation_keys(scene)
            for item in key_states:
                track_keys = state['keys'].setdefault(item['track_id'], {})
                track_keys[str(item['frame'])] = item['key']
            path = self.key_path(scene)
            path.parent.mkdir(parents=True, exist_ok=True)
            backup.atomic_json(path, {'schemaVersion': 1, 'keys': state['keys']})
            return state

    def override(self, review_key, filename):
        """Hook for scene.scan: edited file wins over the downloaded one."""
        directory = self.dir / review_key / 'result'
        original = Path(filename)
        candidates = []
        if original.stem.isdigit():
            candidates.append(directory / f'{int(original.stem):010d}.json')
        candidates.append(directory / filename)
        for path in dict.fromkeys(candidates):
            if path.is_file():
                return path
        return None


    # ---- id học từ dữ liệu của scene ---------------------------------
    # classId / id thuộc tính trong file result có thể KHÁC ontology.json
    # (mỗi project một bộ id). Nên ưu tiên giá trị đã thấy trong scene.
    def _learn(self, scene):
        key = scene['review_key']
        if key not in self._learned:
            classes, attrs = {}, {}
            for f in scene['frame_order']:
                for o in scene['frames'][str(f)].get('objects', []):
                    raw = o.get('raw') or {}
                    cname = o['class'].casefold()
                    if raw.get('classId') is not None:
                        classes.setdefault(cname, raw['classId'])
                    for v in raw.get('classValues') or []:
                        if isinstance(v, dict) and v.get('name') and v.get('id'):
                            attrs.setdefault((cname, v['name']), {k: v[k] for k in ('attributeVersion', 'id', 'isLeaf', 'type') if k in v})
            self._learned[key] = (classes, attrs)
        return self._learned[key]

    def _class_id(self, scene, cls):
        return self._learn(scene)[0].get(cls['name'].casefold(), cls['id'])

    def _cls_of(self, inst):
        cls = self.by_name.get(str(inst.get('className', '')).casefold())
        if cls is None:
            cls = next((c for c in self.ontology['classes'] if c['id'] == inst.get('classId')), None)
        return cls

    def _complete(self, scene, cls, values, trusted=()):
        """Điền id/version/type còn thiếu và kiểm tra giá trị theo ontology."""
        attrs = self._learn(scene)[1]
        defs = {}
        def collect(attributes):
            for attribute in attributes or []:
                defs[attribute['name']] = attribute
                collect(attribute.get('attributes', []))
                for option in attribute.get('options', []):
                    collect(option.get('attributes', []))
        collect(cls.get('attributes', []))
        out = []
        for v in values or []:
            if not isinstance(v, dict) or not v.get('name'):
                raise ValueError('Thuộc tính thiếu name')
            name, value = v['name'], v.get('value')
            d, known = defs.get(name), attrs.get((cls['name'].casefold(), name))
            if d is None and known is None:
                raise ValueError(f'Thuộc tính "{name}" không thuộc class {cls["name"]}')
            if (d is not None and d.get('options') and value not in (None, '', [])
                    and (name, json.dumps(value)) not in trusted):
                names = [o.get('name') for o in d['options']]
                bad = [x for x in (value if isinstance(value, list) else [value]) if x not in names]
                if bad:
                    raise ValueError(f'Giá trị {bad[0]!r} không hợp lệ cho thuộc tính {name}')
            base = {'attributeVersion': (d or {}).get('version', 1), 'id': (d or {}).get('id'),
                    'isLeaf': True, 'type': (d or {}).get('type', 'RADIO')}
            base.update(known or {})
            base.update({k: v[k] for k in ('attributeVersion', 'id', 'isLeaf', 'type') if k in v})
            out.append({'attributeVersion': base['attributeVersion'], 'id': base['id'], 'isLeaf': base['isLeaf'],
                        'name': name, 'type': base['type'], 'value': value})
        return out

    # ---- read --------------------------------------------------------
    def _docs(self, scene, frame, file_snapshots=None):
        path = self._read_path(scene, frame, file_snapshots)
        if path:
            data = self._snapshot_file_data(path, file_snapshots)
            if data is None:
                docs = None
            else:
                docs = json.loads(data.decode('utf-8-sig'))
        else:
            docs = None
        if docs is not None:
            docs = docs if isinstance(docs, list) else [docs]
            if len(docs) != 1:
                raise ValueError('File result có nhiều document; chưa hỗ trợ sửa')
            return docs
        doc = copy.deepcopy(SKELETON)
        doc['sourceName'] = scene.get('name', '')
        return [doc]

    def load(self, scene, frame):
        with self.lock:
            edited = self.edit_path(scene, frame).is_file()
            if scene.get('_save_annotations_in_source'):
                edited = (self.source_write_state_path(scene, frame).is_file()
                          or self.legacy_edit_path(scene, frame).is_file())
            return {'edited': edited,
                    'document': self._docs(scene, frame)[0]}

    # ---- write -------------------------------------------------------
    def _next_label(self, scene, taken):
        nums = [int(t['label']) for t in scene.get('tracks', []) if str(t['label']).isdigit()]
        nums += [int(x) for x in taken if str(x).isdigit()]
        return str(max(nums, default=0) + 1)

    def save(self, scene, frame, items, file_snapshots=None):
        """Replace the instance list of one frame. Omitted instances are deleted."""
        if not isinstance(items, list):
            raise ValueError('instances phải là danh sách')
        with self.lock:
            if file_snapshots is None:
                file_snapshots = self._snapshot_files(self._snapshot_paths_for_frames(scene, [frame]))
            docs = self._docs(scene, frame, file_snapshots)
            doc = docs[0]
            old = {i['id']: i for i in doc.get('instances', []) if i.get('id') is not None}
            known = {t['id']: t['label'] for t in scene.get('tracks', [])}
            labels, out, seen = [], [], set()
            for it in items:
                cls = self.by_name.get(str(it.get('className', '')).casefold())
                if not cls:
                    raise ValueError(f'Class không có trong ontology: {it.get("className")}')
                center = _vec3(it.get('center'), 'center')
                size = _vec3(it.get('size'), 'size', positive=True)
                rotation = _vec3(it.get('rotation', [0, 0, 0]), 'rotation')
                base = old.get(it.get('id'))
                inst = copy.deepcopy(base) if base else copy.deepcopy(TEMPLATE)
                if not base:
                    inst['id'] = str(uuid.uuid4())
                    inst['createdAt'] = int(time.time() * 1000)
                    inst['createdBy'] = self.user_id
                if inst['id'] in seen:
                    raise ValueError('ID instance bị lặp trong frame')
                seen.add(inst['id'])
                track_id = it.get('trackId') or inst.get('trackId') or str(uuid.uuid4())
                label = it.get('trackName') or inst.get('trackName') or known.get(track_id)
                if not label:
                    label = self._next_label(scene, labels)
                labels.append(label)
                inst['trackId'], inst['trackName'] = track_id, str(label)
                same = bool(base) and self._cls_of(base) is cls
                if same:
                    if 'classValues' in it:  # chỉ khi client gửi thuộc tính (đã sửa)
                        trusted = {(x.get('name'), json.dumps(x.get('value'))) for x in base.get('classValues') or []}
                        inst['classValues'] = self._complete(scene, cls, it['classValues'], trusted)
                else:
                    inst['classId'], inst['className'] = self._class_id(scene, cls), cls['name']
                    inst['classValues'] = self._complete(scene, cls, it.get('classValues', []))
                c = inst.setdefault('contour', {})
                c['center3D'] = {k: round(v, 4) for k, v in zip('xyz', center)}
                c['size3D'] = {k: round(v, 4) for k, v in zip('xyz', size)}
                c['rotation3D'] = {k: round(v, 4) for k, v in zip('xyz', rotation)}
                c['sensorDistance'] = round(math.sqrt(sum(v * v for v in center)), 2)
                if it.get('pointN') is not None:
                    c['pointN'] = int(it['pointN'])
                c.setdefault('pointN', 0)
                c.setdefault('points', [])
                out.append(inst)
            doc['instances'] = out
            path = self.edit_path(scene, frame)
            had_result = bool(scene['frames'][str(int(frame))].get('result'))
            self._write_docs(scene, frame, path, docs, file_snapshots)
            if not had_result:
                scene['frames'][str(int(frame))]['result'] = str(path)
            self._clear_legacy_edits(scene, [frame])
            return path

    @staticmethod
    def _snapshot_files(paths):
        return {path: path.read_bytes() if path.is_file() else None for path in paths}

    @staticmethod
    def _restore_files(snapshots):
        errors = []
        for path, data in reversed(list(snapshots.items())):
            try:
                if data is None:
                    path.unlink(missing_ok=True)
                else:
                    AnnotationStore._atomic_bytes(path, data)
            except OSError as error:
                errors.append(f'{path}: {error}')
        if errors:
            raise OSError('Không thể khôi phục toàn bộ dữ liệu sau lỗi: ' + '; '.join(errors))

    # [PHASE:P6] Commit multi-frame Tracking edits and Key states as one rollback-safe action.
    def apply_annotation_batch(self, scene, changes, key_states, parse_annotation,
                               key_document=None, fixed_tracks=None, fixed_ranges=None, include_tracks=True,
                               track_value_updates=None, include_objects=True):
        if track_value_updates is None:
            if not isinstance(changes, list) or not changes:
                raise ValueError('Cần ít nhất một frame để cập nhật')
        elif changes not in (None, []):
            raise ValueError('Không thể kết hợp thay đổi frame đầy đủ với cập nhật thuộc tính track')
        if not isinstance(include_tracks, bool):
            raise ValueError('include_tracks phải là true hoặc false')
        if not isinstance(include_objects, bool):
            raise ValueError('include_objects phải là true hoặc false')
        frames, normalized = set(), []
        normalized_value_updates = []
        if track_value_updates is None:
            for item in changes:
                if not isinstance(item, dict):
                    raise ValueError('Dữ liệu frame không hợp lệ')
                frame, instances = item.get('frame'), item.get('instances')
                if isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order']:
                    raise ValueError('Frame không thuộc cảnh')
                if frame in frames:
                    raise ValueError('Frame bị lặp trong thao tác hàng loạt')
                if not isinstance(instances, list):
                    raise ValueError('instances phải là danh sách')
                frames.add(frame)
                normalized.append({'frame': frame, 'instances': instances})
        else:
            if not isinstance(track_value_updates, list) or not track_value_updates:
                raise ValueError('Cần ít nhất một cập nhật thuộc tính track')
            seen_updates = set()
            for item in track_value_updates:
                if not isinstance(item, dict):
                    raise ValueError('Dữ liệu thuộc tính track không hợp lệ')
                frame, track_id, class_values = (
                    item.get('frame'), item.get('track_id'), item.get('class_values'),
                )
                if isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order']:
                    raise ValueError('Frame không thuộc cảnh')
                if not isinstance(track_id, str) or not track_id:
                    raise ValueError('Thiếu track_id')
                if not isinstance(class_values, list):
                    raise ValueError('class_values phải là danh sách')
                update_key = (frame, track_id)
                if update_key in seen_updates:
                    raise ValueError('Frame và track bị lặp trong cập nhật thuộc tính')
                seen_updates.add(update_key)
                frames.add(frame)
                normalized_value_updates.append({
                    'frame': frame, 'track_id': track_id,
                    'class_values': class_values,
                })
        if not isinstance(key_states, list):
            raise ValueError('key_states phải là danh sách')
        if key_document is not None:
            if not isinstance(key_document, dict) or not isinstance(key_document.get('keys'), dict):
                raise ValueError('Dữ liệu Key annotation không hợp lệ')
            for track_id, frames_for_track in key_document['keys'].items():
                if not isinstance(track_id, str) or not track_id or not isinstance(frames_for_track, dict):
                    raise ValueError('Dữ liệu Key annotation không hợp lệ')
                for frame, value in frames_for_track.items():
                    if str(frame) not in {str(item) for item in scene['frame_order']} or not isinstance(value, bool):
                        raise ValueError('Dữ liệu Key annotation không hợp lệ')
        if fixed_tracks is not None and (
                not isinstance(fixed_tracks, list)
                or any(not isinstance(track_id, str) or not track_id for track_id in fixed_tracks)
                or len(set(fixed_tracks)) != len(fixed_tracks)):
            raise ValueError('Dữ liệu Fixed annotation không hợp lệ')
        normalized_fixed_ranges = (
            self._normalize_fixed_ranges(scene, fixed_ranges)
            if fixed_ranges is not None else None
        )
        with self.lock:
            paths = self._snapshot_paths_for_frames(scene, frames)
            paths.add(self.key_path(scene))
            if key_document is not None or fixed_tracks is not None or fixed_ranges is not None:
                paths.add(self.fixed_path(scene))
            snapshots = self._snapshot_files(paths)
            previous_objects = {
                frame: scene['frames'][str(frame)]['objects']
                for frame in frames
            }
            previous_tracks = list(scene.get('tracks', []))
            source_file_snapshots = self._source_file_snapshots(scene, frames, snapshots)
            updated_track_ids = set()
            try:
                if track_value_updates is None:
                    for item in normalized:
                        self.save(scene, item['frame'], item['instances'], snapshots)
                else:
                    for item in normalized_value_updates:
                        frame = item['frame']
                        docs = self._docs(scene, frame, snapshots)
                        matches = [
                            instance for instance in docs[0].get('instances', [])
                            if self._tid(instance) == item['track_id']
                        ]
                        if not matches:
                            raise ValueError(
                                f"Track {item['track_id']} không có annotation ở frame {frame}"
                            )
                        for instance in matches:
                            instance['classValues'] = copy.deepcopy(item['class_values'])
                        self._write_docs(
                            scene, frame, self.edit_path(scene, frame), docs, snapshots,
                        )
                if key_document is not None:
                    keys = {'keys': copy.deepcopy(key_document['keys'])}
                    backup.atomic_json(self.key_path(scene), {'schemaVersion': 1, 'keys': keys['keys']})
                else:
                    keys = self.set_annotation_key_states(scene, key_states)
                fixed_state = self.annotation_fixed_tracks(scene)
                next_fixed_tracks = fixed_state['tracks'] if fixed_tracks is None else list(fixed_tracks)
                next_fixed_ranges = (
                    fixed_state['ranges'] if normalized_fixed_ranges is None
                    else normalized_fixed_ranges
                )
                if fixed_tracks is not None or fixed_ranges is not None:
                    self._write_fixed_state(scene, next_fixed_tracks, next_fixed_ranges)
                results = []
                if track_value_updates is None:
                    result_frames = normalized
                else:
                    targets_by_frame = {}
                    for item in normalized_value_updates:
                        targets_by_frame.setdefault(item['frame'], set()).add(item['track_id'])
                    result_frames = [
                        {'frame': frame, 'track_ids': target_ids}
                        for frame, target_ids in targets_by_frame.items()
                    ]
                for item in result_frames:
                    frame = item['frame']
                    edited = self.edit_path(scene, frame)
                    source = edited if edited.is_file() else self._read_path(scene, frame)
                    objects = parse_annotation(source, frame, self.ontology) if source else []
                    scene['frames'][str(frame)]['objects'] = objects
                    if track_value_updates is None:
                        results.append(
                            {'frame': frame, 'objects': objects}
                            if include_objects else {'frame': frame}
                        )
                    else:
                        target_ids = item['track_ids']
                        targets = [obj for obj in objects if obj['id'] in target_ids]
                        results.append({
                            'frame': frame,
                            **({
                                'objects': self._track_history_objects(targets)
                            } if include_objects else {}),
                        })
                updated_track_ids = self.update_tracks_for_frames(scene, frames, previous_objects)
                if fixed_tracks is not None or fixed_ranges is not None:
                    track_ids = {track['id'] for track in scene.get('tracks', [])}
                    if (any(track_id not in track_ids for track_id in next_fixed_tracks)
                            or any(track_id not in track_ids for track_id in next_fixed_ranges)):
                        raise ValueError('Fixed tham chiếu tới ID không tồn tại')
                result = {
                    'ok': True, 'frames': results, 'keys': keys,
                    'fixed_tracks': next_fixed_tracks,
                    'fixed_ranges': next_fixed_ranges,
                }
                if include_tracks:
                    result['tracks'] = copy.deepcopy(scene.get('tracks', []))
                else:
                    result['track_updates'] = copy.deepcopy([
                        track for track in scene.get('tracks', [])
                        if track['id'] in updated_track_ids
                    ])
                    result['removed_track_ids'] = sorted(
                        updated_track_ids - {track['id'] for track in scene.get('tracks', [])}
                    )
                return result
            except Exception as error:
                rollback_errors = []
                try:
                    self._restore_files(snapshots)
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                try:
                    self._restore_source_file_snapshots(scene, source_file_snapshots)
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                if rollback_errors:
                    raise RuntimeError(f"{error}; {'; '.join(rollback_errors)}") from error
                for frame, objects in previous_objects.items():
                    scene['frames'][str(frame)]['objects'] = objects
                scene['tracks'] = previous_tracks
                raise

    # [PHASE:P6] Persist Merge/Split frames and sidecar state as one undoable operation.
    @staticmethod
    def _track_operation_items(scene, frame):
        items = []
        for obj in scene['frames'][str(frame)].get('objects', []):
            raw = obj.get('raw') or {}
            contour = raw.get('contour') or {}
            items.append({
                'id': raw.get('id'),
                'trackId': obj['id'],
                'trackName': obj['label'],
                'className': obj['class'],
                'center': list(obj['center']),
                'size': list(obj['size']),
                'rotation': list(obj['rotation']),
                'classValues': copy.deepcopy(raw.get('classValues', obj.get('classValues', []))),
                'pointN': contour.get('pointN', 0),
            })
        return items

    def merge_tracks(self, scene, source_id, target_id, survivor_id, parse_annotation):
        source_id, target_id, survivor_id = map(str, (source_id, target_id, survivor_id))
        if source_id == target_id or survivor_id not in {source_id, target_id}:
            raise ValueError('Hướng Merge không hợp lệ')
        with self.lock:
            tracks = {track['id']: track for track in scene.get('tracks', [])}
            if source_id not in tracks or target_id not in tracks:
                raise ValueError('Không tìm thấy ID cần Merge')
            survivor = tracks[survivor_id]
            source_frames = [
                frame for frame in scene['frame_order']
                if any(str(obj.get('id')) == source_id
                       for obj in scene['frames'][str(frame)].get('objects', []))
            ]
            if not source_frames:
                raise ValueError('ID nguồn không có annotation')

            before, after = [], []
            for frame in source_frames:
                instances = self._track_operation_items(scene, frame)
                transformed = merge_track_instances(
                    instances, source_id, target_id, survivor_id, str(survivor['label']), frame,
                )
                before.append({'frame': frame, 'instances': instances})
                after.append({'frame': frame, 'instances': transformed})

            previous_keys = self.annotation_keys(scene)['keys']
            next_keys = copy.deepcopy(previous_keys)
            source_keys = next_keys.pop(source_id, {})
            target_keys = next_keys.setdefault(target_id, {})
            for frame in source_frames:
                key = str(frame)
                if key in source_keys:
                    target_keys[key] = source_keys[key]
            if not target_keys:
                next_keys.pop(target_id, None)

            fixed_state = self.annotation_fixed_tracks(scene)
            previous_fixed = fixed_state['tracks']
            previous_fixed_ranges = fixed_state['ranges']
            combined_locked = set(self._fixed_frames_for_track(scene, source_id))
            combined_locked.update(self._fixed_frames_for_track(scene, target_id))
            next_fixed = [
                item for item in previous_fixed if item not in {source_id, target_id}
            ]
            next_fixed_ranges = {
                key: value for key, value in previous_fixed_ranges.items()
                if key not in {source_id, target_id}
            }
            if source_id in previous_fixed or target_id in previous_fixed:
                next_fixed.append(survivor_id)
            elif combined_locked:
                next_fixed_ranges[survivor_id] = self._compress_fixed_frames(scene, combined_locked)
            result = self.apply_annotation_batch(
                scene, after, [], parse_annotation,
                key_document={'keys': next_keys}, fixed_tracks=next_fixed,
                fixed_ranges=next_fixed_ranges,
            )
            return {
                **result, 'before': before, 'after': after,
                'before_keys': {'keys': previous_keys}, 'after_keys': {'keys': next_keys},
                'before_fixed': previous_fixed, 'after_fixed': next_fixed,
                'before_fixed_ranges': previous_fixed_ranges,
                'after_fixed_ranges': next_fixed_ranges,
            }

    def split_track(self, scene, track_id, new_track_id, new_track_name, start_frame, parse_annotation):
        track_id, new_track_id = str(track_id), str(new_track_id)
        new_track_name = str(new_track_name).strip()
        if not track_id or not new_track_id or track_id == new_track_id or not new_track_name:
            raise ValueError('Thông tin Split không hợp lệ')
        if isinstance(start_frame, bool) or not isinstance(start_frame, int) or start_frame not in scene['frame_order']:
            raise ValueError('Frame Split không thuộc cảnh')
        with self.lock:
            if (any(track['id'] == new_track_id for track in scene.get('tracks', []))
                    or any(str(obj.get('id')) == new_track_id
                           for frame in scene['frame_order']
                           for obj in scene['frames'][str(frame)].get('objects', []))):
                raise ValueError('ID mới đã tồn tại')
            track = next((item for item in scene.get('tracks', []) if item['id'] == track_id), None)
            if not track:
                raise ValueError('Không tìm thấy ID cần Split')
            source_frames = [
                frame for frame in scene['frame_order']
                if frame >= start_frame
                and any(str(obj.get('id')) == track_id
                        for obj in scene['frames'][str(frame)].get('objects', []))
            ]
            if not source_frames:
                raise ValueError('ID không có object ở frame đang chọn hoặc các frame sau')

            before, after = [], []
            for frame in source_frames:
                instances = self._track_operation_items(scene, frame)
                transformed, found = split_track_instances(
                    instances, track_id, new_track_id, new_track_name,
                )
                if not found:
                    raise ValueError(f'Không tìm thấy ID cần Split ở frame {frame}')
                before.append({'frame': frame, 'instances': instances})
                after.append({'frame': frame, 'instances': transformed})

            previous_keys = self.annotation_keys(scene)['keys']
            next_keys = copy.deepcopy(previous_keys)
            source_keys = next_keys.get(track_id, {})
            moved_keys = {
                frame: source_keys.pop(frame)
                for frame in list(source_keys)
                if int(frame) in source_frames
            }
            if source_keys:
                next_keys[track_id] = source_keys
            else:
                next_keys.pop(track_id, None)
            if moved_keys:
                next_keys[new_track_id] = moved_keys

            fixed_state = self.annotation_fixed_tracks(scene)
            previous_fixed = fixed_state['tracks']
            previous_fixed_ranges = fixed_state['ranges']
            source_locked = set(self._fixed_frames_for_track(scene, track_id))
            original_frames = set(self._frames_with(scene, track_id)) - set(source_frames)
            next_fixed = [item for item in previous_fixed if item != track_id]
            next_fixed_ranges = {
                key: value for key, value in previous_fixed_ranges.items() if key != track_id
            }
            for target_id, target_frames in (
                (track_id, original_frames), (new_track_id, set(source_frames)),
            ):
                locked = source_locked & target_frames
                if track_id in previous_fixed:
                    next_fixed.append(target_id)
                elif locked:
                    next_fixed_ranges[target_id] = self._compress_fixed_frames(scene, locked)
            result = self.apply_annotation_batch(
                scene, after, [], parse_annotation,
                key_document={'keys': next_keys}, fixed_tracks=next_fixed,
                fixed_ranges=next_fixed_ranges,
            )
            return {
                **result, 'before': before, 'after': after,
                'before_keys': {'keys': previous_keys}, 'after_keys': {'keys': next_keys},
                'before_fixed': previous_fixed, 'after_fixed': next_fixed,
                'before_fixed_ranges': previous_fixed_ranges,
                'after_fixed_ranges': next_fixed_ranges,
            }

    def reset(self, scene, frame):
        with self.lock:
            policy=getattr(self,'lock_policy',lambda scene:{'classes':getattr(self,'locked_classes',lambda:[])(),'ids':[]})(scene)
            locked = set(policy['classes'])
            if policy['ids'] and any(object_key(i) in policy['ids'] for doc in self._docs(scene,frame) for i in doc.get('instances',[])):
                from core.class_policy import LOCK_MESSAGE
                raise ValueError(LOCK_MESSAGE)
            if locked and any((self._cls_of(item) or {}).get('name', item.get('className')) in locked
                              for document in self._docs(scene, frame) for item in document.get('instances', [])):
                from core.class_policy import LOCK_MESSAGE
                raise ValueError(LOCK_MESSAGE)
            if locked:
                original = (self._find_source_backup(scene, frame) if scene.get('_save_annotations_in_source')
                            else self._source_original_path(scene, frame))
                if original is not None and original.is_file():
                    documents = json.loads(original.read_text('utf8'))
                    documents = documents if isinstance(documents, list) else [documents]
                    if any((self._cls_of(item) or {}).get('name', item.get('className')) in locked
                           for document in documents for item in document.get('instances', [])):
                        from core.class_policy import LOCK_MESSAGE
                        raise ValueError(LOCK_MESSAGE)
            if scene.get('_save_annotations_in_source'):
                self._restore_source(scene, frame)
            else:
                self.edit_path(scene, frame).unlink(missing_ok=True)
                legacy = self.legacy_edit_path(scene, frame)
                if legacy != self.edit_path(scene, frame):
                    legacy.unlink(missing_ok=True)

    # ---- thao tác theo cả track --------------------------------------
    @staticmethod
    def _tid(inst):
        for key in ('trackId', 'trackName', 'id'):
            if inst.get(key) is not None:
                return str(inst[key])
        return ''

    @staticmethod
    def _bound(value, name):
        if value is None:
            return None
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f'{name} phải là số frame')
        return value

    def _frames_with(self, scene, track_id, start=None, end=None):
        out = []
        for f in scene['frame_order']:
            if (start is not None and f < start) or (end is not None and f > end):
                continue
            if any(o['id'] == track_id for o in scene['frames'][str(f)].get('objects', [])):
                out.append(f)
        return out

    def _commit(self, scene, frames, fn):
        """Pha 1: tính kết quả mọi frame (lỗi ở đây thì chưa ghi gì). Pha 2: ghi."""
        file_snapshots = self._snapshot_files(self._snapshot_paths_for_frames(scene, frames))
        plans = []
        for f in frames:
            docs = self._docs(scene, f, file_snapshots)
            docs[0]['instances'] = fn(docs[0].get('instances', []))
            plans.append((f, self.edit_path(scene, f), docs))
        snapshots = [(path, file_snapshots[path] is not None, file_snapshots[path])
                     for _, path, _ in plans]
        state_snapshots = self._source_state_snapshots(scene, frames, file_snapshots)
        source_file_snapshots = self._source_file_snapshots(scene, frames, file_snapshots)
        try:
            for frame, path, docs in plans:
                self._write_docs(scene, frame, path, docs, file_snapshots)
        except Exception as operation_error:
            rollback_errors = []
            for path, existed, data in reversed(snapshots):
                try:
                    if existed:
                        self._atomic_bytes(path, data)
                    elif path.exists():
                        path.unlink()
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
            try:
                self._restore_state_snapshots(state_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            try:
                self._restore_source_file_snapshots(scene, source_file_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            if rollback_errors:
                raise RuntimeError(
                    'Cập nhật annotation thất bại và khôi phục không hoàn chỉnh: '
                    + '; '.join(rollback_errors)
                ) from operation_error
            raise
        self._clear_legacy_edits(scene, frames)

    def _commit_geometry_plans(self, scene, plans, parse_annotation, file_snapshots=None):
        frames = [frame for frame, _, _ in plans]
        previous_objects = {
            frame: scene['frames'][str(frame)]['objects']
            for frame in frames
        }
        if file_snapshots is None:
            file_snapshots = self._snapshot_files(self._snapshot_paths_for_frames(scene, frames))
        snapshots = [(path, file_snapshots[path] is not None, file_snapshots[path])
                     for _, path, _ in plans]
        state_snapshots = self._source_state_snapshots(scene, frames, file_snapshots)
        source_file_snapshots = self._source_file_snapshots(scene, frames, file_snapshots)
        try:
            for frame, path, docs in plans:
                self._write_docs(scene, frame, path, docs, file_snapshots)
            for frame, path, _ in plans:
                scene['frames'][str(frame)]['objects'] = parse_annotation(path, frame, self.ontology)
            self.update_tracks_for_frames(scene, frames, previous_objects)
        except Exception as operation_error:
            rollback_errors = []
            for path, existed, data in reversed(snapshots):
                try:
                    if existed:
                        self._atomic_bytes(path, data)
                    elif path.exists():
                        path.unlink()
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
            try:
                self._restore_state_snapshots(state_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            try:
                self._restore_source_file_snapshots(scene, source_file_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            if not rollback_errors:
                try:
                    for frame, _, _ in plans:
                        path = self.edit_path(scene, frame)
                        if not path.is_file():
                            source_path = scene['frames'][str(frame)].get('result')
                            if not source_path:
                                raise ValueError(f'Không tìm thấy dữ liệu frame {frame} khi khôi phục')
                            path = Path(source_path)
                        scene['frames'][str(frame)]['objects'] = parse_annotation(path, frame, self.ontology)
                    self.rebuild_tracks(scene)
                except Exception as rollback_error:
                    rollback_errors.append(str(rollback_error))
            if rollback_errors:
                raise RuntimeError('Cập nhật geometry thất bại và khôi phục không hoàn chỉnh: ' + '; '.join(rollback_errors)) from operation_error
            raise
        self._clear_legacy_edits(scene, [frame for frame, _, _ in plans])

    def transform_track_fields(self, scene, track_id, source_frame, start, end, fields, parse_annotation,
                               source_before_center=None, range_scoped=False):
        allowed = {'x', 'y', 'z', 'L', 'W', 'H', 'yaw', 'pitch', 'roll'}
        if not isinstance(fields, list) or not fields or any(not isinstance(field, str) or field not in allowed for field in fields):
            raise ValueError('Cần chọn ít nhất một trường Transform hợp lệ')
        if len(set(fields)) != len(fields):
            raise ValueError('Trường Transform bị lặp')
        if not isinstance(range_scoped, bool):
            raise ValueError('range_scoped phải là true hoặc false')
        if not track_id:
            raise ValueError('Thiếu track_id')
        source_frame = self._bound(source_frame, 'source_frame')
        start, end = self._bound(start, 'start'), self._bound(end, 'end')
        if source_frame not in scene['frame_order']:
            raise ValueError('Frame nguồn không thuộc cảnh')
        if start not in scene['frame_order'] or end not in scene['frame_order'] or start > end:
            raise ValueError('Khoảng frame Transform không hợp lệ')

        with self.lock:
            source = next((obj for obj in scene['frames'][str(source_frame)].get('objects', [])
                           if obj['id'] == track_id), None)
            if source is None:
                raise ValueError('ID đang chọn không có box ở frame nguồn')
            source_center = _vec3(source.get('center'), 'center')
            source_size = _vec3(source.get('size'), 'size', positive=True)
            source_rotation = _vec3(source.get('rotation', [0, 0, 0]), 'rotation')
            fixed_frames = self._fixed_frames_for_track(scene, track_id, source_frame)
            fixed_geometry = (
                not range_scoped and track_id in self.annotation_fixed_tracks(scene)['tracks']
                and source_frame in fixed_frames
                and bool({'L', 'W', 'H'}.intersection(fields))
            )
            first, last = scene['frame_order'].index(start), scene['frame_order'].index(end)
            range_frames = set(scene['frame_order'][first:last + 1])
            frames = fixed_frames if fixed_geometry else [
                frame for frame in scene['frame_order'][first:last + 1]
                if any(obj['id'] == track_id for obj in scene['frames'][str(frame)].get('objects', []))
            ]
            if not frames:
                raise ValueError('ID không có box trong khoảng frame đã chọn')

            file_snapshots = self._snapshot_files(self._snapshot_paths_for_frames(scene, frames))
            plans = []
            for frame in frames:
                target = next(obj for obj in scene['frames'][str(frame)]['objects'] if obj['id'] == track_id)
                center = _vec3(target.get('center'), 'center')
                size = _vec3(target.get('size'), 'size', positive=True)
                rotation = _vec3(target.get('rotation', [0, 0, 0]), 'rotation')
                for field in fields:
                    if field in ('x', 'y', 'z'):
                        if frame in range_frames:
                            axis = 'xyz'.index(field)
                            center[axis] = source_center[axis]
                    elif field in ('L', 'W', 'H'):
                        if fixed_geometry or frame in range_frames:
                            size['LWH'.index(field)] = source_size['LWH'.index(field)]
                    elif frame in range_frames:
                        rotation[{'roll': 0, 'pitch': 1, 'yaw': 2}[field]] = source_rotation[
                            {'roll': 0, 'pitch': 1, 'yaw': 2}[field]
                        ]
                docs = self._docs(scene, frame, file_snapshots)
                found = False
                for item in docs[0].get('instances', []):
                    if self._tid(item) != track_id:
                        continue
                    found = True
                    contour = item.setdefault('contour', {})
                    contour['center3D'] = {axis: round(value, 4) for axis, value in zip('xyz', center)}
                    contour['size3D'] = {axis: round(value, 4) for axis, value in zip('xyz', size)}
                    contour['rotation3D'] = {axis: round(value, 4) for axis, value in zip('xyz', rotation)}
                    contour['sensorDistance'] = round(math.sqrt(sum(value * value for value in center)), 2)
                if not found:
                    raise ValueError(f'Không tìm thấy dữ liệu annotation ID {track_id} ở frame {frame}')
                plans.append((frame, self.edit_path(scene, frame), docs))
            self._commit_geometry_plans(scene, plans, parse_annotation, file_snapshots)
            return {
                'ok': True, 'frames': frames,
                'track': next((track for track in scene.get('tracks', []) if track['id'] == track_id), None),
                'fixed_range': fixed_geometry,
            }

    def restore_track_geometries(self, scene, track_id, geometries, parse_annotation):
        if not track_id or not isinstance(geometries, list) or not geometries:
            raise ValueError('Cần cung cấp ID và geometry để khôi phục')
        with self.lock:
            prepared, seen = [], set()
            for geometry in geometries:
                if not isinstance(geometry, dict):
                    raise ValueError('Geometry khôi phục không hợp lệ')
                frame = self._bound(geometry.get('frame'), 'frame')
                if frame not in scene['frame_order'] or frame in seen:
                    raise ValueError('Frame khôi phục không hợp lệ hoặc bị lặp')
                seen.add(frame)
                center = _vec3(geometry.get('center'), 'center')
                size = _vec3(geometry.get('size'), 'size', positive=True)
                rotation = _vec3(geometry.get('rotation'), 'rotation')
                prepared.append((frame, center, size, rotation))
            file_snapshots = self._snapshot_files(
                self._snapshot_paths_for_frames(scene, [frame for frame, _, _, _ in prepared])
            )
            plans = []
            for frame, center, size, rotation in prepared:
                docs = self._docs(scene, frame, file_snapshots)
                found = False
                for item in docs[0].get('instances', []):
                    if self._tid(item) != track_id:
                        continue
                    found = True
                    contour = item.setdefault('contour', {})
                    contour['center3D'] = {axis: round(value, 4) for axis, value in zip('xyz', center)}
                    contour['size3D'] = {axis: round(value, 4) for axis, value in zip('xyz', size)}
                    contour['rotation3D'] = {axis: round(value, 4) for axis, value in zip('xyz', rotation)}
                    contour['sensorDistance'] = round(math.sqrt(sum(value * value for value in center)), 2)
                if not found:
                    raise ValueError(f'ID {track_id} không có box ở frame {frame}')
                plans.append((frame, self.edit_path(scene, frame), docs))
            self._commit_geometry_plans(scene, plans, parse_annotation, file_snapshots)
            return {
                'ok': True, 'frames': sorted(seen),
                'track': next((track for track in scene.get('tracks', []) if track['id'] == track_id), None),
            }

    def align_track(self, scene, reference_id, target_id, start, end, alignments, parse_annotation):
        if not reference_id or not target_id or reference_id == target_id:
            raise ValueError('Cần chọn hai ID khác nhau để Align')
        if not isinstance(alignments, list) or not alignments:
            raise ValueError('Cần chọn ít nhất một điều kiện Align')
        start, end = self._bound(start, 'start'), self._bound(end, 'end')
        if start not in scene['frame_order'] or end not in scene['frame_order'] or start > end:
            raise ValueError('Khoảng frame Align không hợp lệ')

        with self.lock:
            first, last = scene['frame_order'].index(start), scene['frame_order'].index(end)
            requested = scene['frame_order'][first:last + 1]
            eligible = []
            skipped = []
            for frame in requested:
                objects = scene['frames'][str(frame)].get('objects', [])
                reference = next((obj for obj in objects if obj['id'] == reference_id), None)
                target = next((obj for obj in objects if obj['id'] == target_id), None)
                if reference is None or target is None:
                    skipped.append(frame)
                    continue
                eligible.append((frame, reference, target))
            if not eligible:
                raise ValueError('Không có frame nào chứa đồng thời cả box chuẩn và box đích trong phạm vi đã chọn')
            file_snapshots = self._snapshot_files(
                self._snapshot_paths_for_frames(scene, [frame for frame, _, _ in eligible])
            )
            plans = []
            for frame, reference, target in eligible:
                center = align_box_center(
                    {'center': reference.get('center'), 'size': reference.get('size'), 'rotation': reference.get('rotation')},
                    {'center': target.get('center'), 'size': target.get('size'), 'rotation': target.get('rotation')},
                    alignments,
                )
                docs = self._docs(scene, frame, file_snapshots)
                found = False
                for item in docs[0].get('instances', []):
                    if self._tid(item) != target_id:
                        continue
                    found = True
                    contour = item.setdefault('contour', {})
                    contour['center3D'] = {axis: round(value, 4) for axis, value in zip('xyz', center)}
                    contour['sensorDistance'] = round(math.sqrt(sum(value * value for value in center)), 2)
                if not found:
                    raise ValueError(f'Không tìm thấy dữ liệu annotation ID {target_id} ở frame {frame}')
                plans.append((frame, self.edit_path(scene, frame), docs))
            if not plans:
                raise ValueError('Không có frame nào chứa đồng thời cả box chuẩn và box đích trong phạm vi đã chọn')
            self._commit_geometry_plans(scene, plans, parse_annotation, file_snapshots)
            return {
                'ok': True, 'frames': [frame for frame, _, _ in plans],
                'skipped_frames': skipped, 'fixed_range': False,
                'track': next((track for track in scene.get('tracks', []) if track['id'] == target_id), None),
            }

    def delete_track(self, scene, track_id, start=None, end=None, frames=None):
        frames = self._frames_with(scene, track_id, start, end) if frames is None else frames
        self._commit(scene, frames, lambda items: [i for i in items if self._tid(i) != track_id])
        return frames

    # [PHASE:P6] Delete filtered objects within an optional frame interval atomically.
    def delete_objects_folder(self, scene, class_name=None, parse_annotation=None,
                              start=None, end=None, track_ids=None, include_history=False):
        frame_order = list(scene.get('frame_order', []))
        if (start is None) != (end is None):
            raise ValueError('Cần chọn cả frame đầu và frame cuối')
        if start is not None:
            start, end = self._bound(start, 'start'), self._bound(end, 'end')
            indexes = {frame: index for index, frame in enumerate(frame_order)}
            if start not in indexes or end not in indexes or indexes[start] > indexes[end]:
                raise ValueError('Khoảng frame xóa không hợp lệ')
            frames = frame_order[indexes[start]:indexes[end] + 1]
        else:
            frames = frame_order

        selected_ids = None
        if track_ids is not None:
            if (not isinstance(track_ids, list)
                    or any(not isinstance(track_id, str) or not track_id.strip() for track_id in track_ids)):
                raise ValueError('Danh sách ID cần xóa không hợp lệ')
            selected_ids = {track_id.strip() for track_id in track_ids}
            if not selected_ids:
                raise ValueError('Cần ít nhất một ID để xóa')
        if class_name is not None and selected_ids is not None:
            raise ValueError('Chỉ được chọn một loại điều kiện xóa')

        cls = None
        if class_name is not None:
            cls = self.by_name.get(str(class_name).casefold())
            if cls is None:
                cls = next((item for item in self.ontology['classes'] if item['name'] == class_name), None)
            if cls is None:
                raise ValueError(f'Class không có trong ontology: {class_name}')

        before_ids = {str(track['id']) for track in scene.get('tracks', [])}
        before_key_document = copy.deepcopy(self.annotation_keys(scene))
        before_fixed_state = self.annotation_fixed_tracks(scene)
        history_before = [
            {'frame': frame, 'objects': copy.deepcopy(scene['frames'][str(frame)].get('objects', []))}
            for frame in frames
        ] if include_history else None
        deleted_frames_by_track = {}
        deleted_instances = 0
        frames_to_process = iter(frames)

        def remove(items):
            nonlocal deleted_instances
            frame = next(frames_to_process)
            kept = []
            for item in items:
                matches = (
                    (cls is None and selected_ids is None)
                    or (cls is not None and self._cls_of(item) is cls)
                    or (selected_ids is not None and self._tid(item) in selected_ids)
                )
                if matches:
                    track_id = self._tid(item)
                    deleted_frames_by_track.setdefault(track_id, []).append(frame)
                    deleted_instances += 1
                else:
                    kept.append(item)
            return kept

        self._commit(scene, frames, remove)

        for frame in frames:
            source = self.edit_path(scene, frame)
            if not source.is_file():
                source = self._read_path(scene, frame)
            objects = parse_annotation(source, frame, self.ontology) if source else []
            scene['frames'][str(frame)]['objects'] = objects

        self.rebuild_tracks(scene)
        after_ids = {str(track['id']) for track in scene.get('tracks', [])}
        removed_ids = before_ids - after_ids

        key_path = self.key_path(scene)
        if key_path.is_file():
            keys = self.annotation_keys(scene)['keys']
            for track_id, deleted_frames in deleted_frames_by_track.items():
                frame_keys = keys.get(track_id)
                if isinstance(frame_keys, dict):
                    for frame in deleted_frames:
                        frame_keys.pop(str(frame), None)
                    if not frame_keys:
                        keys.pop(track_id, None)
            if keys:
                backup.atomic_json(key_path, {'schemaVersion': 1, 'keys': keys})
            else:
                key_path.unlink(missing_ok=True)

        fixed_path = self.fixed_path(scene)
        if fixed_path.is_file():
            fixed_state = self.annotation_fixed_tracks(scene)
            remaining = [track_id for track_id in fixed_state['tracks'] if track_id not in removed_ids]
            ranges = copy.deepcopy(fixed_state['ranges'])
            frame_indexes = {frame: index for index, frame in enumerate(frame_order)}
            for track_id, deleted_frames in deleted_frames_by_track.items():
                intervals = ranges.get(track_id, [])
                removed_indexes = {frame_indexes[frame] for frame in deleted_frames}
                remaining_intervals = []
                for interval in intervals:
                    start_index = frame_indexes[interval['start']]
                    end_index = frame_indexes[interval['end']]
                    segment_start = start_index
                    for index in sorted(i for i in removed_indexes if start_index <= i <= end_index):
                        if segment_start < index:
                            remaining_intervals.append({
                                'start': frame_order[segment_start], 'end': frame_order[index - 1],
                            })
                        segment_start = index + 1
                    if segment_start <= end_index:
                        remaining_intervals.append({
                            'start': frame_order[segment_start], 'end': frame_order[end_index],
                        })
                if remaining_intervals and track_id not in removed_ids:
                    ranges[track_id] = remaining_intervals
                else:
                    ranges.pop(track_id, None)
            if remaining or ranges:
                self._write_fixed_state(scene, remaining, ranges)
            else:
                fixed_path.unlink(missing_ok=True)

        after_key_document = self.annotation_keys(scene)
        after_fixed_state = self.annotation_fixed_tracks(scene)
        result = {
            'ok': True,
            'scene_id': scene['id'],
            'frames': len(frames),
            'affected_frames': sorted({
                frame for deleted_frames in deleted_frames_by_track.values()
                for frame in deleted_frames
            }, key=frame_order.index),
            'deleted_instances': deleted_instances,
            'class_name': class_name,
            'removed_track_ids': sorted(removed_ids),
            'tracks': copy.deepcopy(scene.get('tracks', [])),
            'keys': after_key_document,
            'fixed_tracks': after_fixed_state['tracks'],
            'fixed_ranges': after_fixed_state['ranges'],
        }
        if include_history:
            result['history'] = {
                'before': history_before,
                'after': [
                    {'frame': frame, 'objects': copy.deepcopy(scene['frames'][str(frame)].get('objects', []))}
                    for frame in frames
                ],
                'before_key_document': before_key_document,
                'after_key_document': after_key_document,
                'before_fixed_tracks': before_fixed_state['tracks'],
                'after_fixed_tracks': after_fixed_state['tracks'],
                'before_fixed_ranges': before_fixed_state['ranges'],
                'after_fixed_ranges': after_fixed_state['ranges'],
            }
        return result

    def set_track_class(self, scene, track_id, class_name, frames=None):
        cls = self.by_name.get(str(class_name).casefold())
        if not cls:
            raise ValueError(f'Class không có trong ontology: {class_name}')
        class_id = self._class_id(scene, cls)
        frames = self._frames_with(scene, track_id) if frames is None else frames

        def class_attributes(source):
            found = {}

            def collect(attributes):
                for attribute in attributes or []:
                    found[attribute['name']] = attribute
                    collect(attribute.get('attributes', []))
                    for option in attribute.get('options', []):
                        collect(option.get('attributes', []))

            collect(source.get('attributes', []))
            return found

        target_attributes = class_attributes(cls)

        def fn(items):
            for i in items:
                if self._tid(i) != track_id:
                    continue
                source_class = self._cls_of(i)
                source_attributes = class_attributes(source_class) if source_class else {}
                shared_values = []
                for value in i.get('classValues') or []:
                    name = value.get('name') if isinstance(value, dict) else None
                    source_attribute = source_attributes.get(name)
                    target_attribute = target_attributes.get(name)
                    if (source_attribute is None or target_attribute is None
                            or source_attribute.get('type') != target_attribute.get('type')):
                        continue
                    options = target_attribute.get('options') or []
                    selected = value.get('value')
                    selected_values = selected if isinstance(selected, list) else [selected]
                    option_names = {option.get('name') for option in options}
                    if (options and selected not in (None, '', [])
                            and any(item not in option_names for item in selected_values)):
                        continue
                    shared_values.append({'name':name, 'value':selected})
                i['classId'], i['className'] = class_id, cls['name']
                i['classValues'] = self._complete(scene, cls, shared_values)
            return items
        self._commit(scene, frames, fn)
        return frames

    def set_track_values(self, scene, track_id, values, start=None, end=None, frames=None):
        if not isinstance(values, list) or any(not isinstance(v, dict) or not v.get('name') for v in values):
            raise ValueError('values phải là danh sách thuộc tính có name')
        frames = self._frames_with(scene, track_id, start, end) if frames is None else frames
        if not frames:
            return []
        names = {o['class'].casefold() for f in frames for o in scene['frames'][str(f)]['objects'] if o['id'] == track_id}
        if len(names) != 1:
            raise ValueError('Track có nhiều class khác nhau trong khoảng này; hãy đổi class cả track trước')
        cls = self.by_name.get(next(iter(names)))
        if cls is None:
            raise ValueError('Class của track không có trong ontology')
        remove = {v['name'] for v in values if v.get('value') in (None, '', [])}
        keep = self._complete(scene, cls, [v for v in values if v['name'] not in remove])  # kiểm tra trước khi ghi

        keep_names = {k['name'] for k in keep}

        def fn(items):
            for i in items:
                if self._tid(i) != track_id:
                    continue
                cur = [x for x in i.get('classValues') or [] if x.get('name') not in remove and x.get('name') not in keep_names]
                i['classValues'] = cur + copy.deepcopy(keep)
            return items
        self._commit(scene, frames, fn)
        return frames

    def _commit_track_geometry(self, scene, track_id, frame, center, size, parse_annotation,
                               fixed_state=None, target_frames=None, resize_anchor=None):
        if isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order']:
            raise ValueError('Frame không thuộc cảnh')
        center = _vec3(center, 'center')
        size = _vec3(size, 'size', positive=True)
        track_frames = self._frames_with(scene, track_id)
        frames = track_frames if target_frames is None else [
            target_frame for target_frame in scene['frame_order']
            if target_frame in set(target_frames) and target_frame in track_frames
        ]
        if frame not in track_frames:
            raise ValueError('Track không có annotation ở frame đang chọn')
        if not frames:
            raise ValueError('Track không có annotation trong phạm vi đã chọn')
        file_snapshots = self._snapshot_files(self._snapshot_paths_for_frames(scene, frames))
        plans = []
        for target_frame in frames:
            docs = self._docs(scene, target_frame, file_snapshots)
            original = next(
                obj for obj in scene['frames'][str(target_frame)]['objects']
                if obj['id'] == track_id
            )
            target_center = center if target_frame == frame else original['center']
            if resize_anchor is not None and target_frame != frame:
                # [PHASE:P6] Preserve the opposite local face when syncing a dragged edge.
                axis, sign = resize_anchor
                delta = size[axis] - original['size'][axis]
                local_axis = box_axes(original.get('rotation', [0, 0, 0]))[axis]
                target_center = [
                    original['center'][index] + local_axis[index] * sign * delta / 2
                    for index in range(3)
                ]
            found = False
            for item in docs[0].get('instances', []):
                if self._tid(item) != track_id:
                    continue
                found = True
                contour = item.setdefault('contour', {})
                contour['center3D'] = {axis: round(value, 4) for axis, value in zip('xyz', target_center)}
                contour['size3D'] = {axis: round(value, 4) for axis, value in zip('xyz', size)}
                contour['sensorDistance'] = round(math.sqrt(sum(value * value for value in target_center)), 2)
            if not found:
                raise ValueError(f'Không tìm thấy dữ liệu annotation ID {track_id} ở frame {target_frame}')
            plans.append((target_frame, self.edit_path(scene, target_frame), docs))

        snapshots = []
        fixed_path = self.fixed_path(scene)
        if fixed_state is not None:
            snapshots.append((fixed_path, fixed_path.is_file(), fixed_path.read_bytes() if fixed_path.is_file() else None))
        for _, path, _ in plans:
            data = file_snapshots[path]
            snapshots.append((path, data is not None, data))
        plan_frames = [target_frame for target_frame, _, _ in plans]
        previous_objects = {
            target_frame: scene['frames'][str(target_frame)]['objects']
            for target_frame in plan_frames
        }
        state_snapshots = self._source_state_snapshots(scene, plan_frames, file_snapshots)
        source_file_snapshots = self._source_file_snapshots(scene, plan_frames, file_snapshots)
        try:
            for target_frame, path, docs in plans:
                self._write_docs(scene, target_frame, path, docs, file_snapshots)
            if fixed_state is not None:
                self._write_fixed_state(scene, fixed_state['tracks'], fixed_state['ranges'])
            for target_frame, path, _ in plans:
                scene['frames'][str(target_frame)]['objects'] = parse_annotation(path, target_frame, self.ontology)
            self.update_tracks_for_frames(scene, plan_frames, previous_objects)
        except Exception as operation_error:
            rollback_errors = []
            for path, existed, data in reversed(snapshots):
                try:
                    if existed:
                        self._atomic_bytes(path, data)
                    elif path.exists():
                        path.unlink()
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
            if not rollback_errors:
                try:
                    for target_frame, _, _ in plans:
                        path = self.edit_path(scene, target_frame)
                        if not path.is_file():
                            source_path = scene['frames'][str(target_frame)].get('result')
                            if not source_path:
                                raise ValueError(f'Không tìm thấy dữ liệu frame {target_frame} khi khôi phục')
                            path = Path(source_path)
                        scene['frames'][str(target_frame)]['objects'] = parse_annotation(path, target_frame, self.ontology)
                    self.rebuild_tracks(scene)
                except Exception as rollback_error:
                    rollback_errors.append(str(rollback_error))
            try:
                self._restore_state_snapshots(state_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            try:
                self._restore_source_file_snapshots(scene, source_file_snapshots)
            except OSError as rollback_error:
                rollback_errors.append(str(rollback_error))
            if rollback_errors:
                raise RuntimeError('Cập nhật geometry thất bại và khôi phục không hoàn chỉnh: ' + '; '.join(rollback_errors)) from operation_error
            raise
        self._clear_legacy_edits(scene, frames)
        track = next((item for item in scene['tracks'] if item['id'] == track_id), None)
        return {'frames': frames, 'track': track, 'objects': scene['frames'][str(frame)]['objects']}

    def set_track_fixed(self, scene, track_id, frame, enabled, parse_annotation):
        if not isinstance(track_id, str) or not track_id:
            raise ValueError('Thiếu track_id')
        if not isinstance(enabled, bool):
            raise ValueError('Fixed phải là true hoặc false')
        if isinstance(frame, bool) or not isinstance(frame, int) or frame not in scene['frame_order']:
            raise ValueError('Frame không thuộc cảnh')
        with self.lock:
            state = self.annotation_fixed_tracks(scene)
            before_fixed_tracks = list(state['tracks'])
            before_fixed_ranges = copy.deepcopy(state['ranges'])
            fixed_tracks = list(state['tracks'])
            fixed_ranges = copy.deepcopy(state['ranges'])
            if enabled:
                current = next((obj for obj in scene['frames'][str(frame)].get('objects', []) if obj['id'] == track_id), None)
                if current is None:
                    raise ValueError('Track không có annotation ở frame đang chọn')
                track_frames = self._frames_with(scene, track_id)
                before_objects = {
                    target: copy.deepcopy(scene['frames'][str(target)].get('objects', []))
                    for target in track_frames
                }
                if track_id not in fixed_tracks:
                    fixed_tracks.append(track_id)
                fixed_ranges.pop(track_id, None)
                next_state = {'tracks': fixed_tracks, 'ranges': fixed_ranges}
                result = self._commit_track_geometry(
                    scene, track_id, frame, current['center'], current['size'],
                    parse_annotation, next_state,
                )
                after_objects = {
                    target: copy.deepcopy(scene['frames'][str(target)].get('objects', []))
                    for target in track_frames
                }
                return {
                    'ok': True, 'fixed': True, **result,
                    'fixed_tracks': fixed_tracks, 'fixed_ranges': fixed_ranges,
                    'before_fixed_tracks': before_fixed_tracks,
                    'before_fixed_ranges': before_fixed_ranges,
                    'history': {
                        'before': [
                            {'frame': target, 'objects': before_objects[target]}
                            for target in track_frames
                        ],
                        'after': [
                            {'frame': target, 'objects': after_objects[target]}
                            for target in track_frames
                        ],
                    },
                }
            fixed_tracks = [item for item in fixed_tracks if item != track_id]
            self._write_fixed_state(scene, fixed_tracks, fixed_ranges)
            return {
                'ok': True, 'fixed': False, 'frames': [],
                'track': next((item for item in scene.get('tracks', []) if item['id'] == track_id), None),
                'fixed_tracks': fixed_tracks, 'fixed_ranges': fixed_ranges,
            }

    def set_track_fixed_range(self, scene, track_id, frame, start, end, enabled, parse_annotation):
        if not isinstance(track_id, str) or not track_id:
            raise ValueError('Thiếu track_id')
        if not isinstance(enabled, bool):
            raise ValueError('Fixed phải là true hoặc false')
        frame = self._bound(frame, 'frame')
        start, end = self._bound(start, 'start'), self._bound(end, 'end')
        order = {value: index for index, value in enumerate(scene['frame_order'])}
        if frame not in order or start not in order or end not in order or order[start] > order[end]:
            raise ValueError('Khoảng frame Fixed không hợp lệ')
        with self.lock:
            track_frames = self._frames_with(scene, track_id)
            source = next(
                (obj for obj in scene['frames'][str(frame)].get('objects', []) if obj['id'] == track_id),
                None,
            )
            target_frames = [
                target for target in track_frames
                if order[start] <= order[target] <= order[end]
            ]
            if source is None:
                raise ValueError('Track không có annotation ở frame đang chọn')
            if not target_frames:
                raise ValueError('ID này không có annotation trong phạm vi đã chọn')
            state = self.annotation_fixed_tracks(scene)
            before_fixed_tracks = state['tracks']
            before_fixed_ranges = state['ranges']
            before_objects = {
                target: copy.deepcopy(scene['frames'][str(target)].get('objects', []))
                for target in target_frames
            }
            fixed_tracks = [item for item in state['tracks'] if item != track_id]
            intervals = state['ranges'].get(track_id, [])
            if track_id in state['tracks']:
                intervals = [{'start':scene['frame_order'][0], 'end':scene['frame_order'][-1]}]
            selected = {'start':start, 'end':end}
            if enabled:
                intervals = self._normalize_fixed_ranges(
                    scene, {track_id: [*intervals, selected]},
                ).get(track_id, [])
            else:
                remaining = []
                selected_start, selected_end = order[start], order[end]
                for interval in intervals:
                    old_start, old_end = order[interval['start']], order[interval['end']]
                    if old_end < selected_start or old_start > selected_end:
                        remaining.append(interval)
                        continue
                    if old_start < selected_start:
                        remaining.append({
                            'start':scene['frame_order'][old_start],
                            'end':scene['frame_order'][selected_start - 1],
                        })
                    if old_end > selected_end:
                        remaining.append({
                            'start':scene['frame_order'][selected_end + 1],
                            'end':scene['frame_order'][old_end],
                        })
                intervals = self._normalize_fixed_ranges(
                    scene, {track_id: remaining},
                ).get(track_id, [])
            fixed_ranges = dict(state['ranges'])
            if intervals:
                fixed_ranges[track_id] = intervals
            else:
                fixed_ranges.pop(track_id, None)
            next_state = {'tracks': fixed_tracks, 'ranges': fixed_ranges}
            if enabled:
                result = self._commit_track_geometry(
                    scene, track_id, frame, source['center'], source['size'],
                    parse_annotation, next_state, target_frames,
                )
                result_frames = result['frames']
                after_objects = {
                    target: copy.deepcopy(scene['frames'][str(target)].get('objects', []))
                    for target in target_frames
                }
            else:
                self._write_fixed_state(scene, fixed_tracks, fixed_ranges)
                result_frames = []
                after_objects = before_objects
                result = {
                    'track': next((item for item in scene.get('tracks', []) if item['id'] == track_id), None),
                    'objects': scene['frames'][str(frame)]['objects'],
                }
            return {
                'ok': True, 'fixed': enabled, **result,
                'frames': result_frames,
                'fixed_tracks': fixed_tracks, 'fixed_ranges': fixed_ranges,
                'before_fixed_tracks': before_fixed_tracks,
                'before_fixed_ranges': before_fixed_ranges,
                'history': {
                    'before': [
                        {'frame': target, 'objects': before_objects[target]}
                        for target in target_frames
                    ],
                    'after': [
                        {'frame': target, 'objects': after_objects[target]}
                        for target in target_frames
                    ],
                },
            }

    def transform_fixed_track(self, scene, track_id, frame, center, size, parse_annotation,
                              force=False, frames=None, resize_anchor=None):
        with self.lock:
            if not isinstance(force, bool):
                raise ValueError('force phải là true hoặc false')
            if resize_anchor is not None:
                if (not isinstance(resize_anchor, dict)
                        or isinstance(resize_anchor.get('axis'), bool)
                        or not isinstance(resize_anchor.get('axis'), int)
                        or resize_anchor['axis'] not in (0, 1, 2)
                        or isinstance(resize_anchor.get('sign'), bool)
                        or not isinstance(resize_anchor.get('sign'), int)
                        or resize_anchor.get('sign') not in (-1, 1)):
                    raise ValueError('Điểm neo kéo Fixed không hợp lệ')
                resize_anchor = (resize_anchor['axis'], resize_anchor['sign'])
            if frames is not None:
                if (not force or not isinstance(frames, list)
                        or any(isinstance(item, bool) or not isinstance(item, int) or item not in scene['frame_order']
                               for item in frames)
                        or len(set(frames)) != len(frames)):
                    raise ValueError('Danh sách frame khôi phục Fixed không hợp lệ')
                target_frames = [item for item in scene['frame_order'] if item in set(frames)]
            elif force:
                target_frames = self._frames_with(scene, track_id)
            else:
                target_frames = self._fixed_frames_for_track(scene, track_id, frame)
            if not target_frames:
                raise ValueError('Track chưa bật Fixed')
            result = self._commit_track_geometry(
                scene, track_id, frame, center, size, parse_annotation,
                target_frames=target_frames, resize_anchor=resize_anchor,
            )
            state = self.annotation_fixed_tracks(scene)
            return {
                'ok': True, 'fixed': True, **result,
                'fixed_tracks': state['tracks'], 'fixed_ranges': state['ranges'],
            }

    def rebuild_tracks(self, scene):
        """Dựng lại scene['tracks'] từ objects trong bộ nhớ (sau khi sửa)."""
        old = {t['id']: t for t in scene.get('tracks', [])}
        rebuilt = {}
        for f in scene['frame_order']:
            for o in scene['frames'][str(f)].get('objects', []):
                t = rebuilt.get(o['id'])
                if t is None:
                    t = dict(old.get(o['id'], {'attribute_changes': [], 'fingerprint': ''}))
                    t.update(id=o['id'], label=o['label'], color=o['color'], frames=[], centers=[], samples=[])
                    t['class'] = o['class']
                    rebuilt[o['id']] = t
                t['frames'].append(f)
                t['centers'].append({'frame': f, 'center': o['center']})
                t['samples'].append({'frame': f, 'center': o['center'], 'size': o['size'], 'rotation': o['rotation']})
        order = [i for i in old if i in rebuilt] + [i for i in rebuilt if i not in old]
        scene['tracks'] = [rebuilt[i] for i in order]
        scene_module.update_track_attributes(scene['frames'], scene['tracks'])

    def update_tracks_for_frames(self, scene, changed_frames, previous_objects):
        changed_frames = set(changed_frames)
        frame_order = {frame: index for index, frame in enumerate(scene['frame_order'])}
        tracks_by_id = {track['id']: track for track in scene.get('tracks', [])}
        affected_ids = set()
        compared_fields = ('label', 'class', 'color', 'center', 'size', 'rotation', 'attributes')

        for frame in changed_frames:
            old_objects = {obj['id']: obj for obj in previous_objects[frame]}
            new_objects = scene['frames'][str(frame)].get('objects', [])
            new_by_id = {obj['id']: obj for obj in new_objects}
            for track_id in old_objects.keys() | new_by_id.keys():
                old_obj = old_objects.get(track_id)
                new_obj = new_by_id.get(track_id)
                if old_obj is None or new_obj is None:
                    affected_ids.add(track_id)
                    continue
                if any(old_obj.get(field) != new_obj.get(field) for field in compared_fields):
                    affected_ids.add(track_id)
                if old_obj.get('attributes') == new_obj.get('attributes'):
                    for field in ('changed_attributes', 'removed_attributes'):
                        if field in old_obj:
                            new_obj[field] = copy.deepcopy(old_obj[field])
                        else:
                            new_obj.pop(field, None)

        for track_id in affected_ids:
            track = tracks_by_id.get(track_id)
            if track is not None:
                track = copy.deepcopy(track)
                tracks_by_id[track_id] = track
            samples = {
                sample['frame']: sample
                for sample in (track or {}).get('samples', [])
            }
            centers = {
                center['frame']: center
                for center in (track or {}).get('centers', [])
            }
            for frame in changed_frames:
                samples.pop(frame, None)
                centers.pop(frame, None)
                for obj in scene['frames'][str(frame)].get('objects', []):
                    if obj['id'] != track_id:
                        continue
                    samples[frame] = {
                        'frame': frame, 'center': obj['center'],
                        'size': obj['size'], 'rotation': obj['rotation'],
                    }
                    centers[frame] = {'frame': frame, 'center': obj['center']}

            ordered_frames = sorted(samples, key=lambda frame: frame_order[frame])
            if not ordered_frames:
                tracks_by_id.pop(track_id, None)
                continue
            latest_frame = ordered_frames[-1]
            latest_object = next(
                obj for obj in scene['frames'][str(latest_frame)]['objects']
                if obj['id'] == track_id
            )
            if track is None:
                track = {'attribute_changes': [], 'fingerprint': ''}
                tracks_by_id[track_id] = track
            track.update(
                id=track_id,
                label=latest_object['label'],
                color=latest_object['color'],
                **{'class': latest_object['class']},
                frames=ordered_frames,
                centers=[centers[frame] for frame in ordered_frames],
                samples=[samples[frame] for frame in ordered_frames],
            )

        original_order = [
            track['id'] for track in scene.get('tracks', [])
            if track['id'] in tracks_by_id
        ]
        new_order = []
        for frame in scene['frame_order']:
            if frame not in changed_frames:
                continue
            for obj in scene['frames'][str(frame)].get('objects', []):
                track_id = obj['id']
                if (track_id in tracks_by_id and track_id not in original_order
                        and track_id not in new_order):
                    new_order.append(track_id)
        scene['tracks'] = [
            tracks_by_id[track_id] for track_id in original_order + new_order
        ]
        scene_module.update_track_attributes(scene['frames'], scene['tracks'], affected_ids)
        return affected_ids

    @staticmethod
    def _track_history_objects(objects):
        snapshots = []
        for obj in objects:
            raw = obj.get('raw') or {}
            contour = raw.get('contour') or {}
            snapshots.append({
                'id': obj['id'],
                'label': obj['label'],
                'class': obj['class'],
                'color': obj.get('color'),
                'frame': obj.get('frame'),
                'center': copy.deepcopy(obj['center']),
                'size': copy.deepcopy(obj['size']),
                'rotation': copy.deepcopy(obj['rotation']),
                'classValues': copy.deepcopy(obj.get('classValues', raw.get('classValues', []))),
                'attributes': copy.deepcopy(obj.get('attributes', {})),
                'raw': {
                    'id': raw.get('id'),
                    'trackId': raw.get('trackId'),
                    'contour': {'pointN': contour.get('pointN', 0)},
                },
            })
            for field in ('changed_attributes', 'removed_attributes'):
                if field in obj:
                    snapshots[-1][field] = copy.deepcopy(obj[field])
        return snapshots

    def interpolated_track_attributes(self, scene, track_id, frames):
        if not isinstance(frames, list) or not frames:
            raise ValueError('Cần ít nhất một frame đích')
        track_id = str(track_id or '')
        track = next((item for item in scene.get('tracks', []) if item['id'] == track_id), None)
        if track is None:
            raise ValueError('Không tìm thấy track để kế thừa thuộc tính')

        result = {}
        for frame in frames:
            source_frame = nearest_track_frame(scene['frame_order'], track.get('frames', []), frame)
            if source_frame is None:
                raise ValueError(f'Không tìm thấy frame nguồn để kế thừa thuộc tính ID {track["label"]}')
            source = next((
                item for item in scene['frames'][str(source_frame)].get('objects', [])
                if item.get('id') == track_id
            ), None)
            if source is None:
                raise ValueError(f'Không tìm thấy thuộc tính ID {track["label"]} ở frame {source_frame}')
            class_values = source.get('classValues')
            if class_values is None:
                class_values = (source.get('raw') or {}).get('classValues', [])
            result[str(frame)] = {
                'source_frame': source_frame,
                'class_values': copy.deepcopy(class_values),
            }
        return {'frames': result}

    def apply_track_op(self, scene, body, parse_annotation):
        """Apply one scene-level Annotation track operation."""
        action, track_id = body.get('action'), str(body.get('track_id', ''))
        start, end = self._bound(body.get('start'), 'start'), self._bound(body.get('end'), 'end')
        if not track_id and action != 'merge':
            raise ValueError('Thiếu track_id')
        if start is not None and end is not None and start > end:
            raise ValueError('start phải <= end')
        with self.lock:
            history_frames = []
            history_before = []
            if body.get('include_history') is True and action in {'delete', 'class', 'values'}:
                history_start = start if action in {'delete', 'values'} else None
                history_end = end if action in {'delete', 'values'} else None
                history_frames = self._frames_with(scene, track_id, history_start, history_end)
                history_before = [
                    {
                        'frame': frame,
                        'objects': (
                            self._track_history_objects([
                                obj for obj in scene['frames'][str(frame)].get('objects', [])
                                if obj['id'] == track_id
                            ])
                            if action == 'values'
                            else copy.deepcopy(scene['frames'][str(frame)].get('objects', []))
                        ),
                    }
                    for frame in history_frames
                ]
            incremental_frames = history_frames or (
                self._frames_with(
                    scene, track_id,
                    start if action in {'delete', 'values'} else None,
                    end if action in {'delete', 'values'} else None,
                )
                if action in {'delete', 'class', 'values'} else []
            )
            previous_objects = {
                frame: scene['frames'][str(frame)]['objects']
                for frame in incremental_frames
            }
            if action == 'delete':
                frames = self.delete_track(scene, track_id, start, end, incremental_frames)
            elif action == 'class':
                frames = self.set_track_class(scene, track_id, body.get('class_name'), incremental_frames)
            elif action == 'values':
                frames = self.set_track_values(
                    scene, track_id, body.get('values'), start, end, incremental_frames,
                )
            elif action == 'transform_fields':
                return self.transform_track_fields(
                    scene, track_id, body.get('source_frame'), start, end, body.get('fields'), parse_annotation,
                    body.get('source_before_center'), body.get('range_scoped', False),
                )
            elif action == 'align_track':
                return self.align_track(
                    scene, body.get('reference_track_id'), track_id, start, end,
                    body.get('alignments'), parse_annotation,
                )
            elif action == 'restore_geometries':
                return self.restore_track_geometries(scene, track_id, body.get('geometries'), parse_annotation)
            elif action == 'fixed':
                return self.set_track_fixed(scene, track_id, body.get('frame'), body.get('fixed'), parse_annotation)
            elif action == 'fixed_range':
                return self.set_track_fixed_range(
                    scene, track_id, body.get('frame'), body.get('start'), body.get('end'),
                    body.get('fixed'), parse_annotation,
                )
            elif action == 'fixed_transform':
                return self.transform_fixed_track(
                    scene, track_id, body.get('frame'), body.get('center'), body.get('size'),
                    parse_annotation, body.get('force', False), body.get('frames'),
                    body.get('resize_anchor'),
                )
            elif action == 'merge':
                return self.merge_tracks(
                    scene, body.get('source_id'), body.get('target_id'),
                    body.get('survivor_id'), parse_annotation,
                )
            elif action == 'split':
                return self.split_track(
                    scene, track_id, body.get('new_track_id'), body.get('new_track_name'),
                    body.get('start_frame'), parse_annotation,
                )
            else:
                raise ValueError('action không hợp lệ')
            for f in frames:
                scene['frames'][str(f)]['objects'] = parse_annotation(self.edit_path(scene, f), f, self.ontology)
            if action in {'delete', 'class', 'values'}:
                self.update_tracks_for_frames(scene, frames, previous_objects)
            else:
                self.rebuild_tracks(scene)
            if action == 'delete' and not any(track['id'] == track_id for track in scene['tracks']):
                fixed = self.annotation_fixed_tracks(scene)
                if track_id in fixed['tracks'] or track_id in fixed['ranges']:
                    self._write_fixed_state(
                        scene,
                        [item for item in fixed['tracks'] if item != track_id],
                        {key: value for key, value in fixed['ranges'].items() if key != track_id},
                    )
            track = next((t for t in scene['tracks'] if t['id'] == track_id), None)
            fixed_state = self.annotation_fixed_tracks(scene)
            result = {
                'ok': True, 'frames': frames, 'track': track,
                'fixed_tracks': fixed_state['tracks'], 'fixed_ranges': fixed_state['ranges'],
            }
            if history_frames:
                result['history'] = {
                    'before': history_before,
                    'after': [
                        {
                            'frame': frame,
                            'objects': (
                                self._track_history_objects([
                                    obj for obj in scene['frames'][str(frame)].get('objects', [])
                                    if obj['id'] == track_id
                                ])
                                if action == 'values'
                                else copy.deepcopy(scene['frames'][str(frame)].get('objects', []))
                            ),
                        }
                        for frame in frames
                    ],
                }
            return result

    def rename_track(self, scene, body, parse_annotation):
        old_id = str(body.get('track_id', '')).strip()
        new_id = str(body.get('new_track_id', old_id)).strip()
        new_name = str(body.get('new_track_name', '')).strip()
        start = self._bound(body.get('start'), 'start')
        end = self._bound(body.get('end'), 'end')
        if not old_id or not new_id or (not new_name and new_id == old_id):
            raise ValueError('Cần ID nguồn và ít nhất một giá trị ID mới')
        if start is not None and end is not None and start > end:
            raise ValueError('start phải <= end')

        with self.lock:
            matching_frames = []
            collision_frames = []
            for frame in scene['frame_order']:
                objects = scene['frames'][str(frame)].get('objects', [])
                matches = [obj for obj in objects if str(obj.get('id', '')).strip() == old_id]
                if matches and (start is None or frame >= start) and (end is None or frame <= end):
                    matching_frames.append(frame)
                if new_id != old_id and any(str(obj.get('id', '')).strip() == new_id for obj in objects):
                    collision_frames.append(frame)
            if not matching_frames:
                raise ValueError('Track nguồn không có annotation trong phạm vi đã chọn')
            if collision_frames:
                raise ValueError(f'ID đích đã được sử dụng ở frame {collision_frames[0]}')

            key_state = self.annotation_keys(scene)
            fixed_state = self.annotation_fixed_tracks(scene)
            old_keyframes = key_state['keys'].get(old_id, {})
            target_frames = {str(frame) for frame in matching_frames}
            target_keyframes = key_state['keys'].get(new_id, {})
            if new_id != old_id and any(frame in target_keyframes for frame in target_frames):
                raise ValueError('ID đích đã có trạng thái Key trong phạm vi')

            key_path = self.key_path(scene)
            key_existed = key_path.is_file()
            key_snapshot = key_path.read_bytes() if key_existed else None
            fixed_path = self.fixed_path(scene)
            fixed_existed = fixed_path.is_file()
            fixed_snapshot = fixed_path.read_bytes() if fixed_existed else None
            file_snapshots = self._snapshot_files(
                self._snapshot_paths_for_frames(scene, matching_frames)
            )
            source_state_snapshots = self._source_state_snapshots(
                scene, matching_frames, file_snapshots,
            )
            source_file_snapshots = self._source_file_snapshots(
                scene, matching_frames, file_snapshots,
            )
            plans = []
            for frame in matching_frames:
                docs = self._docs(scene, frame, file_snapshots)
                for document in docs:
                    for item in document.get('instances', []):
                        item_id = item.get('trackId') or item.get('trackName') or item.get('id')
                        if str(item_id or '').strip() != old_id:
                            continue
                        if new_id != old_id:
                            item['trackId'] = new_id
                        if new_name:
                            item['trackName'] = new_name
                plans.append((frame, self.edit_path(scene, frame), docs))
            snapshots = [
                (path, file_snapshots[path] is not None, file_snapshots[path])
                for _, path, _ in plans
            ]
            try:
                for frame, path, docs in plans:
                    self._write_docs(scene, frame, path, docs, file_snapshots)
                if new_id != old_id:
                    moved = {frame: value for frame, value in old_keyframes.items() if frame in target_frames}
                    if moved:
                        target_keyframes.update(moved)
                        old_keyframes = {frame: value for frame, value in old_keyframes.items() if frame not in target_frames}
                        if old_keyframes:
                            key_state['keys'][old_id] = old_keyframes
                        else:
                            key_state['keys'].pop(old_id, None)
                        key_state['keys'][new_id] = target_keyframes
                        key_path.parent.mkdir(parents=True, exist_ok=True)
                        backup.atomic_json(key_path, {'schemaVersion': 1, 'keys': key_state['keys']})
                    if old_id in fixed_state['tracks'] or old_id in fixed_state['ranges']:
                        old_frames = set(self._frames_with(scene, old_id))
                        old_locked = set(self._fixed_frames_for_track(scene, old_id))
                        moved_frames = set(matching_frames)
                        next_fixed_tracks = [
                            item for item in fixed_state['tracks'] if item not in {old_id, new_id}
                        ]
                        next_fixed_ranges = {
                            key: value for key, value in fixed_state['ranges'].items()
                            if key not in {old_id, new_id}
                        }
                        for target_id, target_frames in (
                            (old_id, old_frames - moved_frames),
                            (new_id, moved_frames),
                        ):
                            locked = old_locked & target_frames
                            if locked and old_id in fixed_state['tracks'] and locked == target_frames:
                                next_fixed_tracks.append(target_id)
                            elif locked:
                                next_fixed_ranges[target_id] = self._compress_fixed_frames(scene, locked)
                        self._write_fixed_state(scene, next_fixed_tracks, next_fixed_ranges)

                for frame in matching_frames:
                    edited = self.edit_path(scene, frame)
                    scene['frames'][str(frame)]['objects'] = parse_annotation(edited, frame, self.ontology)
                self.rebuild_tracks(scene)
            except Exception as operation_error:
                rollback_errors = []
                for path, existed, data in reversed(snapshots):
                    try:
                        if existed:
                            path.write_bytes(data)
                        elif path.exists():
                            path.unlink()
                    except OSError as rollback_error:
                        rollback_errors.append(str(rollback_error))
                try:
                    if key_existed:
                        key_path.write_bytes(key_snapshot)
                    elif key_path.exists():
                        key_path.unlink()
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                try:
                    if fixed_existed:
                        fixed_path.write_bytes(fixed_snapshot)
                    elif fixed_path.exists():
                        fixed_path.unlink()
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                try:
                    self._restore_state_snapshots(source_state_snapshots)
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                try:
                    self._restore_source_file_snapshots(scene, source_file_snapshots)
                except OSError as rollback_error:
                    rollback_errors.append(str(rollback_error))
                if not rollback_errors:
                    try:
                        for frame in matching_frames:
                            edited = self.edit_path(scene, frame)
                            result_path = scene['frames'][str(frame)].get('result')
                            source = edited if edited.is_file() else Path(result_path) if result_path else None
                            if source is None:
                                raise ValueError(f'Không tìm thấy dữ liệu frame {frame} khi khôi phục')
                            scene['frames'][str(frame)]['objects'] = parse_annotation(source, frame, self.ontology)
                        self.rebuild_tracks(scene)
                    except Exception as rollback_error:
                        rollback_errors.append(str(rollback_error))
                if rollback_errors:
                    details = '; '.join(rollback_errors)
                    raise RuntimeError(f'Đổi track thất bại và khôi phục dữ liệu không hoàn chỉnh: {details}') from operation_error
                raise

            self._clear_legacy_edits(scene, matching_frames)
            affected = [track for track in scene['tracks'] if track['id'] in {old_id, new_id}]
            fixed_state = self.annotation_fixed_tracks(scene)
            return {
                'ok': True, 'frames': matching_frames, 'tracks': affected,
                'track': next((track for track in affected if track['id'] == new_id), None),
                'fixed_tracks': fixed_state['tracks'], 'fixed_ranges': fixed_state['ranges'],
            }

    # ---- export ------------------------------------------------------
    def export_zip(self, scene, dest):
        """Zip result/<file>.json for every frame (edited version if it exists)."""
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix('.tmp')
        edited = 0
        try:
            with self.lock, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
                for frame in scene['frame_order']:
                    name = self._name(scene, frame)
                    path = self._read_path(scene, frame)
                    if scene.get('_save_annotations_in_source'):
                        edited += int(self.source_write_state_path(scene, frame).is_file()
                                      or self.legacy_edit_path(scene, frame).is_file())
                    else:
                        edited += int(self.edit_path(scene, frame).is_file()
                                      or self.legacy_edit_path(scene, frame).is_file())
                    if path and path.is_file():
                        z.write(path, f'result/{name}')
            tmp.replace(dest)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        return {'path': str(dest), 'frames': len(scene['frame_order']), 'edited': edited}

    def backup_scene(self, scene, dest, created_at=None):
        """Create a recoverable ZIP snapshot of the scene's current result JSONs."""
        dest = Path(dest)
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + '.tmp')
        created_at = created_at or datetime.now().astimezone()
        entries = []
        missing = []
        try:
            with self.lock:
                with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as archive:
                    for frame in scene['frame_order']:
                        path = self._read_path(scene, frame)
                        if path is None or not path.is_file():
                            missing.append(int(frame))
                            continue
                        name = self._name(scene, frame)
                        archive.write(path, f'result/{name}')
                        entries.append({'frame': int(frame), 'file': name})
                    if not entries:
                        raise ValueError('Không tìm thấy file JSON result nào để backup')
                    metadata = {
                        'schemaVersion': 1,
                        'scene': scene.get('name', ''),
                        'reviewKey': scene.get('review_key', ''),
                        'createdAt': created_at.isoformat(),
                        'frames': entries,
                        'missingFrames': missing,
                    }
                    archive.writestr('backup.json', json.dumps(metadata, ensure_ascii=False, indent=2))
            tmp.replace(dest)
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise
        return {'path': str(dest), 'frames': len(entries), 'missing': missing}
