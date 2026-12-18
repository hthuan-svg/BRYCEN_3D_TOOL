import os
# Diagnostic: login then hit /api/session (GET), /api/auth/me, /api/ontology with Bearer.
import json, urllib.request, urllib.error

BASE = 'http://192.168.249.75:8770'

def req(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(BASE + path, data=data, method=method)
    if body is not None:
        r.add_header('Content-Type', 'application/json')
    if token:
        r.add_header('Authorization', 'Bearer ' + token)
    try:
        with urllib.request.urlopen(r, timeout=15) as resp:
            return resp.status, resp.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:300]

status, body = req('POST', '/api/auth/login', {'username': 'admin', 'password': 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'})
print('login:', status)
tok = json.loads(body).get('access_token') if status == 200 else None
print('access_token len:', len(tok) if tok else None)

for method, path in [('GET', '/api/session'), ('GET', '/api/auth/me'), ('GET', '/api/ontology'), ('GET', '/api/preferences')]:
    s, b = req(method, path, token=tok)
    print(f'{method} {path}: {s} {b[:120]}')

# Also check DB session row for this access token hash
if tok:
    import hashlib
    h = hashlib.sha256(tok.encode()).hexdigest()
    print('sha256(access_token)[:16]:', h[:16])
