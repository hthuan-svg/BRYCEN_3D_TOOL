"""Persistent advisory QA results and review marks; source annotations are never edited."""
import copy
import datetime
import hashlib
import json
import math
import re
import threading
from pathlib import Path
from backup import atomic_json
from core.branding import QA_SCHEMA, LEGACY_QA_SCHEMA

SCHEMA=QA_SCHEMA
VERSION=1
_LOCKS=tuple(threading.RLock() for _ in range(64))
HEX=re.compile(r'^[0-9a-f]{64}$')


def stamp():return datetime.datetime.now(datetime.timezone.utc).isoformat()

def identity(scene,source,spatial=None):
    name=scene.get('since') or Path(scene['name']).name
    match=re.search(r'\d{8}_\d{6}_\d{6}_\d{10}',scene['name'])
    if match:name=match[0]
    scope=hashlib.sha256(json.dumps([source,str(scene.get('task','')),name],ensure_ascii=False).encode()).hexdigest()
    semantics=sorted([[str(t['label']),t['class'],t['fingerprint']] for t in scene['tracks']])
    data_hash=hashlib.sha256(json.dumps([spatial,scene['frame_order'],semantics,[(f,scene.get('frames',{}).get(str(f),{}).get('annotation_error')) for f in scene['frame_order'] if scene.get('frames',{}).get(str(f),{}).get('annotation_error')]],ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
    return scope,data_hash


def validate_report(report):
    if not isinstance(report,dict):raise ValueError('Tiến trình QA không hợp lệ')
    if not HEX.fullmatch(str(report.get('scope',''))) or not HEX.fullmatch(str(report.get('data_hash',''))):raise ValueError('Tiến trình QA không hợp lệ')
    warnings=report.get('warnings')
    if not isinstance(warnings,list) or len(warnings)>100000:raise ValueError('Tiến trình QA không hợp lệ')
    out=copy.deepcopy(report);seen=set()
    for row in out['warnings']:
        if not isinstance(row,dict) or not HEX.fullmatch(str(row.get('key',''))) or row['key'] in seen:raise ValueError('Tiến trình QA không hợp lệ')
        seen.add(row['key'])
        if not isinstance(row.get('checked'),bool):raise ValueError('Tiến trình QA không hợp lệ')
        if not isinstance(row.get('rule'),str) or not 0<len(row['rule'])<300:raise ValueError('Tiến trình QA không hợp lệ')
        if not isinstance(row.get('frame'),int) or isinstance(row['frame'],bool):raise ValueError('Tiến trình QA không hợp lệ')
        if not isinstance(row.get('frames'),list) or not row['frames'] or any(not isinstance(f,int) or isinstance(f,bool) for f in row['frames']):raise ValueError('Tiến trình QA không hợp lệ')
        if not isinstance(row.get('objects'),list) or not row['objects'] or len(row['objects'])>10:raise ValueError('Tiến trình QA không hợp lệ')
        for obj in row['objects']:
            if not isinstance(obj,dict) or any(not isinstance(obj.get(k),str) or len(obj[k])>1000 for k in ('id','label','class')):raise ValueError('Tiến trình QA không hợp lệ')
        if not isinstance(row.get('details'),dict):raise ValueError('Tiến trình QA không hợp lệ')
    try:json.dumps(out,allow_nan=False)
    except (ValueError,TypeError):raise ValueError('Tiến trình QA không hợp lệ')
    return out


class QAStore:
    def __init__(self,path):self.path=Path(path);self.lock=_LOCKS[hash(str(self.path.resolve()))%len(_LOCKS)]
    def _load(self):
        if not self.path.exists():return {'schema':SCHEMA,'version':VERSION,'reports':{}}
        saved=json.loads(self.path.read_text('utf8'))
        if not isinstance(saved,dict) or saved.get('schema') not in (SCHEMA,LEGACY_QA_SCHEMA) or saved.get('version')!=VERSION or not isinstance(saved.get('reports'),dict):raise ValueError('Tiến trình QA không hợp lệ')
        saved['schema']=SCHEMA
        return saved
    def get(self,scope):
        with self.lock:return copy.deepcopy(self._load()['reports'].get(scope))
    def save_scan(self,report):
        report=validate_report(report)
        with self.lock:
            saved=self._load();prior=saved['reports'].get(report['scope'],{})
            checked={w['key']:w for w in prior.get('warnings',[])}
            for row in report['warnings']:
                old=checked.get(row['key']);row['checked']=bool(old and old['checked'])
                row['checked_at']=old.get('checked_at') if old else None
            report['scanned_at']=stamp();saved['reports'][report['scope']]=report
            atomic_json(self.path,saved);return copy.deepcopy(report)
    def mark(self,scope,key,checked,data_hash=None):
        return self.mark_batch(scope,[dict(key=key,checked=checked)],data_hash)[0]
    def mark_batch(self,scope,updates,data_hash=None):
        if not isinstance(updates,list) or not updates or len(updates)>100000:raise ValueError('Trạng thái cảnh báo QA không hợp lệ')
        if any(not isinstance(u,dict) or not isinstance(u.get('checked'),bool) or not HEX.fullmatch(str(u.get('key',''))) for u in updates):raise ValueError('Trạng thái cảnh báo QA không hợp lệ')
        if len({u['key'] for u in updates})!=len(updates):raise ValueError('Trạng thái cảnh báo QA không hợp lệ')
        with self.lock:
            saved=self._load();report=saved['reports'].get(scope)
            if not report:raise ValueError('Không tìm thấy cảnh báo QA')
            if data_hash is not None and report['data_hash']!=data_hash:raise ValueError('Dữ liệu QA đã thay đổi; hãy quét lại')
            rows={w['key']:w for w in report['warnings']}
            if any(u['key'] not in rows for u in updates):raise ValueError('Không tìm thấy cảnh báo QA')
            now=stamp();result=[]
            for update in updates:
                row=rows[update['key']];row.update(checked=update['checked'],checked_at=now);result.append(copy.deepcopy(row))
            atomic_json(self.path,saved);return result
    def export(self):
        with self.lock:
            saved=self._load()
            return dict(schema=SCHEMA,version=VERSION,exported_at=stamp(),reports=list(copy.deepcopy(saved['reports']).values()))
    def import_progress(self,payload):
        if not isinstance(payload,dict) or payload.get('schema') not in (SCHEMA,LEGACY_QA_SCHEMA) or payload.get('version')!=VERSION or not isinstance(payload.get('reports'),list) or len(payload['reports'])>1000:raise ValueError('Tiến trình QA không hợp lệ')
        reports=[validate_report(r) for r in payload['reports']]
        if len({r['scope'] for r in reports})!=len(reports):raise ValueError('Tiến trình QA không hợp lệ')
        with self.lock:
            saved=self._load();count=0
            for incoming in reports:
                scope=incoming['scope'];current=saved['reports'].get(scope)
                if current is None:
                    saved['reports'][scope]=incoming;count+=sum(w['checked'] for w in incoming['warnings']);continue
                imported={w['key'] for w in incoming['warnings'] if w['checked']}
                for row in current['warnings']:
                    if row['key'] in imported and not row['checked']:
                        row.update(checked=True,checked_at=stamp());count+=1
            atomic_json(self.path,saved)
            return {'restored':count,'reports':len(reports)}
