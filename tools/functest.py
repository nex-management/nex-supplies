"""Checks of the built site (dist/): filters, details dialog, links, pictures, security headers, 404 page, phone widths.

Optional - not needed to build or deploy. Needs Python with Playwright (pip install playwright; playwright install chromium).
    node tools/build.cjs && python tools/functest.py            # serves dist/ locally with the headers from dist/_headers
    python tools/functest.py https://supplies.nex-mgmt.com/     # or run the page checks against a live address
"""
import sys, threading, functools
from pathlib import Path
from urllib.parse import unquote
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parent.parent / 'dist'
LOCAL = len(sys.argv) < 2
MAIL = 'mailto:Mendy@nex-mgmt.com'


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
LOCKS, LINENS, FURN = '[data-target="prodsGrid"]', '[data-target="linGrid"]', '[data-target="furnGrid"]'
OPEN = "document.getElementById('modal').classList.contains('open')"
ROWS = "[...document.querySelectorAll('#mContent .modal-row')].map(d=>d.textContent)"
# the dialog's quote link, or the text that replaces it in "Coming Soon" mode
QUOTE = "(()=>{const q=document.querySelector('#mContent .quote-btn');if(q)return decodeURIComponent(q.href);const s=document.querySelector('#mContent .soon-btn');return s?s.textContent:null})()"

with sync_playwright() as pw:
    b = pw.chromium.launch(ignore_default_args=['--hide-scrollbars'])
    p = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    p.add_init_script(CSP_SPY)
    errs = []; p.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errs.append(str(e)))
    failed = []; p.on('requestfailed', lambda r: failed.append(r.url))
    resp = p.goto(URL, wait_until='load'); p.evaluate("document.documentElement.style.scrollBehavior='auto'")
    # "Coming Soon" (src/data.json comingSoon): sections not on sale yet show no prices and no quote buttons
    SOON = p.evaluate("JSON.parse(document.getElementById('catalog').textContent).soon || {}")
    S_LOCK, S_LIN, S_FURN = bool(SOON.get('lock')), bool(SOON.get('linen')), bool(SOON.get('furn'))
    print('MODE: Coming Soon on ' + (', '.join(n for n, s in (('locks', S_LOCK), ('linens', S_LIN), ('furniture', S_FURN)) if s) or 'nothing (everything on sale)'))
    h = resp.headers
    if LOCAL or 'content-security-policy' in h:
        check('security headers sent', all(k in h for k in ('content-security-policy', 'x-content-type-options', 'referrer-policy', 'permissions-policy')), sorted(h))
    vis = lambda grid: p.evaluate("g=>[...document.querySelectorAll('#'+g+' .product-card')].filter(c=>!c.hidden).length", grid)
    check('35 lock cards, 16 linen cards, 16 furniture cards', vis('prodsGrid') == 35 and vis('linGrid') == 16 and vis('furnGrid') == 16, (vis('prodsGrid'), vis('linGrid'), vis('furnGrid')))
    for f, n in (('panel', 25), ('slim', 3), ('compact', 5), ('induction', 2), ('all', 35)):
        p.click('%s [data-filter="%s"]' % (LOCKS, f)); check('lock filter %s -> %d' % (f, n), vis('prodsGrid') == n, vis('prodsGrid'))
    for f, n in (('towels', 4), ('king', 6), ('double', 6), ('all', 16)):
        p.click('%s [data-filter="%s"]' % (LINENS, f)); check('linen filter %s -> %d' % (f, n), vis('linGrid') == n, vis('linGrid'))
    for f, n in (('bedroom', 2), ('casegoods', 7), ('seating', 2), ('bathroom', 3), ('lighting', 1), ('accessories', 1), ('all', 16)):
        p.click('%s [data-filter="%s"]' % (FURN, f)); check('furniture filter %s -> %d' % (f, n), vis('furnGrid') == n, vis('furnGrid'))
    check('one active tab per group', p.evaluate("document.querySelectorAll('.ftab.active').length") == 3)

    # dialog: lock, opened with the mouse
    p.click('#prodsGrid .product-card:nth-child(3)')
    check('lock dialog opens', p.evaluate(OPEN))
    t = p.evaluate("[document.getElementById('mTitle').textContent, document.querySelector('#mContent .m-desc').textContent, %s, [...document.querySelectorAll('#mContent .modal-cdot')].map(d=>d.textContent), %s]" % (ROWS, QUOTE))
    check('lock dialog content', t[0] == 'DSR723' and t[1] == 'Glass-look card panel with lever handle.' and t[2] == ['MaterialAluminum Alloy', 'Size300×75mm', 'ColorsGun Black / Red Bronze'] and t[3] == ['Gun Black', 'Red Bronze'], t)
    check('lock quote e-mail' if not S_LOCK else 'lock dialog: Coming Soon instead of the quote button', t[4] == ('Coming Soon' if S_LOCK else MAIL + "?subject=Quote Request: DSR723&body=Hello,\r\n\r\nI'd like a wholesale quote for model DSR723.\r\n\r\n- Number of rooms / units:\r\n- Preferred color:\r\n- Property name:\r\n\r\nThank you"), repr(t[4]))
    check('dialog colour dots painted', p.evaluate("[...document.querySelectorAll('#mContent .modal-cdot span')].map(i=>getComputedStyle(i).backgroundColor)") == ['rgb(44, 44, 44)', 'rgb(139, 69, 19)'])
    check('dialog picture is the card picture', p.evaluate("(()=>{const m=document.querySelector('#mContent img');return m.naturalWidth>0&&m.src===document.querySelector('#prodsGrid .product-card:nth-child(3) img').src})()"))
    check('focus moved into the dialog, no ring after a mouse click', p.evaluate("document.activeElement.classList.contains('modal-close') && getComputedStyle(document.activeElement).outlineStyle==='none'"))
    p.keyboard.press('Tab'); p.keyboard.press('Tab')
    check('focus stays inside the dialog', p.evaluate("!!document.activeElement.closest('.modal')"))
    p.keyboard.press('Escape')
    check('Escape closes, focus back on the card without a ring (opened by mouse)', p.evaluate("!%s && document.activeElement.matches('#prodsGrid .product-card:nth-child(3) .card-open') && getComputedStyle(document.activeElement.closest('.product-card')).outlineStyle==='none'" % OPEN))
    # lock without a size
    p.click('#prodsGrid .product-card:nth-child(6)'); t = p.evaluate(ROWS)
    check('lock without size has 2 rows', t == ['MaterialZinc Alloy', 'ColorsBlack / Silver'], t)
    p.mouse.click(30, 300); check('click outside closes', p.evaluate('!' + OPEN))
    # dialog: linen
    p.click('#linGrid .product-card:nth-child(8)')
    t = p.evaluate("[document.getElementById('mTitle').textContent, %s, %s]" % (ROWS, QUOTE))
    check('linen dialog content' + (' (no prices)' if S_LIN else ''), t[0] == 'King Pillow' and t[1] == ['Size20×36"', 'MaterialCotton downproof 233TC shell, 1300g microfiber fill', 'FinishSatin piping', 'ColorBleached white'] + ([] if S_LIN else ['Case price (12 pcs)$110.04', 'Per piece$9.17']), t)
    check('linen quote e-mail' if not S_LIN else 'linen dialog: Coming Soon instead of the quote button', t[2] == ('Coming Soon' if S_LIN else MAIL + "?subject=Quote Request: King Pillow&body=Hello,\r\n\r\nI'd like a wholesale quote for King Pillow (20×36\").\r\n\r\n- Quantity:\r\n- Number of rooms:\r\n- Property name:\r\n\r\nThank you"), repr(t[2]))
    p.click('.modal-close'); check('✕ closes', p.evaluate('!' + OPEN))
    # dialog: furniture - bed (second picture only in the dialog), sofa (two pictures on the card), wardrobe (one picture)
    FPICS = "[...document.querySelectorAll('#mContent .m-furn img')].map(i=>[i.alt, i.naturalWidth>0 || !i.complete])"
    p.click('#furnGrid .product-card:nth-child(1)')
    t = p.evaluate("[document.getElementById('mTitle').textContent, %s, %s, %s]" % (ROWS, QUOTE, FPICS))
    check('furniture dialog content' + (' (no price)' if S_FURN else ''), t[0] == 'Hotel Bed Platform' and t[1] == ['CategoryBedroom'] + ([] if S_FURN else ['PriceQuoted per project']), t[:2])
    check('furniture quote e-mail' if not S_FURN else 'furniture dialog: Coming Soon instead of the quote button', t[2] == ('Coming Soon' if S_FURN else MAIL + "?subject=Quote Request: Hotel Bed Platform&body=Hello,\r\n\r\nI'd like a quote for Hotel Bed Platform.\r\n\r\n- Quantity:\r\n- Number of rooms:\r\n- Property name:\r\n\r\nThank you"), repr(t[2]))
    p.wait_for_function("[...document.querySelectorAll('#mContent .m-furn img')].every(i=>i.complete && i.naturalWidth>0)", timeout=10000)
    check('furniture dialog: both pictures of the bed', p.evaluate("[...document.querySelectorAll('#mContent .m-furn img')].map(i=>i.alt)") == ['Hotel Bed Platform', 'Hotel Bed Platform, styled with headboard and bedding'])
    check('furniture dialog: button label', p.evaluate("document.querySelector('#mContent .quote-btn, #mContent .soon-btn').textContent") == ('Coming Soon' if S_FURN else 'Request Quote'))
    p.keyboard.press('Escape')
    check('sofa card shows the sofa closed and open', p.evaluate("[...document.querySelectorAll('#furnGrid .product-card:nth-child(3) img')].map(i=>i.alt)") == ['Hotel Sleeper Sofa, closed', 'Hotel Sleeper Sofa, open'])
    p.click('#furnGrid .product-card:nth-child(5)'); p.wait_for_timeout(200)
    check('single-picture item: one picture in the dialog', p.evaluate("[...document.querySelectorAll('#mContent .m-furn img')].map(i=>i.alt)") == ['Hotel Wardrobe'])
    p.keyboard.press('Escape')
    fspec = p.evaluate("[...document.querySelectorAll('#furnGrid .product-card')].map(c=>[c.querySelector('.product-spec, .soon-tag').textContent, c.querySelector('.cat-pill').textContent])")
    check('furniture cards: %s + category' % ('Coming Soon' if S_FURN else 'price on request'), all(x[0] == ('Coming Soon' if S_FURN else 'Price on request') for x in fspec) and [x[1] for x in fspec].count('Casegoods') == 7, fspec[:3])
    # keyboard only: Tab to a card, Enter opens, Escape returns with a visible ring
    p.evaluate("document.querySelector('#linGrid .product-card:nth-child(1) .card-open').focus()"); p.keyboard.press('Tab'); p.keyboard.press('Enter')
    check('Enter on a card opens its details, close button shows its ring', p.evaluate(OPEN + " && document.getElementById('mTitle').textContent==='Hand Towel' && getComputedStyle(document.activeElement).outlineStyle==='solid'"))
    p.keyboard.press('Escape')
    check('keyboard: focus returns to the card with a visible ring', p.evaluate("document.activeElement.matches('#linGrid .product-card:nth-child(2) .card-open') && getComputedStyle(document.activeElement.closest('.product-card')).outlineStyle==='solid'"))
    p.keyboard.press('Space'); check('Space on a card opens its details', p.evaluate(OPEN)); p.keyboard.press('Escape')

    # "Coming Soon" tags and prices on the cards, per section
    for grid, s, n, name in (('prodsGrid', S_LOCK, 35, 'lock'), ('linGrid', S_LIN, 16, 'linen'), ('furnGrid', S_FURN, 16, 'furniture')):
        tags = p.evaluate("g=>[...document.querySelectorAll('#'+g+' .product-card')].map(c=>{const t=c.querySelector('.soon-tag');return t?t.textContent:null})", grid)
        check('%s cards: %s' % (name, 'all %d say Coming Soon' % n if s else 'no Coming Soon tag'), tags == (['Coming Soon'] * n if s else [None] * n), tags.count('Coming Soon'))
    if S_FURN:
        check('no furniture price text left', not p.evaluate("/Price on request/.test(document.querySelector('main').innerHTML)"))
    if S_LIN:
        leak = p.evaluate("""[document.querySelectorAll('.lin-price,.lin-piece').length, /per piece|case of 12</.test(document.querySelector('main').innerHTML), /"price"/.test(document.getElementById('catalog').textContent), /Offer|ItemList/.test(document.querySelector('script[type="application/ld+json"]').textContent)]""")
        check('no linen price anywhere: cards, dialogs data, structured data', leak == [0, False, False, False], leak)
    else:
        check('linen prices in the structured data', p.evaluate("""/"ItemList"/.test(document.querySelector('script[type="application/ld+json"]').textContent)"""))
        prices = p.evaluate("[...document.querySelectorAll('#linGrid .product-card')].map(c=>[c.querySelector('.product-name').textContent, c.querySelector('.lin-price').textContent.trim(), c.querySelector('.lin-piece').textContent])")
        check('linen prices', prices[0] == ['Bath Towel', '$67.32 / case of 12', '$5.61 per piece'] and prices[5] == ['King Flat Sheet', '$181.80 / case of 12', '$15.15 per piece'] and prices[13] == ['Double Pillow', '$97.20 / case of 12', '$8.10 per piece'], (prices[0], prices[5], prices[13]))

    # links
    links = p.evaluate("[...document.querySelectorAll('a[href]')].map(a=>[a.textContent.trim().replace(/\\s+/g,' ').slice(0,24), a.getAttribute('href')])")
    anchors = [h for _, h in links if h.startswith('#') and len(h) > 1]
    missing = [h for h in anchors if not p.evaluate("h=>!!document.querySelector(h)", h)]
    check('all in-page anchors resolve', not missing, missing)
    by = {t: unquote(h) for t, h in links}
    check('hero quote e-mail', by['Request Quote'] == MAIL + '?subject=Nex Group Supplies — Quote Request', by['Request Quote'])
    check('key-card order e-mail', by['Order Custom Cards'] == MAIL + "?subject=Key Card Order&body=Hello,\r\n\r\nI'd like to order custom key cards.\r\n\r\n- Hotel/Property name:\r\n- Quantity:\r\n- Logo file: (attach)\r\n\r\nThank you", repr(by['Order Custom Cards']))
    check('contact e-mail', by['Email for a Quote'] == MAIL + "?subject=Nex Group Supplies — Quote Request&body=Hello,\r\n\r\nI'm interested in getting a wholesale quote for:\r\n\r\n- Property name:\r\n- Number of rooms:\r\n- Products needed:\r\n\r\nThank you", repr(by['Email for a Quote']))
    cat_links = [h for _, h in links if _.startswith(('🔐', '🛏', '🛋'))]
    check('footer contact + category links', by['Contact'] == MAIL and cat_links == ['#products', '#linens', '#furniture'], (by['Contact'], cat_links))
    check('menu link to furniture', p.evaluate("!!document.querySelector('.nav-links a[href=\"#furniture\"]')"))
    print('   links:', links)
    imgs = p.evaluate("[...document.images].filter(i=>!i.alt).length")
    check('images have alt text', imgs == 0, imgs)
    check('one h1, seven section headings, every product name is a heading with a button', p.evaluate("[document.querySelectorAll('h1').length, document.querySelectorAll('h2').length, document.querySelectorAll('h3.product-name > button.card-open').length]") == [1, 7, 67])
    # every picture: fingerprinted link, loads, cached for a year
    p.evaluate("document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager')")
    p.wait_for_function("[...document.images].every(i=>i.complete)", timeout=20000)
    pics = p.evaluate("[...document.images].filter(i=>!i.closest('#mContent')).map(i=>[i.getAttribute('src'), i.naturalWidth])")
    bad = [s for s, w in pics if w == 0 or '?v=' not in s]
    check('%d pictures load, each with a fingerprinted link' % len(pics), len(pics) == 72 and not bad, bad or len(pics))
    if LOCAL:
        r = p.request.get(URL + pics[5][0]); cc = r.headers.get('cache-control', '')
        check('pictures cached for a year', r.status == 200 and 'max-age=31536000' in cc and 'immutable' in cc, (r.status, cc))
        r = p.request.get(URL + 'styles.css'); check('stylesheet not pinned in cache', 'immutable' not in r.headers.get('cache-control', ''), r.headers.get('cache-control'))
    check('no console errors / failed requests', not errs and not failed, (errs, failed))
    check('nothing blocked by the security policy', p.evaluate("window.__csp") == [], p.evaluate("window.__csp"))
    # menu link: the section's label must stay visible below the sticky bar
    for sec in ('linens', 'furniture'):
        p.click('.nav-links a[href="#%s"]' % sec); p.wait_for_timeout(300)
        y = p.evaluate("s=>[document.querySelector('nav').getBoundingClientRect().bottom, document.querySelector('#'+s+' .section-label').getBoundingClientRect().top]", sec); check('menu link %s: section label visible below the bar' % sec, y[1] > y[0] + 8, y)
    # responsive: no horizontal overflow at common widths
    for w in (320, 360, 390, 414, 768, 820, 1024, 1280, 1920):
        p.set_viewport_size({'width': w, 'height': 800}); p.wait_for_timeout(120)
        sw = p.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth, document.body.scrollWidth]")
        cols = p.evaluate("getComputedStyle(document.getElementById('prodsGrid')).gridTemplateColumns.split(' ').length")
        check('no horizontal overflow at %dpx (grid %d cols)' % (w, cols), sw[0] <= sw[1] and sw[2] <= sw[1], sw)

    # 404 page (unknown address, two folders deep so that relative links would break)
    q = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    q.add_init_script(CSP_SPY)
    errs4 = []; q.on('console', lambda m: errs4.append(m.text) if m.type == 'error' else None); q.on('pageerror', lambda e: errs4.append(str(e)))
    failed4 = []; q.on('requestfailed', lambda r: failed4.append(r.url))
    r = q.goto(URL + 'no/such-page', wait_until='load')
    errs4 = [e for e in errs4 if '404' not in e]  # the browser itself logs the 404 status of the address
    check('unknown address answers 404 with our page', r.status == 404 and q.evaluate("document.querySelector('h1').textContent") == 'Page not found', r.status)
    check('404 page: styled, logo loads, not indexed', q.evaluate("getComputedStyle(document.body).backgroundColor==='rgb(9, 8, 10)' && document.querySelector('.nav-logo img').naturalWidth>0 && document.querySelector('meta[name=robots]').content==='noindex'"))
    check('404 page: no errors, nothing blocked', not errs4 and not failed4 and q.evaluate("window.__csp") == [], (errs4, failed4))
    for w in (320, 390, 1440):
        q.set_viewport_size({'width': w, 'height': 800}); q.wait_for_timeout(120)
        sw = q.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]"); check('404 page: no horizontal overflow at %dpx' % w, sw[0] <= sw[1], sw)
    q.click('.hero-actions .btn-primary'); q.wait_for_load_state('load')
    check('404 page: button leads home', q.url.rstrip('/') == URL.rstrip('/') and q.evaluate("document.querySelectorAll('#prodsGrid .product-card').length") == 35, q.url)
    b.close()
print('ALL OK' if ok else 'SOME FAILED')
sys.exit(0 if ok else 1)
