"""Local-only review application. Python 3.10+, standard library."""
import copy
from core.app_lifetime import AppLifetime
from core.branding import env_value, source_marker, SOURCE_MARKER
from concurrent.futures import ThreadPoolExecutor
import getpass
import hashlib
import datetime
import http.server
import json
import mimetypes
import math
import os
import re
import shutil
import socket
import sys
import threading
import time
import urllib.parse
import uuid
import webbrowser
from pathlib import Path
from core import input_layout
import backup
import scene
import layout
import raw_source
import ontology_store
from core.range_settings import validate_radii
from core.action_history import ActionHistory
from core.activity_log import WeeklyActivityLog
from core.work_time_log import WorkTimeLog
from core.annotation_summary import annotation_summary
from core.work_info import WorkInfo
from core.work_info_admin import AdminSessions, transfer as transfer_work_credit
from core.work_info_edit import edit_table as edit_work_table
ADMIN_SESSIONS = AdminSessions()
from core.id_locks import IDLocks
from core.work_config import load_config
from review_store import ReviewStore
from asset_cache import AssetCache
from core.annotation_geometry import align_box_center
from qa_store import QAStore, identity as qa_identity
from task_scope import resolve_tasks
from annotation_store import AnnotationStore
from core.scene_lock import SceneLockError, SceneLockManager
from review_errors import SessionErrorStore, error_config

# Authentication module
from auth import (
    verify_password, create_access_token, create_refresh_token,
    decode_token, get_user_by_id, get_user_by_username, hash_token,
    log_audit, init_auth, init_default_admin, ensure_default_roles,
    authenticate_user
)

# Upload delivery access control (G0.7/S5)
from upload_access import UploadAccessError, resolve_download_request

HERE = Path(__file__).resolve().parent.parent
WORK = Path(env_value('BRYCEN_BPO3D_HOME', str(HERE / 'workspace'))).resolve()
WORK.mkdir(parents=True, exist_ok=True)
CONFIG = WORK / 'settings.json'
REVIEWS = ReviewStore(WORK / 'review_checked.json')
ONTOLOGY_FILE = WORK / 'ontology.json'
ONTOLOGY = ontology_store.validate(json.loads((ONTOLOGY_FILE if ONTOLOGY_FILE.is_file() else HERE / 'ontology.json').read_text('utf8')))
ANNOTATIONS = AnnotationStore(WORK, ONTOLOGY, user_id=int(env_value('BRYCEN_BPO3D_USER_ID', '0') or 0))
SCENE_LOCKS = SceneLockManager()
APP_LIFETIME=AppLifetime(enabled=os.environ.get('BRYCEN_BPO3D_MANAGED_LIFETIME')=='1')
OWNED_SCENE_LOCKS={}
scene.OVERRIDE = ANNOTATIONS.override
LOCK = threading.RLock()
STATE = {'running': False, 'paused': False, 'phase': 'Sẵn sàng', 'logs': [], 'tasks': [], 'errors': []}
SCENES = {}
SCENE_PATHS = {}
FILES = {}
SESSION = WORK / 'session.json'
PREFERENCES = WORK / 'preferences.json'
SESSION_LOCK = threading.RLock()
HISTORY_LOCK = threading.RLock()

def qa_store():return QAStore(WORK/'qa_review.json')
RESTORE_LOCK = threading.RLock()
RESTORED = False
SOURCE_ACCESS_ERRORS = set()
ACTION_HISTORY=ActionHistory()
ACTIVITY_LOG=WeeklyActivityLog(WORK/'activity.log')
_ACTIVITY_LOGS={ACTIVITY_LOG.path:ACTIVITY_LOG}
_ACTIVITY_LOGS_LOCK=threading.RLock()
_WORK_TIME_LOGS={}
_WORK_TIME_LOGS_LOCK=threading.RLock()
ACTIVITY_PATHS={
    '/api/annotation','/api/annotation/batch','/api/annotation-keys',
    '/api/annotation-fixed','/api/annotation-rotation-lock','/api/track',
    '/api/track/rename','/api/ontology','/api/review','/api/review/tag-percent',
    '/api/review-errors','/api/qa/scan','/api/qa/mark','/api/qa/bulk',
    '/api/qa/import','/api/preferences','/api/review-history',
}


def activity_log():
    path=(WORK/'activity.log').resolve()
    with _ACTIVITY_LOGS_LOCK:
        if path not in _ACTIVITY_LOGS:
            _ACTIVITY_LOGS[path]=WeeklyActivityLog(path)
        return _ACTIVITY_LOGS[path]


def work_time_log():
    path=(WORK/'work_time_state.json').resolve()
    with _WORK_TIME_LOGS_LOCK:
        if path not in _WORK_TIME_LOGS:
            _WORK_TIME_LOGS[path]=WorkTimeLog(WORK)
        return _WORK_TIME_LOGS[path]


def work_info(item):
    store=WorkInfo(item['root'])
    if not store.path.exists():
        legacy=work_time_log()
        with legacy.lock:store.ensure(legacy._read_state(),legacy._read_tag_counts())
    return store


def work_info_account():
    profile=operator_account()
    return f"{profile['location']} · {profile['name']}" if profile else work_time_account()


def operator_account():
    path=WORK/'operator_account.json'
    with LOCK:
        if not path.exists():return None
        try:value=json.loads(path.read_text('utf8'))
        except (OSError,UnicodeDecodeError,json.JSONDecodeError) as error:
            raise ValueError('Không đọc được cấu hình tài khoản người làm: '+str(error)) from error
    if not isinstance(value,dict):raise ValueError('Cấu hình tài khoản người làm không hợp lệ')
    location=value.get('location')
    name=value.get('name')
    if location not in ('VN_A','VN_C','VN_SC','SP','JP','PL') or not isinstance(name,str):
        raise ValueError('Cấu hình tài khoản người làm không hợp lệ')
    name=name.strip()
    if not name or len(name)>80:raise ValueError('Cấu hình tài khoản người làm không hợp lệ')
    return {'location':location,'name':name}


def saved_operator_accounts():
    with LOCK:
        path=WORK/'operator_accounts.json'
        values=json.loads(path.read_text('utf8')) if path.exists() else []
        if not isinstance(values,list):raise ValueError('Danh sách Account không hợp lệ')
        current=operator_account()
        result=[];seen=set()
        for value in ([current] if current else [])+values:
            if not isinstance(value,dict) or value.get('location') not in ('VN_A','VN_C','VN_SC','SP','JP','PL') or not isinstance(value.get('name'),str) or not 0<len(value['name'].strip())<=80:raise ValueError('Danh sách Account không hợp lệ')
            key=(value['location'],value['name'].strip())
            if key not in seen:seen.add(key);result.append({'location':key[0],'name':key[1]})
        return result


def save_operator_account(value):
    if not isinstance(value,dict):raise ValueError('Cấu hình tài khoản người làm không hợp lệ')
    location=value.get('location')
    name=value.get('name')
    if location not in ('VN_A','VN_C','VN_SC','SP','JP','PL') or not isinstance(name,str):
        raise ValueError('Vui lòng chọn vị trí và tên người làm hợp lệ')
    name=name.strip()
    if not name:raise ValueError('Tên không được để trống')
    if len(name)>80:raise ValueError('Tên tối đa 80 ký tự')
    profile={'location':location,'name':name}
    with LOCK:
        values=saved_operator_accounts()
        values=[profile]+[p for p in values if p!=profile]
        backup.atomic_json(WORK/'operator_accounts.json',values)
        backup.atomic_json(WORK/'operator_account.json',profile)
    return profile


def annotation_tag_snapshot(item, frames, track_ids=None):
    track_ids = None if track_ids is None else {str(track_id) for track_id in track_ids}
    snapshot={}
    for frame in frames:
        objects=item.get('frames',{}).get(str(frame),{}).get('objects',[])
        snapshot[frame]={
            str(obj['id']):json.dumps(
                {key:obj.get(key) for key in ('label','class','color','center','size','rotation','attributes')},
                sort_keys=True,ensure_ascii=False,separators=(',',':'),
            )
            for obj in objects
            if track_ids is None or str(obj.get('id', '')) in track_ids
        }
    return snapshot


def track_operation_tag_ids(data):
    ids = {
        str(value) for value in (
            data.get('track_id'), data.get('source_id'),
            data.get('target_id'), data.get('survivor_id'),
        ) if isinstance(value, str) and value
    }
    if data.get('action') in {'split', 'rename'}:
        new_id = data.get('new_track_id')
        if isinstance(new_id, str) and new_id:
            ids.add(new_id)
    return ids or None


def annotation_tag_changes(before, after, aliases=None):
    counts={'add':0,'edit':0,'delete':0}
    aliases=aliases or {}
    for frame in before.keys() | after.keys():
        old=dict(before.get(frame,{}))
        new=dict(after.get(frame,{}))
        for source,target in aliases.items():
            if source in old and target in new:
                counts['edit']+=1
                old.pop(source)
                new.pop(target)
        old_ids,new_ids=old.keys(),new.keys()
        counts['add']+=len(new_ids-old_ids)
        counts['delete']+=len(old_ids-new_ids)
        counts['edit']+=sum(old[ident]!=new[ident] for ident in old_ids&new_ids)
    return counts


def record_annotation_tag_changes(item, counts, account=None, before=None, after=None, aliases=None):
    if any(counts.values()):
        if before is not None:work_info(item).annotations(before,after,work_info_account(),aliases)
        work_time_log().record_tag_activity(
            item['root'],work_time_account(account),'Annotation',counts,
        )


def track_operation_frames(item, data):
    action=data.get('action')
    if action=='restore_geometries':
        return [
            geometry.get('frame') for geometry in data.get('geometries',[])
            if isinstance(geometry,dict) and isinstance(geometry.get('frame'),int)
        ]
    ids={
        str(value) for value in (
            data.get('track_id'),data.get('source_id'),data.get('target_id'),
        ) if isinstance(value,str) and value
    }
    start,end=data.get('start'),data.get('end')
    if action=='split':
        start=data.get('start_frame')
    return [
        frame for frame in item.get('frame_order',[])
        if (start is None or frame>=start)
        and (end is None or frame<=end)
        and any(str(obj.get('id')) in ids for obj in item.get('frames',{}).get(str(frame),{}).get('objects',[]))
    ]


def activity_record(path,data):
    scene_id=data.get('scene_id')
    item=SCENES.get(scene_id,{}) if isinstance(scene_id,str) else {}
    frames=data.get('frames')
    if path=='/api/annotation/batch' and isinstance(data.get('changes'),list) and data['changes']:
        frames=[change.get('frame') for change in data['changes'] if isinstance(change,dict)]
    elif path=='/api/annotation/batch' and isinstance(data.get('track_value_updates'),list):
        frames=[item.get('frame') for item in data['track_value_updates'] if isinstance(item,dict)]
    elif not isinstance(frames,list):
        frames=[data['frame']] if isinstance(data.get('frame'),int) and not isinstance(data.get('frame'),bool) else []
    frames=[frame for frame in frames if isinstance(frame,int) and not isinstance(frame,bool)]
    operation=data.get('history_action') or data.get('action') or data.get('direction') or {
        '/api/annotation':'reset' if data.get('reset') else 'save',
        '/api/annotation/batch':'batch-save',
        '/api/annotation-keys':'set-keys',
        '/api/annotation-fixed':'set-fixed',
        '/api/annotation-rotation-lock':'set-rotation-lock',
        '/api/track':'track-operation',
        '/api/track/rename':'rename-track',
        '/api/ontology':'update-ontology',
        '/api/review':'update-review',
        '/api/review/tag-percent':'update-tag-percent',
        '/api/review-errors':'update-review-errors',
        '/api/qa/scan':'save-qa-scan',
        '/api/qa/mark':'update-qa-mark',
        '/api/qa/bulk':'update-qa-bulk',
        '/api/qa/import':'import-qa',
        '/api/preferences':'update-preferences',
        '/api/review-history':'history',
    }.get(path,path.removeprefix('/api/'))
    record={
        'user_id':ANNOTATIONS.user_id,
        'operation':str(operation)[:80],
        'scene':str(item.get('name') or '')[:160],
        'path':path,
    }
    if frames:
        record['frames']=frames[:2000]
    for key in ('track_id','id','new_track_id'):
        value=data.get(key)
        if isinstance(value,str) and value:
            record[key]=value[:120]
    for key in ('start','end'):
        value=data.get(key)
        if isinstance(value,int) and not isinstance(value,bool):
            record[key]=value
    return record


def error_store(item, session):
    root=Path(item['root'])
    return SessionErrorStore(WORK,session,backup_root=root/'Backup',source_root=root)


def history_key(data):
    session=str(uuid.UUID(data['history_session']))
    ident=data.get('history_scene') or data.get('scene_id')
    if ident not in SCENES:raise ValueError('Không tìm thấy cảnh để Undo/Redo.')
    if data.get('scene_id') and data['scene_id']!=ident:raise ValueError('Cảnh Undo/Redo không khớp.')
    return session,ident


def history_context(path,data):
    key=history_key(data);item=SCENES[key[1]]
    if path=='/api/review-errors':
        item=dict(item,review_error_source=scene_source_base(item))
        store=error_store(item,data.get('session'))
        def read():return copy.deepcopy(store.get(item)['issues'])
        def restore(value):
            with store.lock(item):
                document=store.get(item);document['issues']=value;document['revision']+=1;store.save(item,document)
                return store.get(item)
        kind='error.'+str(data.get('action'))
    elif path in ('/api/review','/api/review/tag-percent'):
        store=REVIEWS;ident=item.get('logical_review_key',item['review_key'])
        def read():
            with store.lock:
                return dict(data=sorted((t['id'],t.get('fingerprint')) for t in item['tracks']),document=copy.deepcopy(store._load()['scenes'].get(ident)))
        def restore(value):
            with store.lock:
                before_status=store.scene_state(item)
                document=store._load()
                if value['document'] is None:document['scenes'].pop(ident,None)
                else:document['scenes'][ident]=value['document']
                backup.atomic_json(store.path,document)
                work_info(item).review(item,before_status,store.scene_state(item),work_info_account())
                return dict(**store.scene_state(item),status_details=store.status_details(item),tag_sampling=store.sampling_state(item))
        kind='review.sample' if path.endswith('tag-percent') else 'review.mark'
    elif path.startswith('/api/qa/'):
        store=qa_store()
        def read():
            with store.lock:return dict(data=qa_context(item)[0][1],document=copy.deepcopy(store._load()))
        def restore(value):
            with store.lock:backup.atomic_json(store.path,value['document'])
        kind='qa.'+path.rsplit('/',1)[-1]
    else:
        def read():return copy.deepcopy(preferences())
        def restore(value):
            with LOCK:backup.atomic_json(PREFERENCES,value)
            return preferences()
        kind='preferences'
    return key,kind,read(),read,restore


SERVER_IDS=('vn','mm')
STATES={'vn':STATE,'mm':copy.deepcopy(STATE)}
JOBS={}

def server_id(value='vn'):
    if value not in SERVER_IDS:raise ValueError('Server phải là VN hoặc MM')
    return value

def work_time_account(account=None):
    account=str(account or '').strip().replace('\t',' ').replace('\r',' ').replace('\n',' ')[:120]
    if account:return account
    for profile in SERVER_IDS:
        account=str(settings(profile).get('user') or '').strip()
        if account:return account
    return getpass.getuser() or 'Không xác định'

def settings(profile='vn'):
    profile=server_id(profile)
    default=dict(url='',token='',user='',password='',destination=str(WORK/('Download' if profile=='vn' else 'Download_MM')),verify_tls=True,reuse_raw=True,cache_roots='',local_raw=False,raw_directory='',tasks='')
    with LOCK:
        saved=json.loads(CONFIG.read_text('utf8')) if CONFIG.exists() else {}
    default.update(saved.get('profiles',{}).get(profile,{}) if 'profiles' in saved else saved if profile=='vn' else {})
    return default

def save_settings(profile,c):
    with LOCK:
        if STATES[profile]['running'] and c!=settings(profile):
            raise ValueError('Dừng lượt tải server này trước khi thay đổi kết nối/cài đặt')
        validate_destination(profile,c)
        profiles={key:settings(key) for key in SERVER_IDS}
        profiles[profile]=c
        backup.atomic_json(CONFIG,{'profiles':profiles})

def profile_work(profile):
    return WORK if profile=='vn' else WORK/'profiles'/profile

def validate_destination(profile,c):
    destination=Path(c['destination']).expanduser().resolve()
    for other in SERVER_IDS:
        if other==profile:continue
        other_root=Path(settings(other)['destination']).expanduser().resolve()
        if destination==other_root or destination in other_root.parents or other_root in destination.parents:
            raise ValueError('VN và MM cần thư mục tải riêng, không trùng hoặc lồng nhau để tránh ghi đè Task ID')

def notify(profile='vn',**kw):
    with LOCK:
        state=STATES[server_id(profile)]
        if any(k in kw for k in ('phase','detail','task')):
            state['logs'].append(dict(time=time.strftime('%H:%M:%S'),**{k:v for k,v in kw.items() if k in ('phase','detail','task')}))
            state['logs']=state['logs'][-350:]
        state.update(kw)


def file_url(path):
    if not path: return None
    # Paths from scene.scan already have an absolute root. Avoid resolving every
    # NAS filename twice (Windows may contact SMB for each resolution).
    path=Path(os.path.abspath(os.path.expanduser(str(path))))
    key = uuid.uuid5(uuid.NAMESPACE_URL, str(path)).hex
    FILES[key] = path
    return '/asset/' + key


def session_state():
    with SESSION_LOCK:
        return json.loads(SESSION.read_text('utf8')) if SESSION.exists() else {'roots':[]}

def save_session(data):
    with SESSION_LOCK:
        saved=session_state();saved.update(data);backup.atomic_json(SESSION,saved)
        return saved

def append_download_history(report,base,folder):
    # Append-only local run history; no remote history endpoint is involved.
    record={'time':datetime.datetime.now().astimezone().isoformat(),'server':base,'folder':str(folder),**report}
    with HISTORY_LOCK:
        with (WORK/'download_history.jsonl').open('a',encoding='utf8') as out:
            out.write(json.dumps(record,ensure_ascii=False)+'\n');out.flush()

def preferences():
    defaults={'language':'vi','qa_hide_ai':False,'qa_show_reviewed':True,'qa_compact':True,'subview_width':None,'subview_rows':[1,1,1],'show_range':False,'show_interpolation':True,'color_mode':'single','intensity_mode':False,'brightness':100,'subview_color_mode':'linked','subview_point_color':'#00ff00','height_threshold':0.0,'single_color':'#586bff','range70_groups':['occ'],'range100_groups':['lights','signs'],'warn_empty':True,'empty_groups':['cyclist','people','occ','vehicles','motorcycles','lights','signs']}
    defaults['range_radii']=[70,100]
    defaults['annotation_locked_classes']=[]
    if PREFERENCES.exists():
        saved=json.loads(PREFERENCES.read_text('utf8'))
        # Use the former transition midpoint when upgrading two-slider preferences.
        if 'height_threshold' not in saved and all(isinstance(saved.get(k),(int,float)) and not isinstance(saved[k],bool) and math.isfinite(saved[k]) for k in ('height_min','height_max')):
            saved['height_threshold']=max(-50,min(50,(saved['height_min']+saved['height_max'])/2))
        defaults.update({k:v for k,v in saved.items() if k not in ('height_min','height_max')})
    defaults['range70_groups']=[key for key in defaults['range70_groups'] if key=='occ']
    defaults['range100_groups']=[key for key in defaults['range100_groups'] if key in ('lights','signs')]
    return defaults

ANNOTATIONS.locked_classes=lambda: preferences().get('annotation_locked_classes', [])
ANNOTATIONS.lock_policy=lambda item: IDLocks(item['root']).effective(preferences().get('annotation_locked_classes',[]))

def source_base(path):
    for parent in [Path(path),*Path(path).parents]:
        source=source_marker(parent)
        if source.is_file():
            try:return json.loads(source.read_text('utf8'))['base'].rstrip('/').lower()
            except (ValueError,KeyError):pass
        state=backup.Backup(lambda **kw:None,WORK/'state').state_path(parent)
        if state.is_file():
            try:return json.loads(state.read_text('utf8'))['source']['base'].rstrip('/').lower()
            except (ValueError,KeyError):pass
    return 'local'

def scene_source_base(item):
    value=item.get('review_error_source')
    if value is None:
        value=source_base(item['root'])
        item['review_error_source']=value
    return value

def report_source_access_error(root,error):
    key=str(root)
    with LOCK:
        if key in SOURCE_ACCESS_ERRORS:return
        SOURCE_ACCESS_ERRORS.add(key)
    notify(phase='Bỏ qua thư mục nguồn không truy cập được',detail=f'{root}: {error}')

def source_is_dir(root):
    try:return Path(root).is_dir()
    except OSError as error:
        report_source_access_error(root,error)
        return False

def source_data_root(root):
    try:return layout.data_root(root) or layout.has_input_config(root)
    except OSError as error:
        report_source_access_error(root,error)
        return None


def review_error_comment_without_lock(data):
        if not isinstance(data, dict) or data.get('read_only_comment') is not True:
            return False
        if data.get('action') == 'comment':
            return isinstance(data.get('comment'), str) and bool(data['comment'].strip())
        return (
            data.get('action') == 'create'
            and data.get('status_change') is None
            and (data.get('comment') is None or isinstance(data.get('comment'), str))
        )

def review_error_status_without_lock(data):
        return (
            isinstance(data, dict)
            and data.get('read_only_status') is True
            and data.get('mode') == 'review'
            and data.get('action') == 'status'
            and data.get('state') in ('open', 'fixed', 'approved')
            and data.get('scope') in ('frame', 'all')
            and not data.get('comment')
            and data.get('status_change') is None
        )

def annotation_error_approval_denied(data):
        return (
            isinstance(data, dict)
            and data.get('action') == 'status'
            and data.get('mode') == 'annotation'
            and data.get('state') == 'approved'
        )

def review_error_comment_edit_denied(item, data):
    profile=operator_account()
    if not profile:return True
    document=error_store(item,data.get('session')).get(item)
    issue=next((value for value in document['issues'] if value['id']==data.get('id')),None)
    if issue is None:return False
    comment=next((value for value in issue['comments'] if value['id']==data.get('comment_id')),None)
    if comment is None:return False
    actor=comment.get('actor') or next(
        (event.get('actor') for event in issue['history']
         if event.get('action')=='create' and event.get('actor')), '')
    match=re.match(r'^(VN_A|VN_C|VN_SC|SP|JP|PL)\s+·',str(actor))
    location=profile['location']
    if location in ('SP','PL'):return False
    return match is None or location!=match.group(1)

def review_error_comment_delete_denied(item, data):
    profile=operator_account()
    if not profile:return True
    document=error_store(item,data.get('session')).get(item)
    issue=next((value for value in document['issues'] if value['id']==data.get('id')),None)
    if issue is None:return False
    comment=next((value for value in issue['comments'] if value['id']==data.get('comment_id')),None)
    if comment is None:return False
    actor=comment.get('actor') or next(
        (event.get('actor') for event in issue['history']
         if event.get('action')=='create' and event.get('actor')), '')
    match=re.match(r'^(VN_A|VN_C|VN_SC|SP|JP|PL)\s+·',str(actor))
    location=profile['location']
    if location in ('SP','PL'):return False
    return match is None or location!=match.group(1)

def review_error_first_comment_denied(item, data):
    if data.get('first_comment') is not True:return False
    if data.get('read_only_comment'):return False
    profile=operator_account()
    if not profile:return True
    document=error_store(item,data.get('session')).get(item)
    issue=next((value for value in document['issues'] if value['id']==data.get('id')),None)
    if issue is None or issue['comments']:return True
    creator=next(
        (event.get('actor') for event in issue['history']
         if event.get('action')=='create' and event.get('actor')), '')
    match=re.match(r'^(VN_A|VN_C|VN_SC|SP|JP|PL)\s+·',str(creator))
    location=profile['location']
    if location in ('SP','PL'):return False
    return match is None or location!=match.group(1)

def review_error_delete_denied(item, data):
    profile=operator_account()
    if not profile:return True
    document=error_store(item,data.get('session')).get(item)
    issue=next((value for value in document['issues'] if value['id']==data.get('id')),None)
    if issue is None:return False
    location=profile['location']
    if location in ('SP','PL'):return False
    comment=issue['comments'][-1] if issue['comments'] else None
    actor=(comment or {}).get('actor') or next(
        (event.get('actor') for event in issue['history']
         if event.get('action')=='create' and event.get('actor')), '')
    match=re.match(r'^(VN_A|VN_C|VN_SC|SP|JP|PL)\s+·',str(actor))
    return location not in ('VN_C','VN_SC','JP') or match is None or location!=match.group(1)

def normalized_source_path(root):
    return os.path.normcase(str(Path(root).expanduser().resolve()))

def source_write_enabled(root, saved_roots=None):
    wanted=normalized_source_path(root)
    roots=session_state().get('source_write_roots',[]) if saved_roots is None else saved_roots
    return any(normalized_source_path(value)==wanted for value in roots)

def restore_sources():
    global RESTORED
    with RESTORE_LOCK:
        if RESTORED:return
        RESTORED=True
        saved=session_state()
        write_roots=saved.get('source_write_roots',[])
        for root in list(dict.fromkeys([*[settings(key)['destination'] for key in SERVER_IDS],*saved.get('roots',[])])):
            if source_is_dir(root):
                try:register(root,remember=False,save_annotations_in_source=source_write_enabled(root,write_roots))
                except Exception as e:notify(phase='Không khôi phục được cảnh',detail=str(e))

def register(root,remember=True,index_only=True,external_indexes=None,save_annotations_in_source=False,read_only=False):
    discovered=layout.discover(root) if index_only else None
    local_index=False
    if index_only and discovered is None:
        discovered=layout.discover_local(root)
        local_index=True
    if discovered is not None:
        dataset=str(Path(root).expanduser().resolve()) if local_index else str(layout.data_root(root))
        saved=session_state()
        write_roots=saved.get('source_write_roots',[])
        source_mode=not read_only and (save_annotations_in_source or source_write_enabled(root,write_roots)
                                       or source_write_enabled(dataset,write_roots))
        for scene_item in discovered:
            scene_item['_save_annotations_in_source']=source_mode
        with LOCK:
            stale=[key for key,value in SCENE_PATHS.items() if value.get('_index_root')==dataset or (not local_index and value.get('metadata_root')==dataset)]
            for key in stale:
                SCENE_PATHS.pop(key,None)
                if not any(s['id']==key for s in discovered):SCENES.pop(key,None)
            for s in discovered:s['_index_root']=dataset;SCENE_PATHS[s['id']]=s
        if remember:
            saved=session_state()
            updates={'roots':list(dict.fromkeys(saved.get('roots',[])+[dataset]))[-20:]}
            if source_mode:
                updates['source_write_roots']=list(dict.fromkeys(saved.get('source_write_roots',[])+[dataset]))[-20:]
            save_session(updates)
        return discovered
    scenes = scene.scan(root, ONTOLOGY,raw_roots=[root for key in SERVER_IDS for root in str(settings(key).get('cache_roots','')).splitlines()],external_indexes=external_indexes,infer_input_layout=read_only)
    source_mode=not read_only and (save_annotations_in_source or source_write_enabled(root))
    result = []
    with LOCK:
        for s in scenes:
            key = uuid.uuid5(uuid.NAMESPACE_URL, s['review_key']).hex
            s['id'] = key
            match=re.search(r'\d{8}_\d{6}_\d{6}_\d{10}',s['name'])
            s['review_error_source']=source_base(s['root'])
            identity=[s['review_error_source'],match[0]] if match else [s['review_key']]
            s['logical_review_key']='logical:'+hashlib.sha256(json.dumps(identity).encode()).hexdigest()
            for item in s['frames'].values():
                item['pcd_url'] = file_url(item.get('pcd'))
                item['camera_urls'] = {k: file_url(v) for k, v in item['cameras'].items()}
            s['_fresh']=True
            s['_save_annotations_in_source']=source_mode
            SCENES[key] = s
            result.append(summary(s))
    if remember:
        saved=session_state()
        absolute_root=str(Path(root).expanduser().resolve())
        updates={'roots':list(dict.fromkeys(saved.get('roots',[])+[absolute_root]))[-20:]}
        if source_mode:
            updates['source_write_roots']=list(dict.fromkeys(saved.get('source_write_roots',[])+[absolute_root]))[-20:]
        save_session(updates)
    return result


def qa_context(item):
    prefs=preferences();spatial={key:prefs[key] for key in ('range70_groups','range100_groups','warn_empty','empty_groups')}
    def pcd_metadata(frame):
        frame_data=item['frames'][str(frame)]
        path=frame_data.get('pcd')
        format_tag=['bin'] if frame_data.get('point_format')=='bin' else []
        try:
            stat=Path(path).stat() if path else None
            return [frame,stat.st_size,stat.st_mtime_ns,*format_tag] if stat else [frame,None,*format_tag]
        except OSError:return [frame,None,*format_tag]
    with ThreadPoolExecutor(max_workers=4) as executor:
        files=list(executor.map(pcd_metadata,item['frame_order']))
    return qa_identity(item,scene_source_base(item),dict(version=3,preferences=spatial,pcd=files)),spatial


def summary(s):
    result = {k:s[k] for k in ('id','name','frame_order','tracks','warnings','date','task','since','metadata_root','raw_external') if k in s}
    root = s.get('root') or s.get('_index_root') or s.get('metadata_root')
    if root:
        result['root'] = root
    result['point_urls'] = {str(frame):value.get('pcd_url') for frame,value in s.get('frames',{}).items() if value.get('pcd_url')}
    result['point_formats'] = {str(frame):value.get('point_format','pcd') for frame,value in s.get('frames',{}).items() if value.get('pcd_url')}
    return result


def config_from(data, profile='vn'):
    c = settings(profile)
    for k in c:
        if k in data: c[k] = data[k] if k in ('verify_tls','reuse_raw','local_raw') else str(data[k])
    if not c['destination'].strip(): raise ValueError('Chưa nhập thư mục tải')
    destination=Path(c['destination']).expanduser()
    if destination.name in ('Data_Result','PCD_Image'):c['destination']=str(destination.parent)
    if not re.match(r'^https?://[^/]+', c['url']): raise ValueError('Link server phải bắt đầu bằng http:// hoặc https://')
    if not isinstance(c['local_raw'],bool): raise ValueError('Chế độ dữ liệu gốc không hợp lệ')
    if not isinstance(c['reuse_raw'],bool): raise ValueError('Thiết lập tái sử dụng không hợp lệ')
    if not isinstance(c['verify_tls'],bool): raise ValueError('Thiết lập HTTPS không hợp lệ')
    validate_destination(profile,c)
    return c


def client(c, job, emit=notify):
    return backup.Client(c, job.stop, emit, job.pause)


def run(c, ids, job, day, profile='vn'):
    emit=lambda **kw:notify(profile,**kw)
    work=profile_work(profile)
    destination=Path(c['destination']).expanduser().resolve()
    root = destination / 'Data_Result' / day
    raw_root=destination/'PCD_Image'
    root.mkdir(parents=True, exist_ok=True)
    retry = []
    completed = []
    errors = []
    cli = client(c, job, emit)
    cache=None;external_indexes={};local_raw=c.get('local_raw',False)
    folders=list(backup.DEFAULT_FOLDERS if local_raw else backup.FOLDERS)
    if not local_raw and c.get('reuse_raw',True):
        emit(phase='Quét dữ liệu gốc đã tải',detail='Xác minh theo server, since và tên file')
        roots=[c['destination'],*str(c.get('cache_roots','')).splitlines()]
        try:cache=AssetCache(work/'asset_cache.json',work/'state',roots,emit,check=cli.check)
        except Exception as e:emit(phase='Không thể dùng bộ nhớ dữ liệu gốc; chuyển sang tải trực tiếp',detail=str(e))
    def one(tid, attempt):
        emit(task=tid, phase=f'Tải Task {tid}', detail=f'Lượt {attempt}', percent=None)
        owner=owners[tid]
        status = job.task(cli, owner['task'], root, cli.base, owner['project_id'], folders=folders,asset_cache=cache,refresh=True,raw_root=None if local_raw else raw_root,reuse_shared=c.get('reuse_raw',True),canonical_paths=local_raw)
        task_root = root / tid
        backup.atomic_json(task_root/SOURCE_MARKER,{'base':cli.base,'task':tid,'project_id':owner['project_id'],**({'local_raw_directory':str(Path(c['raw_directory']).expanduser().resolve())} if local_raw else {})})
        missing=[]
        for name in folders:
            check_root=raw_root/tid if name in layout.RAW else task_root
            if not any(p.is_file() for p in check_root.rglob('*') if name in p.relative_to(check_root).parts[:-1]):missing.append(name)
        # An export with no labels is legitimate; missing categories are explicit, never silently called complete.
        row = dict(id=tid,project_id=owner['project_id'],project_name=owner['project_name'], path=str(task_root), status='incomplete' if missing else status, missing=missing)
        completed.append(row)
        if missing: errors.append(dict(task=tid, error='Thiếu thư mục dữ liệu có file: ' + ', '.join(missing)))
        try:
            if local_raw:
                source_root=str(Path(c['raw_directory']).expanduser().resolve())
                if source_root not in external_indexes:
                    emit(phase='Tìm thư mục since trong dữ liệu gốc',detail=source_root)
                    external_indexes[source_root]=raw_source.RawIndex(source_root,check=cli.check,notify=emit)
            registered=register(task_root,index_only=False,external_indexes=external_indexes) if local_raw else register(task_root)
            registered=[s for s in registered if s.get('date')==day and s.get('task')==tid] or registered
            if local_raw:
                mapping={entry['since']:str(external_indexes[str(Path(c['raw_directory']).expanduser().resolve())].match(entry['since'])) for entry in registered}
                marker=task_root/SOURCE_MARKER;record=json.loads(marker.read_text('utf8'));record['local_raw_scenes']=mapping;backup.atomic_json(marker,record)
                raw_warnings=[w for entry in registered for w in entry.get('warnings',[]) if any(sensor+':' in w for sensor in layout.RAW)]
                if raw_warnings:
                    row['status']='incomplete';row['raw_warnings']=len(raw_warnings)
                    errors.append(dict(task=tid,error='Thiếu hoặc trùng frame PCD/camera: '+str(len(raw_warnings))+' · '+' | '.join(raw_warnings[:10])))
            if registered:emit(last_scene=registered[-1]['id'])
        except backup.Stopped:
            row['status']='incomplete';raise
        except Exception as e:
            row['status']='incomplete'
            errors.append(dict(task=tid, error='Chưa lập được cảnh 3D: ' + str(e)))
        emit(phase='Đã tải Task ' + tid, detail='Thiếu: ' + ', '.join(missing) if missing else ('Đã tải result + data và ghép dữ liệu gốc' if local_raw and row['status']!='incomplete' else 'Cần kiểm tra dữ liệu gốc' if local_raw else 'Đủ 5 nhóm dữ liệu'), percent=100)
    try:
        if local_raw:
            if not str(c.get('raw_directory','')).strip():raise ValueError('Chưa chọn thư mục PCD/camera trên máy hoặc NAS')
            if not Path(c['raw_directory']).expanduser().is_dir():raise ValueError('Chưa chọn thư mục PCD/camera trên máy hoặc NAS hoặc không truy cập được')
        owners,scope_errors=resolve_tasks(cli,ids,work/'task_projects.json')
        for tid in ids:
            if tid not in owners:
                errors.append(dict(task=tid,error=scope_errors[tid]));continue
            try: one(tid, 1)
            except backup.Stopped: raise
            except Exception as e:
                if backup.is_network_error(e): retry.append(tid); emit(phase='Ghi nhớ Task lỗi mạng', detail=tid)
                else: errors.append(dict(task=tid, error=str(e)))
        for tid in retry:
            try: one(tid, 2)
            except backup.Stopped: raise
            except Exception as e: errors.append(dict(task=tid, error=str(e)))
        phase = 'Hoàn tất' if not errors else 'Hoàn tất, có lỗi/thiếu dữ liệu'
    except backup.Stopped: phase = 'Đã dừng; giữ tiến độ để tải tiếp'
    except Exception as e: phase = 'Lỗi'; errors.append(dict(error=str(e)))
    finally:
        if cache:cache.save()
        report = dict(date=day, tasks=completed, errors=errors, status=phase,raw_mode='local' if local_raw else 'download',raw_reuse=cache.stats if cache else {})
        backup.atomic_json(root / 'download_report.json', report)
        append_download_history(report,cli.base,root)
        emit(running=False, paused=False, tasks=completed, errors=errors, phase=phase, percent=None,raw_reuse=cache.stats if cache else {})


# ============================================================
# Authentication Helpers
# ============================================================

def get_auth_token(handler) -> str | None:
    """Extract Bearer token from Authorization header"""
    auth_header = handler.headers.get('Authorization', '')
    if auth_header.startswith('Bearer '):
        return auth_header[7:]
    return None


def require_auth(handler) -> dict | None:
    """
    Verify access token and return user info if valid.
    Returns None if authentication fails (handler should send 401).
    """
    token = get_auth_token(handler)
    if not token:
        return None
    
    try:
        payload = decode_token(token)
    except Exception:
        return None
    if not payload:
        return None
    
    # Check if token is revoked
    token_hash = hash_token(token)
    from auth import get_db_connection
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("""
                    SELECT revoked_at FROM user_sessions 
                    WHERE access_token_hash = %s
                """, (token_hash,))
                row = cur.fetchone()
                if row and row['revoked_at']:
                    return None
    except Exception:
        pass
    
    user = get_user_by_id(payload.get('sub'))
    if not user or not user.is_active:
        return None
    
    return {
        'user_id': user.id,
        'username': user.username,
        'email': user.email,
        'full_name': user.full_name,
        'role': user.role_name,
        'permissions': user.permissions,
        'is_superuser': user.is_superuser
    }


def require_permission(handler, resource: str, action: str) -> bool:
    """Check if authenticated user has permission for resource/action"""
    user_info = require_auth(handler)
    if not user_info:
        return False
    
    if user_info['is_superuser']:
        return True
    
    permissions = user_info.get('permissions') or {}
    
    # Check wildcard
    if permissions.get('all') is True:
        return True
    
    # Check specific resource permissions
    resource_perms = permissions.get(resource)
    if resource_perms:
        if action in resource_perms:
            return True
        if '*' in resource_perms:
            return True
    
    # Check global read/write/delete
    for perm_type in ['read', 'write', 'delete']:
        if action.startswith(perm_type) and permissions.get(perm_type) is True:
            return True
    
    return False


def is_admin_user(user_info) -> bool:
    """Return whether an authenticated identity has global administrator access."""
    return bool(
        user_info
        and (
            user_info.get('is_superuser')
            or str(user_info.get('role', '')).lower() == 'admin'
        )
    )


def send_auth_required(handler):
    """Send 401 Unauthorized response"""
    handler.json({'error': 'Yêu cầu xác thực', 'code': 'AUTH_REQUIRED'}, 401)


def send_forbidden(handler):
    """Send 403 Forbidden response"""
    handler.json({'error': 'Không có quyền truy cập', 'code': 'FORBIDDEN'}, 403)


PUBLIC_API_ROUTES = frozenset({
    ('POST', '/api/auth/login'),
    ('POST', '/api/auth/refresh'),
    ('GET', '/api/health'),
    ('GET', '/api/instance'),
})


def _normalized_origin(value):
    """Return a normalized HTTP(S) origin, or None for invalid values."""
    try:
        parsed = urllib.parse.urlsplit(value)
        if (
            parsed.scheme.lower() not in ('http', 'https')
            or not parsed.netloc
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in ('', '/')
            or parsed.query
            or parsed.fragment
        ):
            return None
        port = parsed.port
        host = parsed.hostname
        if not host:
            return None
        netloc = host.lower()
        if ':' in netloc and not netloc.startswith('['):
            netloc = f'[{netloc}]'
        default_port = 443 if parsed.scheme.lower() == 'https' else 80
        if port is not None and port != default_port:
            netloc = f'{netloc}:{port}'
        return f'{parsed.scheme.lower()}://{netloc}'
    except (ValueError, TypeError):
        return None


def _origin_allowed(handler):
    origin = handler.headers.get('Origin')
    if origin is None:
        return False
    if origin.strip().lower() == 'null':
        return False
    normalized = _normalized_origin(origin)
    if normalized is None:
        return False

    configured = os.environ.get('BRYCEN_BPO3D_ALLOWED_ORIGINS', '')
    allowed = {
        value
        for item in configured.split(',')
        if (value := _normalized_origin(item.strip())) is not None
    }
    if normalized in allowed:
        return True

    forwarded_proto = handler.headers.get(
        'X-Forwarded-Proto', ''
    ).split(',', 1)[0].strip().lower()
    scheme = forwarded_proto if forwarded_proto in ('http', 'https') else 'http'
    request_origin = _normalized_origin(
        f'{scheme}://{handler.headers.get("Host", "")}'
    )
    return normalized == request_origin


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args): pass
    def json(self, data, code=200):
        history=None
        context=getattr(self,'_history_context',None)
        if code==200 and context:
            self._history_context=None
            key,kind,before,read,restore=context
            history=ACTION_HISTORY.record(key,kind,before,read(),read,restore)
        activity=getattr(self,'_activity_request',None)
        if code==200 and activity and activity[0] in ACTIVITY_PATHS:
            path,request=activity
            if not (path=='/api/review-errors' and request.get('action')=='export'):
                try:
                    activity_log().append(activity_record(path,request))
                except OSError as error:
                    sys.stderr.write(f'Activity log write failed: {error}\n')
                    if isinstance(data,dict):
                        data=dict(data,activity_log_error=str(error))
            self._activity_request=None
        b = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store')
        if history:self.send_header('X-Review-History',json.dumps(history))
        self.end_headers(); self.wfile.write(b)
    def serve(self, path):
        if not path.is_file(): return self.json({'error': 'File không tồn tại'}, 404)
        mime='text/javascript' if path.suffix.lower()=='.js' else mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
        self.send_response(200); self.send_header('Content-Type', mime); self.send_header('Content-Length', str(path.stat().st_size)); self.send_header('Cache-Control', 'no-cache'); self.end_headers()
        with path.open('rb') as f: shutil.copyfileobj(f, self.wfile, 262144)
    def do_GET(self):
        try:
            url = urllib.parse.urlsplit(self.path); q = urllib.parse.parse_qs(url.query); p = url.path
            
            # Authentication check for protected API endpoints
            if p.startswith('/api/') and (
                p == '/api/browse' or ('GET', p) not in PUBLIC_API_ROUTES
            ):
                user_info = require_auth(self)
                if not user_info:
                    return send_auth_required(self)

            if p.startswith('/api/uploads/'):
                user_info = require_auth(self)
                if not user_info:
                    return send_auth_required(self)
                token = p[len('/api/uploads/'):]
                try:
                    target = resolve_download_request(token, user_info)
                except UploadAccessError as error:
                    return self.json(
                        {'error': error.message, 'code': error.code},
                        error.status_code,
                    )
                self.send_response(200)
                self.send_header('X-Accel-Redirect', target.accel_path)
                self.send_header('Content-Type', target.content_type)
                self.send_header('Cache-Control', 'private, no-store')
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.end_headers()
                return

            if p == '/api/instance':
                with APP_LIFETIME.lock:
                    if APP_LIFETIME.enabled and not APP_LIFETIME.pages:APP_LIFETIME.empty_since=APP_LIFETIME.clock()
                return self.json({'instance':INSTANCE_ID})
            if p == '/api/health':
                return self.json({'status': 'ok', 'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat()})
            if p == '/api/auth/me':
                user_info = require_auth(self)
                if not user_info:
                    return send_auth_required(self)
                user = get_user_by_id(user_info['user_id'])
                if not user:
                    return send_auth_required(self)
                return self.json({
                    'user': {
                        'id': user.id,
                        'username': user.username,
                        'email': user.email,
                        'full_name': user.full_name,
                        'role': user.role_name,
                        'permissions': user.permissions,
                        'is_superuser': user.is_superuser
                    }
                })
            if p == '/api/work-config':return self.json(load_config())
            if p == '/api/annotation-locks':
                item=SCENES[q['scene_id'][0]]
                policy=IDLocks(item['root']).effective(preferences().get('annotation_locked_classes',[]))
                return self.json({'locked_classes':policy['classes'],'locked_ids':policy['ids']})
            if p == '/api/operator-accounts':return self.json({'profiles':saved_operator_accounts(),'profile':operator_account()})
            if p == '/api/operator-account':
                return self.json({'profile':operator_account()})
            if p == '/api/annotation-summary':
                item=SCENES.get(q.get('scene_id',[''])[0])
                if item is None:raise ValueError('Scene not found')
                return self.json(annotation_summary(item,ONTOLOGY))
            if p == '/api/work-info':
                item=SCENES.get(q.get('scene_id',[''])[0])
                if item is None:raise ValueError('Scene not found')
                return self.json(WorkInfo(item['root']).report(item))
            if p == '/api/work-time':
                scene_id=q.get('scene_id',[''])[0]
                item=SCENES.get(scene_id) or SCENE_PATHS.get(scene_id)
                if item is None:raise ValueError('Không tìm thấy folder cảnh đang làm việc')
                mode=q.get('mode',['Annotation'])[0]
                account=work_time_account(q.get('account',[''])[0])
                if mode not in ('Review','Annotation'):raise ValueError('Trạng thái làm việc không hợp lệ')
                return self.json({
                    'account':account, **work_info(item).time_summary(),
                })
            if p == '/api/review-errors':
                item=dict(SCENES[q['scene'][0]])
                item['review_error_source']=scene_source_base(item)
                data=error_store(item,q.get('session',[''])[0]).get(item)
                data['error_config']=error_config()
                return self.json(data)
            if p == '/api/review-errors/revision':
                scene_id = q.get('scene_id', [''])[0]
                item = SCENES.get(scene_id)
                if item is None:
                    return self.json({'error': 'Scene not found'}, 404)
                store = error_store(dict(item), q.get('session', [''])[0])
                data = store.get(item)
                return self.json({'revision': data.get('revision', 0)})
            if p == '/api/qa/export':return self.json(qa_store().export())
            if p in ('/api/qa/source','/api/qa/report'):
                item=SCENES[q['id'][0]]
                if p.endswith('/report'):
                    scope,_=qa_identity(item,scene_source_base(item))
                    saved=qa_store().get(scope)
                    # No saved QA means there is no spatial fingerprint to verify.
                    if saved is None:return self.json(dict(scope=scope,data_hash=None,report=None))
                    (scope,data_hash),spatial=qa_context(item)
                    return self.json(dict(scope=scope,data_hash=data_hash,report=saved))
                (scope,data_hash),spatial=qa_context(item)
                if any(f.get('annotation_error') for f in item['frames'].values()):raise ValueError('QA không thể đọc đủ annotation; hãy kiểm tra lỗi dữ liệu trước khi quét')
                return self.json(dict(scope=scope,data_hash=data_hash,spatial_preferences=spatial,scene=dict(name=item['name'],task=item.get('task',''),since=item.get('since','')),frame_order=item['frame_order'],frames=[dict(frame=frame,pcd_url=item['frames'][str(frame)].get('pcd_url'),point_format=item['frames'][str(frame)].get('point_format','pcd'),objects=[{k:o[k] for k in ('id','label','class','size','center','rotation','attributes')} for o in item['frames'][str(frame)]['objects']]) for frame in item['frame_order']]))
            if p == '/api/review':
                s = SCENES[q['scene'][0]]
                return self.json({**REVIEWS.scene_state(s),'tag_sampling':REVIEWS.sampling_state(s),'status_details':REVIEWS.status_details(s)})
            if p == '/api/preferences':return self.json(preferences())
            if p == '/api/session':return self.json(session_state())
            if p == '/api/settings': return self.json(settings(server_id(q.get('server',['vn'])[0])))
            if p == '/api/ontology': return self.json(ONTOLOGY)
            if p == '/api/annotation':
                s = SCENES[q.get('scene_id', q.get('id', ['']))[0]]
                return self.json(ANNOTATIONS.load(s, int(q['frame'][0])))
            if p == '/api/annotation-keys':
                s = SCENES[q['scene_id'][0]]
                return self.json(ANNOTATIONS.annotation_keys(s))
            if p == '/api/annotation-fixed':
                s = SCENES[q['scene_id'][0]]
                return self.json(ANNOTATIONS.annotation_fixed_tracks(s))
            if p == '/api/annotation-rotation-lock':
                s = SCENES[q['scene_id'][0]]
                return self.json(ANNOTATIONS.annotation_rotation_lock(s))
            if p == '/api/status':
                with LOCK: return self.json(copy.deepcopy(STATES[server_id(q.get('server',['vn'])[0])]))
            if p == '/api/catalog':
                restore_sources()
                if q.get('refresh',['0'])[0]=='1':
                    saved=session_state()
                    write_roots=saved.get('source_write_roots',[])
                    for root in list(dict.fromkeys([*[settings(key)['destination'] for key in SERVER_IDS],*saved.get('roots',[])])):
                        if source_data_root(root):
                            try:register(root,remember=False,save_annotations_in_source=source_write_enabled(root,write_roots))
                            except (OSError,ValueError) as error:report_source_access_error(root,error)
                with LOCK:
                    catalog={k:summary(s) for k,s in SCENES.items()};catalog.update({k:summary(s) for k,s in SCENE_PATHS.items()})
                    return self.json(list(catalog.values()))
            if p == '/api/scenes':
                restore_sources()
                with LOCK: return self.json([summary(s) for s in SCENES.values()])
            if p == '/api/scene':
                key=q['id'][0]
                # Consume a freshly loaded scene once after download/import.
                # Later explicit opens still refresh files as before.
                with LOCK:
                    cached=SCENES.get(key,{})
                    fresh=cached.pop('_fresh',False)
                    missing_assets=any(
                        any(not path or not Path(path).is_file() for path in (frame.get('pcd'),frame.get('result')))
                        for frame in cached.get('frames',{}).values()
                    )
                refresh_requested=q.get('refresh',['0'])[0]=='1'
                if key in SCENE_PATHS and not fresh and (refresh_requested or key not in SCENES or missing_assets):
                    indexed=SCENE_PATHS[key]
                    root=indexed['root']
                    register(root,remember=False,index_only=False,
                             save_annotations_in_source=indexed.get('_save_annotations_in_source',False)
                             or source_write_enabled(root))
                    with LOCK:SCENES[key].pop('_fresh',None)
                return self.json(summary(SCENES[key]))
            if p == '/api/frame':
                item = SCENES[q['id'][0]]['frames'][q['frame'][0]]
                return self.json({k: v for k, v in item.items() if k not in ('pcd', 'cameras')})
            if p == '/api/warning-index':
                s=SCENES[q['id'][0]]
                return self.json({'frames':[{'frame':item['frame'],'pcd_url':item.get('pcd_url'),'point_format':item.get('point_format','pcd'),'objects':[{k:o[k] for k in ('id','label','class','center','size','rotation')} for o in item['objects']]} for item in s['frames'].values()]})
            if p.startswith('/asset/'): return self.serve(FILES[p.rsplit('/', 1)[1]])
            if p in ('/review-errors.js','/review-errors.css'):
                return self.serve(HERE/'static'/p[1:])
            static = {'/annotation-info.js':'annotation-info.js','/view-presets.js':'view-presets.js','/pause-screen.js':'pause-screen.js','/work-info-admin.js':'work-info-admin.js','/work-info.js':'work-info.js','/warning-groups.js':'../core/warning_groups.js','/spatial-presence.js':'../core/spatial_presence.js','/shortcuts.js':'shortcuts.js','/brycen-logo.png':'brycen-logo.png','/brycen.ico':'brycen.ico','/app-lifetime.js':'app-lifetime.js','/auth.js':'auth.js','/class-locks.js':'class-locks.js','/point-codec.js':'point-codec.js','/point-cache.js':'point-cache.js','/point-worker.js':'point-worker.js','/review-history.js':'review-history.js','/qa-spatial.js':'qa-spatial.js','/qa-policy.js':'qa-policy.js','/qa-ui.js':'qa-ui.js','/qa-engine.js':'qa-engine.js','/qa-bridge.js':'qa-bridge.js','/qa-worker.js':'qa-worker.js','/subview-layout.js':'subview-layout.js','/work-timer.js':'work-timer.js','/': 'index.html', '/style.css': 'style.css', '/app.js': 'app.js', '/editor.js':'editor.js', '/engine.js': 'engine.js', '/review-utils.js': 'review-utils.js', '/review-features.js': 'review-features.js', '/warning-worker.js':'warning-worker.js', '/i18n.js':'i18n.js'}
            if p in static: return self.serve(HERE / 'static' / static[p])
            if p == '/api/browse':
                if not is_admin_user(user_info):
                    return self.json({'error': 'Chỉ admin được duyệt thư mục'}, 403)
                from folder_picker import list_subdirectories
                path = q.get('path', [''])[0] if q else ''
                directories = list_subdirectories(path)
                return self.json({'directories': directories})
            return self.json({'error': 'Không tìm thấy'}, 404)
        except PermissionError as e: self.json({'error': str(e)}, 403)
        except (KeyError, ValueError) as e: self.json({'error': str(e)}, 400)
        except OSError: self.json({'error': 'Không thể đọc thư mục'}, 400)
        except (BrokenPipeError, ConnectionResetError): pass
    def do_POST(self):
        APP_LIFETIME.enter()
        self._history_context=None;self._history_locked=False
        self._activity_request=None
        try:
            n = int(self.headers.get('Content-Length', '0'))
            max_body = (
                128 * 1024 * 1024 if self.path.startswith('/api/qa/')
                else 20 * 1024 * 1024 if self.path in ('/api/review-errors', '/api/annotation/batch')
                else 2 * 1024 * 1024
            )
            if n > max_body: raise ValueError('Yêu cầu quá lớn; hãy nhập đường dẫn thư mục local')
            body = self.rfile.read(n)
            if not _origin_allowed(self):
                return self.json({'error': 'Origin không hợp lệ'}, 403)
            d = json.loads(body or b'{}')
            
            # Authentication check for protected API endpoints (POST)
            api_path = urllib.parse.urlsplit(self.path).path
            if api_path.startswith('/api/') and (
                api_path == '/api/browse'
                or ('POST', api_path) not in PUBLIC_API_ROUTES
            ):
                user_info = require_auth(self)
                if not user_info:
                    return send_auth_required(self)
            
            # ============================================================
            # Authentication Endpoints (public - no auth required)
            # ============================================================
            if self.path == '/api/auth/login':
                username = d.get('username', '').strip()
                password = d.get('password', '')
                if not username or not password:
                    return self.json({'error': 'Thiếu tên đăng nhập hoặc mật khẩu'}, 400)
                
                user = authenticate_user(username, password)
                if not user:
                    log_audit(None, 'login_failed', 'user', None, 
                             {'username': username, 'reason': 'invalid_credentials'},
                             self.client_address[0], self.headers.get('User-Agent'))
                    return self.json({'error': 'Tên đăng nhập hoặc mật khẩu không đúng'}, 401)
                
                # Create tokens
                access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
                refresh_token = create_refresh_token(user.id, user.username)
                
                # Store refresh token in database
                from auth import get_db_connection, hash_token
                refresh_token_hash = hash_token(refresh_token)
                expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
                with get_db_connection() as conn:
                    with conn.cursor() as cur:
                        cur.execute("""
                            INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                            VALUES (%s, %s, %s, %s, %s, %s)
                        """, (user.id, refresh_token_hash, hash_token(access_token), expires_at,
                             self.client_address[0], self.headers.get('User-Agent')))
                        conn.commit()
                
                log_audit(user.id, 'login', 'user', user.id,
                         {'username': username},
                         self.client_address[0], self.headers.get('User-Agent'))
                
                return self.json({
                    'access_token': access_token,
                    'refresh_token': refresh_token,
                    'token_type': 'Bearer',
                    'expires_in': 3600,
                    'user': {
                        'id': user.id,
                        'username': user.username,
                        'email': user.email,
                        'full_name': user.full_name,
                        'role': user.role_name,
                        'permissions': user.permissions,
                        'is_superuser': user.is_superuser
                    }
                })
            
            if self.path == '/api/auth/logout':
                user_info = require_auth(self)
                if user_info:
                    log_audit(user_info['user_id'], 'logout', 'user', user_info['user_id'],
                             {}, self.client_address[0], self.headers.get('User-Agent'))
                # Revoke the session bound to the presented access token and/or the
                # refresh token in the body. The body path covers the common case of
                # an already-expired access token; possessing the refresh token is
                # sufficient proof of session ownership (same as /api/auth/refresh).
                from auth import get_db_connection, hash_token
                token = get_auth_token(self)
                refresh_token = (d.get('refresh_token') or '').strip() if isinstance(d, dict) else ''
                with get_db_connection() as conn:
                    with conn.cursor() as cur:
                        if token:
                            cur.execute("""
                                UPDATE user_sessions SET revoked_at = NOW()
                                WHERE access_token_hash = %s
                            """, (hash_token(token),))
                        if refresh_token:
                            cur.execute("""
                                UPDATE user_sessions SET revoked_at = NOW()
                                WHERE refresh_token_hash = %s
                            """, (hash_token(refresh_token),))
                        conn.commit()
                return self.json({'ok': True, 'message': 'Đăng xuất thành công'})
            
            if self.path == '/api/auth/me':
                user_info = require_auth(self)
                if not user_info:
                    return send_auth_required(self)
                
                user = get_user_by_id(user_info['user_id'])
                if not user:
                    return send_auth_required(self)
                
                return self.json({
                    'user': {
                        'id': user.id,
                        'username': user.username,
                        'email': user.email,
                        'full_name': user.full_name,
                        'role': user.role_name,
                        'permissions': user.permissions,
                        'is_superuser': user.is_superuser
                    }
                })
            
            if self.path == '/api/auth/refresh':
                try:
                    refresh_token = d.get('refresh_token', '').strip()
                    if not refresh_token:
                        return self.json({'error': 'Thiếu refresh token'}, 400)
                    
                    from auth import get_db_connection, hash_token
                    refresh_token_hash = hash_token(refresh_token)
                    
                    with get_db_connection() as conn:
                        with conn.cursor() as cur:
                            cur.execute("""
                                SELECT user_id, expires_at, revoked_at FROM user_sessions
                                WHERE refresh_token_hash = %s
                                ORDER BY created_at DESC
                                LIMIT 1
                            """, (refresh_token_hash,))
                            row = cur.fetchone()
                            if not row or row['revoked_at'] or row['expires_at'] < datetime.datetime.now(datetime.timezone.utc):
                                return self.json({'error': 'Refresh token không hợp lệ hoặc đã hết hạn'}, 401)
                            
                            user_id = row['user_id']
                            user = get_user_by_id(user_id)
                            if not user or not user.is_active:
                                return self.json({'error': 'Người dùng không tồn tại hoặc đã bị khóa'}, 401)
                            
                            # Create new tokens
                            new_access_token = create_access_token(user.id, user.username, user.role_name, user.permissions, user.is_superuser)
                            new_refresh_token = create_refresh_token(user.id, user.username)
                            new_refresh_token_hash = hash_token(new_refresh_token)
                            new_expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=7)
                            
                            # Revoke old session and create new one
                            cur.execute("""
                                UPDATE user_sessions SET revoked_at = NOW()
                                WHERE refresh_token_hash = %s
                            """, (refresh_token_hash,))
                            cur.execute("""
                                INSERT INTO user_sessions (user_id, refresh_token_hash, access_token_hash, expires_at, ip_address, user_agent)
                                VALUES (%s, %s, %s, %s, %s, %s)
                            """, (user.id, new_refresh_token_hash, hash_token(new_access_token), new_expires_at,
                                 self.client_address[0], self.headers.get('User-Agent')))
                            conn.commit()
                
                    return self.json({
                        'access_token': new_access_token,
                        'refresh_token': new_refresh_token,
                        'token_type': 'Bearer',
                        'expires_in': 3600
                    })
                except Exception as e:
                    return self.json({'error': f'Lỗi refresh token: {str(e)}'}, 500)
            
            # Existing endpoints
            if self.path == '/api/work-info/admin-login':
                if d.get('scene_id') not in SCENES:raise ValueError('Scene not found')
                try:return self.json(ADMIN_SESSIONS.login(d.get('username'),d.get('password'),d['scene_id']))
                except PermissionError as error:return self.json({'error':str(error)},401)
            if self.path == '/api/work-info/admin/table':
                try:ADMIN_SESSIONS.require(d.get('admin_token'),d.get('scene_id'))
                except PermissionError as error:return self.json({'error':str(error)},401)
                if d.get('action') not in ('preview','save'):raise ValueError('Invalid Admin action')
                item=SCENES[d['scene_id']]
                return self.json(edit_work_table(work_info(item),item,d,commit=d['action']=='save'))
            if self.path == '/api/work-info/admin':
                try:ADMIN_SESSIONS.require(d.get('admin_token'),d.get('scene_id'))
                except PermissionError as error:return self.json({'error':str(error)},401)
                item=SCENES[d['scene_id']]
                if d.get('action') not in ('preview','transfer'):raise ValueError('Invalid Admin action')
                # Admin changes ledger attribution only; Annotation ownership is unchanged.
                return self.json(transfer_work_credit(work_info(item),item,d,commit=d['action']=='transfer'))
            if self.path == '/api/operator-account':
                return self.json(save_operator_account(d))
            if self.path=='/api/review-errors' and d.get('action') in ('create','edit','edit-comment','delete-comment','comment','status'):
                actor=str(d.get('actor') or '').strip()
                d['actor']=(actor or work_time_account())[:120]
            self._activity_request=(self.path,d)
            if self.path=='/api/review-errors' and annotation_error_approval_denied(d):
                return self.json({'error':'Annotation không có quyền Approve Error.'},403)
            if self.path == '/api/work-time':
                scene_id=d.get('scene_id')
                item=SCENES.get(scene_id)
                if item is None or not item.get('root'):
                    raise ValueError('Không tìm thấy folder cảnh đang làm việc')
                if d.get('work_days') is not None:
                    work_info(item).record_time(d.get('session_id'),d.get('revision'),d.get('seconds'),work_time_account(d.get('account')),d.get('mode'),d['work_days'])
                else:
                    work_info(item).record_legacy_time(d.get('session_id'),d.get('revision'),d.get('seconds'),work_time_account(d.get('account')),d.get('mode'))
                return self.json(work_time_log().record(
                    d.get('session_id'),item['root'],d.get('seconds'),d.get('revision'),
                    account=work_time_account(d.get('account')),mode=d.get('mode'),
                ))
            if self.path == '/api/app-lifetime':
                return self.json(APP_LIFETIME.event(d.get('page'),d.get('action')))
            if self.path == '/api/scene-lock':
                scene_id=d.get('scene_id')
                item=SCENES.get(scene_id) or SCENE_PATHS.get(scene_id)
                if item is None:raise ValueError('Không tìm thấy cảnh để khóa')
                action=d.get('action')
                if action=='acquire':
                    owner=str(d.get('owner') or '').strip()[:120] or f'{getpass.getuser()}@{socket.gethostname()}'
                    result=SCENE_LOCKS.acquire(item['root'],d.get('token'),owner)
                    if result.get('editable'):OWNED_SCENE_LOCKS[d.get('token')]=item['root']
                    return self.json(result)
                if action=='update-owner':
                    try:return self.json(SCENE_LOCKS.update_owner(item['root'],d.get('token'),d.get('owner')))
                    except SceneLockError as error:return self.json({'editable':False,'error':str(error)},423)
                if action=='heartbeat':
                    try:return self.json(SCENE_LOCKS.heartbeat(item['root'],d.get('token')))
                    except SceneLockError as error:return self.json({'editable':False,'error':str(error)},423)
                if action=='release':
                    result=SCENE_LOCKS.release(item['root'],d.get('token'))
                    if result.get('released'):OWNED_SCENE_LOCKS.pop(d.get('token'),None)
                    return self.json(result)
                raise ValueError('Thao tác khóa cảnh không hợp lệ')
            scene_write_paths={'/api/annotation-locks',
            '/api/annotation','/api/annotation/batch','/api/annotation/bulk-delete','/api/annotation-keys',
                '/api/annotation-fixed','/api/annotation-rotation-lock','/api/track',
                '/api/track/rename','/api/review','/api/review/tag-percent',
                '/api/review-errors','/api/qa/scan','/api/qa/mark','/api/qa/bulk',
                '/api/review-history',
            }
            if self.path in scene_write_paths and not (
                self.path=='/api/review-errors' and d.get('action')=='export'
                or self.path=='/api/review-errors' and review_error_comment_without_lock(d)
                or self.path=='/api/review-errors' and review_error_status_without_lock(d)
            ):
                scene_id=d.get('scene_id')
                item=SCENES.get(scene_id)
                if item is None:return self.json({'error':'Không tìm thấy cảnh để xác thực quyền ghi'},423)
                try:SCENE_LOCKS.require(item['root'],d.get('_scene_lock_token'))
                except SceneLockError as error:return self.json({'error':str(error)},423)
            if self.path=='/api/review-errors' and d.get('action')=='edit-comment':
                item=SCENES[d['scene_id']]
                if review_error_comment_edit_denied(item,d):
                    return self.json({'error':'Chỉ account cùng vị trí comment hoặc PL/SP mới được sửa comment.'},403)
            if self.path=='/api/review-errors' and d.get('action')=='delete-comment':
                item=SCENES[d['scene_id']]
                if review_error_comment_delete_denied(item,d):
                    return self.json({'error':'Chỉ account cùng vị trí comment hoặc PL/SP mới được xóa comment.'},403)
            if self.path=='/api/review-errors' and d.get('action')=='comment':
                item=SCENES[d['scene_id']]
                if review_error_first_comment_denied(item,d):
                    return self.json({'error':'Chỉ account cùng vị trí người tạo lỗi hoặc PL/SP mới được thêm comment đầu tiên.'},403)
            if self.path=='/api/review-errors' and d.get('action')=='delete':
                item=SCENES[d['scene_id']]
                if review_error_delete_denied(item,d):
                    return self.json({'error':'Chỉ account cùng vị trí comment hoặc PL/SP mới được xóa Error.'},403)
            if self.path=='/api/annotation-locks':
                item=SCENES[d['scene_id']]
                with LOCK:
                    pref=preferences()
                    if d.get('action')=='settings':validate_classes(d.get('value'),[c['name'] for c in ONTOLOGY['classes']])
                    if d.get('action')=='class' and d.get('target') not in [c['name'] for c in ONTOLOGY['classes']]:raise ValueError('Unknown class')
                    result=IDLocks(item['root']).change(item['tracks'],pref.get('annotation_locked_classes',[]),d.get('action'),d.get('target'),d.get('value'))
                    pref['annotation_locked_classes']=result['annotation_locked_classes'];backup.atomic_json(PREFERENCES,pref)
                return self.json(result)
            if self.path=='/api/review-history':
                return self.json(ACTION_HISTORY.step(history_key(d),d.get('direction'),d.get('mode')=='annotation'))
            tracked=self.path in ('/api/review-errors','/api/review','/api/review/tag-percent','/api/qa/scan','/api/qa/mark','/api/qa/bulk','/api/qa/import','/api/preferences') and not (self.path=='/api/review-errors' and (d.get('action')=='export' or review_error_comment_without_lock(d) or review_error_status_without_lock(d)))
            if tracked:
                ACTION_HISTORY.lock.acquire();self._history_locked=True
                if d.get('history_session'):self._history_context=history_context(self.path,d)
            if self.path == '/api/review-errors':
                item=dict(SCENES[d['scene_id']])
                item['review_error_source']=scene_source_base(item)
                store=error_store(item,d.get('session'))
                return self.json(store.export(item) if d.get('action')=='export' else store.mutate(item,d))
            if self.path == '/api/ontology':
                updated = ontology_store.validate(d.get('ontology'))
                with LOCK:
                    if ONTOLOGY_FILE.is_file():
                        backup.atomic_json(ONTOLOGY_FILE.with_suffix('.json.bak'), ONTOLOGY)
                    backup.atomic_json(ONTOLOGY_FILE, updated)
                    ONTOLOGY.clear()
                    ONTOLOGY.update(updated)
                    ANNOTATIONS.by_name = {c['name'].casefold(): c for c in ONTOLOGY['classes']}
                return self.json(ONTOLOGY)
            if self.path == '/api/annotation':
                s = SCENES[d['scene_id']]
                frame = int(d['frame'])
                if frame not in s['frame_order']: raise ValueError('Frame không thuộc cảnh')
                before=annotation_tag_snapshot(s,[frame])
                if d.get('reset'): ANNOTATIONS.reset(s, frame)
                else: ANNOTATIONS.save(s, frame, d['instances'])
                edited = ANNOTATIONS.edit_path(s, frame)
                source = edited if edited.is_file() else Path(s['frames'][str(frame)]['result'])
                s['frames'][str(frame)]['objects'] = scene.parse_annotation(source, frame, ONTOLOGY)
                ANNOTATIONS.rebuild_tracks(s)
                scene.refresh_result_warning(s, frame)
                after=annotation_tag_snapshot(s,[frame])
                record_annotation_tag_changes(
                    s,annotation_tag_changes(before,after),d.get('account'),before,after,
                )
                return self.json({'ok': True, 'objects': s['frames'][str(frame)]['objects']})
            if self.path == '/api/annotation/batch':
                s=SCENES[d['scene_id']]
                changes=d.get('changes')
                frames=[change.get('frame') for change in changes if isinstance(change,dict) and isinstance(change.get('frame'),int)] if isinstance(changes,list) else []
                before=annotation_tag_snapshot(s,frames)
                result=ANNOTATIONS.apply_annotation_batch(
                    s,d.get('changes'),d.get('key_states',[]),scene.parse_annotation,
                    key_document=d.get('key_document'),
                    fixed_tracks=d.get('fixed_tracks'), fixed_ranges=d.get('fixed_ranges'),
                    include_tracks=d.get('include_tracks',True),
                    track_value_updates=d.get('track_value_updates'),
                    include_objects=d.get('include_objects',True),
                )
                after=annotation_tag_snapshot(s,frames)
                record_annotation_tag_changes(
                    s,annotation_tag_changes(before,after),d.get('account'),before,after,
                )
                if frames:
                    scene.refresh_result_warnings(s,frames)
                return self.json(result)
            if self.path == '/api/annotation/track-attributes':
                s=SCENES[d['scene_id']]
                return self.json(ANNOTATIONS.interpolated_track_attributes(
                    s,d.get('track_id'),d.get('frames'),
                ))
            if self.path == '/api/annotation/align-center':
                return self.json({
                    'center': align_box_center(
                        d.get('reference'), d.get('target'),
                        d.get('alignments', d.get('alignment')),
                    )
                })
            if self.path == '/api/annotation-rotation-lock':
                s = SCENES[d['scene_id']]
                return self.json(ANNOTATIONS.set_annotation_rotation_lock(s, d.get('pitchRollLocked')))
            if self.path == '/api/annotation-keys':
                s = SCENES[d['scene_id']]
                policy=IDLocks(s['root']).effective(preferences().get('annotation_locked_classes',[]))
                track=next((t for t in s.get('tracks',[]) if t['id']==d.get('track_id')),None)
                if d.get('track_id') in policy['ids'] or track and track['class'] in policy['classes']:raise ValueError('ID đang khóa Annotation')
                frames = d.get('frames', [d.get('frame')])
                keys = ANNOTATIONS.set_annotation_keys(s, d.get('track_id'), frames, d.get('key'))
                return self.json({'ok': True, **keys})
            if self.path == '/api/track':
                s = SCENES[d['scene_id']]
                frames=track_operation_frames(s,d)
                track_ids=track_operation_tag_ids(d)
                before=annotation_tag_snapshot(s,frames,track_ids)
                result=ANNOTATIONS.apply_track_op(s, d, scene.parse_annotation)
                if d.get('action') == 'class':
                    scene.refresh_track_class_warnings(s)
                if frames:
                    scene.refresh_result_warnings(s,frames)
                after=annotation_tag_snapshot(s,frames,track_ids)
                record_annotation_tag_changes(
                    s,annotation_tag_changes(before,after),d.get('account'),before,after,
                )
                return self.json(result)
            if self.path == '/api/annotation/bulk-delete':
                s = SCENES[d['scene_id']]
                class_name = d.get('class_name')
                if class_name is not None:
                    class_name = str(class_name).strip()
                    if not class_name:
                        raise ValueError('Class cần xóa không hợp lệ')
                start_frame, end_frame = d.get('start_frame'), d.get('end_frame')
                requested_frames = s['frame_order']
                if start_frame is not None and end_frame is not None:
                    frame_indexes = {frame: index for index, frame in enumerate(s['frame_order'])}
                    if start_frame in frame_indexes and end_frame in frame_indexes:
                        requested_frames = s['frame_order'][
                            frame_indexes[start_frame]:frame_indexes[end_frame] + 1
                        ]
                before=annotation_tag_snapshot(s,requested_frames)
                result = ANNOTATIONS.delete_objects_folder(
                    s, class_name, scene.parse_annotation,
                    start=start_frame, end=end_frame, track_ids=d.get('track_ids'),
                    include_history=d.get('include_history') is True,
                )
                affected_frames = result.get('affected_frames', [])
                if affected_frames:
                    scene.refresh_track_class_warnings(s)
                    scene.refresh_result_warnings(s,affected_frames)
                after=annotation_tag_snapshot(s,requested_frames)
                record_annotation_tag_changes(
                    s,annotation_tag_changes(before,after),
                    d.get('account'),before,after,
                )
                return self.json(result)
            if self.path == '/api/track/rename':
                s = SCENES[d['scene_id']]
                frames=track_operation_frames(s,{**d,'action':'rename'})
                old_id=str(d.get('track_id',''))
                new_id=str(d.get('new_track_id',old_id))
                track_ids={old_id,new_id} - {''}
                before=annotation_tag_snapshot(s,frames,track_ids)
                result=ANNOTATIONS.rename_track(s, d, scene.parse_annotation)
                aliases={old_id:new_id} if old_id and new_id!=old_id else {}
                after=annotation_tag_snapshot(s,frames,track_ids)
                record_annotation_tag_changes(
                    s,annotation_tag_changes(before,after,aliases),d.get('account'),before,after,aliases,
                )
                if frames:
                    scene.refresh_result_warnings(s,frames)
                return self.json(result)
            if self.path == '/api/export':
                s = SCENES[d['scene_id']]
                return self.json(ANNOTATIONS.export_zip(s, WORK / 'exports' / f"{s['review_key'][:12]}_{int(time.time())}.zip"))
            profile=server_id(d.get('server','vn'))
            if self.path == '/api/qa/import':
                scopes={report.get('scope') for report in d.get('reports',[]) if isinstance(report,dict) and isinstance(report.get('scope'),str)}
                for item in SCENES.values():
                    scope=qa_identity(item,scene_source_base(item))[0]
                    if scope not in scopes:continue
                    active=SCENE_LOCKS.active_lock(item['root'])
                    if active and active.get('token')!=d.get('_scene_lock_token'):
                        return self.json({'error':'Không thể import tiến trình QA cho cảnh đang được người khác chỉnh sửa'},423)
                return self.json(qa_store().import_progress(d))
            if self.path in ('/api/qa/scan','/api/qa/mark','/api/qa/bulk'):
                item=SCENES[d['scene_id']];(scope,data_hash),spatial=qa_context(item)
                if self.path.endswith('/scan'):
                    report=d['report']
                    if report.get('scope')!=scope or report.get('data_hash')!=data_hash:raise ValueError('Dữ liệu QA đã thay đổi; hãy quét lại')
                    if any(w.get('frame') not in item['frame_order'] or any(f not in item['frame_order'] for f in w.get('frames',[])) for w in report.get('warnings',[])):raise ValueError('Tiến trình QA không hợp lệ')
                    tracks={t['id']:t for t in item['tracks']}
                    for warning in report.get('warnings',[]):
                        for obj in warning.get('objects',[]):
                            track=tracks.get(obj.get('id'))
                            if not track or str(track['label'])!=obj.get('label') or track['class']!=obj.get('class'):raise ValueError('Tiến trình QA không hợp lệ')
                    return self.json(qa_store().save_scan(report))
                stored=qa_store().get(scope)
                if not stored or stored['data_hash']!=data_hash:raise ValueError('Dữ liệu QA đã thay đổi; hãy quét lại')
                if self.path.endswith('/bulk'):return self.json(qa_store().mark_batch(scope,d['updates'],data_hash))
                return self.json(qa_store().mark(scope,d['key'],d['checked'],data_hash))
            if self.path == '/api/review/tag-percent':
                item=SCENES[d['scene_id']];before=REVIEWS.scene_state(item)
                result=REVIEWS.set_tag_percentage(item,d.get('percent'),d.get('ignore_ai',False),d.get('ids'))
                work_info(item).review(item,before,REVIEWS.scene_state(item),work_info_account())
                return self.json(result)
            if self.path == '/api/review':
                s = SCENES[d['scene_id']]
                track = next((t for t in s['tracks'] if t['id'] == d['id']), None)
                if track is None: raise ValueError('ID không thuộc cảnh hiện tại')
                before=REVIEWS.scene_state(s)
                if 'status' in d:REVIEWS.set_scene_status(s,track,d['status'])
                else:REVIEWS.set_scene_checked(s,track,d['checked'])
                work_info(s).review(s,before,REVIEWS.scene_state(s),work_info_account())
                return self.json({'ok':True,**REVIEWS.scene_state(s),'status_details':REVIEWS.status_details(s)})
            if self.path == '/api/preferences':
                with LOCK:
                    pref=preferences()
                    pref.update({k:v for k,v in d.items() if k in ('qa_hide_ai','qa_show_reviewed','qa_compact','subview_width','subview_rows','language','show_range','show_interpolation','color_mode','intensity_mode','brightness','subview_color_mode','subview_point_color','height_threshold','single_color','range70_groups','range100_groups','warn_empty','empty_groups')})
                    if any(not isinstance(pref[key],bool) for key in ('qa_hide_ai','qa_show_reviewed','qa_compact')):raise ValueError('Thiết lập QA không hợp lệ')
                    width=pref['subview_width'];weights=pref['subview_rows']
                    if width is not None and (isinstance(width,bool) or not isinstance(width,(int,float)) or not math.isfinite(width) or not 160<=width<=1200):raise ValueError('Kích thước khung nhìn không hợp lệ')
                    if not isinstance(weights,list) or len(weights)!=3 or any(isinstance(w,bool) or not isinstance(w,(int,float)) or not math.isfinite(w) or not 0<w<=10000 for w in weights):raise ValueError('Kích thước khung nhìn không hợp lệ')
                    if pref['language'] not in ('vi','ja','en','my'):raise ValueError('Ngôn ngữ không hợp lệ')
                    if not isinstance(pref['show_range'],bool):raise ValueError('Thiết lập phạm vi không hợp lệ')
                    pref['range_radii']=validate_radii(d.get('range_radii',pref['range_radii']))
                    if 'annotation_locked_classes' in d:
                        from core.class_policy import validate_classes
                        pref['annotation_locked_classes']=validate_classes(d['annotation_locked_classes'], [c['name'] for c in ONTOLOGY['classes']])
                    if not isinstance(pref['show_interpolation'],bool):raise ValueError('Thiết lập nội suy không hợp lệ')
                    if not isinstance(pref['intensity_mode'],bool):raise ValueError('Thiết lập Intensity không hợp lệ')
                    if pref['color_mode'] not in ('single','rgb','height'):raise ValueError('Chế độ màu không hợp lệ')
                    if isinstance(pref['brightness'],bool) or not isinstance(pref['brightness'],(int,float)) or not math.isfinite(pref['brightness']) or not 0<=pref['brightness']<=200:raise ValueError('Độ sáng phải từ 0 đến 200%')
                    if pref['subview_color_mode'] not in ('linked','single'):raise ValueError('Chế độ màu point ba góc nhìn không hợp lệ')
                    if not isinstance(pref['subview_point_color'],str) or not re.fullmatch(r'#[0-9a-fA-F]{6}',pref['subview_point_color']):raise ValueError('Màu point ba góc nhìn không hợp lệ')
                    value=pref['height_threshold']
                    if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value) or not -50<=value<=50:raise ValueError('Độ cao phải từ -50 đến 50 m')
                    if not isinstance(pref['single_color'],str) or not re.fullmatch(r'#[0-9a-fA-F]{6}',pref['single_color']):raise ValueError('Màu Single không hợp lệ')
                    for key,allowed in [('range70_groups',{'occ'}),('range100_groups',{'lights','signs'}),('empty_groups',{'cyclist','people','occ','vehicles','motorcycles','lights','signs'})]:
                        if not isinstance(pref[key],list) or any(not isinstance(x,str) or x not in allowed for x in pref[key]):raise ValueError('Nhóm cảnh báo không hợp lệ')
                    if not isinstance(pref['warn_empty'],bool):raise ValueError('Thiết lập pointN không hợp lệ')
                    backup.atomic_json(PREFERENCES,pref)
                return self.json(pref)
            if self.path == '/api/session':
                s=SCENES[d['scene_id']]
                if int(d['frame']) not in s['frame_order']:raise ValueError('Frame không thuộc cảnh')
                save_session({'scene_id':s['id'],'frame':int(d['frame']),'selected':d.get('selected')});return self.json({'ok':True})
            if self.path == '/api/session/create-uuid':
                # Generate a new UUID for session tracking (used by error_store)
                return self.json({'session': str(uuid.uuid4())})
            if self.path == '/api/settings':
                c = config_from(d,profile); save_settings(profile,c); return self.json({'ok': True})
            if self.path in ('/api/connect', '/api/login'):
                c = config_from(d,profile); cli = backup.Client(c, threading.Event(), lambda **kw: None)
                if self.path.endswith('login'):
                    response = cli.api('POST', '/api/user/login', {'username': c['user'], 'account': c['user'], 'password': c['password']})
                    payload = response.get('data'); token = payload if isinstance(payload, str) else (payload.get('token') or payload.get('accessToken')) if isinstance(payload, dict) else response.get('token')
                    if not token: raise ValueError('Server không trả token')
                    c['token'] = token
                if not c['token'].strip(): raise ValueError('Chưa có Token')
                # Same authenticated API as supplied backup; does not require selecting a project.
                cli.api('GET', '/api/annotation/project/findByPage?pageNo=1&pageSize=1&isSearchTask=0')
                save_settings(profile,c); return self.json({'ok': True, 'token': c['token']})
            if self.path == '/api/download':
                if d['settings'].get('server',profile)!=profile:raise ValueError('Cấu hình kết nối không khớp server tải')
                c = config_from(d['settings'],profile)
                if not c['token'].strip(): raise ValueError('Hãy thiết lập kết nối/Token')
                if c['local_raw'] and (not c['raw_directory'].strip() or not Path(c['raw_directory']).expanduser().is_dir()):raise ValueError('Chưa chọn thư mục PCD/camera trên máy hoặc NAS hoặc không truy cập được')
                ids = list(dict.fromkeys(re.split(r'[\s,;]+', str(d.get('tasks', '')).strip())))
                if not ids or any(not re.fullmatch(r'\d+', x) for x in ids): raise ValueError('Task IDs phải là số, cách nhau bằng dấu phẩy hoặc xuống dòng')
                c['tasks']=str(d.get('tasks',''))
                with LOCK:
                    state=STATES[profile]
                    if state['running']:raise ValueError('Server này đang có lượt tải hoạt động')
                    validate_destination(profile,c)
                    save_settings(profile,c)
                    emit=lambda **kw:notify(profile,**kw)
                    job=backup.Backup(emit,profile_work(profile)/'state')
                    JOBS[profile]=job
                    state.update(running=True,paused=False,tasks=[],errors=[],logs=[],percent=None,raw_reuse={},raw_mode='local' if c['local_raw'] else 'download',last_scene=None,phase='Bắt đầu tải',detail='')
                    threading.Thread(target=run,args=(c,ids,job,datetime.date.today().strftime('%Y%m%d'),profile),daemon=True).start()
                return self.json({'ok':True,'server':profile})
            if self.path in ('/api/pause','/api/resume','/api/stop'):
                with LOCK:
                    job=JOBS.get(profile)
                    if not job or not STATES[profile]['running']:raise ValueError('Server này không có lượt tải đang chạy')
                    if self.path.endswith('pause'):job.pause.set();notify(profile,paused=True,phase='Đang tạm dừng')
                    elif self.path.endswith('resume'):job.pause.clear();notify(profile,paused=False,phase='Tiếp tục tải')
                    else:job.stop.set();job.pause.clear()
                return self.json({'ok':True,'server':profile})
            if self.path == '/api/import':
                if any(state['running'] for state in STATES.values()): raise ValueError('Chờ lượt tải kết thúc trước khi nhập lại dữ liệu')
                read_only=bool(d.get('read_only'))
                if not read_only and layout.discover(d['path']) is None:
                    input_layout.create_missing_configs(d['path'])
                return self.json(register(
                    d['path'],
                    index_only=not read_only,
                    save_annotations_in_source=not read_only,
                    read_only=read_only,
                ))
            if self.path == '/api/browse':
                if not is_admin_user(user_info):
                    return self.json({'error': 'Chỉ admin được duyệt thư mục'}, 403)
                from folder_picker import list_subdirectories
                directories = list_subdirectories(str(d.get('path', '')))
                return self.json({'directories': directories})
            self.json({'error': 'Không tìm thấy'}, 404)
        except PermissionError as e: self.json({'error': str(e)}, 403)
        except OSError: self.json({'error': 'Không thể đọc thư mục'}, 400)
        except Exception as e: self.json({'error': str(e)}, 400)
        finally:
            APP_LIFETIME.leave()
            self._history_context=None
            if self._history_locked:ACTION_HISTORY.lock.release()

    def _reject_untrusted_origin(self):
        try:
            body_length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            self.json({'error': 'Content-Length không hợp lệ'}, 400)
            return True
        if body_length < 0 or body_length > 2 * 1024 * 1024:
            self.json({'error': 'Yêu cầu quá lớn'}, 413)
            return True
        if body_length:
            self.rfile.read(body_length)
        if _origin_allowed(self):
            return False
        self.json({'error': 'Origin không hợp lệ'}, 403)
        return True

    def do_PUT(self):
        if not self._reject_untrusted_origin():
            self.send_error(501, 'Not Implemented')

    def do_PATCH(self):
        if not self._reject_untrusted_origin():
            self.send_error(501, 'Not Implemented')

    def do_DELETE(self):
        if not self._reject_untrusted_origin():
            self.send_error(501, 'Not Implemented')


# [PHASE:P5] Periodically snapshot active Annotation scenes for local recovery.
class AnnotationBackupWorker:
    def __init__(self, interval=3600, poll_interval=60):
        self.interval = interval
        self.poll_interval = min(poll_interval, interval)
        self.stop = threading.Event()
        self.last_backup = {}
        self.thread = threading.Thread(target=self._run, name='Annotation hourly backup', daemon=True)

    @staticmethod
    def _folder_name(scene):
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', scene.get('name', 'scene')).strip(' .')
        return f'{(name or "scene")[:80]}_{scene["review_key"][:8]}'

    def _backup_due(self, now):
        with LOCK:
            scenes = list(SCENES.values())
        timestamp = datetime.datetime.fromtimestamp(now).astimezone()
        for scene in scenes:
            key = scene.get('review_key')
            if not key or now - self.last_backup.get(key, 0) < self.interval:
                continue
            directory = WORK / 'annotation_backups' / self._folder_name(scene)
            destination = directory / f'{timestamp:%Y%m%d_%H}.zip'
            try:
                if destination.is_file():
                    self.last_backup[key] = destination.stat().st_mtime
                    continue
                result = ANNOTATIONS.backup_scene(scene, destination, timestamp)
                print(
                    f"Annotation backup: {scene.get('name', key)} "
                    f"({result['frames']} frames) -> {destination}",
                    flush=True,
                )
                if result['missing']:
                    print(
                        f"Annotation backup skipped missing JSON frames for "
                        f"{scene.get('name', key)}: {result['missing']}",
                        file=sys.stderr,
                        flush=True,
                    )
                self.last_backup[key] = now
            except Exception as error:
                print(f"Annotation backup failed for {scene.get('name', key)}: {error}", file=sys.stderr, flush=True)

    def _run(self):
        while not self.stop.wait(self.poll_interval):
            self._backup_due(time.time())

    def start(self):
        self.thread.start()

    def close(self):
        self.stop.set()
        self.thread.join()


INSTANCE_ID=uuid.uuid4().hex
INSTANCE_URL=None

def main():
    global INSTANCE_URL
    activity_log().rotate()
    init_auth()
    port = int(env_value('BRYCEN_BPO3D_PORT', '8770'))
    class Server(http.server.ThreadingHTTPServer): daemon_threads = True
    server = Server(('0.0.0.0', port), Handler)
    url = f'http://0.0.0.0:{server.server_port}'
    browser_url = f'http://127.0.0.1:{server.server_port}'
    INSTANCE_URL=url
    backup.atomic_json(WORK/'tool_instance.json',{'instance':INSTANCE_ID,'url':url})
    print('BRYCEN BPO 3D - Review + Annotation - Update 20261126.08 · ' + url, flush=True)
    from review_errors import XMLBackupWorker
    xml_backup=XMLBackupWorker()
    xml_backup.start()
    annotation_backup = AnnotationBackupWorker()
    annotation_backup.start()
    lifetime_stop=threading.Event()
    def watch_browser():
        while not lifetime_stop.wait(1):
            if APP_LIFETIME.should_stop():server.shutdown();return
    if APP_LIFETIME.enabled:threading.Thread(target=watch_browser,name='Tool browser lifetime',daemon=True).start()
    if '--no-browser' not in sys.argv: webbrowser.open(browser_url)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        lifetime_stop.set()
        for job in JOBS.values(): job.stop.set()
        server.server_close()
        xml_backup.close()
        annotation_backup.close()
        for token,root in list(OWNED_SCENE_LOCKS.items()):SCENE_LOCKS.release(root,token)

if __name__ == '__main__': main()
