"""Attribute-only class locks, enforced at the Annotation document write boundary."""
import math


LOCK_MESSAGE = 'ID hoặc class đang khóa Annotation; chỉ được thay đổi thuộc tính. Hãy mở khóa trước.'


def validate_classes(value, class_names):
    if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
        raise ValueError('Danh sách class khóa không hợp lệ.')
    names = set(class_names)
    if len(value) != len(set(value)) or any(v not in names for v in value):
        raise ValueError('Danh sách class khóa không hợp lệ.')
    return list(value)


def object_key(item):
    return str(next((item.get(name) for name in ('trackId','trackName','id') if item.get(name) is not None),''))


def assert_attribute_only(before, after, locked, class_name=lambda item: item.get('className', ''), locked_ids=()):
    locked = set(locked)
    locked_ids=set(locked_ids)
    if not locked and not locked_ids:
        return
    key = object_key
    old = {key(item): item for item in before}
    new = {key(item): item for item in after}
    protected = [item for item in before + after if class_name(item) in locked or key(item) in locked_ids]
    for item in protected:
        ident = key(item)
        a, b = old.get(ident), new.get(ident)
        if (not ident or a is None or b is None or class_name(a) != class_name(b)
                or sum(key(x) == ident for x in before) != 1
                or sum(key(x) == ident for x in after) != 1
                or a.get('trackName') != b.get('trackName')
                or a.get('id') is not None and a.get('id') != b.get('id')):
            raise ValueError(LOCK_MESSAGE)
        for field in ('center3D', 'size3D', 'rotation3D'):
            for axis in 'xyz':
                x = float((a.get('contour') or {}).get(field, {}).get(axis, 0))
                y = float((b.get('contour') or {}).get(field, {}).get(axis, 0))
                delta = (x-y+math.pi) % (2*math.pi)-math.pi if field == 'rotation3D' else x-y
                if not math.isfinite(delta) or abs(delta) > 0.000101:
                    raise ValueError(LOCK_MESSAGE)
