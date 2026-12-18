import os
# -*- coding: utf-8 -*-
"""Verify protected endpoints behavior: legacy scene-admin login + protected API without JWT."""
import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.249.75', username='itadmin', password='os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD")', timeout=30)

test_script = r'''
import json, urllib.request, urllib.error

BASE = 'http://localhost:8770'

def call(path, payload=None, token=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(BASE + path, data=data, method='POST' if data else 'GET')
    if data:
        req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode()[:300])
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode()[:300])
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'exc': str(e)}

# Scenes list (public) to get a scene_id
st, scenes = call('/api/scenes')
print('GET /api/scenes ->', st, 'scenes:', (scenes.get('scenes') or scenes if isinstance(scenes, dict) else scenes))
scene_id = None
if isinstance(scenes, dict):
    items = scenes.get('scenes') or scenes.get('catalog') or []
elif isinstance(scenes, list):
    items = scenes
else:
    items = []
if items and isinstance(items[0], dict):
    scene_id = items[0].get('id')
print('Using scene_id:', scene_id)

# 1. Legacy scene admin login WITHOUT JWT (original business logic F18)
st, body = call('/api/work-info/admin-login', {'scene_id': scene_id, 'username': 'x', 'password': 'y'})
print('1. POST /api/work-info/admin-login (no JWT) ->', st, body)

# 2. Protected endpoint WITHOUT JWT
st, body = call('/api/export', {'scene_id': scene_id})
print('2. POST /api/export (no JWT) ->', st, body)

# 3. Protected endpoint with garbage JWT (should be clean 401 now)
st, body = call('/api/export', {'scene_id': scene_id}, token='garbage.token.x')
print('3. POST /api/export (garbage JWT) ->', st, body)
'''

sftp = ssh.open_sftp()
with sftp.file('/home/itadmin/brycen-bpo-3d/test_protected.py', 'w') as f:
    f.write(test_script)
sftp.close()

cmds = [
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker cp test_protected.py brycen-app:/app/test_protected.py',
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker compose exec -T app python test_protected.py',
]
for cmd in cmds:
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=120)
    out = stdout.read().decode()
    err = stderr.read().decode()
    if out.strip():
        print(out)
    if err.strip() and 'sudo' not in err:
        print('STDERR:', err)

ssh.close()
