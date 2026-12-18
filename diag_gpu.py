import os
# Diagnostic: does real-GPU (no SwiftShader) headless Chromium work better for
# WebGL rendering, screenshots and clicks on this Windows machine?
import time
from playwright.sync_api import sync_playwright

BASE = 'http://192.168.249.75:8770'
LOG = []

def log(*a):
    line = ' | '.join(str(x) for x in a)
    LOG.append(line)
    print(line, flush=True)

VARIANTS = [
    ('default-headless', []),
    ('headless-new-no-flags', []),
]

with sync_playwright() as p:
    for label, args in VARIANTS:
        log(f'=== variant: {label} args={args} ===')
        try:
            browser = p.chromium.launch(headless=True, args=args)
            page = browser.new_page(viewport={'width': 1440, 'height': 900})
            # 1. raw WebGL support
            gl = page.evaluate("""() => {
                const c = document.createElement('canvas');
                const gl2 = c.getContext('webgl2');
                const dbg = gl2 && gl2.getExtension('WEBGL_debug_renderer_info');
                return {webgl2: !!gl2, renderer: dbg ? gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null};
            }""")
            log('webgl probe:', gl)
            # 2. boot the app with login + operator dialog
            page.goto(BASE, wait_until='domcontentloaded', timeout=60000)
            page.wait_for_selector('#brycen-auth-backdrop input[name=username]', timeout=15000)
            page.fill('#brycen-auth-backdrop input[name=username]', 'admin')
            page.fill('#brycen-auth-backdrop input[name=password]', 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")')
            page.click('#brycen-auth-backdrop .brycen-auth-submit')
            try:
                page.wait_for_selector('#operatorAccountDialog[open]', timeout=8000)
                page.select_option('#operatorLocation', 'VN_C')
                page.fill('#operatorName', 'Diag_GPU')
                page.click('#operatorAccountSave')
                page.wait_for_selector('#operatorAccountDialog:not([open])', timeout=10000)
            except Exception as e:
                log('operator step:', str(e)[:80])
            page.wait_for_selector('#startupModeDialog[open]', timeout=20000)
            log('mode picker open')
            # 3. screenshot at mode picker
            t0 = time.perf_counter()
            try:
                page.screenshot(path='ui_shots/diag-gpu-picker.png', timeout=15000)
                log(f'screenshot OK in {time.perf_counter()-t0:.2f}s')
            except Exception as e:
                log('screenshot FAILED:', str(e)[:100])
            # 4. real click on Review (VN_C allows it)
            t0 = time.perf_counter()
            page.click('#startupReview', timeout=15000)
            log(f'page.click(startupReview) OK in {time.perf_counter()-t0:.2f}s')
            # 5. open first scene, then screenshot under WebGL load
            page.wait_for_function(
                "() => { const s=document.querySelector('#sceneSelect'); return s && s.options.length>1; }",
                timeout=25000)
            page.evaluate("""() => { const s=document.querySelector('#sceneSelect');
                s.value=s.options[1].value; s.dispatchEvent(new Event('change',{bubbles:true})); }""")
            page.wait_for_function(
                "() => { const fc=document.querySelector('#frameCount'); return fc && /\\d/.test(fc.textContent); }",
                timeout=60000)
            log('scene frameCount =', page.inner_text('#frameCount'))
            t0 = time.perf_counter()
            try:
                page.screenshot(path='ui_shots/diag-gpu-scene.png', timeout=20000)
                log(f'scene screenshot OK in {time.perf_counter()-t0:.2f}s')
            except Exception as e:
                log('scene screenshot FAILED:', str(e)[:100])
            browser.close()
        except Exception as e:
            log('variant failed:', str(e)[:200])
            try:
                browser.close()
            except Exception:
                pass

with open('diag_gpu.out.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(LOG))
print('DONE')
