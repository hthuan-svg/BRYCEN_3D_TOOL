"""Resolve requested Task IDs using the Project Backup v1.8 metadata APIs only."""
import json
from pathlib import Path
from backup import Stopped, atomic_json


def resolve_tasks(client, requested, cache_path):
    wanted=set(map(str,requested));found={};visited=set();issues=[]
    path=Path(cache_path)
    try:cache=json.loads(path.read_text('utf8')) if path.exists() else {'servers':{}}
    except (ValueError,OSError):cache={'servers':{}}
    if not isinstance(cache,dict) or not isinstance(cache.get('servers'),dict):cache={'servers':{}}
    mappings=cache.setdefault('servers',{}).setdefault(client.base,{})
    projects={}
    for tid in requested:
        item=mappings.get(str(tid))
        if item:projects[str(item['project_id'])]={'id':item['project_id'],'name':item.get('project_name','')}
    def inspect(project):
        pid=str(project.get('id',project.get('projectId')))
        if pid in visited:return
        visited.add(pid);name=project.get('name') or project.get('projectName') or pid
        client.notify(phase='Đối chiếu Task ID trong project',detail='Project '+pid+' · '+str(name))
        try:rows=client.tasks(project)
        except Stopped:raise
        except Exception as e:
            issues.append(str(e));client.notify(phase='Chưa đọc được Task của project',detail='Project '+pid+' · '+str(e));return
        for row in rows:
            tid=str(row.get('id',row.get('taskId')))
            if tid in wanted:
                found[tid]={'project_id':pid,'project_name':str(name),'task':row}
                mappings[tid]={'project_id':pid,'project_name':str(name)};wanted.remove(tid)
                client.notify(phase='Đã xác định project của Task',detail='Task '+tid+' · Project '+pid+' · '+str(name))
    for project in projects.values():
        client.check();inspect(project)
        if not wanted:break
    if wanted:
        # Same listing APIs and parsers as the working Project Backup. No other Task is exported.
        for project in client.projects():
            client.check();inspect(project)
            if not wanted:break
    atomic_json(path,cache)
    suffix=(' Có '+str(len(issues))+' project chưa đọc được do lỗi/quyền truy cập.') if issues else ''
    errors={tid:'Chưa tìm thấy Task '+tid+' trong các project đọc được của server '+client.base+'. Kiểm tra đúng server VN/MM và Token.'+suffix for tid in wanted}
    return found,errors
