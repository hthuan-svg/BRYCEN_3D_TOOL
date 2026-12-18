import os
# Diagnostic: post-login flow — which dialog opens, console, HTTP errors.
import time
from playwright.sync_api import sync_playwright

BASE = 'http://192.168.249.75:8770'
LOG = []

def log(*a):
    line = ' | '.join(str(x) for x in a)
    LOG.append(line)
    print(line, flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page = browser.new_page()
    console, errors, responses = [], [], []

    page.on('console', lambda msg: console.append(f'{msg.type}: {msg.text}'))
    page.on('pageerror', lambda e: errors.append(f'PAGEERROR: {e}'))
    page.on('response', lambda r: responses.append(f'{r.status} {r.request.method} {r.url}'))

    page.goto(BASE, wait_until='domcontentloaded', timeout=60000)
    page.wait_for_selector('#brycen-auth-backdrop input[name=username]', timeout=15000)
    log('--- login overlay visible ---')

    page.fill('#brycen-auth-backdrop input[name=username]', 'admin')
    page.fill('#brycen-auth-backdrop input[name=password]', 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")')
    page.click('#brycen-auth-backdrop .brycen-auth-submit')
    log('--- login submitted ---')

    # Wait for either dialog to open
    try:
        page.wait_for_selector('#startupModeDialog[open], #operatorAccountDialog[open]', timeout=20000)
        log('--- a dialog opened ---')
    except Exception as e:
        log('--- no dialog opened within 20s ---')

    time.sleep(2)

    for k in ['brycen.auth.access', 'brycen.auth.refresh', 'brycen-bpo3d-operator-account']:
        try:
            v = page.evaluate("k => localStorage.getItem(k)", k)
            log('localStorage', k, '=', (v[:60] + '...') if v and len(v) > 60 else v)
        except Exception as e:
            log(k, 'ERR', e)

    for did in ['startupModeDialog', 'operatorAccountDialog']:
        try:
            st = page.evaluate(
                "id => { const d = document.getElementById(id); return d ? {open: d.open, classes: d.className} : null; }",
                did)
            log(did, st)
        except Exception as e:
            log(did, 'ERR', e)

    # any open <dialog> at all
    try:
        opens = page.evaluate("Array.from(document.querySelectorAll('dialog[open]')).map(d => d.id || d.className)")
        log('open dialogs:', opens)
    except Exception as e:
        log('open dialogs ERR', e)

    try:
        body = page.evaluate("document.body.innerText")
        tail = (body or '')[-600:]
        log('--- body tail ---')
        log(tail)
    except Exception as e:
        log('body err', e)

    log('--- console (all) ---')
    for c in console:
        log(c)
    log('--- pageerrors ---')
    for e in errors[:20]:
        log(e)
    log('--- responses non-2xx ---')
    for r in responses:
        if not r.startswith('2'):
            log(r)

    try:
        page.screenshot(path='ui_shots/diag-mode-picker.png', timeout=30000, animations='disabled')
        log('--- screenshot saved ---')
    except Exception as e:
        log('screenshot err', e)
    browser.close()

with open('diag_mode_picker.out.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(LOG))
print('DONE')
