import os
# -*- coding: utf-8 -*-
"""Temporary diagnostic: capture every POST /api/scene-lock during the same
UI-gate review flow (login -> review -> open scene -> reload) so we can see
which action returns 400 and why. Delete after documenting in docs/NOTES.md."""
import json

from playwright.sync_api import sync_playwright

BASE = 'http://192.168.249.75:8770'
ADMIN_USER, ADMIN_PASS = 'admin', 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'


def seed_operator_profile():
    import urllib.request

    def post(path, payload, token=None):
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = 'Bearer ' + token
        req = urllib.request.Request(
            BASE + path, method='POST',
            data=json.dumps(payload).encode('utf-8'), headers=headers)
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode('utf-8'))

    result = post('/api/auth/login', {'username': ADMIN_USER, 'password': ADMIN_PASS})
    token = result.get('access_token')
    if not token:
        return f'login missing access_token: {json.dumps(result)[:120]}'
    profile = post('/api/operator-account', {'location': 'VN_C', 'name': 'UI_Gate_Test'}, token)
    if profile.get('location') != 'VN_C':
        return f'operator profile not set: {json.dumps(profile)[:120]}'
    return None


def reload_page(page, timeout=30000):
    try:
        page.reload(wait_until='domcontentloaded', timeout=timeout)
        return 'domcontentloaded'
    except Exception as e:
        print(f'RELOAD-SLOW ({str(e)[:80]}); retrying with commit')
        page.reload(wait_until='commit', timeout=timeout)
        return 'commit'


def main():
    lock_traffic = []

    def record(r):
        if '/api/scene-lock' not in r.url:
            return
        entry = {'status': r.status, 'method': r.request.method,
                 'req': None, 'res': None}
        try:
            entry['req'] = r.request.post_data
        except Exception:
            pass
        try:
            entry['res'] = (r.text() or '')[:300]
        except Exception:
            pass
        lock_traffic.append(entry)

    err = seed_operator_profile()
    if err:
        print('SEED-FAIL', err)
        return

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=[
            '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        ])
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        page.on('response', record)

        def handle_dialog(dialog):
            print(f'DIALOG {dialog.type}: {dialog.message[:60]}')
            dialog.accept()
        page.on('dialog', handle_dialog)

        page.goto(BASE, wait_until='domcontentloaded', timeout=30000)
        page.wait_for_selector('#brycen-auth-backdrop:not([hidden])', timeout=15000)
        page.fill('#brycen-auth-backdrop input[name=username]', ADMIN_USER)
        page.fill('#brycen-auth-backdrop input[name=password]', ADMIN_PASS)
        page.evaluate("() => document.querySelector('#brycen-auth-backdrop form').requestSubmit()")
        page.wait_for_selector('#brycen-auth-backdrop[hidden]', state='attached', timeout=8000)

        try:
            page.wait_for_selector('#startupModeDialog[open]', timeout=20000)
        except Exception as e:
            print('MODE-PICKER-MISSING', str(e)[:120])
        else:
            page.click('#startupReview')

        try:
            page.wait_for_function(
                "() => document.querySelector('#sceneSelect') && document.querySelector('#sceneSelect').options.length>0",
                timeout=25000)
            page.evaluate(
                "() => { const s=document.querySelector('#sceneSelect');"
                "s.value=s.options[0].value;"
                "s.dispatchEvent(new Event('change',{bubbles:true})); }")
            page.wait_for_function(
                "() => { const fc=document.querySelector('#frameCount');"
                "return fc && /\\d/.test(fc.textContent); }", timeout=60000)
            print('SCENE-OPENED frameCount=', page.inner_text('#frameCount'))
        except Exception as e:
            print('SCENE-OPEN-FAIL', str(e)[:160])

        page.wait_for_timeout(2500)
        reload_page(page)
        try:
            page.wait_for_function(
                "() => document.querySelector('#sceneSelect') && document.querySelector('#sceneSelect').options.length>0",
                timeout=45000)
            print('RELOAD-DONE')
        except Exception as e:
            print('RELOAD-WAIT-FAIL', str(e)[:100])
        page.wait_for_timeout(2000)
        browser.close()

    print()
    print(f'=== /api/scene-lock traffic: {len(lock_traffic)} request(s) ===')
    for i, e in enumerate(lock_traffic, 1):
        mark = ' <<<< 400' if e['status'] >= 400 else ''
        print(f"[{i}] {e['method']} status={e['status']}{mark}")
        print(f"    req={e['req']}")
        print(f"    res={e['res']}")


if __name__ == '__main__':
    main()
