import os
"""Test all auth endpoints: login, refresh, logout, me, revoked-token rejection."""
import urllib.request
import json
import sys

BASE = 'http://localhost:8770'
PASS = 0
FAIL = 0


def post(path, body, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode('utf-8'), headers=headers)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)}


def get(path, token=None):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    req = urllib.request.Request(BASE + path, headers=headers)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode('utf-8'))
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)}


def check(name, cond, detail=''):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f'[PASS] {name}')
    else:
        FAIL += 1
        print(f'[FAIL] {name} -- {detail}')


# 1. Login
st, data = post('/api/auth/login', {'username': 'admin', 'password': 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'})
check('login returns 200', st == 200, f'status={st} body={data}')
access = data.get('access_token')
refresh = data.get('refresh_token')
check('login returns tokens', bool(access) and bool(refresh), f'keys={list(data.keys())}')

# 2. /api/auth/me with valid token
st, me = get('/api/auth/me', access)
check('me returns 200 with token', st == 200, f'status={st} body={me}')
check('me returns admin username', (me.get('user') or {}).get('username') == 'admin', f'body={me}')

# 3. Refresh with valid refresh token
st, ref = post('/api/auth/refresh', {'refresh_token': refresh})
check('refresh returns 200', st == 200, f'status={st} body={ref}')
new_access = ref.get('access_token')
new_refresh = ref.get('refresh_token')
check('refresh returns new tokens', bool(new_access) and bool(new_refresh), f'keys={list(ref.keys())}')
check('new tokens differ from old tokens', new_access != access and new_refresh != refresh, 'rotation produced identical tokens!')

# 4. Old refresh token must be revoked (rotation)
st, ref2 = post('/api/auth/refresh', {'refresh_token': refresh})
check('old refresh token rejected after rotation', st == 401, f'status={st} body={ref2}')

# 5. New refresh token works again
st, ref3 = post('/api/auth/refresh', {'refresh_token': new_refresh})
check('new refresh token works', st == 200, f'status={st} body={ref3}')
newest_refresh = ref3.get('refresh_token', '')

# 6. Logout revokes access token
st, out = post('/api/auth/logout', {}, new_access)
check('logout returns 200', st == 200, f'status={st} body={out}')

st, me2 = get('/api/auth/me', new_access)
check('me returns 401 after logout', st == 401, f'status={st} body={me2}')

# 7. Invalid token rejected
st, me3 = get('/api/auth/me', 'invalid.token.here')
check('me returns 401 with garbage token', st == 401, f'status={st} body={me3}')

# 8. Wrong password rejected
st, bad = post('/api/auth/login', {'username': 'admin', 'password': 'wrong'})
check('login rejected with wrong password', st == 401, f'status={st} body={bad}')

# 9. Session created for latest refresh chain is usable: logout with it
# (re-login to leave server in clean state)
st, data = post('/api/auth/login', {'username': 'admin', 'password': 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'})
check('re-login works', st == 200, f'status={st}')

print(f'\nResult: {PASS} passed, {FAIL} failed')
sys.exit(1 if FAIL else 0)
