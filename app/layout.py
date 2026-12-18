"""Separated permanent raw storage and dated annotation snapshots."""
import datetime
import hashlib
import json
import os
import re
import uuid
from pathlib import Path
from core import input_layout

RAW={'camera_image_0','camera_image_1','lidar_point_cloud_0'}
CATEGORIES=RAW|{'data','result'}
SINCE=re.compile(r'\d{8}_\d{6}_\d{6}_\d{10}')
FRAME=re.compile(r'^(\d+)(?:_rgb)?$',re.I)
IMAGES={'.jpg','.jpeg','.png','.bmp','.webp'}

def canonical_relative(name):
    p=Path(name);parts=p.parts
    sensor=next((i for i,x in enumerate(parts[:-1]) if x in CATEGORIES),None)
    if sensor is None:return p
    match=SINCE.search('/'.join(parts))
    before=list(parts[:sensor]);after=list(parts[sensor+1:])
    if match:
        since=match[0]
        while len(after)>1 and SINCE.search(after[0]) and SINCE.search(after[0])[0]==since:after.pop(0)
    else:
        since=(before[-1] if before else 'Scene').removeprefix('Scene_')
    return Path(since,parts[sensor],*after)

def scene_key(base,nested=()):
    return hashlib.sha256((os.path.normcase(str(Path(base).resolve()))+'|'+json.dumps(list(nested))).encode()).hexdigest()

def data_root(path):
    p=Path(path).expanduser().resolve()
    for q in (p,*p.parents):
        if q.name=='Data_Result':return q
        if q.name=='PCD_Image' and (q.parent/'Data_Result').is_dir():return q.parent/'Data_Result'
    if (p/'Data_Result').is_dir():return p/'Data_Result'
    return None

def context(path):
    p=Path(path).resolve();root=data_root(p)
    if not root:return {}
    try:parts=p.relative_to(root).parts
    except ValueError:return {}
    if len(parts)<3:return {}
    return {'date':parts[0],'task':parts[1],'since':SINCE.search(parts[2])[0] if SINCE.search(parts[2]) else parts[2], 'dataset_root':str(root.parent),'metadata_root':str(root)}

def valid_date(name):
    try:datetime.datetime.strptime(name,'%Y%m%d' if len(name)==8 else '%y%m%d');return len(name) in (6,8)
    except ValueError:return False

def discover(path):
    root=data_root(path)
    if not root:return None
    if not root.is_dir():return []
    found=[]
    for day in sorted(root.iterdir(),reverse=True):
        if not day.is_dir() or not valid_date(day.name):continue
        for task in sorted(day.iterdir()):
            if not task.is_dir() or not task.name.isdigit():continue
            for since in sorted(task.iterdir()):
                if not since.is_dir() or not any((since/x).is_dir() for x in ('result','data')):continue
                key=scene_key(since);info=context(since)
                found.append(dict(id=uuid.uuid5(uuid.NAMESPACE_URL,key).hex,review_key=key,root=str(since),name=info['since'],frame_order=[],tracks=[],warnings=[],**info))
    return found

def raw_candidates(base,extras=()):
    info=context(base)
    if not info:return []
    roots=[Path(info['dataset_root'])/'PCD_Image']
    for value in extras:
        q=Path(value).expanduser().resolve()
        roots.append(q if q.name=='PCD_Image' else q/'PCD_Image')
    paths=list(dict.fromkeys(r/info['task']/info['since'] for r in roots))
    primary=paths[0]
    if primary.is_dir():return [primary]
    return [p for p in paths if p.is_dir()]


def local_since(path):
    """Resolve a scene name from its data folder or nearest since ancestor."""
    path = Path(path)
    for candidate in (path, *path.parents):
        match = SINCE.search(candidate.name)
        if match:
            return match[0]
    return None


def is_shared_raw(path):
    """Raw branch of a split dataset, not a separate review scene."""
    return any(p.name=='PCD_Image' and (p.parent/'Data_Result').is_dir()
               for p in (Path(path),*Path(path).parents))


def has_input_config(path):
    if not Path(path).expanduser().is_dir():
        return False
    try:
        return bool(input_layout.find_configs(path))
    except OSError:
        return False


def discover_local(path):
    """Index sensor-folder parents at any wrapper depth without reading frame contents.

    Folder names such as Scene_, _GH, or repeated since wrappers are optional.
    Each physical folder containing a sensor/result set is a separate scene.
    """
    root = Path(path).expanduser().resolve()
    if not root.is_dir():
        raise ValueError('Thư mục nguồn không tồn tại: ' + str(root))
    found = []

    def failed(error):
        raise ValueError('Không đọc được thư mục: ' + str(error.filename)) from error

    for directory, names, _ in os.walk(root, onerror=failed, followlinks=False):
        base = Path(directory)
        config_path = base / input_layout.CONFIG_NAME
        configured = config_path.is_file()
        if configured:
            config = input_layout.load_config(config_path)
            key = scene_key(base)
            found.append(dict(
                id=uuid.uuid5(uuid.NAMESPACE_URL, key).hex,
                review_key=key, root=str(base),
                name=str(config.get('name') or local_since(base) or base.name),
                frame_order=[], tracks=[], warnings=[],
            ))
        # A selected outer folder can contain Download and native scene sets.
        # Index split metadata once and leave raw assets to Task/since matching.
        if base.name=='PCD_Image' and (base.parent/'Data_Result').is_dir():
            names[:]=[]
            continue
        if 'Data_Result' in names:
            found.extend(discover(base) or [])
            names[:]=[name for name in names if name not in ('Data_Result','PCD_Image')]
        sensors = {name.lower() for name in names}
        if not configured and sensors & (CATEGORIES - {'data'}):
            groups = set()
            for sensor in sorted(names):
                category = sensor.lower()
                if category not in CATEGORIES - {'data'}:
                    continue
                extensions = {'.json'} if category == 'result' else {'.pcd', '.bin'} if category == 'lidar_point_cloud_0' else IMAGES
                folder = base / sensor
                for inside, _, files in os.walk(folder, onerror=failed, followlinks=False):
                    if any(Path(name).suffix.lower() in extensions and FRAME.fullmatch(Path(name).stem) for name in files):
                        groups.add(Path(inside).relative_to(folder).parts)
            since = local_since(base)
            for nested in sorted(groups):
                key = scene_key(base, nested)
                name = '/'.join([since or base.name, *nested])
                found.append(dict(
                    id=uuid.uuid5(uuid.NAMESPACE_URL, key).hex,
                    review_key=key, root=str(base), name=name,
                    frame_order=[], tracks=[], warnings=[],
                    **({'since': since} if since else {}),
                ))
        if configured:
            names[:] = [name for name in names if name.lower() == 'result']
            continue
        # Do not descend into large per-frame sensor folders or tool state.
        names[:] = sorted(name for name in names
                          if name.lower() not in CATEGORIES | {'.git', 'workspace', '__pycache__'})
    return found
