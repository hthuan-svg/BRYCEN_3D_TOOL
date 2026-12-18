"""Project/task export and raw asset backup, Python standard library only."""
import csv
import errno
import http.client
import datetime
import hashlib
import json
import os
import re
import shutil
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath

CTX=ssl.create_default_context()
class Stopped(Exception):pass
class NetworkError(Exception):pass
class APIError(RuntimeError):
    def __init__(self,message,http_status=None):
        super().__init__(message);self.http_status=http_status

def is_network_error(error):
    if isinstance(error,urllib.error.HTTPError):return error.code in (408,425,429) or 500<=error.code<600
    if isinstance(error,(NetworkError,urllib.error.URLError,TimeoutError,ConnectionError,http.client.IncompleteRead,http.client.RemoteDisconnected)):return True
    return isinstance(error,OSError) and error.errno in (errno.ECONNRESET,errno.ECONNABORTED,errno.ETIMEDOUT,errno.ENETUNREACH,errno.EHOSTUNREACH,errno.ENETDOWN,errno.EPIPE)

def write_errors(path,errors):
    path=Path(path);temp=path.with_suffix('.csv.tmp')
    with temp.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=['server','project','project_name','task','stage','attempts','error'],extrasaction='ignore');writer.writeheader();writer.writerows(errors)
    os.replace(temp,path)


def safe_name(value):
    name=re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',str(value)).strip().rstrip('. ')
    if not name or name in ('.','..'):name='Untitled'
    if re.match(r'^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)',name,re.I):name='_'+name
    return name[:120]

def atomic_json(path,data):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix(path.suffix+'.tmp');temp.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8');os.replace(temp,path)

def file_matches(path,meta,check=None):
    path=Path(path)
    if not meta or not path.is_file() or path.stat().st_size!=meta.get('size'):return False
    if not meta.get('sha256'):return False
    digest=hashlib.sha256()
    with path.open('rb') as source:
        while True:
            if check:check()
            chunk=source.read(1048576)
            if not chunk:break
            digest.update(chunk)
    return digest.hexdigest()==meta['sha256']

def parts_list(value):
    if isinstance(value,list):return value,None
    if isinstance(value,dict):
        for key in ('list','records','rows','content','items'):
            if isinstance(value.get(key),list):return value[key],value.get('total',value.get('totalCount',value.get('totalElements')))
    raise ValueError('API không trả danh sách phân trang được hỗ trợ')

def serial(value):
    found=[]
    def walk(v):
        if not isinstance(v,dict):return
        for key in ('serialNumber','serialNumbers'):
            x=v.get(key);found.extend(x if isinstance(x,list) else [x] if x is not None else [])
        for key in ('data','record','exportRecord'):
            x=v.get(key)
            if isinstance(x,list):
                for y in x:walk(y)
            else:walk(x)
    if isinstance(value.get('data'),(str,int)) and not isinstance(value.get('data'),bool):found.append(value['data'])
    walk(value);unique={str(x).strip() for x in found if isinstance(x,(str,int)) and not isinstance(x,bool) and str(x).strip()}
    return next(iter(unique)) if len(unique)==1 else None

def relative_name(name,task):
    path=PurePosixPath(name.replace('\\','/'))
    if path.is_absolute() or any(x in ('.','..') or ':' in x for x in path.parts):raise ValueError('Đường dẫn ZIP không hợp lệ')
    parts=list(path.parts)
    if parts and parts[0]==str(task):parts.pop(0)
    if not parts:raise ValueError('Đường dẫn ZIP rỗng')
    return Path(*parts)

def descriptors(value):
    if isinstance(value,list):
        for x in value:yield from descriptors(x)
    elif isinstance(value,dict):
        if value.get('zipPath') and (value.get('url') or value.get('binaryUrl')):yield value
        for x in value.values():
            if isinstance(x,(dict,list)):yield from descriptors(x)

FOLDERS=('result','camera_image_0','camera_image_1','data','lidar_point_cloud_0')
DEFAULT_FOLDERS=('result','data')
def folder_selection(folders=None,include_raw=False):
    selected=list(FOLDERS if include_raw else DEFAULT_FOLDERS) if folders is None else folders
    if not isinstance(selected,(list,tuple)) or not selected or any(not isinstance(x,str) or x not in FOLDERS for x in selected):raise ValueError('Chọn ít nhất một thư mục backup hợp lệ')
    return [name for name in FOLDERS if name in selected]
def selected_file(name,task,folders):
    return name=='statistic.json' or any(p in folders for p in PurePosixPath(name).parts[:-1])

class Client:
    def __init__(self,settings,stop,notify,pause=None):
        self.settings=settings;self.base=settings['url'].strip().rstrip('/')
        if not re.match(r'^https?://',self.base):self.base='http://'+self.base
        self.stop=stop;self.notify=notify;self.pause=pause;self.paused_seconds=0;self.stage=""
        self.context=ssl.create_default_context() if settings.get("verify_tls",True) else ssl._create_unverified_context()
    def check(self):
        if self.stop.is_set():raise Stopped('Đã dừng; có thể tiếp tục ở lần chạy sau')
        if self.pause is not None and self.pause.is_set():
            start=time.monotonic()
            try:
                while self.pause.is_set():
                    if self.stop.wait(.1):raise Stopped('Đã dừng')
            finally:self.paused_seconds+=time.monotonic()-start
    def clock(self):return time.monotonic()-self.paused_seconds
    def wait(self,seconds):
        remaining=seconds
        while remaining>0:
            self.check();start=time.monotonic()
            if self.stop.wait(min(.2,remaining)):self.check()
            remaining-=time.monotonic()-start
    def api(self,method,path,payload=None,task=None):
        self.check();self.stage=method+' '+path.split('?')[0];headers={'Authorization':'Bearer '+self.settings['token'].removeprefix('Bearer ').strip(),'Content-Type':'application/json','User-Agent':'brycen-bpo3D/1.0'}
        if task is not None:headers['X-Current-Task-Id']=str(task)
        url=self.base+path;body=json.dumps(payload).encode() if payload is not None else None
        request=urllib.request.Request(url,body,headers,method=method)
        try:
            with urllib.request.urlopen(request,timeout=90,context=self.context) as r:data=json.load(r)
        except urllib.error.HTTPError as e:
            if is_network_error(e):raise NetworkError('API HTTP '+str(e.code)+' · '+path.split('?')[0]) from None
            raise APIError('API HTTP '+str(e.code)+' · '+path.split('?')[0],http_status=e.code) from None
        if not isinstance(data,dict):raise ValueError('API trả dữ liệu không hợp lệ')
        if data.get('code') not in (None,0,200,'0','200','OK','SUCCESS'):raise APIError(method+' '+path.split('?')[0]+' · '+str(data.get('message') or data.get('code')))
        return data
    def pages(self,path,method='GET',filters=None):
        output=[];seen=set();expected=None
        for page in range(1,10001):
            self.check();params={**(filters or {}),'pageNo':page,'pageSize':100}
            result=self.api(method,path+'?'+urllib.parse.urlencode(params) if method=='GET' else path,None if method=='GET' else params)
            records,total=parts_list(result.get('data'))
            if total is not None:expected=int(total)
            fresh=0
            for record in records:
                ident=record.get('id',record.get('taskId',record.get('projectId')))
                if ident is None:raise ValueError('API trả mục không có ID')
                key=str(ident)
                if key not in seen:seen.add(key);output.append(record);fresh+=1
            if expected is not None and len(output)>=expected:return output
            if not records:
                if expected is not None and len(output)<expected:raise ValueError('Danh sách chưa đủ so với tổng API: '+str(len(output))+'/'+str(expected))
                return output
            if not fresh:raise ValueError('API lặp lại trang; dừng để tránh backup thiếu Task')
        raise ValueError('Vượt giới hạn phân trang')
    def projects(self):return self.pages(self.settings.get('project_path') or '/api/annotation/project/findByPage','GET',{'isSearchTask':0})
    def tasks(self,project):
        ident=project.get('id',project.get('projectId'))
        path=self.settings.get('task_path') or '/api/annotation/project/getAllTasks'
        if path.rstrip('/').endswith('/getAllTasks'):
            # Request confirmed from the user's BRYCEN BPO 3D Network panel. This is not a paginated endpoint.
            data=self.api('GET',path+'?'+urllib.parse.urlencode({'projectId':ident})).get('data')
            if isinstance(data,dict) and isinstance(data.get('tasks'),list):data={'list':data['tasks'],'total':data.get('total')}
            if isinstance(data,dict) and isinstance(data.get('taskList'),list):data={'list':data['taskList'],'total':data.get('total')}
            raw,total=parts_list(data);rows=[];seen=set()
            for item in raw:
                if isinstance(item,dict):
                    task_id=item.get('taskId',item.get('id',item.get('value')));record=dict(item)
                else:task_id=item;record={}
                if task_id is None or not re.fullmatch(r'\d+',str(task_id)):raise ValueError('getAllTasks trả mục không xác định được Task ID; cần xem Preview của response')
                key=str(task_id)
                if key in seen:continue
                seen.add(key);record['id']=task_id;record.setdefault('taskId',task_id);rows.append(record)
            if total is not None and len(rows)!=int(total):raise ValueError('getAllTasks trả danh sách chưa đủ: '+str(len(rows))+'/'+str(total))
        else:
            rows=self.pages(path,self.settings.get('task_method','GET'),{'projectId':ident})
        for r in rows:
            if r.get('projectId') is not None and str(r['projectId'])!=str(ident):raise ValueError('Server trả Task thuộc project khác; kiểm tra API danh sách Task')
        expected=next((project[k] for k in ('taskCount','totalTaskCount','taskNum') if isinstance(project.get(k),int)),None)
        if expected is not None and len(rows)!=expected:raise ValueError('Số Task của project không khớp: '+str(len(rows))+'/'+str(expected))
        return rows
    def history(self,task):
        # Working Project Backup v1.8: this is an export job registry, not local download history.
        data=self.api('POST','/api/annotation/exportRecord/findByPage',{'pageNo':1,'pageSize':100,'taskId':str(task)},task)
        rows,_=parts_list(data.get('data'))
        return [r for r in rows if isinstance(r,dict) and (r.get('taskId') is None or str(r['taskId'])==str(task))]
    def export(self,task,checkpoint=None,save=None):
        checkpoint={} if checkpoint is None else checkpoint
        persist=lambda:save() if save else None
        def registry():
            try:return self.history(task)
            except Stopped:raise
            except Exception as error:
                if is_network_error(error):raise
                denied=(isinstance(error,APIError) and error.http_status==403) or any(t in str(error).casefold() for t in ('no access permission','permission denied','forbidden','access denied'))
                if not denied:raise
                self.notify(phase='Không đọc được bản ghi export',detail='Task '+str(task)+' · server từ chối quyền tra mã export; vẫn dùng mã trực tiếp nếu có')
                return None
        if checkpoint.get('response_task_mismatch'):raise ValueError('Export response thuộc Task khác; không chọn kết quả')
        # v1.3.1 could leave a sent request with neither serial, record ID nor a pre-export baseline.
        # An explicit retry may replace that unidentifiable request once, using the reference protocol.
        if checkpoint.get('requested') and not checkpoint.get('serial') and not checkpoint.get('record_id') and 'before' not in checkpoint and checkpoint.get('protocol')!='backup-v1.8':
            checkpoint['requested']=False;checkpoint['recovered_legacy']=True;persist()
            self.notify(phase='Khôi phục checkpoint export cũ',detail='Task '+str(task)+' · tạo yêu cầu mới theo cơ chế Backup v1.8')
        if not checkpoint.get('requested'):
            before=registry();checkpoint['before_known']=before is not None
            checkpoint['before']=[serial({'data':r}) for r in before] if before is not None else []
            checkpoint['protocol']='backup-v1.8';checkpoint['requested']=True;persist()
            try:
                result=self.api('POST','/api/annotation/exportRecord/export',{'zipName':str(task),'exportFolderType':'ARCHITECTURE','isExportRawData':False,'annotationFormatCode':'/export/basic-ai-lidar-fusion','annotationFormatName':'LiDAR Fusion format','isSavetoCloud':False,'isExportDataWithoutResult':True,'isOneTaskOneZip':True,'taskId':str(task)},task)
            except Exception as error:
                if not is_network_error(error):checkpoint['requested']=False;persist()
                raise
            data=result.get('data')
            if isinstance(data,dict) and data.get('taskId') is not None and str(data['taskId'])!=str(task):
                checkpoint['response_task_mismatch']=True;persist();raise ValueError('Export response thuộc Task khác; không chọn kết quả')
            checkpoint['serial']=serial(result)
            # Nested record wrappers are supported by the supplied OD-LD reference.
            wrappers=[data,result]
            if isinstance(data,dict):wrappers.extend([data.get('record'),data.get('exportRecord')])
            checkpoint['record_id']=next((str(v[k]) for v in wrappers if isinstance(v,dict) for k in ('exportRecordId','recordId','id') if v.get(k) is not None and not isinstance(v[k],(dict,list,bool))),None)
            checkpoint['response_shape']={'code':result.get('code'),'data_type':type(data).__name__,'data_fields':sorted(data) if isinstance(data,dict) else []}
            persist()
        code=checkpoint.get('serial');old=set(checkpoint.get('before',[]));record_id=checkpoint.get('record_id')
        for attempt in range(12):
            if code:break
            self.notify(phase='Đang lấy mã export',detail='Task '+str(task)+' · đối chiếu record ID/bản ghi mới như Backup v1.8');self.wait(3)
            rows=registry()
            if rows is None:
                raise ValueError('Task '+str(task)+': export chưa trả serialNumber và server từ chối tra bản ghi export để lấy mã. Đã xác định Task/project nhưng vẫn cần quyền API exportRecord/findByPage trên đúng server/Token; không chọn ZIP cũ.')
            matches=[r for r in rows if record_id is not None and any(str(r.get(k,''))==str(record_id) for k in ('id','recordId','exportRecordId'))]
            codes={serial({'data':r}) for r in matches}-{None}
            if len(codes)>1:raise ValueError('Có nhiều mã cho cùng record ID; không chọn ngẫu nhiên')
            if len(codes)==1:code=next(iter(codes))
            if not code and checkpoint.get('before_known','before' in checkpoint):
                fresh={serial({'data':r}) for r in rows}-{None}-old
                if len(fresh)>1:raise ValueError('Có nhiều export mới cùng Task; không chọn ngẫu nhiên')
                if len(fresh)==1:code=next(iter(fresh))
        if not code:raise ValueError('Chưa đối chiếu được mã export mới theo Backup v1.8; giữ checkpoint để tiếp tục, không dùng ZIP cũ')
        checkpoint['serial']=code;persist()
        start=self.clock()
        while self.clock()-start<7200:
            self.check();data=self.api('GET','/api/annotation/exportRecord/findExportRecordBySerialNumbers?serialNumbers='+urllib.parse.quote(code),task=task).get('data')
            rows=data if isinstance(data,list) else [data] if isinstance(data,dict) else []
            record=next((r for r in rows if isinstance(r,dict) and (r.get('serialNumber') is None or str(r['serialNumber'])==code) and (r.get('taskId') is None or str(r['taskId'])==str(task))),{})
            state=str(record.get('status','')).upper()
            if state in ('FAILED','ERROR'):raise ValueError('BRYCEN BPO 3D báo export thất bại')
            if state in ('COMPLETED','SUCCESS','READY'):
                url=record.get('fileUrl') or record.get('url') or record.get('filePath')
                if not url:raise ValueError('Export hoàn tất nhưng không có link ZIP')
                return urllib.parse.urljoin(self.base+'/',url)
            self.notify(phase='BRYCEN BPO 3D đang xuất ZIP',detail='Đã chờ '+str(int(self.clock()-start))+' giây · chưa có % từ server',percent=None);self.wait(3)
        raise TimeoutError('Chờ export quá 2 giờ')
    def download(self,url,path):
        self.check();self.stage='Tải file '+Path(path).name
        path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
        partial=path.with_name(path.name+'.part');meta_path=path.with_name(path.name+'.part.json');url=urllib.parse.urljoin(self.base+'/',url)
        if urllib.parse.urlsplit(url).scheme not in ('http','https'):raise ValueError('Link file không hợp lệ')
        headers={}
        if urllib.parse.urlsplit(url).netloc==urllib.parse.urlsplit(self.base).netloc:headers['Authorization']='Bearer '+self.settings['token'].removeprefix('Bearer ').strip()
        saved=json.loads(meta_path.read_text('utf8')) if meta_path.exists() else {}
        offset=partial.stat().st_size if partial.exists() and saved.get('url')==url else 0
        if offset and (saved.get('etag') or saved.get('modified')):
            headers['Range']='bytes='+str(offset)+'-';headers['If-Range']=saved.get('etag') or saved['modified']
        else:offset=0
        digest=hashlib.sha256()
        if offset:
            with partial.open('rb') as old:
                while True:
                    self.check();chunk=old.read(1048576)
                    if not chunk:break
                    digest.update(chunk)
        request=urllib.request.Request(url,headers=headers)
        try:response=urllib.request.urlopen(request,timeout=90,context=self.context)
        except urllib.error.HTTPError as e:
            if e.code==416 and offset and saved.get('total')==offset and e.headers.get('Content-Range')=='bytes */'+str(offset):
                os.replace(partial,path);meta_path.unlink(missing_ok=True);return {'size':offset,'sha256':digest.hexdigest()}
            raise
        with response:
            ranged=response.status==206
            if ranged:
                match=re.fullmatch(r'bytes (\d+)-(\d+)/(\d+)',response.headers.get('Content-Range',''))
                if not match or int(match[1])!=offset:
                    meta_path.unlink(missing_ok=True);raise NetworkError('Server trả khoảng byte không khớp')
                total=int(match[3]);current=response.headers.get('ETag') or response.headers.get('Last-Modified')
                if offset and current and current!=(saved.get('etag') or saved.get('modified')):
                    meta_path.unlink(missing_ok=True);raise NetworkError('File nguồn đã thay đổi khi tiếp tục')
            else:
                if offset:self.notify(phase='Server không hỗ trợ tải tiếp file này',detail='Tải lại riêng file hiện tại; giữ các file và Task đã xong')
                offset=0;digest=hashlib.sha256();total=int(response.headers.get('Content-Length') or 0)
            atomic_json(meta_path,{'url':url,'etag':response.headers.get('ETag'),'modified':response.headers.get('Last-Modified'),'total':total})
            count=offset
            with partial.open('ab' if ranged and offset else 'wb') as out:
                while True:
                    self.check();chunk=response.read(262144)
                    if not chunk:break
                    out.write(chunk);digest.update(chunk);count+=len(chunk)
                    self.notify(percent=round(count/total*100,1) if total else None,bytes=count,total_bytes=total)
                if total and count!=total:raise NetworkError('File tải thiếu dữ liệu')
        os.replace(partial,path);meta_path.unlink(missing_ok=True);return {'size':count,'sha256':digest.hexdigest()}

class Backup:
    def __init__(self,notify,state_root=None):
        self.stop=threading.Event();self.pause=threading.Event();self.notify=notify;self.report=None
        self.state_root=Path(state_root) if state_root is not None else Path(os.environ.get('APPDATA') or (Path.home()/'.config'))/'BRYCEN BPO 3D_Project_Backup'/'task_state'
    def state_path(self,folder):
        key=hashlib.sha256(os.path.normcase(str(Path(folder).resolve())).encode()).hexdigest()
        return self.state_root/key/'backup.json'
    def task(self,client,task,folder,server,project,include_raw=False,folders=None,asset_cache=None,refresh=False,raw_root=None,reuse_shared=True,canonical_paths=False):
        folders=folder_selection(folders,include_raw);include_raw=any(p not in DEFAULT_FOLDERS for p in folders)
        ident=str(task.get('id',task.get('taskId')))
        if not re.fullmatch(r'\d+',ident):raise ValueError('Task ID không hợp lệ')
        folder=Path(folder)/ident;folder.mkdir(parents=True,exist_ok=True)
        report_path=self.state_path(folder);legacy=folder/'backup.json';archive=report_path.parent/(ident+'.zip')
        from layout import RAW,canonical_relative
        raw_task=Path(raw_root).expanduser().resolve()/ident if raw_root is not None else None
        def normalize(path):return canonical_relative(path) if raw_task or canonical_paths else Path(path)
        def target_for(path):return (raw_task if raw_task and any(p in RAW for p in Path(path).parts[:-1]) else folder)/path
        shared_path=raw_task/'.raw_manifest.json' if raw_task else None
        shared=json.loads(shared_path.read_text('utf8')) if shared_path and shared_path.exists() else {'base':client.base,'task':ident,'files':{}}
        if shared.get('base','').rstrip('/')!=client.base.rstrip('/'):raise ValueError('PCD_Image/Task ID đã thuộc server khác; chọn thư mục gốc khác')
        source={'server':server,'base':client.base,'project':str(project),'task':ident}
        prior_path=report_path if report_path.exists() else legacy
        previous=json.loads(prior_path.read_text('utf8')) if prior_path.exists() else {}
        old_source=previous.get('source',{})
        if old_source and not old_source.get('project') and source['project'] and all(old_source.get(k)==source[k] for k in ('server','base','task')):
            previous=dict(previous,source=source)
        same=previous.get('source')==source
        force_raw_refresh=same and refresh and previous.get('status')=='complete' and asset_cache is None and (raw_task is None or not reuse_shared)
        if same and refresh and previous.get('status')=='complete':
            previous=dict(previous, status='refreshing', extraction_complete=False, assets_cached=False, export={}, archive=None)
        if previous and not same:raise ValueError('Thư mục Task đã thuộc nguồn khác')
        def clean_output():
            # Only clean management files from this tool after a verified successful backup.
            if same:
                for path in (folder/(ident+'.zip'),legacy,folder/'task.json'):
                    if path.is_file():path.unlink()
        required={p:meta for p,meta in previous.get('files',{}).items() if selected_file(p,ident,folders)}
        previous_folders=previous.get('folders') or list(FOLDERS if previous.get('include_raw',True) else DEFAULT_FOLDERS)
        compatible=set(folders)<=set(previous_folders)
        if same and compatible and previous.get('status')=='complete' and required:
            self.notify(phase='Kiểm tra bản backup đã có',detail='Đối chiếu kích thước và SHA-256',percent=None)
            if all(file_matches(target_for(p),meta,client.check) for p,meta in required.items()):
                migrated=dict(previous);migrated['files']={p:m for p,m in previous['files'].items() if p!=ident+'.zip'}
                migrated['task_info']=task;atomic_json(report_path,migrated)
                clean_output()
                if archive.exists():archive.unlink()
                return 'skipped'
        files=dict(required) if same else {}
        report={'raw_task_root':str(raw_task) if raw_task else None,'source':source,'task_info':task,'status':'running','include_raw':bool(include_raw),'folders':folders,'files':files,'started':datetime.datetime.now().isoformat(),
                'assets':dict(previous.get('assets',{})),'assets_cached':previous.get('assets_cached',False),
                'extraction_complete':previous.get('extraction_complete',False),'extracted_folders':previous.get('extracted_folders',[]),
                'export':dict(previous.get('export',{})),'archive':previous.get('archive') or previous.get('files',{}).get(ident+'.zip')}
        atomic_json(report_path,report)
        try:
            metadata_valid=all(file_matches(target_for(p),meta,client.check) for p,meta in required.items() if not any(x in ('camera_image_0','camera_image_1','lidar_point_cloud_0') for x in PurePosixPath(p).parts[:-1]))
            needs_archive=not report['extraction_complete'] or not report['assets_cached'] or not metadata_valid or not (set(folders)&set(DEFAULT_FOLDERS))<=set(report['extracted_folders'])
            if needs_archive:
                if not file_matches(archive,report['archive'],client.check):
                    old_archive=folder/(ident+'.zip')
                    if same and file_matches(old_archive,report['archive'],client.check):
                        archive.parent.mkdir(parents=True,exist_ok=True);shutil.move(str(old_archive),str(archive))
                    else:
                        self.notify(phase='Yêu cầu export',percent=None,detail='Task '+ident)
                        url=client.export(ident,checkpoint=report['export'],save=lambda:atomic_json(report_path,report));self.notify(phase='Đang tải ZIP tạm',percent=0,detail='Task '+ident)
                        report['archive']=client.download(url,archive);atomic_json(report_path,report)
                assets={};seen={};extracted=set()
                with zipfile.ZipFile(archive) as z:
                    for info in z.infolist():
                        client.check()
                        if info.is_dir():continue
                        rel=normalize(relative_name(info.filename,ident));key=rel.as_posix()
                        if key in ('backup.json','task.json',ident+'.zip') or key.endswith('.part'):raise ValueError('Tên file ZIP trùng file quản lý')
                        if key.casefold() in seen:raise ValueError('ZIP trùng tên file trên Windows: '+key)
                        seen[key.casefold()]=True
                        if rel.suffix.lower()=='.json':
                            doc=json.loads(z.read(info).decode('utf-8-sig'))
                            for d in descriptors(doc):
                                asset=normalize(relative_name(d['zipPath'],ident)).as_posix()
                                if not any(part in FOLDERS for part in PurePosixPath(asset).parts[:-1]):continue
                                url=urllib.parse.urljoin(client.base+'/',d.get('url') or d['binaryUrl'])
                                if asset in assets and assets[asset]!=url:raise ValueError('Hai URL khác nhau dùng chung đường dẫn: '+asset)
                                assets[asset]=url
                        if not selected_file(key,ident,folders):continue
                        extracted.add(key)
                        target=target_for(rel);target.parent.mkdir(parents=True,exist_ok=True);digest=hashlib.sha256();size=0
                        with z.open(info) as inp,target.with_name(target.name+'.part').open('wb') as out:
                            while True:
                                client.check();chunk=inp.read(262144)
                                if not chunk:break
                                out.write(chunk);digest.update(chunk);size+=len(chunk)
                        os.replace(target.with_name(target.name+'.part'),target);files[key]={'size':size,'sha256':digest.hexdigest()}
                # Remove only old managed metadata absent from the fresh export. Raw files are immutable.
                for old in list(files):
                    if any(p in DEFAULT_FOLDERS for p in PurePosixPath(old).parts[:-1]) and old not in extracted:
                        target_for(old).unlink(missing_ok=True);files.pop(old,None)
                report.update(assets=assets,assets_cached=True,extraction_complete=True,extracted_folders=[p for p in folders if p in DEFAULT_FOLDERS])
                atomic_json(report_path,report)
            assets={name:url for name,url in report['assets'].items() if any(part in folders for part in PurePosixPath(name).parts[:-1])}
            for index,(name,url) in enumerate(assets.items(),1):
                client.check();path=target_for(name);meta=files.get(name)
                is_raw=any(p in ('camera_image_0','camera_image_1','lidar_point_cloud_0') for p in PurePosixPath(name).parts[:-1])
                if raw_task and is_raw and reuse_shared:
                    from asset_cache import url_identity
                    saved=shared['files'].get(name,{})
                    if saved.get('url') and url_identity(saved['url'])==url_identity(url):meta=saved
                old_url=previous.get('assets',{}).get(name)
                if is_raw and old_url:
                    from asset_cache import url_identity
                    if force_raw_refresh or url_identity(old_url)!=url_identity(url):meta=None
                self.notify(phase='Tải dữ liệu gốc',detail=str(index)+'/'+str(len(assets))+' · '+name,asset=index,asset_total=len(assets),percent=0)
                valid=file_matches(path,meta,client.check)
                if raw_task and is_raw and valid and asset_cache:asset_cache.stats['existing']=asset_cache.stats.get('existing',0)+1
                if not valid:
                    reused=asset_cache.reuse(client.base,name,url,path,client.check) if asset_cache else None
                    files[name]=reused or client.download(url,path)
                    if asset_cache and not reused and any(p in ('camera_image_0','camera_image_1','lidar_point_cloud_0') for p in PurePosixPath(name).parts[:-1]):asset_cache.stats['downloaded']+=1
                if valid:files[name]={'size':meta['size'],'sha256':meta['sha256']}
                if raw_task and is_raw:
                    shared['files'][name]={**files[name],'url':url};atomic_json(shared_path,shared)
                if asset_cache:asset_cache.remember(client.base,name,url,path,files[name])
                atomic_json(report_path,report)
            report.update(status='complete',finished=datetime.datetime.now().isoformat(),asset_count=len(assets));atomic_json(report_path,report)
            clean_output()
            if archive.exists():archive.unlink()
            return 'complete'
        except Exception as e:
            if isinstance(e,zipfile.BadZipFile):report['archive']=None;report['extraction_complete']=False
            report.update(status='paused' if isinstance(e,Stopped) else 'error',error=str(e));atomic_json(report_path,report);raise
    def run(self,settings,destination,date,selection=None,include_raw=False,folders=None):
        folders=folder_selection(folders,include_raw);include_raw=any(p not in DEFAULT_FOLDERS for p in folders)
        if not re.fullmatch(r'\d{6}',date):raise ValueError('Ngày backup không hợp lệ')
        datetime.datetime.strptime(date,'%y%m%d')
        if not destination.strip():raise ValueError('Chưa chọn thư mục đích')
        root=Path(destination).expanduser().resolve()/date;root.mkdir(parents=True,exist_ok=True)
        report={'date':date,'include_raw':bool(include_raw),'folders':folders,'status':'running','projects':[],'tasks':[],'errors':[],'retry_queue':[],'retry_history':[]};self.report=report;reportpath=root/'backup_report.json'
        visited=set();retry_jobs=[]
        atomic_json(root/('run_'+datetime.datetime.now().strftime('%H%M%S_%f')+'.json'),{'date':date,'started':datetime.datetime.now().isoformat()})
        try:
            for server,cfg in settings.items():
                if not cfg.get('enabled'):continue
                if selection is not None and not any(key.startswith(server+':') for key in selection):continue
                client=Client(cfg,self.stop,self.notify,self.pause)
                self.notify(phase='Đang đọc danh sách project',detail=server,percent=None)
                try:projects=client.projects()
                except Stopped:raise
                except Exception as e:report['errors'].append({'server':server,'error':str(e)});continue
                for project in projects:
                    client.check();pid=str(project.get('id',project.get('projectId')))
                    if selection is not None and server+':'+pid not in selection:continue
                    visited.add(server+':'+pid)
                    name=project.get('name') or project.get('projectName') or ('Project_'+pid)
                    folder=root/safe_name(name);owner={'server':server,'base':client.base,'project':pid}
                    if (folder/'project.json').exists():
                        prior=json.loads((folder/'project.json').read_text('utf8'))
                        if prior.get('source')!=owner:folder=root/(safe_name(name)+'_'+server+'_'+safe_name(pid))
                    folder.mkdir(parents=True,exist_ok=True)
                    if (folder/'project.json').exists() and json.loads((folder/'project.json').read_text('utf8')).get('source')!=owner:raise ValueError('Trùng thư mục project thuộc nguồn khác')
                    atomic_json(folder/'project.json',{'source':owner,'metadata':project})
                    self.notify(project=name,server=server,phase='Đang đọc toàn bộ Task',detail='Project '+pid,percent=None)
                    try:tasks=client.tasks(project)
                    except Stopped:raise
                    except Exception as e:
                        report['errors'].append({'server':server,'project':pid,'error':str(e)});self.notify(phase='Lỗi lấy danh sách Task',detail=str(e));atomic_json(reportpath,report);continue
                    atomic_json(folder/'tasks.json',tasks);report['projects'].append({'server':server,'id':pid,'name':name,'task_count':len(tasks)})
                    for index,task in enumerate(tasks,1):
                        client.check();tid=str(task.get('id',task.get('taskId')))
                        self.notify(task=tid,index=index,count=len(tasks),phase='Chuẩn bị Task',percent=None,detail='')
                        try:
                            status=self.task(client,task,folder,server,pid,folders=folders)
                            report['tasks'].append({'server':server,'project':pid,'task':tid,'status':status});self.notify(phase='Task hoàn tất' if status=='complete' else 'Đã có backup đầy đủ — bỏ qua',percent=100)
                        except Stopped:raise
                        except Exception as e:
                            error={'server':server,'project':pid,'project_name':name,'task':tid,'stage':client.stage,'attempts':1,'error':str(e)}
                            if is_network_error(e):
                                report['retry_queue'].append(error);retry_jobs.append((client,task,folder,server,pid,name,error));self.notify(phase='Ghi nhớ Task lỗi mạng',detail='Task '+tid+' — thử lại sau khi hết lượt đầu',retry_pending=len(retry_jobs),percent=None)
                            else:report['errors'].append(error);self.notify(phase='Task lỗi',detail=str(e),percent=None)
                        atomic_json(reportpath,report)
            # One deferred retry round after every project/task in the first pass.
            for retry_index,(client,task,folder,server,pid,name,first_error) in enumerate(retry_jobs,1):
                client.check();tid=first_error['task']
                self.notify(server=server,project=name,task=tid,phase='Lượt thử lại Task lỗi mạng',detail=str(retry_index)+'/'+str(len(retry_jobs)),retry_pending=len(retry_jobs)-retry_index+1,percent=None)
                history={**first_error,'attempts':2}
                try:
                    status=self.task(client,task,folder,server,pid,folders=folders)
                    report['tasks'].append({'server':server,'project':pid,'task':tid,'status':status,'retried':True});history['status']='recovered'
                except Stopped:raise
                except Exception as e:
                    error={**first_error,'stage':client.stage,'attempts':2,'error':str(e)};report['errors'].append(error);history.update(status='failed',error=str(e))
                    self.notify(phase='Task vẫn lỗi sau thử lại',detail='Task '+tid+' · '+str(e),percent=None)
                report['retry_history'].append(history);report['retry_queue'].remove(first_error);atomic_json(reportpath,report)
            self.notify(retry_pending=0)
            if selection is not None:
                for missing in sorted(set(selection)-visited):report['errors'].append({'project':missing,'error':'Project đã chọn không còn xuất hiện hoặc không đọc được từ server'})
            report['status']='complete' if not report['errors'] else 'incomplete'
        except Stopped:report['status']='paused'
        except Exception as e:report['status']='error';report['errors'].append({'error':str(e)})
        finally:
            atomic_json(reportpath,report);write_errors(root/'backup_errors.csv',report['errors'])
        return report
