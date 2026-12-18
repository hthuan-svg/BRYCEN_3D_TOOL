"""Persist explicit track review marks independently of the imported frame index."""
import datetime
import copy
import math
import threading
from pathlib import Path
import json
from backup import atomic_json

AI_CLASSES = frozenset(('Car','Truck','Police_Car','Ambulance','Fire_Engine','Other_Emergency',
                        'Motorcyclist','Police_Motorcycle','Motorcycle_emergency','Cyclist','Pedestrian','Police'))


def nearest_tag_subset(weights, percent):
    """Exact whole-ID subset closest to the requested tag total.

    Bitsets enumerate reachable totals; block checkpoints bound reconstruction
    storage. Equal distances prefer more tags, equal subsets prefer earlier IDs.
    Zero-tag IDs stay in the retained set.
    """
    if percent == 100:
        return set(range(len(weights)))
    divisor=math.gcd(*weights) if weights else 1
    divisor=divisor or 1
    scaled=[w//divisor for w in weights]
    reachable=1;checkpoints=[];block=64
    for i,w in enumerate(scaled):
        if i%block==0:checkpoints.append(reachable)
        reachable |= reachable << w
    numerator=sum(scaled)*percent
    floor=numerator//100;ceil=(numerator+99)//100
    lower=(reachable & ((1 << (floor+1))-1)).bit_length()-1
    upper_bits=reachable >> ceil
    upper=ceil+(upper_bits & -upper_bits).bit_length()-1
    goal=min((lower,upper),key=lambda s:(abs(100*s-numerator),-s))
    kept={i for i,w in enumerate(weights) if not w}
    for start in reversed(range(0,len(scaled),block)):
        end=min(start+block,len(scaled));prefix=[checkpoints[start//block]]
        for w in scaled[start:end]:prefix.append(prefix[-1] | (prefix[-1] << w))
        for i in range(end-1,start-1,-1):
            if not (prefix[i-start] >> goal)&1:
                kept.add(i);goal-=scaled[i]
    return kept


def mark_clock():
    local=datetime.datetime.now().astimezone()
    return local.astimezone(datetime.timezone.utc).isoformat(),local.strftime('%Y/%m/%d')


class ReviewStore:
    def __init__(self, path):
        self.path = Path(path)
        self.lock = threading.RLock()

    def _load(self):
        if not self.path.exists(): return {'version': 1, 'scenes': {}}
        value = json.loads(self.path.read_text('utf8'))
        if value.get('version') != 1 or not isinstance(value.get('scenes'), dict):
            raise ValueError('File lưu dấu kiểm không hợp lệ; giữ nguyên file để khôi phục')
        return value

    def checked(self, key):
        with self.lock:
            return sorted(self._load()['scenes'].get(key, {}).get('checked', {}))

    def set_checked(self, key, track, checked):
        if not isinstance(checked, bool): raise ValueError('Dấu kiểm phải là true/false')
        with self.lock:
            value = self._load()
            marks = value['scenes'].setdefault(key, {'checked': {}})['checked']
            if checked:
                marks[track['id']] = dict(label=track['label'], **{'class': track['class']},
                                         checked_at=datetime.datetime.now(datetime.timezone.utc).isoformat())
            else:
                marks.pop(track['id'], None)
            atomic_json(self.path, value)

    @staticmethod
    def track_key(track):
        return json.dumps([track['class'],str(track['label'])],ensure_ascii=False,separators=(',',':'))

    def scene_state(self, scene):
        """Carry unchanged tracks across daily copies; edited tracks need a new check."""
        with self.lock:
            value=self._load();key=scene.get('logical_review_key',scene['review_key'])
            document=value['scenes'].setdefault(key,{'checked':{}});target=document['checked'];changed_file=False
            # v1.1 migration is possible only from the exact original physical scene.
            legacy=value['scenes'].get(scene['review_key'],{}).get('checked',{}) if key!=scene['review_key'] and scene['review_key'] not in document.get('legacy_migrated',[]) else {}
            for track in scene['tracks']:
                tk=self.track_key(track)
                if track['id'] in legacy and tk not in target:
                    target[tk]={**legacy[track['id']], 'fingerprint':track.get('fingerprint')};changed_file=True
            if legacy:
                document.setdefault('legacy_migrated',[]).append(scene['review_key']);changed_file=True
            sampling=document.get('tag_sampling',{})
            if sampling.get('ignore_ai') and 'ai_skipped_ids' in sampling:
                old_scope=sampling.get('scope_ids');automatic=sampling.get('auto',{});excluded=0
                for track in scene['tracks']:
                    tk=self.track_key(track)
                    if track['class'] not in AI_CLASSES or (old_scope is not None and track['id'] not in old_scope and tk not in automatic):continue
                    target.pop(tk,None);document.get('skipped',{}).pop(tk,None);automatic.pop(tk,None);excluded+=1
                sampling.pop('ai_skipped_ids',None);sampling['ai_excluded_ids']=excluded;changed_file=True
            if changed_file:atomic_json(self.path,value)
            checked=[];skipped=[];changed=[]
            for track in scene['tracks']:
                saved=target.get(self.track_key(track))
                if saved:
                    if saved.get('fingerprint')==track.get('fingerprint'):checked.append(track['id'])
                    else:changed.append(track['id'])
                elif any(v.get('label')==str(track['label']) for v in target.values()):changed.append(track['id'])
            skip_target=document.get('skipped',{})
            for track in scene['tracks']:
                saved=skip_target.get(self.track_key(track))
                if saved:
                    if saved.get('fingerprint')==track.get('fingerprint') and track['id'] not in checked:skipped.append(track['id'])
                    elif track['id'] not in changed:changed.append(track['id'])
                elif any(v.get('label')==str(track['label']) for v in skip_target.values()) and track['id'] not in changed:changed.append(track['id'])
            return {'checked':checked,'skipped':skipped,'changed':changed}

    def set_scene_checked(self, scene, track, checked):
        if not isinstance(checked,bool):raise ValueError('Dấu kiểm phải là true/false')
        self.set_scene_status(scene,track,'checked' if checked else 'unmarked')

    def set_scene_status(self, scene, track, status):
        if status not in ('checked','skipped','unmarked'):raise ValueError('Trạng thái ID không hợp lệ')
        with self.lock:
            value=self._load();key=scene.get('logical_review_key',scene['review_key'])
            document=value['scenes'].setdefault(key,{'checked':{}});tk=self.track_key(track)
            document.get('tag_sampling',{}).get('auto',{}).pop(tk,None)
            for category in ('checked','skipped'):
                marks=document.setdefault(category,{})
                for old in list(marks):
                    if old==tk or marks[old].get('label')==str(track['label']):marks.pop(old,None)
            if status!='unmarked':
                stamp,day=mark_clock()
                document[status][tk]=dict(label=str(track['label']),**{'class':track['class']},fingerprint=track.get('fingerprint'),checked_at=stamp,status_day=day)
            atomic_json(self.path,value)

    def status_details(self, scene):
        with self.lock:
            valid=self.scene_state(scene);key=scene.get('logical_review_key',scene['review_key'])
            document=self._load()['scenes'].get(key,{})
            result={}
            for category in ('checked','skipped'):
                ids=set(valid[category])
                for track in scene['tracks']:
                    if track['id'] not in ids:continue
                    saved=document.get(category,{}).get(self.track_key(track),{})
                    day=saved.get('status_day','');stamp=saved.get('checked_at','')
                    if not day and stamp:
                        try:day=datetime.datetime.fromisoformat(stamp).astimezone().strftime('%Y/%m/%d')
                        except (TypeError,ValueError):pass
                    result[track['id']]={'status':category,'changed_at':stamp,'day':day}
            return result

    def sampling_state(self, scene):
        with self.lock:
            key=scene.get('logical_review_key',scene['review_key'])
            saved=self._load()['scenes'].get(key,{}).get('tag_sampling',{})
            return {k:v for k,v in saved.items() if k!='auto'} or {'percent':100}

    def set_tag_percentage(self, scene, percent, ignore_ai=False, ids=None):
        if type(percent) is not int or percent<5 or percent>100 or percent%5:
            raise ValueError('Tag percentage must be 5, 10, ... 100.')
        if type(ignore_ai) is not bool:
            raise ValueError('Invalid AI sampling option.')
        known={t['id'] for t in scene['tracks']}
        if ids is not None and (not isinstance(ids,list) or any(not isinstance(i,str) or i not in known for i in ids)):
            raise ValueError('Invalid sampling ID list; reopen the scene.')
        selected=set(ids) if ids is not None else known
        scope=[t for t in scene['tracks'] if t['id'] in selected]
        scope_keys={self.track_key(t) for t in scope}
        with self.lock:
            self.scene_state(scene)
            value=self._load();key=scene.get('logical_review_key',scene['review_key'])
            document=value['scenes'].setdefault(key,{'checked':{}})
            checked=document.setdefault('checked',{});skipped=document.setdefault('skipped',{})
            previous_marks={category:copy.deepcopy(document[category]) for category in ('checked','skipped')}
            # Only restore prior automatic skips inside the requested ID scope.
            automatic=copy.deepcopy(document.get('tag_sampling',{}).get('auto',{}))
            for tk,previous in list(automatic.items()):
                if tk not in scope_keys:continue
                automatic.pop(tk,None)
                if not skipped.get(tk,{}).get('tag_auto'):continue
                skipped.pop(tk,None)
                for category in ('checked','skipped'):
                    if previous.get(category) is not None:
                        document[category][tk]=previous[category]
            ai=[t for t in scope if ignore_ai and t['class'] in AI_CLASSES]
            # Excluded AI stays unmarked, not checked or skipped.
            for track in ai:
                tk=self.track_key(track)
                checked.pop(tk,None);skipped.pop(tk,None);automatic.pop(tk,None)
            tracks=[t for t in scope if not ignore_ai or t['class'] not in AI_CLASSES]
            weights=[len(set(t.get('frames',[]))) for t in tracks]
            total=sum(weights);kept=nearest_tag_subset(weights,percent)
            stamp,day=mark_clock()
            for i,track in enumerate(tracks):
                if i in kept:continue
                tk=self.track_key(track)
                if skipped.get(tk,{}).get('fingerprint')==track.get('fingerprint') and tk in skipped:
                    continue
                automatic[tk]={category:copy.deepcopy(document[category].get(tk)) for category in ('checked','skipped')}
                checked.pop(tk,None)
                skipped[tk]=dict(label=str(track['label']),**{'class':track['class']},fingerprint=track.get('fingerprint'),checked_at=stamp,tag_auto=True)
            for category in ('checked','skipped'):
                for tk,mark in document[category].items():
                    previous=previous_marks[category].get(tk)
                    if previous and previous.get('fingerprint')==mark.get('fingerprint'):
                        for field in ('checked_at','status_day'):
                            if field in previous:mark[field]=previous[field]
                    elif tk in scope_keys:
                        mark['checked_at']=stamp;mark['status_day']=day
            document['tag_sampling']={'percent':percent,'total_tags':total,'kept_tags':sum(weights[i] for i in kept),
                                      'kept_ids':len(kept),'total_ids':len(tracks),'ignore_ai':ignore_ai,
                                      'scope_ids':ids,'ai_excluded_ids':len(ai),'basis':'tags','auto':automatic}
            atomic_json(self.path,value)
            return {'tag_sampling':self.sampling_state(scene),'status_details':self.status_details(scene),**self.scene_state(scene)}
