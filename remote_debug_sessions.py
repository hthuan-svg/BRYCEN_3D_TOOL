import os
# -*- coding: utf-8 -*-
"""Debug: list recent user_sessions rows to diagnose refresh rotation."""
import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.249.75', username='itadmin', password='os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD")', timeout=30)

sftp = ssh.open_sftp()
with sftp.file('/home/itadmin/brycen-bpo-3d/debug_sessions.py', 'w') as f:
    f.write('import sys\n')
    f.write('sys.path.insert(0, "/app")\n')
    f.write('from auth import get_db_connection\n')
    f.write('with get_db_connection() as conn:\n')
    f.write('    with conn.cursor() as cur:\n')
    f.write('        cur.execute("SELECT refresh_token_hash, access_token_hash, expires_at, revoked_at, created_at FROM user_sessions ORDER BY created_at DESC LIMIT 8")\n')
    f.write('        rows = cur.fetchall()\n')
    f.write('        print("Total recent sessions:", len(rows))\n')
    f.write('        for r in rows:\n')
    f.write('            print("refresh_hash:", r["refresh_token_hash"][:12], "| access_hash:", (r["access_token_hash"] or "")[:12], "| revoked:", r["revoked_at"], "| expires:", r["expires_at"], "| created:", r["created_at"])\n')
sftp.close()

cmds = [
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker cp debug_sessions.py brycen-app:/app/debug_sessions.py',
    'cd /home/itadmin/brycen-bpo-3d && echo os.getenv("BRYCEN_REMOTE_SSH_PASSWORD", "CHANGE_ME_REMOTE_SSH_PASSWORD") | sudo -S docker compose exec -T app python debug_sessions.py',
]
for cmd in cmds:
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=60)
    out = stdout.read().decode()
    err = stderr.read().decode()
    if out.strip():
        print(out)
    if err.strip():
        print('STDERR:', err)

ssh.close()
