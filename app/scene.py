"""Exact scene/frame matching for native LiDAR Fusion exports."""
import json
import math
import hashlib
import os
import re
from collections import defaultdict
from pathlib import Path
import layout
import raw_source
from core import input_layout
from core.branding import source_marker

FRAME = re.compile(r'^(\d+)(?:_rgb)?$', re.I)
CATEGORIES = {'result', 'data', 'camera_image_0', 'camera_image_1', 'lidar_point_cloud_0'}
IMAGES = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}
# [PHASE:P6] Keep source result paths available to Annotation's edit overlay.
OVERRIDE = None


def category(path, root):
    parts = path.relative_to(root).parts
    for i, p in enumerate(parts[:-1]):
        if p.lower() in CATEGORIES:
            return p.lower(), root.joinpath(*parts[:i]), parts[i + 1:-1]
    return None, None, ()


def attributes(raw, cls):
    """Keep the full raw instance; resolve ontology UUIDs for readable overlays."""
    lookup = {}
    def walk(v):
        if isinstance(v, dict):
            if v.get('id') is not None and v.get('name') is not None:
                lookup[str(v['id'])] = v['name']
            for x in v.values(): walk(x)
        elif isinstance(v, list):
            for x in v: walk(x)
    walk(cls)
    def decode(v):
        if isinstance(v, dict): return {lookup.get(str(k), str(k)): decode(x) for k, x in v.items()}
        if isinstance(v, list): return [decode(x) for x in v]
        return lookup.get(str(v), v)
    return decode(raw)


def parse_annotation(path, frame, ontology):
    doc = json.loads(path.read_text(encoding='utf-8-sig'))
    documents = doc if isinstance(doc, list) else [doc]
    by_id = {str(c['id']): c for c in ontology['classes']}
    by_name = {c['name'].casefold(): c for c in ontology['classes']}
    objects = []
    for document in documents:
        if not isinstance(document, dict) or not isinstance(document.get('instances'), list):
            raise ValueError(f'{path.name}: thiếu instances của LiDAR Fusion')
        for item in document['instances']:
            c = item.get('contour', {})
            if not all(k in c for k in ('size3D', 'center3D')):
                raise ValueError(f'{path.name}: instance {item.get("id", "?")} thiếu hình học CUBOID 3D')
            cls = by_id.get(str(item.get('classId', item.get('modelClassId', ''))))
            cls = cls or by_name.get(str(item.get('className') or item.get('modelClass') or '').casefold())
            name = cls['name'] if cls else str(item.get('className') or item.get('modelClass') or 'Unknown')
            ident = item.get('trackId')
            if ident is None: ident = item.get('trackName')
            if ident is None: ident = item.get('id')
            if ident is None: raise ValueError(f'{path.name}: đối tượng không có trackId/trackName/id')
            label = str(item.get('trackName', ident))
            s, p, r = c['size3D'], c['center3D'], c.get('rotation3D', {})
            obj = dict(id=str(ident), label=label, frame=frame, **{'class': name},
                       color=cls.get('color', '#ffffff') if cls else '#ffffff',
                       size=[float(s[k]) for k in ('x', 'y', 'z')],
                       center=[float(p[k]) for k in ('x', 'y', 'z')],
                       rotation=[float(r.get(k, 0)) for k in ('x', 'y', 'z')],
                       attributes=({str(v['name']): v['value'] for v in item['classValues']
                                    if isinstance(v, dict) and 'name' in v and 'value' in v}
                                   if isinstance(item.get('classValues'), list)
                                   else attributes(item.get('attributes', {}), cls or {})), raw=item,
                       constraints=(cls or {}).get('toolOptions', {}))
            if not all(math.isfinite(v) for k in ('size', 'center', 'rotation') for v in obj[k]) or min(obj['size']) <= 0:
                raise ValueError(f'{path.name}: kích thước/tọa độ không hợp lệ ID {label}')
            objects.append(obj)
    return objects


def update_track_attributes(frames, tracks, track_ids=None):
    selected_ids = None if track_ids is None else set(track_ids)
    values = list(tracks.values()) if isinstance(tracks, dict) else list(tracks)
    selected_tracks = values if selected_ids is None else [
        track for track in values if track['id'] in selected_ids
    ]
    rows_by_track = defaultdict(list)
    if selected_ids is None:
        frame_data_values = frames.values()
    else:
        relevant_frames = sorted({
            frame for track in selected_tracks for frame in track.get('frames', [])
        })
        frame_data_values = (
            frames.get(str(frame), {}) for frame in relevant_frames
        )
    for frame_data in frame_data_values:
        for obj in frame_data.get('objects', []):
            if selected_ids is not None and obj['id'] not in selected_ids:
                continue
            obj.pop('changed_attributes', None)
            obj.pop('removed_attributes', None)
            rows_by_track[obj['id']].append({
                key: obj[key]
                for key in ('frame', 'class', 'center', 'size', 'rotation', 'attributes')
            })

    for track in selected_tracks:
        rows = sorted(rows_by_track.get(track['id'], []), key=lambda row: row['frame'])
        track['attribute_samples'] = [
            {'frame': row['frame'], 'attributes': row['attributes']}
            for row in rows
        ]
        track['attribute_changes'] = []
        previous_attributes = {}
        previous = None
        for row in rows:
            signature = json.dumps(row['attributes'], sort_keys=True, separators=(',', ':'), ensure_ascii=False)
            if previous is not None and signature != previous:
                track['attribute_changes'].append(row['frame'])
                names = [
                    key for key in set(previous_attributes) | set(row['attributes'])
                    if key not in previous_attributes or key not in row['attributes']
                    or json.dumps(previous_attributes[key], sort_keys=True) != json.dumps(row['attributes'][key], sort_keys=True)
                ]
                for obj in frames[str(row['frame'])]['objects']:
                    if obj['id'] == track['id']:
                        obj['changed_attributes'] = sorted(names)
                        obj['removed_attributes'] = {key: previous_attributes[key] for key in names if key not in row['attributes']}
            previous = signature
            previous_attributes = row['attributes']
        track['fingerprint'] = hashlib.sha256(
            json.dumps(rows, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()
        ).hexdigest()


# [PHASE:P6] Recompute stale class-change warnings after Annotation track edits.
def refresh_track_class_warnings(scene_data):
    first_class = {}
    for frame in scene_data['frame_order']:
        item = scene_data['frames'][str(frame)]
        errors = [error for error in item.get('errors', []) if not error.startswith('Track đổi class:')]
        for obj in item.get('objects', []):
            track_id = obj['id']
            if track_id not in first_class:
                first_class[track_id] = obj['class']
            elif first_class[track_id] != obj['class']:
                errors.append('Track đổi class: ' + obj['label'])
        item['errors'] = errors
    scene_data['warnings'] = [
        f"Frame {frame}: {error}"
        for frame in scene_data['frame_order']
        for error in scene_data['frames'][str(frame)].get('errors', [])
    ]


def refresh_result_warnings(scene_data, frames):
    for frame in {int(value) for value in frames}:
        item = scene_data['frames'].get(str(frame))
        if item is not None:
            item['errors'] = [
                error for error in item.get('errors', [])
                if error != 'result: thiếu'
            ]
    scene_data['warnings'] = [
        f"Frame {frame_number}: {error}"
        for frame_number in scene_data['frame_order']
        for error in scene_data['frames'][str(frame_number)].get('errors', [])
    ]


def refresh_result_warning(scene_data, frame):
    refresh_result_warnings(scene_data, (frame,))


def scan(root, ontology, raw_roots=(), external_indexes=None, infer_input_layout=False):
    root = Path(root).expanduser().resolve()
    if not root.is_dir(): raise ValueError('Thư mục nguồn không tồn tại')
    managed=layout.data_root(root)
    if managed and root.name=='PCD_Image':root=managed
    elif managed and (root/'Data_Result').is_dir():root=root/'Data_Result'
    elif managed and root!=managed and managed not in root.parents:root=managed
    groups = {};shared_raw = {}
    configured = input_layout.find_configs(root, infer_missing=infer_input_layout)
    configured_bases = {os.path.normcase(os.path.abspath(str(base))) for base, _ in configured}
    for directory, names, files in os.walk(root, followlinks=False):
        names.sort()
        current_directory = Path(directory)
        if os.path.normcase(os.path.abspath(directory)) in configured_bases:
            names[:] = [name for name in names if name.lower() == 'result']
        for filename in sorted(files):
            path = current_directory / filename
            if path.suffix.lower() not in (IMAGES | {'.pcd', '.bin', '.json'}): continue
            cat, base, nested = category(path, root)
            if cat not in CATEGORIES: continue
            if base not in shared_raw:shared_raw[base]=layout.is_shared_raw(base)
            if shared_raw[base]:continue
            m = FRAME.fullmatch(path.stem)
            if not m: continue
            # Preserve a subscene beneath category folders as a separate scene.
            key = (str(base), tuple(nested))
            group = groups.setdefault(key, {'base': base, 'nested': nested, 'assets': defaultdict(lambda: defaultdict(list))})
            if cat == 'lidar_point_cloud_0' and path.suffix.lower() not in ('.pcd', '.bin'): continue
            if cat.startswith('camera_') and path.suffix.lower() not in IMAGES: continue
            if cat == 'result' and path.suffix.lower() != '.json': continue
            if cat == 'data':
                if managed:group['assets'][int(m[1])]
                continue
            group['assets'][int(m[1])][cat].append(path)
    for base, config in configured:
        key = (str(base), ())
        group = groups.setdefault(key, {
            'base': base, 'nested': (),
            'assets': defaultdict(lambda: defaultdict(list)),
        })
        group['config_name'] = config.get('name')
        group['input_configured'] = True
        for frame, categories in input_layout.discover_assets(base, config).items():
            for name, paths in categories.items():
                group['assets'][frame][name].extend(paths)
    result = []
    external_indexes={} if external_indexes is None else external_indexes
    for group in groups.values():
        if not group['assets']: continue
        base, nested = group['base'], group['nested']
        info=layout.context(base)
        external=None
        if not info:
            since=layout.local_since(base)
            if since:info={'since':since}
        if info.get('metadata_root'):
            external=raw_source.configured_root(base,info['since'])
            if external:
                if external not in external_indexes:external_indexes[external]=raw_source.RawIndex(external)
                candidates=[external_indexes[external].match(info['since'])]
            else:candidates=layout.raw_candidates(base,raw_roots)
            if len(candidates)==1:
                raw=candidates[0]
                raw_meta=raw.parent/'.raw_manifest.json';source_file=source_marker(Path(info['metadata_root'])/info['date']/info['task'])
                if not external and raw_meta.is_file() and source_file.is_file():
                    if json.loads(raw_meta.read_text('utf8')).get('base','').rstrip('/')!=json.loads(source_file.read_text('utf8')).get('base','').rstrip('/'):
                        raise ValueError('Nguồn server của PCD_Image không khớp Data_Result')
                for sensor in layout.RAW:
                    folder=raw/sensor
                    if nested:folder=folder.joinpath(*nested)
                    try:
                        with os.scandir(folder) as entries:files=sorted(entries,key=lambda entry:entry.name)
                    except FileNotFoundError:continue
                    for entry in files:
                        path=folder/entry.name;match=FRAME.fullmatch(path.stem)
                        if not match:continue
                        if sensor=='lidar_point_cloud_0' and path.suffix.lower() not in ('.pcd','.bin'):continue
                        if sensor!='lidar_point_cloud_0' and path.suffix.lower() not in IMAGES:continue
                        number=int(match[1])
                        if external and number not in group['assets']:continue
                        if not entry.is_file():continue
                        group['assets'][number][sensor].append(path)
            elif len(candidates)>1:raise ValueError('Có nhiều bộ PCD_Image khớp Task ID/since; chưa tự chọn để tránh trộn dữ liệu')
        rel = base.relative_to(root).as_posix()
        default_label = layout.local_since(base) or base.name if group.get('input_configured') else '/'.join([rel if rel != '.' else root.name, *nested])
        label = group.get('config_name') or default_label
        if info.get('since') and not info.get('metadata_root') and not group.get('input_configured'):
            label='/'.join([info['since'],*nested])
        review_key=hashlib.sha256((os.path.normcase(str(base.resolve()))+'|'+json.dumps(list(nested))).encode()).hexdigest()
        frames, tracks, warnings = {}, {}, []
        for frame, cats in sorted(group['assets'].items()):
            item = {'frame': frame, 'objects': [], 'cameras': {}, 'errors': []}
            for name in ('result', 'lidar_point_cloud_0', 'camera_image_0', 'camera_image_1'):
                candidates = cats.get(name, [])
                if len(candidates) != 1:
                    item['errors'].append(f'{name}: {"thiếu" if not candidates else "trùng " + str(len(candidates)) + " file"}')
                    continue
                p = candidates[0]
                if name == 'result':
                    item['result'] = str(p)
                    source = OVERRIDE(review_key, p.name) if OVERRIDE else None
                    try: item['objects'] = parse_annotation(source or p, frame, ontology)
                    except Exception as e: item['annotation_error']=str(e);item['errors'].append(str(e))
                elif name == 'lidar_point_cloud_0':
                    item['pcd'] = str(p)
                    item['point_format'] = 'bin' if p.suffix.lower() == '.bin' else 'pcd'
                else: item['cameras'][name[-1]] = str(p)
            seen = set()
            for obj in item['objects']:
                if obj['id'] in seen: item['errors'].append('ID lặp trong frame: ' + obj['id'])
                seen.add(obj['id'])
                track = tracks.setdefault(obj['id'], dict(id=obj['id'], label=obj['label'], **{'class': obj['class']}, color=obj['color'], frames=[], centers=[], samples=[]))
                if track['class'] != obj['class']: item['errors'].append('Track đổi class: ' + obj['label'])
                if frame not in track['frames']:
                    track['frames'].append(frame)
                    track['centers'].append(dict(frame=frame, center=obj['center']))
                    track['samples'].append({k:obj[k] for k in ('frame','center','size','rotation')})
            frames[str(frame)] = item
            warnings.extend(f'Frame {frame}: {e}' for e in item['errors'])
        update_track_attributes(frames, tracks)
        result.append(dict(**info,raw_external=bool(external),name=label, review_key=review_key, root=str(base), frames=frames, frame_order=sorted(map(int, frames)), tracks=list(tracks.values()), warnings=warnings))
    if not result: raise ValueError('Không tìm thấy dữ liệu theo frame trong result/camera_image_0/camera_image_1/lidar_point_cloud_0. Chọn thư mục chứa các thư mục này, Task hoặc ngày tải.')
    return result
