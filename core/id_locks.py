"""Attribute-only ID locks and scene overrides for persistent class preferences."""
from pathlib import Path
import json
from review_error_storage import atomic_json, file_lock


class IDLocks:
    def __init__(self, root):
        self.path = Path(root) / 'bpo3d_id_locks.json'

    def read(self):
        if not self.path.exists():
            return {'version': 1, 'ids': [], 'classes': [], 'unlocked_classes': []}
        data = json.loads(self.path.read_text('utf8'))
        if data.get('version') != 1 or any(not isinstance(data.get(k), list) or any(not isinstance(v, str) for v in data[k]) for k in ('ids', 'classes', 'unlocked_classes')):
            raise ValueError('Invalid ID lock data')
        return data

    def effective(self, names):
        data = self.read()
        return {'classes': sorted((set(names) | set(data['classes'])) - set(data['unlocked_classes'])), 'ids': data['ids']}

    def change(self, tracks, names, action, target=None, value=None):
        with file_lock(self.path):
            data = self.read()
            classes = (set(names) | set(data['classes'])) - set(data['unlocked_classes'])
            ids, overrides = set(data['ids']), set(data['unlocked_classes'])
            known = {t['id']: t for t in tracks}
            def set_class(name, locked):
                members = {t['id'] for t in tracks if t['class'] == name}
                ids.difference_update(members)
                if locked:
                    classes.add(name); overrides.discard(name)
                else:
                    classes.discard(name); overrides.add(name)
            if action == 'settings':
                if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
                    raise ValueError('Invalid class locks')
                for name in set(names) | classes | {t['class'] for t in tracks} | set(value):
                    set_class(name, name in value)
            elif action == 'class':
                if type(value) is not bool or not isinstance(target, str):
                    raise ValueError('Invalid class lock')
                set_class(target, value)
            elif action == 'id':
                if target not in known or type(value) is not bool:
                    raise ValueError('Invalid ID lock')
                name = known[target]['class']
                members = {t['id'] for t in tracks if t['class'] == name}
                if name in classes:
                    classes.remove(name); overrides.add(name); ids.update(members)
                if value: ids.add(target)
                else: ids.discard(target)
                if members and members <= ids:
                    set_class(name, True)
            else:
                raise ValueError('Invalid lock action')
            data.update(ids=sorted(ids), classes=sorted(classes), unlocked_classes=sorted(overrides))
            atomic_json(self.path, data)
            updated_names = (set(names) | classes) - overrides
            return {'annotation_locked_classes': sorted(updated_names), 'locked_classes': sorted(classes), 'locked_ids': sorted(ids)}
