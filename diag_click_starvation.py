import os
# Diagnostic: why does page.click('#startupReview') time out at the mode picker?
# Measures main-thread business (evaluate latency, rAF frame interval), button
# state/hit-test, then tries a real click vs a JS click.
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
    page = browser.new_page(viewport={'width': 1440, 'height': 900})

    page.goto(BASE, wait_until='domcontentloaded', timeout=60000)
    page.wait_for_selector('#brycen-auth-backdrop input[name=username]', timeout=15000)
    page.fill('#brycen-auth-backdrop input[name=username]', 'admin')
    page.fill('#brycen-auth-backdrop input[name=password]', 'os.getenv("BRYCEN_BPO3D_ADMIN_PASSWORD", "CHANGE_ME_ADMIN_PASSWORD")')
    page.click('#brycen-auth-backdrop .brycen-auth-submit')
    log('login submitted')

    # operator account dialog (fresh browser profile)
    try:
        page.wait_for_selector('#operatorAccountDialog[open]', timeout=8000)
        page.select_option('#operatorLocation', 'VN_A')
        page.fill('#operatorName', 'Diag_Starve')
        page.click('#operatorAccountSave')
        page.wait_for_selector('#operatorAccountDialog:not([open])', timeout=10000)
        log('operator dialog handled')
    except Exception as e:
        log('operator dialog step:', str(e)[:100])

    page.wait_for_selector('#startupModeDialog[open]', timeout=20000)
    log('mode picker open')

    # 1. trivial evaluate latency x5
    for i in range(5):
        t0 = time.perf_counter()
        page.evaluate('1+1')
        log(f'evaluate #{i+1}: {time.perf_counter()-t0:.3f}s')

    # 2. button state + hit test
    st = page.evaluate("""() => {
        const b = document.getElementById('startupReview');
        if (!b) return {exists:false};
        const r = b.getBoundingClientRect();
        const cx = r.left + r.width/2, cy = r.top + r.height/2;
        const hit = document.elementFromPoint(cx, cy);
        return {exists:true, disabled:b.disabled, rect:{x:r.x,y:r.y,w:r.width,h:r.height},
                hit: hit ? (hit.tagName + '#' + (hit.id||'') + ' in-button=' + b.contains(hit)) : null};
    }""")
    log('button state:', st)

    # 3. rAF frame interval (main-thread + compositor health)
    frames = page.evaluate("""() => new Promise(res => {
        const t = [];
        let n = 0;
        const step = now => { t.push(now); if (++n < 6) requestAnimationFrame(step); else res(t.slice(1).map((v,i)=>+(v-t[i]).toFixed(1))); };
        requestAnimationFrame(step);
    })""")
    log('rAF deltas ms (5 frames):', frames)

    # 4. real click with short timeout -> full error
    try:
        page.click('#startupReview', timeout=8000)
        log('page.click OK')
    except Exception as e:
        log('page.click FAILED full error:')
        log(str(e))

    # 5. if dialog still open, JS click and verify the app reacts
    still_open = page.evaluate("() => document.getElementById('startupModeDialog').open")
    log('dialog still open after page.click attempt:', still_open)
    if still_open:
        page.evaluate("() => document.getElementById('startupReview').click()")
        time.sleep(1.5)
        log('after JS click, dialog open =', page.evaluate("() => document.getElementById('startupModeDialog').open"))

    browser.close()

with open('diag_click_starvation.out.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(LOG))
print('DONE')
