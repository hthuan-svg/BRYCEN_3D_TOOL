# -*- coding: utf-8 -*-
"""Playwright UI smoke test against the deployed server (192.168.249.75:8770)."""
import json
import sys
import time

from playwright.sync_api import sync_playwright
import os
from ui_gate_config import load_gate_config, origin_headers, sanitize_request_body


BASE, ADMIN_USER, ADMIN_PASS = load_gate_config()
SHOTS = 'ui_shots'

results = []


def check(name, cond, detail=''):
    results.append((bool(cond), name, detail))
    print(('PASS' if cond else 'FAIL'), name, detail if detail and not cond else '')
    return bool(cond)


def safe_screenshot(page, name, software_webgl=False):
    """Evidence-only screenshot. The WebGL render loop keeps the renderer main
    thread busy under SwiftShader, so page.screenshot() can starve past its
    timeout and hold the surface needed by later reloads; skip those attempts
    on software WebGL instead of letting evidence capture wedge the gate."""
    if software_webgl:
        print(f'SHOT-SKIP {name} (software WebGL renderer)')
        return
    try:
        page.screenshot(path=f'{SHOTS}/{name}', timeout=5000)
        print(f'SHOT {name}')
    except Exception as e:
        print(f'SHOT-SKIP {name} ({str(e)[:80]})')


def is_software_webgl(page):
    try:
        return bool(page.evaluate(
            "() => { const c=document.createElement('canvas');"
            "const gl=c.getContext('webgl2')||c.getContext('webgl');"
            "if(!gl)return true;"
            "const ext=gl.getExtension('WEBGL_debug_renderer_info');"
            "const r=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)"
            ":gl.getParameter(gl.RENDERER);"
            "return /swiftshader|llvmpipe|software/i.test(String(r)); }"))
    except Exception:
        return True


def seed_operator_profile():
    """Set the shared operator profile to VN_C via API before opening the page.

    The server keeps ONE global operator profile (app/server.py:159
    save_operator_account -> WORK/operator_account.json) and pushes it to every
    client during boot (app.js:1162 ensureOperatorAccount). VN_A operators may
    only use Annotation (app.js:1118), which would leave #startupReview
    disabled; VN_C allows both Annotation and Review."""
    import urllib.request

    def post(path, payload, token=None):
        headers = origin_headers(BASE, token)
        req = urllib.request.Request(
            BASE + path, method='POST',
            data=json.dumps(payload).encode('utf-8'), headers=headers)
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode('utf-8'))

    result = post('/api/auth/login', {'username': ADMIN_USER, 'password': ADMIN_PASS})
    token = result.get('access_token')
    if not token:
        return f'login response missing access_token: {json.dumps(result)[:120]}'
    profile = post('/api/operator-account',
                   {'location': 'VN_C', 'name': 'UI_Gate_Test'}, token)
    if profile.get('location') != 'VN_C':
        return f'operator profile not set: {json.dumps(profile)[:120]}'
    return None


def reload_page(page, timeout=60000):
    """Reload the page; some reloads never fire DOMContentLoaded under the
    WebGL render loop, so fall back to 'commit' and let explicit waits do the
    rest. Software WebGL (SwiftShader) can take several seconds per reload."""
    try:
        page.reload(wait_until='domcontentloaded', timeout=timeout)
        return 'domcontentloaded'
    except Exception as e:
        print(f'RELOAD-SLOW ({str(e)[:80]}); retrying with commit')
        page.reload(wait_until='commit', timeout=timeout)
        return 'commit'


def main():
    os.makedirs(SHOTS, exist_ok=True)
    console_errors, page_errors, http_errors = [], [], []

    # Deterministic setup: the operator profile lives server-side and is shared
    # across browsers, so seed VN_C (Review allowed) before any page opens.
    seed_err = seed_operator_profile()
    check('seed-operator-vn-c', not seed_err, seed_err or 'operator profile = VN_C/UI_Gate_Test')

    with sync_playwright() as p:
        # The stripped headless shell leaks/starves the renderer under software
        # WebGL (SwiftShader); the full Chromium new-headless runtime is stable.
        browser = p.chromium.launch(channel='chromium', headless=True, args=[
            '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        ])
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        software_webgl = is_software_webgl(page)
        page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: page_errors.append(str(e)))
        def record_http_error(r):
            if r.status < 400:
                return
            entry = f'HTTP {r.status} {r.request.method} {r.url}'
            try:
                entry += f' req={sanitize_request_body(r.request.post_data)}'
            except Exception:
                pass
            try:
                entry += f' res={(r.text() or "")[:200]}'
            except Exception:
                pass
            http_errors.append(entry)
        page.on('response', record_http_error)

        # The app installs a beforeunload guard whenever the editor has unsaved
        # changes (static/editor.js:1044). Chromium then blocks any reload
        # behind a modal "Leave site?" dialog, and Playwright leaves dialogs
        # unhandled, so the navigation never commits. Accept it — same as a
        # user clicking "Leave" on the browser prompt.
        def handle_dialog(dialog):
            print(f'DIALOG {dialog.type}: {dialog.message[:60]}')
            dialog.accept()
        page.on('dialog', handle_dialog)

        # --- 1. Fresh visit: login overlay appears -------------------------
        page.goto(BASE, wait_until='domcontentloaded', timeout=30000)
        try:
            page.wait_for_selector('#brycen-auth-backdrop:not([hidden])', timeout=15000)
            check('overlay-appears', True)
        except Exception:
            check('overlay-appears', False, 'overlay not shown within 15s')
        safe_screenshot(page, '01-login-overlay.png')

        # --- 2. Wrong password rejected ------------------------------------
        page.fill('#brycen-auth-backdrop input[name=username]', ADMIN_USER)
        page.fill('#brycen-auth-backdrop input[name=password]', 'wrong-password')
        with page.expect_response(lambda r: '/api/auth/login' in r.url and r.request.method == 'POST') as resp_info:
            page.evaluate("() => document.querySelector('#brycen-auth-backdrop form').requestSubmit()")
        resp = resp_info.value
        resp_json = None
        try:
            resp_json = resp.json()
        except Exception:
            pass
        req_body = sanitize_request_body(resp.request.post_data)
        check('wrong-password-shown', resp.status == 401, f"status={resp.status}, body={resp_json}, req={req_body}")
        still_open = page.locator('#brycen-auth-backdrop:not([hidden])').count() > 0
        check('wrong-password-overlay-still-open', still_open)

        # --- 3. Admin login succeeds ---------------------------------------
        page.fill('#brycen-auth-backdrop input[name=username]', ADMIN_USER)
        page.fill('#brycen-auth-backdrop input[name=password]', ADMIN_PASS)
        with page.expect_response(lambda r: '/api/auth/login' in r.url and r.request.method == 'POST') as resp_info:
            page.evaluate("() => document.querySelector('#brycen-auth-backdrop form').requestSubmit()")
        resp = resp_info.value
        resp_json = None
        try:
            resp_json = resp.json()
        except Exception:
            pass
        req_body = sanitize_request_body(resp.request.post_data)
        login_ok = resp.status == 200
        check('admin-login-closes-overlay', login_ok, f"status={resp.status}, body={resp_json}, req={req_body}")
        if login_ok:
            # Wait for overlay to close
            try:
                page.wait_for_selector('#brycen-auth-backdrop[hidden]', state='attached', timeout=5000)
            except Exception:
                pass
            tokens = page.evaluate("() => ({a:localStorage.getItem('brycen3d_access_token'),r:localStorage.getItem('brycen3d_refresh_token')})")
            check('tokens-stored', bool(tokens.get('a')) and bool(tokens.get('r')),
                  f'login_resp={json.dumps(resp_json)[:200]}, tokens={json.dumps(tokens)[:80]}')
        else:
            check('tokens-stored', False, f'login failed: status={resp.status}, body={resp_json}, req={req_body}')

        # --- 4. Mode picker shows; choose review ---------------------------
        # The operator profile was seeded to VN_C via API (seed_operator_profile),
        # so boot skips the operatorAccountDialog (app.js:1162). Keep the dialog
        # handling as a fallback for a fresh server database.
        try:
            try:
                page.wait_for_selector('#operatorAccountDialog[open]', timeout=8000)
                # VN_A only allows Annotation (app.js:1118); VN_C allows both
                # Annotation and Review, so the Review button stays enabled.
                page.select_option('#operatorLocation', 'VN_C')
                page.fill('#operatorName', 'UI_Gate_Test')
                page.click('#operatorAccountSave')
                page.wait_for_selector('#operatorAccountDialog:not([open])', timeout=10000)
            except Exception:
                pass  # operator profile already configured; dialog skipped
            page.wait_for_selector('#startupModeDialog[open]', timeout=20000)
        except Exception as e:
            check('mode-picker-shows', False, str(e)[:120])
            check('choose-review', False, 'mode picker missing')
        else:
            check('mode-picker-shows', True)
            safe_screenshot(page, '02-mode-picker.png', software_webgl)
            try:
                page.click('#startupReview')
            except Exception as e:
                check('choose-review', False, str(e)[:120])
            else:
                check('choose-review', True)

        # --- 5. Scene list loads (business data) ---------------------------
        try:
            page.wait_for_function(
                "() => { const s=document.querySelector('#sceneSelect');"
                "return s && Array.from(s.options).some(o => o.value); }",
                timeout=25000)
            scene_count = page.evaluate(
                "() => Array.from(document.querySelector('#sceneSelect').options)"
                ".filter(o => o.value).length")
            check('scene-list-loaded', True, f'{scene_count} scenes')
        except Exception:
            scene_count = 0
            notice = ''
            try:
                if not page.locator('#notice[hidden]').count():
                    notice = page.inner_text('#notice')
            except Exception:
                pass
            check('scene-list-loaded', False, f'notice={notice!r}')

        # --- 6. Open first scene (review flow) -----------------------------
        if scene_count:
            try:
                # The startup flow opens the first catalog scene automatically;
                # only dispatch change if the select still has no scene value.
                page.evaluate(
                    "() => { const s=document.querySelector('#sceneSelect');"
                    "if(s.value)return;"
                    "const o=Array.from(s.options).find(o => o.value);"
                    "if(!o)return; s.value=o.value;"
                    "s.dispatchEvent(new Event('change',{bubbles:true})); }"
                )
                page.wait_for_function(
                    "() => { const fc=document.querySelector('#frameCount');"
                    "const m=fc && fc.textContent.match(/\\/\\s*(\\d+)/);"
                    "return m && Number(m[1])>0; }", timeout=60000)
                fc = page.inner_text('#frameCount')
            except Exception as e:
                check('scene-opens-with-frames', False, str(e)[:160])
                safe_screenshot(page, '03-scene-review-timeout.png', software_webgl)
            else:
                check('scene-opens-with-frames', True, f'frameCount={fc!r}')
                page.wait_for_timeout(2500)
                safe_screenshot(page, '03-scene-review.png', software_webgl)
        else:
            check('scene-opens-with-frames', False, 'skipped: no scenes')
        safe_screenshot(page, '04-app-booted.png', software_webgl)

        # --- 7. Reload: session persists without overlay -------------------
        reload_error = None
        try:
            reload_page(page)
        except Exception as e:
            reload_error = str(e)[:120]
        if reload_error:
            check('reload-keeps-session', False, f'reload failed: {reload_error}')
        else:
            try:
                # Valid session -> mode picker, invalid session -> login overlay.
                page.wait_for_function(
                    "() => document.querySelector('#startupModeDialog[open]')"
                    " || document.querySelector('#brycen-auth-backdrop:not([hidden])')",
                    timeout=20000)
                overlay_open = page.locator('#brycen-auth-backdrop:not([hidden])').count() > 0
                if overlay_open:
                    check('reload-keeps-session', False,
                          'overlay reappeared despite valid session')
                else:
                    # Each boot asks for the work mode again (app.js:1186
                    # chooseStartupMode -> showModePicker(true)); pick Review,
                    # then require the scene catalog to load as proof that the
                    # authenticated boot completed without re-login.
                    page.click('#startupReview')
                    page.wait_for_function(
                        "() => { const s=document.querySelector('#sceneSelect');"
                        "return s && Array.from(s.options).some(o => o.value); }",
                        timeout=45000)
                    overlay_open = page.locator('#brycen-auth-backdrop:not([hidden])').count() > 0
                    check('reload-keeps-session', not overlay_open,
                          'overlay reappeared despite valid session' if overlay_open else '')
            except Exception as e:
                overlay_open = page.locator('#brycen-auth-backdrop:not([hidden])').count() > 0
                check('reload-keeps-session', False,
                      f'boot did not finish (overlay_open={overlay_open}): {str(e)[:120]}')
        safe_screenshot(page, '06-after-reload.png', software_webgl)

        # --- 8. Programmatic logout -> overlay returns on next boot --------
        logout_ok = True
        try:
            page.evaluate("() => window.BrycenAuth.logout()")
        except Exception as e:
            logout_ok = False
            check('logout-clears-session', False, f'logout() evaluate failed: {str(e)[:120]}')
        if logout_ok:
            try:
                reload_page(page)
            except Exception as e:
                check('logout-clears-session', False, f'reload failed: {str(e)[:120]}')
            else:
                try:
                    page.wait_for_selector('#brycen-auth-backdrop:not([hidden])', timeout=15000)
                    check('logout-clears-session', True)
                except Exception:
                    check('logout-clears-session', False, 'overlay did not reappear after logout')
        try:
            tokens2 = page.evaluate("() => ({a:localStorage.getItem('brycen3d_access_token')})")
        except Exception:
            tokens2 = {}
        check('logout-clears-tokens', not tokens2.get('a'))
        safe_screenshot(page, '05-after-logout.png')

        browser.close()

    print()
    if page_errors:
        print('PAGE ERRORS (uncaught):')
        for e in page_errors:
            print(' -', e[:300])
    if console_errors:
        print(f'CONSOLE ERRORS ({len(console_errors)}):')
        for e in console_errors[:15]:
            print(' -', e[:300])
    if http_errors:
        print(f'HTTP >=400 ({len(http_errors)}):')
        for e in http_errors[:15]:
            print(' -', e[:300])

    fails = [n for ok, n, _ in results if not ok]
    print(f'\npassed={sum(1 for ok,_,_ in results if ok)} failed={len(fails)}')
    if fails:
        print('FAILED:', fails)
        sys.exit(1)


if __name__ == '__main__':
    main()
