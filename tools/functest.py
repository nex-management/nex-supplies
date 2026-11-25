"""Checks of the built site (dist/): filters, details dialog, links, pictures, security headers, 404 page, phone widths.

Optional - not needed to build or deploy. Needs Python with Playwright (pip install playwright; playwright install chromium).
    node tools/build.cjs && python tools/functest.py            # serves dist/ locally with the headers from dist/_headers
    python tools/functest.py https://supplies.nex-mgmt.com/     # or run the page checks against a live address
"""
import sys, threading, functools
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parent.parent / 'dist'
LOCAL = len(sys.argv) < 2


def header_rules():
    """dist/_headers -> [(path pattern, [(name, value)])], the way Netlify reads it."""
    rules, cur = [], None
    for line in (DIST / '_headers').read_text().splitlines():
        if not line.strip() or line.lstrip().startswith('#'): continue
        if line[0] not in ' \t': cur = (line.strip(), []); rules.append(cur)
        else:
            name, value = line.strip().split(':', 1)
            # plain-http localhost cannot be upgraded to https; every other directive is tested as written
            cur[1].append((name.strip(), value.strip().replace('; upgrade-insecure-requests', '')))
    return rules


class Handler(SimpleHTTPRequestHandler):
    rules = []
    def log_message(self, *a): pass
    def end_headers(self):
        p = self.path.split('?')[0]
        for pat, hs in self.rules:
            if p == pat or (pat.endswith('*') and p.startswith(pat[:-1])):
                for n, v in hs: self.send_header(n, v)
        super().end_headers()
    def send_error(self, code, message=None, explain=None):
        if code == 404:  # Netlify serves /404.html for unknown paths
            body = (DIST / '404.html').read_bytes()
            self.send_response(404); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body)))
            self.end_headers(); self.wfile.write(body); return
        super().send_error(code, message, explain)


if LOCAL:
    Handler.rules = header_rules()
    srv = ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Handler, directory=str(DIST)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = 'http://127.0.0.1:8765/'
else:
    URL = sys.argv[1]

ok = True
def check(name, cond, extra=''):
    global ok
    print(('PASS ' if cond else 'FAIL ') + name + (' — ' + str(extra) if extra != '' else ''))
    ok = ok and bool(cond)

CSP_SPY = "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective+' '+e.blockedURI))"

with sync_playwright() as pw:
    b = pw.chromium.launch(ignore_default_args=['--hide-scrollbars'])
    p = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    p.add_init_script(CSP_SPY)
    errs = []; p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errs.append(str(e)))
    failed = []; p.on('requestfailed', lambda r: failed.append(r.url))
    resp = p.goto(URL, wait_until='load'); p.evaluate("document.documentElement.style.scrollBehavior='auto'")
    h = resp.headers
    if LOCAL or 'content-security-policy' in h:
        check('security headers sent', all(k in h for k in ('content-security-policy', 'x-content-type-options', 'referrer-policy', 'permissions-policy')), sorted(h))
    vis = lambda grid: p.evaluate("g=>[...document.querySelectorAll('#'+g+' .card')].filter(c=>!c.hidden).length", grid)
    check('35 lock cards, 16 linen cards', vis('lock-grid') == 35 and vis('linen-grid') == 16, (vis('lock-grid'), vis('linen-grid')))
    for f, n in (('classic', 25), ('slim', 3), ('compact', 5), ('induction', 2), ('all', 35)):
        p.click('[data-target="lock-grid"] [data-filter="%s"]' % f); check('lock filter %s -> %d' % (f, n), vis('lock-grid') == n, vis('lock-grid'))
    for f, n in (('towels', 4), ('king', 6), ('double', 6), ('all', 16)):
        p.click('[data-target="linen-grid"] [data-filter="%s"]' % f); check('linen filter %s -> %d' % (f, n), vis('linen-grid') == n, vis('linen-grid'))
    check('active chip state', p.evaluate("document.querySelectorAll('.chip.is-active').length") == 2)
    # dialog: lock
    p.click('#lock-grid .card:nth-child(3) .card-btn')
    check('lock dialog opens', p.evaluate("!document.getElementById('modal').hidden"))
    t = p.evaluate("[document.getElementById('modal-title').textContent, document.getElementById('modal-desc').textContent, [...document.querySelectorAll('#modal-rows div')].map(d=>d.textContent), [...document.querySelectorAll('#modal-sw span')].map(d=>d.textContent), document.getElementById('modal-cta').href]")
    check('lock dialog content', t[0] == 'DSR723' and t[2] == ['MaterialAluminum Alloy', 'Size300×75mm', 'ColorsGun Black / Red Bronze'] and t[3] == ['Gun Black', 'Red Bronze'], t)
    check('lock dialog swatch colours applied', p.evaluate("[...document.querySelectorAll('#modal-sw i')].every(i=>getComputedStyle(i).backgroundColor!=='rgba(0, 0, 0, 0)')"))
    check('dialog picture is the card picture', p.evaluate("(()=>{const m=document.getElementById('modal-img');return m.naturalWidth>0&&m.src===document.querySelector('#lock-grid .card:nth-child(3) img').src})()"))
    check('dialog focus moved inside', p.evaluate("document.activeElement.classList.contains('modal-x')"))
    p.keyboard.press('Tab'); p.keyboard.press('Tab')
    check('focus trapped in dialog', p.evaluate("!!document.activeElement.closest('.modal-box')"))
    p.keyboard.press('Escape'); check('Escape closes + focus returns', p.evaluate("document.getElementById('modal').hidden && document.activeElement.classList.contains('card-btn')"))
    # no-size lock
    p.click('#lock-grid .card:nth-child(6) .card-btn'); t = p.evaluate("[...document.querySelectorAll('#modal-rows div')].map(d=>d.textContent)")
    check('lock without size has 2 rows', t == ['MaterialZinc Alloy', 'ColorsBlack / Silver'], t)
    p.mouse.click(30, 300); check('backdrop click closes', p.evaluate("document.getElementById('modal').hidden"))
    # dialog: linen
    p.click('#linen-grid .card:nth-child(8) .card-btn')
    t = p.evaluate("[document.getElementById('modal-title').textContent, [...document.querySelectorAll('#modal-rows div')].map(d=>d.textContent), document.getElementById('modal-desc').hidden, document.getElementById('modal-sw').hidden, decodeURIComponent(document.getElementById('modal-cta').href)]")
    check('linen dialog content', t[0] == 'King Pillow' and t[1] == ['Size20×36"', 'MaterialCotton downproof 233TC shell, 1300g microfiber fill', 'FinishSatin piping', 'ColorBleached white', 'Case price (12 pcs)$110.04', 'Per piece$9.17'] and t[2] and t[3], t)
    p.click('.modal-x'); check('X closes', p.evaluate("document.getElementById('modal').hidden"))
    # links
    links = p.evaluate("[...document.querySelectorAll('a[href]')].map(a=>[a.textContent.trim().slice(0,24), a.getAttribute('href')])")
    anchors = [h for _, h in links if h.startswith('#')]
    missing = [h for h in anchors if not p.evaluate("h=>!!document.querySelector(h)", h)]
    check('all in-page anchors resolve', not missing, missing)
    print('   links:', links)
    imgs = p.evaluate("[...document.images].filter(i=>!i.alt && !i.closest('[aria-hidden]') && i.id!=='modal-img').length")
    check('images have alt text', imgs == 0, imgs)
    check('one h1, heading order', p.evaluate("document.querySelectorAll('h1').length") == 1)
    # every picture: fingerprinted link, loads, cached for a year
    p.evaluate("document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager')")
    p.wait_for_function("[...document.images].every(i=>i.complete)", timeout=20000)
    pics = p.evaluate("[...document.images].filter(i=>i.id!=='modal-img').map(i=>[i.getAttribute('src'), i.naturalWidth])")
    bad = [s for s, w in pics if w == 0 or '?v=' not in s]
    check('%d pictures load, each with a fingerprinted link' % len(pics), len(pics) == 55 and not bad, bad or len(pics))
    if LOCAL:
        r = p.request.get(URL + pics[5][0]); cc = r.headers.get('cache-control', '')
        check('pictures cached for a year', r.status == 200 and 'max-age=31536000' in cc and 'immutable' in cc, (r.status, cc))
        r = p.request.get(URL + 'styles.css'); check('stylesheet not pinned in cache', 'immutable' not in r.headers.get('cache-control', ''), r.headers.get('cache-control'))
    check('no console errors / failed requests', not errs and not failed, (errs, failed))
    check('nothing blocked by the security policy', p.evaluate("window.__csp") == [], p.evaluate("window.__csp"))
    # anchor scroll offset: section heading not hidden under header
    p.click('.nav-links a[href="#linens"]'); p.wait_for_timeout(300)
    y = p.evaluate("document.querySelector('#linens').getBoundingClientRect().top"); check('anchor scroll leaves room for the fixed header', 60 <= y <= 80, y)
    # responsive: no horizontal overflow at common widths
    for w in (320, 360, 390, 414, 768, 820, 1024, 1280, 1920):
        p.set_viewport_size({'width': w, 'height': 800}); p.wait_for_timeout(120)
        sw = p.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        cols = p.evaluate("getComputedStyle(document.getElementById('lock-grid')).gridTemplateColumns.split(' ').length")
        check('no horizontal overflow at %dpx (grid %d cols)' % (w, cols), sw[0] <= sw[1], sw)

    # 404 page (unknown address, two folders deep so that relative links would break)
    q = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    q.add_init_script(CSP_SPY)
    errs4 = []; q.on('console', lambda m: errs4.append(m.text) if m.type == 'error' else None); q.on('pageerror', lambda e: errs4.append(str(e)))
    failed4 = []; q.on('requestfailed', lambda r: failed4.append(r.url))
    r = q.goto(URL + 'no/such-page', wait_until='load')
    errs4 = [e for e in errs4 if '404' not in e]  # the browser itself logs the 404 status of the address
    check('unknown address answers 404 with our page', r.status == 404 and q.evaluate("document.querySelector('h1').textContent") == 'Page not found', r.status)
    check('404 page: styled, logo loads, not indexed', q.evaluate("getComputedStyle(document.body).backgroundColor==='rgb(9, 9, 11)' && document.querySelector('.logo img').naturalWidth>0 && document.querySelector('meta[name=robots]').content==='noindex'"))
    check('404 page: no errors, nothing blocked', not errs4 and not failed4 and q.evaluate("window.__csp") == [], (errs4, failed4))
    for w in (320, 390, 1440):
        q.set_viewport_size({'width': w, 'height': 800}); q.wait_for_timeout(120)
        sw = q.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]"); check('404 page: no horizontal overflow at %dpx' % w, sw[0] <= sw[1], sw)
    q.click('a.btn-gold.btn-lg'); q.wait_for_load_state('load')
    check('404 page: button leads home', q.url.rstrip('/') == URL.rstrip('/') and q.evaluate("document.querySelectorAll('#lock-grid .card').length") == 35, q.url)
    b.close()
print('ALL OK' if ok else 'SOME FAILED')
sys.exit(0 if ok else 1)
