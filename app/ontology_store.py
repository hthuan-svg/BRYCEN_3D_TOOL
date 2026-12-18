"""Validation and persistence for the local shared ontology."""
import copy
import re
import uuid


COLOR = re.compile(r'^#[0-9a-fA-F]{6}$')
ATTRIBUTE_TYPES = {'RADIO', 'LIST', 'DROPDOWN'}


def validate(value):
    if not isinstance(value, dict) or not isinstance(value.get('classes'), list) or not value['classes']:
        raise ValueError('Ontology phải có ít nhất một class')
    result = copy.deepcopy(value)
    class_names, class_ids = set(), set()

    def check_attributes(attributes, used_ids):
        if not isinstance(attributes, list):
            raise ValueError('Danh sách thuộc tính không hợp lệ')
        names = set()
        for attribute in attributes:
            if not isinstance(attribute, dict):
                raise ValueError('Định nghĩa thuộc tính không hợp lệ')
            name, attribute_id = attribute.get('name'), attribute.get('id')
            if not isinstance(name, str) or not name.strip() or name.casefold() in names:
                raise ValueError(f'Tên thuộc tính không hợp lệ hoặc bị trùng: {name!r}')
            if not isinstance(attribute_id, str) or not attribute_id.strip() or attribute_id in used_ids:
                raise ValueError(f'ID thuộc tính không hợp lệ hoặc bị trùng: {attribute_id!r}')
            if attribute.get('type', 'RADIO') not in ATTRIBUTE_TYPES:
                raise ValueError(f'Loại thuộc tính không được hỗ trợ: {attribute.get("type")!r}')
            names.add(name.casefold())
            used_ids.add(attribute_id)
            options = attribute.get('options', [])
            if not isinstance(options, list):
                raise ValueError(f'Danh sách giá trị của {name} không hợp lệ')
            option_names, defaults = set(), 0
            for option in options:
                if not isinstance(option, dict):
                    raise ValueError(f'Giá trị của thuộc tính {name} không hợp lệ')
                option_name, option_id = option.get('name'), option.get('id')
                if not isinstance(option_name, str) or not option_name.strip() or option_name.casefold() in option_names:
                    raise ValueError(f'Giá trị của thuộc tính {name} không hợp lệ hoặc bị trùng')
                if not isinstance(option_id, str) or not option_id.strip() or option_id in used_ids:
                    raise ValueError(f'ID giá trị của thuộc tính {name} không hợp lệ hoặc bị trùng')
                if not isinstance(option.get('checked', False), bool):
                    raise ValueError(f'Mặc định của giá trị {option_name} phải là true/false')
                defaults += bool(option.get('checked', False))
                option_names.add(option_name.casefold())
                used_ids.add(option_id)
                check_attributes(option.get('attributes', []), used_ids)
            if defaults > 1:
                raise ValueError(f'Chỉ chọn một giá trị mặc định cho thuộc tính {name}')
            check_attributes(attribute.get('attributes', []), used_ids)

    for cls in result['classes']:
        if not isinstance(cls, dict):
            raise ValueError('Định nghĩa class không hợp lệ')
        name, class_id = cls.get('name'), cls.get('id')
        if not isinstance(name, str) or not name.strip() or name.casefold() in class_names:
            raise ValueError(f'Tên class không hợp lệ hoặc bị trùng: {name!r}')
        if isinstance(class_id, bool) or not isinstance(class_id, (int, str)) or not str(class_id).strip() or str(class_id) in class_ids:
            raise ValueError(f'ID class không hợp lệ hoặc bị trùng: {class_id!r}')
        if not isinstance(cls.get('color'), str) or not COLOR.fullmatch(cls['color']):
            raise ValueError(f'Màu class {name} phải có dạng #RRGGBB')
        class_names.add(name.casefold())
        class_ids.add(str(class_id))
        check_attributes(cls.get('attributes', []), set())
    return result


def new_id():
    return str(uuid.uuid4())
