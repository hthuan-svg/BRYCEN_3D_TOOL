"""External work-day boundary configuration; re-read when starting a scene."""
import json
import re
from pathlib import Path

_ACTIVE_CONFIG = None
CONFIG_PATH = Path(__file__).resolve().parents[1] / 'app' / 'work_info_config.json'


def load_config(path=None):
    global _ACTIVE_CONFIG
    if path is None and _ACTIVE_CONFIG is not None:return dict(_ACTIVE_CONFIG)
    value = json.loads(Path(path or CONFIG_PATH).read_text('utf-8-sig'))
    boundary = value.get('day_boundary')
    if not isinstance(boundary, str) or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', boundary):
        raise ValueError('work_info_config.json: day_boundary must be HH:MM')
    hours, minutes = map(int, boundary.split(':'))
    result={'day_boundary': boundary, 'boundary_minutes': hours * 60 + minutes}
    if path is None:_ACTIVE_CONFIG=result
    return dict(result)
