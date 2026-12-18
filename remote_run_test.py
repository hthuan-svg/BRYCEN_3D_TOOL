import os
# -*- coding: utf-8 -*-
"""Run full auth test inside the app container on remote server."""
import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.249.75', username='itadmin', password='os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD")', timeout=30)

cmds = [
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker cp test_auth_full.py brycen-app:/app/test_auth_full.py',
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker compose exec -T app python test_auth_full.py',
]
for cmd in cmds:
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=120)
    out = stdout.read().decode()
    err = stderr.read().decode()
    if out.strip():
        print(out)
    if err.strip():
        print('STDERR:', err)

ssh.close()
