# [PHASE:P6] Pure frame selection and identity helpers for track operations.
def nearest_track_frame(frame_order, track_frames, target_frame):
    """Choose the closest earlier annotation, or the closest later one if needed."""
    order = {frame: index for index, frame in enumerate(frame_order)}
    target_index = order.get(target_frame)
    if target_index is None:
        raise ValueError('Frame đích không thuộc cảnh')

    previous = [
        frame for frame in track_frames
        if frame in order and order[frame] < target_index
    ]
    if previous:
        return max(previous, key=order.__getitem__)

    following = [
        frame for frame in track_frames
        if frame in order and order[frame] > target_index
    ]
    return min(following, key=order.__getitem__) if following else None


def merge_track_instances(instances, source_id, target_id, survivor_id, survivor_name, frame):
    if source_id == target_id:
        raise ValueError('Không thể Merge một ID với chính nó')
    source_present = any(_track_id(item) == source_id for item in instances)
    target_present = any(_track_id(item) == target_id for item in instances)
    if source_present and target_present:
        raise ValueError(f'Không thể Merge: hai ID cùng có object tại frame {frame}')
    if not source_present:
        return instances

    updated = []
    for item in instances:
        value = dict(item)
        if _track_id(item) == source_id:
            value['trackId'] = survivor_id
            value['trackName'] = survivor_name
        updated.append(value)
    return updated


def split_track_instances(instances, source_id, new_id, new_name):
    updated = []
    found = False
    for item in instances:
        value = dict(item)
        if _track_id(item) == source_id:
            value['trackId'] = new_id
            value['trackName'] = new_name
            found = True
        updated.append(value)
    return updated, found


def _track_id(item):
    return str(item.get('trackId') or item.get('trackName') or item.get('id') or '').strip()
