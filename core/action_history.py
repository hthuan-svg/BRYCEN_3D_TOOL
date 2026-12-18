"""Bounded, session-scoped Undo/Redo over trusted server snapshots."""
import copy
import json
import threading
from collections import OrderedDict


class ActionHistory:
    def __init__(self, limit=60, max_bytes=32*1024*1024, max_sessions=4):
        self.limit=limit;self.max_bytes=max_bytes;self.max_sessions=max_sessions
        self.lock=threading.RLock();self.sessions=OrderedDict()

    def _get(self,key):
        state=self.sessions.setdefault(key,{'entries':[],'cursor':0,'sequence':0})
        self.sessions.move_to_end(key)
        while len(self.sessions)>self.max_sessions:self.sessions.popitem(last=False)
        return state

    def info(self,key):
        state=self._get(key);rows=state['entries'];cursor=state['cursor']
        return dict(undo=cursor,redo=len(rows)-cursor,sequence=state['sequence'],
                    undo_kind=rows[cursor-1]['kind'] if cursor else None,
                    redo_kind=rows[cursor]['kind'] if cursor<len(rows) else None,
                    undo_annotation=rows[cursor-1]['annotation_safe'] if cursor else False,
                    redo_annotation=rows[cursor]['annotation_safe'] if cursor<len(rows) else False,
                    session=key[0],scene=key[1])

    def record(self,key,kind,before,after,read,restore):
        state=self._get(key)
        if before==after:return self.info(key)
        rows=state['entries'][:state['cursor']]
        size=len(json.dumps([before,after],ensure_ascii=False).encode())
        if size>self.max_bytes:rows=[]
        else:
            content=lambda issues:[{k:v for k,v in issue.items() if k not in ('fixed','approved','history')} for issue in issues]
            safe=kind=='error.status' and content(before)==content(after)
            rows.append(dict(kind=kind,before=copy.deepcopy(before),after=copy.deepcopy(after),read=read,restore=restore,size=size,annotation_safe=safe))
            while len(rows)>self.limit or sum(r['size'] for r in rows)>self.max_bytes:rows.pop(0)
        state.update(entries=rows,cursor=len(rows),sequence=state['sequence']+1)
        return self.info(key)

    def step(self,key,direction,status_only=False):
        with self.lock:
            state=self._get(key);cursor=state['cursor'];undo=direction=='undo'
            if direction not in ('undo','redo'):raise ValueError('Undo/Redo không hợp lệ.')
            if (undo and not cursor) or (not undo and cursor==len(state['entries'])):
                raise ValueError('Không còn thao tác để Undo/Redo.')
            row=state['entries'][cursor-1 if undo else cursor]
            if status_only and not row['annotation_safe']:
                raise ValueError('Chuyển sang Review để Undo/Redo thao tác này.')
            expected=row['after' if undo else 'before'];target=row['before' if undo else 'after']
            if row['read']()!=expected:
                raise ValueError('Dữ liệu đã thay đổi. Không Undo/Redo để tránh ghi đè.')
            value=row['restore'](copy.deepcopy(target))
            state['cursor']+=-1 if undo else 1;state['sequence']+=1
            return dict(kind=row['kind'],value=value,history=self.info(key))
