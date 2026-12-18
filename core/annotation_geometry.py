import math


_ALIGNMENTS = {
    'equal_front': (0, 1, False),
    'equal_back': (0, -1, False),
    'equal_left': (1, 1, False),
    'equal_right': (1, -1, False),
    'equal_top': (2, 1, False),
    'equal_bottom': (2, -1, False),
    'equal_center_front': (0, 1, False),
    'equal_center_left': (1, 1, False),
    'equal_center_top': (2, 1, False),
    'touch_front': (0, 1, True),
    'touch_back': (0, -1, True),
    'touch_left': (1, 1, True),
    'touch_right': (1, -1, True),
    'touch_top': (2, 1, True),
    'touch_bottom': (2, -1, True),
}


def _vector3(value, name, positive=False):
    if not isinstance(value, (list, tuple)) or len(value) != 3:
        raise ValueError(f'{name} phải gồm đúng 3 số')
    if any(isinstance(item, bool) or not isinstance(item, (int, float)) for item in value):
        raise ValueError(f'{name} phải gồm đúng 3 số hữu hạn')
    try:
        result = tuple(float(item) for item in value)
    except (OverflowError, ValueError) as error:
        raise ValueError(f'{name} phải gồm đúng 3 số hữu hạn') from error
    if not all(math.isfinite(item) for item in result):
        raise ValueError(f'{name} phải gồm đúng 3 số hữu hạn')
    if positive and any(item <= 0 for item in result):
        raise ValueError(f'{name} phải lớn hơn 0')
    return result


def box_axes(rotation):
    roll, pitch, yaw = _vector3(rotation, 'rotation')
    sx, cx = math.sin(roll), math.cos(roll)
    sy, cy = math.sin(pitch), math.cos(pitch)
    sz, cz = math.sin(yaw), math.cos(yaw)
    return (
        (cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz),
        (-cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz),
        (sy, -sx * cy, cx * cy),
    )


def _dot(left, right):
    return sum(a * b for a, b in zip(left, right))


def align_box_center(reference, target, alignment):
    """Return a target center satisfying one or more reference-axis alignments."""
    # [PHASE:P6] Keep face-alignment geometry outside the Annotation UI.
    if not isinstance(reference, dict) or not isinstance(target, dict):
        raise ValueError('Cần có dữ liệu box chuẩn và box đích')
    if isinstance(alignment, str):
        alignments = [alignment]
    elif isinstance(alignment, (list, tuple)) and 1 <= len(alignment) <= 3:
        alignments = list(alignment)
    else:
        raise ValueError('Vị trí Align không hợp lệ')
    if any(not isinstance(value, str) or value not in _ALIGNMENTS for value in alignments):
        raise ValueError('Vị trí Align không hợp lệ')

    reference_center = _vector3(reference.get('center'), 'reference.center')
    reference_size = _vector3(reference.get('size'), 'reference.size', positive=True)
    reference_axes = box_axes(reference.get('rotation'))
    target_center = _vector3(target.get('center'), 'target.center')
    target_size = _vector3(target.get('size'), 'target.size', positive=True)
    target_axes = box_axes(target.get('rotation'))
    axes = [_ALIGNMENTS[value][0] for value in alignments]
    if len(set(axes)) != len(axes):
        raise ValueError('Mỗi điều kiện Align phải nằm trên một trục khác nhau')
    center = list(target_center)
    for alignment_value in alignments:
        axis_index, sign, touching = _ALIGNMENTS[alignment_value]
        normal = tuple(sign * component for component in reference_axes[axis_index])
        target_radius = sum(
            abs(_dot(box_axis, reference_axes[axis_index])) * target_size[index] / 2
            for index, box_axis in enumerate(target_axes)
        )
        reference_radius = reference_size[axis_index] / 2
        if alignment_value in ('equal_center_front', 'equal_center_left', 'equal_center_top'):
            desired_projection = 0
        else:
            desired_projection = reference_radius + target_radius if touching else reference_radius - target_radius
        current_projection = _dot(
            tuple(center[index] - reference_center[index] for index in range(3)),
            normal,
        )
        delta = desired_projection - current_projection
        center = [center[index] + normal[index] * delta for index in range(3)]
    if not all(math.isfinite(value) for value in center):
        raise ValueError('Tọa độ Align vượt giới hạn')
    return [round(value, 4) for value in center]
