import os
# -*- coding: utf-8 -*-
"""Diagnose who writes/removes localStorage tokens and which requests 401 after login."""
import json
import time

from playwright.sync_api import sync_playwright

BASE = 'http://192.168.249.75:8770'
ADMIN_USER, ADMIN_PASS = 'admin', 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")'

INIT_SCRIPT = r"""
(() => {
  window.__storageLog = [];
  window.__netLog = [];
  const log = (kind, detail) => {
    try {
      window.__storageLog.push({ kind, detail, stack: (new Error().stack || '').split('\n').slice(1, 6).join(' | '), t: Date.now() });
    } catch (e) {}
  };
  const origSet = Storage.prototype.setItem;
  const origRemove = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { log('setItem', k + ' len=' + String(v).length); return origSet.call(this, k, v); };
  Storage.prototype.removeItem = function (k) { log('removeItem', k); return origRemove.call(this, k); };
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
    const resp = await origFetch.apply(this, args);
    if (resp.status >= 400) {
      window.__netLog.push({ url, status: resp.status, stack: (new Error().stack || '').split('\n').slice(1, 5).join(' | ') });
    }
    return resp;
  };
})();
"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    ])
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    context.add_init_script(INIT_SCRIPT)
    page = context.new_page()
    page.goto(BASE, wait_until='domcontentloaded', timeout=30000)
    page.wait_for_selector('#brycen-auth-backdrop:not([hidden])', timeout=15000)

    # Wrong password first (mirror the gate test)
    page.fill('#brycen-auth-backdrop input[name=username]', ADMIN_USER)
    page.fill('#brycen-auth-backdrop input[name=password]', 'wrong-password')
    with page.expect_response(lambda r: '/api/auth/login' in r.url) as ri:
        page.evaluate("() => document.querySelector('#brycen-auth-backdrop form').requestSubmit()")
    print('wrong-password resp status:', ri.value.status)

    # Correct password
    page.fill('#brycen-auth-backdrop input[name=username]', ADMIN_USER)
    page.fill('#brycen-auth-backdrop input[name=password]', ADMIN_PASS)
    with page.expect_response(lambda r: '/api/auth/login' in r.url) as ri:
        page.evaluate("() => document.querySelector('#brycen-auth-backdrop form').requestSubmit()")
    print('admin resp status:', ri.value.status)

    # Sample storage + logs over time
    for i in range(6):
        time.sleep(2)
        state = page.evaluate("""() => ({
            a: localStorage.getItem('brycen3d_access_token'),
            r: localStorage.getItem('brycen3d_refresh_token'),
            overlayHidden: document.getElementById('brycen-auth-backdrop')?.hidden,
            modeDialogOpen: document.getElementById('startupModeDialog')?.open,
            notice: (document.getElementById('notice')?.textContent || '').slice(0, 120),
        })""")
        print(f"t+{(i+1)*2}s", json.dumps({**state, 'a': (state['a'] or 'null')[:20], 'r': (state['r'] or 'null')[:20]}))

    slog = page.evaluate('() => window.__storageLog')
    print('\n=== STORAGE LOG ===')
    for e in slog:
        print(f"[{e['t']}] {e['kind']} {e['detail']}\n    stack: {e['stack']}")

    nlog = page.evaluate('() => window.__netLog')
    print('\n=== HTTP >=400 LOG ===')
    for e in nlog:
        print(f"{e['status']} {e['url']}\n    stack: {e['stack']}")

    page.screenshot(path='ui_shots/diag-after-login.png')
    browser.close()
