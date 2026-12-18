"""Reuse one server per workspace; OS locks are released even after a crash."""
from pathlib import Path
import json
import urllib.request
import urllib.parse
from review_error_storage import file_lock


def guard(workspace):
    return file_lock(Path(workspace) / 'tool_instance', timeout=0.25)


def live_url(workspace):
    try:
        value=json.loads((Path(workspace)/'tool_instance.json').read_text('utf8'))
        url=value['url']
        if not isinstance(url,str):return None
        parsed=urllib.parse.urlsplit(url)
        if parsed.scheme!='http' or parsed.hostname!='127.0.0.1' or not parsed.port or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
            return None
        with urllib.request.urlopen(url+'/api/instance',timeout=1) as response:
            actual=json.load(response)
        if isinstance(actual,dict) and actual.get('instance')==value.get('instance'):
            return url
    except (OSError,ValueError,KeyError,TypeError):
        pass
    return None
