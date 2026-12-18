"""Portable per-scene work ledger. One tag = one object in one frame."""
import datetime as dt
import hashlib
import json
import re
from pathlib import Path

from review_error_storage import atomic_json, file_lock
from core.work_config import load_config

LOCATIONS = ('VN_A', 'VN_C', 'VN_SC', 'SP', 'JP', 'PL')


def work_day(now=None):
    local = now or dt.datetime.now().astimezone()
    return (local + dt.timedelta(minutes=1440-load_config()['boundary_minutes'])).date().isoformat()


class WorkInfo:
    def __init__(self, root):
        self.root = Path(root)
        self.data_root = self.root / '00.Data'
        self.path = self.data_root / 'bpo3d_work_info.json'
        self.text_path = self.data_root / 'bpo3d_work_info.txt'
        self.previous_data_path = self.root / 'Data' / 'bpo3d_work_info.json'
        self.previous_data_text_path = self.root / 'Data' / 'bpo3d_work_info.txt'
        self.legacy_path = self.root / 'bpo3d_work_info.json'
        self.legacy_text_path = self.root / 'bpo3d_work_info.txt'

    @staticmethod
    def inventory(scene):
        return {(int(frame), str(obj['id'])): {'label': str(obj.get('label', obj['id'])), 'class': obj['class']}
                for frame, entry in scene.get('frames', {}).items() for obj in entry.get('objects', [])}

    def _load(self):
        self._migrate_legacy()
        if not self.path.exists():
            return {'schema': 'brycen-bpo3d-work-info', 'version': 2, 'objects': {},
                    'boundary_local_hour': 15, 'sessions': {}, 'tags': {}, 'review': {}, 'legacy': []}
        data = json.loads(self.path.read_text(encoding='utf8'))
        if data.get('schema') != 'brycen-bpo3d-work-info' or data.get('version') not in (1,2):
            raise ValueError('Unsupported work-info schema')
        if data['version']==1:
            data['version']=2;data['objects']={}
            for r in data['tags'].values():
                r.update(added=r.get('action')=='add',deleted=r.get('action')=='delete',edited=r.get('action')=='edit',provenance_unknown=True)
        return data

    def _migrate_legacy(self):
        sources = (
            (self.previous_data_path, self.previous_data_text_path),
            (self.legacy_path, self.legacy_text_path),
        )
        if self.path.exists() or not any(source.is_file() for source, _ in sources):
            return
        with file_lock(self.path):
            if self.path.exists():
                return
            for source, text_source in sources:
                if not source.is_file():
                    continue
                with file_lock(source):
                    if self.path.exists():
                        return
                    if not source.is_file():
                        continue
                    try:
                        self.path.parent.mkdir(parents=True, exist_ok=True)
                        source.replace(self.path)
                        if text_source.is_file() and not self.text_path.exists():
                            text_source.replace(self.text_path)
                    except OSError as error:
                        raise ValueError(f'Cannot move work-info files into {self.data_root}: {error}') from error
                    return

    @staticmethod
    def _identity(account):
        location, sep, name = str(account).partition(' · ')
        return (location if sep and location in LOCATIONS else 'Other', name if sep else str(account))

    def _save(self, data):
        config=load_config()
        if data.get('day_boundary') and data['day_boundary']!=config['day_boundary']:
            data.setdefault('config_history',[]).append({'at':dt.datetime.now().astimezone().isoformat(timespec='seconds'),'from':data['day_boundary'],'to':config['day_boundary']})
        data.update(config);data.pop('boundary_local_hour',None)
        data['updated_at'] = dt.datetime.now().astimezone().isoformat(timespec='seconds')
        atomic_json(self.path, data, indent=None)
        # The JSON is authoritative. TXT is a readable export regenerated on demand.
        self._text(data)

    def ensure(self, legacy_state=None, legacy_tags=None):
        with file_lock(self.path):
            if self.path.exists():
                return
            data = self._load()
            for session_id, record in (legacy_state or {}).items():
                if record.get('root') == str(self.root.resolve()):
                    data['legacy'].append({'session_id': session_id, **{k: record.get(k) for k in ('date', 'account', 'mode', 'seconds')}})
            for record in (legacy_tags or {}).values():
                if record.get('root') == str(self.root.resolve()):
                    data['legacy'].append({k: record.get(k) for k in ('date', 'account', 'mode', 'add', 'edit', 'delete')})
            self._save(data)

    def record_time(self, session, revision, seconds, account, mode, days):
        if not isinstance(session, str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', session):
            raise ValueError('Invalid work session')
        if type(revision) is not int or revision < 1 or type(seconds) is not int or not 0 <= seconds <= 604800:
            raise ValueError('Invalid work time')
        if mode not in ('Review', 'Annotation') or not account:
            raise ValueError('Invalid work identity')
        if not isinstance(days, dict) or not days or len(days) > 32:
            raise ValueError('Invalid work-day slices')
        for day, ms in days.items():
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day) or type(ms) is not int or not 0 <= ms <= 604801000:
                raise ValueError('Invalid work-day slice')
            dt.date.fromisoformat(day)
        if abs(sum(days.values()) - seconds * 1000) > 1000:
            raise ValueError('Work-day slices do not match elapsed time')
        with file_lock(self.path):
            data = self._load()
            old = data['sessions'].get(session)
            if old:
                if (old['account'], old['mode']) != (account, mode):
                    raise ValueError('Work session identity changed')
                if revision <= old['revision']:
                    return
                if any(days.get(day, 0) < ms for day, ms in old['days'].items()):
                    raise ValueError('Work time cannot decrease')
            data['sessions'][session] = {'account': account, 'mode': mode, 'days': days, 'revision': revision}
            # A still-open browser can resume the very same session after an upgrade/restart.
            data['legacy'] = [r for r in data['legacy'] if r.get('session_id') != session]
            self._save(data)

    def record_legacy_time(self, session, revision, seconds, account, mode):
        """Compatibility for old clients without active-time slices (receipt-day attribution)."""
        with file_lock(self.path):
            data = self._load()
            previous = data['sessions'].get(session, {})
            days = dict(previous.get('days', {}))
            if type(seconds) is not int or seconds < 0:
                raise ValueError('Invalid work time')
            key = work_day()
            days[key] = days.get(key, 0) + max(0, seconds * 1000 - sum(days.values()))
            self.record_time(session, revision, seconds, account, mode, days)

    @staticmethod
    def _seed_objects(data,scene):
        created={(r['frame'],r['id']):r for r in data['tags'].values() if r.get('added')}
        for frame, entry in scene.get('frames',{}).items():
            for obj in entry.get('objects',[]):
                key=json.dumps([int(frame),str(obj['id'])])
                prior=created.get((int(frame),str(obj['id'])))
                data['objects'].setdefault(key,{'id':str(obj['id']),'frame':int(frame),'label':str(obj['label']),'class':obj['class'],'creator':prior['account'] if prior else None,'initial':not bool(prior),'present':True})

    def baseline(self, scene):
        with file_lock(self.path):
            data=self._load()
            self._seed_objects(data,scene)
            data['baseline_initialized']=True
            self._save(data)

    def annotations(self, before, after, account, aliases=None, now=None):
        day=work_day(now)
        with file_lock(self.path):
            data=self._load()
            deletion_index={}
            has_restores=any(
                ident not in before.get(frame,{})
                for frame,objects in after.items()
                for ident in objects
            )
            if has_restores:
                for record in data['tags'].values():
                    if record['date']==day and record.get('deleted'):
                        deletion_index.setdefault((record['frame'],record['id']),[]).append(record)
            for frame in before.keys() | after.keys():
                old,new=before.get(frame,{}),after.get(frame,{})
                for ident in old.keys() | new.keys():
                    if old.get(ident)==new.get(ident):continue
                    key=json.dumps([frame,str(ident)])
                    obj=json.loads(new.get(ident) or old[ident])
                    origin=data['objects'].get(key)
                    if origin is None:
                        origin={'id':str(ident),'frame':frame,'label':str(obj.get('label',ident)),'class':obj.get('class',''),'creator':None if ident in old else account,'initial':ident in old,'present':ident in old}
                        data['objects'][key]=origin
                    daily_key=json.dumps([day,account,frame,ident],ensure_ascii=False)
                    r=data['tags'].setdefault(daily_key,{'date':day,'account':account,'frame':frame,'id':str(ident),'label':str(obj.get('label',ident)),'class':obj.get('class',''),'added':False,'deleted':False,'edited':False,'before_hash':hashlib.sha256(old[ident].encode()).hexdigest() if ident in old else None})
                    if ident not in new:
                        r['deleted']=True
                        r['action']='delete'
                    else:
                        if ident not in old:
                            # Restore an external tag (Undo deletion) is not a new drawing.
                            if origin['creator']==account:r['added']=True
                            for prior in deletion_index.get((frame,str(ident)),()):prior['deleted']=False
                            r['deleted']=False
                        elif origin['creator']!=account:
                            r['edited']=hashlib.sha256(new[ident].encode()).hexdigest()!=r.get('before_hash')
                        r['action']='add' if r['added'] else 'edit'
                    origin.update(present=ident in new,label=str(obj.get('label',ident)),**{'class':obj.get('class','')})
                    r.update(label=origin['label'],**{'class':origin['class']})
            rename_records={}
            if aliases:
                for key,r in data['tags'].items():
                    if r['date']==day and r['account']==account:rename_records.setdefault((r['frame'],r['id']),[]).append(key)
            for source,target in (aliases or {}).items():
                for frame in before.keys() | after.keys():
                    old_key=json.dumps([frame,source]);new_key=json.dumps([frame,target])
                    if old_key in data['objects'] and new_key in data['objects']:
                        original=data['objects'].pop(old_key);data['objects'][new_key].update(creator=original['creator'],initial=original['initial'])
                        prior_added=False;prior_edited=False
                        for key in rename_records.get((frame,source),()):
                            prior=data['tags'].pop(key,None)
                            if prior:prior_added=prior_added or prior.get('added',False);prior_edited=prior_edited or prior.get('edited',False)
                        r=data['tags'].get(json.dumps([day,account,frame,target],ensure_ascii=False))
                        if r:r.update(added=prior_added,deleted=False,edited=prior_edited or original['creator']!=account,action='add' if prior_added else 'edit')
            self._save(data)

    def review(self, scene, before, after, account, now=None):
        before = {key: set(before.get(key, [])) for key in ('checked', 'skipped')}
        after = {key: set(after.get(key, [])) for key in ('checked', 'skipped')}
        changed = (before['checked'] ^ after['checked']) | (before['skipped'] ^ after['skipped'])
        if not changed:
            return
        with file_lock(self.path):
            data = self._load()
            for track in scene['tracks']:
                ident = track['id']
                if ident not in changed:
                    continue
                # An Admin transfer may divide one track's credit across people.
                # A subsequent real status change replaces every old slice.
                for key in [k for k, r in data['review'].items() if str(r['id']) == str(ident)]:
                    del data['review'][key]
                data['review'][ident] = {'id': ident, 'label': str(track['label']), 'class': track['class'],
                                        'frames': list(track['frames']), 'date': work_day(now), 'account': account,
                                        'status': 'checked' if ident in after['checked'] else 'skipped' if ident in after['skipped'] else 'unmarked'}
            self._save(data)

    def report(self,scene=None):
        data = self._load()  # Atomic JSON replacement makes lock-free reads safe, including view-only shares.
        if scene is not None:self._seed_objects(data,scene)
        from core.work_info_edit import edit_rows
        admin_rows = edit_rows(data)
        # Corrections are separate from monotonic active timer sessions.
        for key, ms in data.pop('admin_time_adjustments', {}).items():
            account, day = json.loads(key)
            data['sessions']['admin-time:' + key] = {'account': account, 'mode': 'Admin', 'days': {day: ms}, 'revision': 1}
        visible = {(r['account'], r['day']) for r in admin_rows}
        deleted = {tuple(key) for key in data.get('admin_deleted_rows', [])}
        if deleted:
            for key, record in list(data['sessions'].items()):
                record['days'] = {day: ms for day, ms in record['days'].items()
                                  if (record['account'], day) not in deleted or (record['account'], day) in visible}
                if not record['days']:del data['sessions'][key]
        return {**data, 'admin_edit_rows': admin_rows, 'file': str(self.path), 'text_file': str(self.text_path), 'work_day': work_day(),
                **({'current_tags': len(self.inventory(scene))} if scene is not None else {}), **load_config()}

    def time_summary(self):
        data = self._load()
        sessions = dict(data.get('sessions', {}))
        for key, milliseconds in data.get('admin_time_adjustments', {}).items():
            account, day = json.loads(key)
            sessions['admin-time:' + key] = {
                'account': account, 'mode': 'Admin', 'days': {day: milliseconds},
            }
        deleted = {tuple(key) for key in data.get('admin_deleted_rows', [])}
        if deleted:
            visible = {
                (record['account'], record['day'])
                for record in self.rows(data)
            }
            for record in sessions.values():
                record['days'] = {
                    day: milliseconds for day, milliseconds in record.get('days', {}).items()
                    if (record['account'], day) not in deleted
                    or (record['account'], day) in visible
                }
        total_milliseconds = sum(
            milliseconds
            for record in sessions.values()
            for milliseconds in record.get('days', {}).values()
        )
        legacy = data.get('legacy', [])
        total_seconds = int(total_milliseconds / 1000) + sum(
            record.get('seconds', 0) or 0
            for record in legacy
        )
        dates = [
            day for record in sessions.values()
            for day in record.get('days', {})
        ]
        dates.extend(
            record['date'] for record in legacy
            if record.get('date')
        )
        return {'total_seconds': total_seconds, 'first_date': min(dates, default='')}

    @staticmethod
    def rows(data):
        rows = {}
        def row(account, day):
            return rows.setdefault((account, day), {'seconds': 0, 'tags': set(), 'skip_tags': set(), 'skip_ids': set(), 'adds':set(),'deletes':set(),'edits':set(),'checked':set()})
        for record in data['sessions'].values():
            for day, ms in record['days'].items():
                row(record['account'], day)['seconds'] += ms / 1000
        for record in data['tags'].values():
            dest=row(record['account'],record['date']);key=(record['frame'],record['id'])
            for flag,column in [('added','adds'),('deleted','deletes'),('edited','edits')]:
                if record.get(flag,record['action']=={'added':'add','deleted':'delete','edited':'edit'}[flag]):dest[column].add(key)
            if record['action'] != 'delete':
                row(record['account'], record['date'])['tags'].add((record['frame'], record['id']))
        for record in data['review'].values():
            dest = row(record['account'], record['date'])
            keys = {(frame, record['id']) for frame in record['frames']}
            if record['status'] == 'checked':
                dest['tags'].update(keys);dest['checked'].update(keys)
            elif record['status'] == 'skipped':
                dest['skip_tags'].update(keys)
                dest['skip_ids'].add(record['label'])
        for key, ms in data.get('admin_time_adjustments', {}).items():
            account, day = json.loads(key)
            row(account, day)['seconds'] += ms / 1000
        deleted = {tuple(key) for key in data.get('admin_deleted_rows', [])}
        return {key: value for key, value in rows.items() if not (
            key in deleted and round(value['seconds'] * 1000) <= 0 and not any(value[column]
            for column in ('tags', 'skip_tags', 'adds', 'deletes', 'edits', 'checked')))}

    def _text(self, data):
        rows = self.rows(data)
        lines = ['Work-day boundary (local): '+load_config()['day_boundary'],
                 'Date\tLocation\tName\tNew\tDelete\tEdit\tChecked tags\tSkip tags\tProduction\tMinutes\tSkip IDs']
        production={}
        for (account, day), row in sorted(rows.items()):
            location, name = self._identity(account)
            clean = lambda s: str(s).replace('\t', ' ').replace('\r', ' ').replace('\n', ' ')
            delta=len(row['adds'])-len(row['deletes']) if location=='VN_A' else len(row['checked'])+len(row['skip_tags'])
            production[account]=production.get(account,0)+delta
            lines.append('\t'.join(map(clean, [day, location,location.replace('_','')+'_'+name,len(row['adds']),len(row['deletes']),len(row['edits']),len(row['checked']),len(row['skip_tags']),delta if location=='VN_A' else production[account],f"{row['seconds']/60:.2f}", ', '.join(sorted(row['skip_ids']))])))
        if data.get('legacy'):
            lines.extend(['', 'Legacy totals (original calendar dates, no ID/class detail):', json.dumps(data['legacy'], ensure_ascii=False)])
        if data.get('admin_history'):
            lines.extend(['', 'Admin transfer audit (portable; source JSON contains per-frame details):'])
            for entry in data['admin_history']:
                lines.append(json.dumps(entry, ensure_ascii=False))
        temporary = self.text_path.with_suffix('.txt.tmp')
        temporary.write_text('\n'.join(lines) + '\n', encoding='utf8')
        temporary.replace(self.text_path)
