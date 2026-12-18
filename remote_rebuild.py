import os
# -*- coding: utf-8 -*-
"""Upload changed source files, rebuild app container on remote server, wait for healthy."""
import paramiko
import time

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.249.75', username='itadmin', password='os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD")', timeout=30)

# Upload source files
sftp = ssh.open_sftp()
uploads = [
    ('app/auth.py', '/home/itadmin/brycen-bpo-3d/app/auth.py'),
    ('app/server.py', '/home/itadmin/brycen-bpo-3d/app/server.py'),
    ('static/auth.js', '/home/itadmin/brycen-bpo-3d/static/auth.js'),
    ('static/app.js', '/home/itadmin/brycen-bpo-3d/static/app.js'),
    ('static/app-lifetime.js', '/home/itadmin/brycen-bpo-3d/static/app-lifetime.js'),
    ('static/index.html', '/home/itadmin/brycen-bpo-3d/static/index.html'),
    ('test_auth_full.py', '/home/itadmin/brycen-bpo-3d/test_auth_full.py'),
]
for local, remote in uploads:
    sftp.put(local, remote)
    print('uploaded', local, '->', remote)
sftp.close()

# Rebuild + restart app
cmd = 'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker compose up -d --build app 2>&1 | tail -5'
stdin, stdout, stderr = ssh.exec_command(cmd, timeout=300)
print(stdout.read().decode())

# Wait for healthy
for i in range(20):
    time.sleep(3)
    stdin, stdout, stderr = ssh.exec_command(
        'curl -s -o /dev/null -w "%{http_code}" http://localhost:8770/api/health', timeout=10)
    code = stdout.read().decode().strip()
    print('Attempt {}: health={}'.format(i + 1, code))
    if code == '200':
        break

ssh.close()
