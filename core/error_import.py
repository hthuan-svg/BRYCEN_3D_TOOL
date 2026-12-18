"""Validate since identity in XML filenames, ignoring export timestamps."""
import re
from pathlib import Path

SINCE=re.compile(r'\d{8}_\d{6}_\d{6}_\d{10}')


def validate_filename(expected,filename):
    if filename is None:return  # Legacy programmatic callers still validate XML identity.
    if not isinstance(filename,str) or not filename:
        raise ValueError('Tên file XML không có since hợp lệ.')
    expected_match=SINCE.search(expected);actual=SINCE.search(Path(filename).name)
    if expected_match:
        if actual and actual[0]==expected_match[0]:return
        raise ValueError('Tên since của file XML không khớp cảnh đang mở: '+(actual[0] if actual else '?')+' ≠ '+expected_match[0]+'. Không thay đổi dữ liệu.')
    safe=re.sub(r'[<>:"/\\|?*\x00-\x1f]','_',expected).strip(' .') or 'scene'
    if not re.fullmatch(re.escape(safe)+r'(?:_\d{8}-\d{6})?(?:_\d+)?_errors\.xml',Path(filename).name):
        raise ValueError('Tên file XML không khớp cảnh đang mở. Không thay đổi dữ liệu.')
