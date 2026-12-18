"""Reuse verified raw assets from known output roots, scoped by server and scene."""
import hashlib
import datetime
import json
import os
import re
import shutil
import urllib.parse
import uuid
from pathlib import Path
from backup import atomic_json, file_matches

RAW = {'camera_image_0', 'camera_image_1', 'lidar_point_cloud_0'}
SINCE = re.compile(r'\d{8}_\d{6}_\d{6}_\d{10}')

def url_identity(url):
    p = urllib.parse.urlsplit(url)
    volatile = {'token','signature','expires','access_token','security-token','auth','key-pair-id','policy','ossaccesskeyid','awsaccesskeyid','googleaccessid'}
    query = [(k,v) for k,v in urllib.parse.parse_qsl(p.query) if k.lower() not in volatile and not k.lower().startswith(('x-amz-','x-oss-','x-goog-'))]
    return urllib.parse.urlunsplit((p.scheme.lower(),p.netloc.lower(),p.path,urllib.parse.urlencode(sorted(query)),''))

def asset_key(base, name, url):
    parts = Path(name).parts
    sensor = next((i for i,p in enumerate(parts) if p in RAW), None)
    if sensor is None: return None
    match = SINCE.search(name)
    # Non-since exports may still be reused on the same exact scene path.
    scene = match[0] if match else '/'.join(parts[:sensor])
    return hashlib.sha256(json.dumps([base.rstrip('/').lower(),scene,list(parts[sensor:]),url_identity(url)],ensure_ascii=False).encode()).hexdigest()

class AssetCache:
    def __init__(self, path, state_root, roots, notify=lambda **kw:None, check=lambda:None):
        self.path=Path(path); self.state_root=Path(state_root); self.notify=notify;self.check=check;self._old_reports=None
        self.data=json.loads(self.path.read_text('utf8')) if self.path.exists() else {'version':1,'roots':[],'assets':{}}
        self.changes=0
        self.stats={'linked':0,'copied':0,'downloaded':0,'invalid':0}; self.verified={}
        self.data['roots']=list(dict.fromkeys(self.data.get('roots',[])+[str(Path(p).expanduser().resolve()) for p in roots if str(p).strip()]))
        self._index_older_checkpoints()
        self.save()
    def save(self): atomic_json(self.path,self.data)
    def _index_older_checkpoints(self):
        visited=set()
        for root in self.data['roots']:
            if not Path(root).is_dir(): continue
            for folder,dirs,_ in os.walk(root):
                # Avoid enumerating thousands of image/PCD files just to find Task roots.
                dirs[:]=[d for d in dirs if d not in RAW|{'result','data','.git','state'}]
                self.check();p=Path(folder)
                if not p.name.isdigit(): continue
                state_key=hashlib.sha256(os.path.normcase(str(p.resolve())).encode()).hexdigest()
                report_path=self.state_root/state_key/'backup.json'
                if report_path.is_file():reports=[report_path]
                else:
                    # A user may have moved an old output tree to another disk.
                    # Candidate reports are only hints; every reused file is still hash-verified.
                    if self._old_reports is None:
                        self._old_reports={}
                        for candidate in self.state_root.glob('*/backup.json'):
                            self.check()
                            try:
                                r=json.loads(candidate.read_text('utf8'));self._old_reports.setdefault(str(r['source']['task']),[]).append(candidate)
                            except (ValueError,KeyError,OSError):continue
                    reports=self._old_reports.get(p.name,[])
                for report_path in reports:
                    visit=(str(report_path),str(p))
                    if visit in visited:continue
                    visited.add(visit)
                    try:
                        report=json.loads(report_path.read_text('utf8'));base=report['source']['base']
                        for name,meta in report.get('files',{}).items():
                            self.check();url=report.get('assets',{}).get(name)
                            target=(Path(report['raw_task_root']) if report.get('raw_task_root') and any(x in RAW for x in Path(name).parts[:-1]) else p)/name
                            if url and meta.get('sha256') and target.is_file(): self.remember(base,name,url,target,meta,save=False,stamp=report.get('finished') or report.get('started') or '')
                    except (ValueError,KeyError,OSError): continue
    def remember(self, base, name, url, path, meta, save=True,stamp=None):
        key=asset_key(base,name,url)
        if not key:return
        entries=self.data['assets'].setdefault(key,[]);path=str(Path(path).resolve())
        stamp=datetime.datetime.now().isoformat() if stamp is None else stamp
        entries.sort(key=lambda e:e.get('stamp',''),reverse=True)
        if entries and entries[0]['sha256']!=meta['sha256']:
            if stamp<entries[0].get('stamp',''):return
            entries.clear()  # A forced fresh download establishes a new raw baseline.
        entries[:]=[e for e in entries if e['path']!=path]
        entries.append({'path':path,'size':meta['size'],'sha256':meta['sha256'],'stamp':stamp})
        entries.sort(key=lambda e:e.get('stamp',''),reverse=True)
        if save:
            self.changes+=1
            if self.changes%50==0:self.save()
    def reuse(self, base, name, url, target, check):
        key=asset_key(base,name,url)
        if not key:return None
        for entry in self.data['assets'].get(key,[]):
            check();source=Path(entry['path']);target=Path(target)
            if source.resolve()==target.resolve():continue
            try:
                stat=source.stat();signature=(str(source),stat.st_size,stat.st_mtime_ns,entry['sha256'])
                valid=self.verified.get(signature)
                if valid is None: valid=file_matches(source,entry,check);self.verified[signature]=valid
                if not valid:self.stats['invalid']+=1;continue
                target.parent.mkdir(parents=True,exist_ok=True);temp=target.with_name(target.name+'.reuse-'+uuid.uuid4().hex+'.part')
                try:
                    try:os.link(source,temp);mode='linked'
                    except OSError:
                        mode='copied'
                        with source.open('rb') as inp,temp.open('wb') as out:
                            digest=hashlib.sha256();size=0
                            while True:
                                check();chunk=inp.read(1048576)
                                if not chunk:break
                                digest.update(chunk);size+=len(chunk);out.write(chunk)
                        if size!=entry['size'] or digest.hexdigest()!=entry['sha256']:raise ValueError('Raw source changed while copying')
                    check();os.replace(temp,target)
                finally:temp.unlink(missing_ok=True)
                self.stats[mode]+=1;self.notify(phase='Tái sử dụng dữ liệu gốc',detail=name,raw_reuse=dict(self.stats))
                return {'size':entry['size'],'sha256':entry['sha256']}
            except (OSError,ValueError):self.stats['invalid']+=1;continue
        return None
