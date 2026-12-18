import os
# -*- coding: utf-8 -*-
"""Verify JWT gate from outside the server: public vs protected, tokens, logout, static files."""
import json
import urllib.request
import urllib.error

BASE = 'http://192.168.249.75:8770'
passed, failed = [], []


def call(method, path, body=None, token=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method)
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    try:
        with urllib.request.urlopen(req, data, timeout=15) as resp:
            payload = resp.read()
            return resp.status, payload if raw else json.loads(payload or b'{}')
    except urllib.error.HTTPError as e:
        payload = e.read()
        try:
            return e.code, payload if raw else json.loads(payload or b'{}')
        except Exception:
            return e.code, {}


def check(name, cond, detail=''):
    (passed if cond else failed).append(name)
    print(('PASS' if cond else 'FAIL'), name, detail if not cond else '')


# --- Gate: public vs protected ---
# GET /api/ontology is public by design (preserves original behavior, GET gate list)
s, d = call('GET', '/api/ontology')
check('ontology-public-get-200', s == 200, f'{s}')

# Protected GET without token -> 401 AUTH_REQUIRED
s, d = call('GET', '/api/session')
check('session-get-no-token-401', s == 401 and d.get('code') == 'AUTH_REQUIRED', f'{s} {d}')

# Protected POST without token -> 401
s, d = call('POST', '/api/session', body={'scene_id': 'x'})
check('session-post-no-token-401', s == 401 and d.get('code') == 'AUTH_REQUIRED', f'{s} {d}')

# operator-account POST no longer public -> 401
s, d = call('POST', '/api/operator-account', body={'name': 'probe'})
check('operator-account-gated-401', s == 401 and d.get('code') == 'AUTH_REQUIRED', f'{s} {d}')

# Public health
s, d = call('GET', '/api/health')
check('health-public-200', s == 200, f'{s} {d}')

# --- Login / token usage ---
s, d = call('POST', '/api/auth/login', body={'username': 'admin', 'password': 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'})
check('login-200', s == 200 and d.get('access_token'), f'{s} {str(d)[:120]}')
access, refresh = d.get('access_token', ''), d.get('refresh_token', '')

s, d = call('GET', '/api/ontology', token=access)
check('ontology-with-token-200', s == 200, f'{s} {str(d)[:80]}')

s, d = call('GET', '/api/session', token=access)
check('session-get-with-token-200', s == 200, f'{s} {str(d)[:80]}')

s, d = call('GET', '/api/session', token='garbage.token.value')
check('garbage-token-401', s == 401, f'{s} {d}')

# --- Refresh rotation ---
s, d = call('POST', '/api/auth/refresh', body={'refresh_token': refresh})
check('refresh-200-new-tokens', s == 200 and d.get('access_token') not in ('', access), f'{s} {str(d)[:80]}')
new_access, new_refresh = d.get('access_token', ''), d.get('refresh_token', '')

s, _ = call('GET', '/api/session', token=access)
check('old-access-no-500', s in (200, 401), f'{s}')

s, d = call('POST', '/api/auth/refresh', body={'refresh_token': refresh})
check('old-refresh-rejected', s in (400, 401), f'{s} {str(d)[:80]}')

# --- Logout revokes session (access token valid) ---
s, d = call('POST', '/api/auth/logout', body={'refresh_token': new_refresh}, token=new_access)
check('logout-200', s == 200, f'{s} {d}')
s, d = call('POST', '/api/auth/refresh', body={'refresh_token': new_refresh})
check('refresh-after-logout-rejected', s in (400, 401), f'{s} {d}')

# --- Logout without (or with expired) access token still revokes via body refresh token ---
s, d = call('POST', '/api/auth/login', body={'username': 'admin', 'password': 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'})
check('login2-200', s == 200, f'{s}')
acc2, ref2 = d.get('access_token', ''), d.get('refresh_token', '')
# simulate expired/absent access token: no Authorization header at all
s, d = call('POST', '/api/auth/logout', body={'refresh_token': ref2})
check('logout-no-bearer-200', s == 200, f'{s} {d}')
s, d = call('POST', '/api/auth/refresh', body={'refresh_token': ref2})
check('refresh-after-logout-no-bearer-rejected', s in (400, 401), f'{s} {d}')

# --- Static files served without token ---
s, body = call('GET', '/', raw=True)
check('index-200-with-authjs', s == 200 and b'/auth.js' in body, f'{s}')
s, _ = call('GET', '/auth.js', raw=True)
check('authjs-200', s == 200, f'{s}')
s, body = call('GET', '/app.js', raw=True)
check('appjs-200-contains-gate', s == 200 and b'BrycenAuth' in body, f'{s}')

# core/*.js mapped through static whitelist (../core/ resolution)
s, _ = call('GET', '/spatial-presence.js', raw=True)
check('spatial-presence-js-200', s == 200, f'{s}')
s, _ = call('GET', '/warning-groups.js', raw=True)
check('warning-groups-js-200', s == 200, f'{s}')

print()
print(f'passed={len(passed)} failed={len(failed)}')
if failed:
    print('FAILED:', failed)
    raise SystemExit(1)
