#!/usr/bin/env python3
"""Checks for the stage A search fixes (29 Dec 2026).

  python3 -m http.server 8861 --bind 127.0.0.1        (in the site folder, first)
  python3 tools/checks/stage_a_check.py http://127.0.0.1:8861
  python3 tools/checks/stage_a_check.py http://127.0.0.1:8861 --browser webkit

SAFE BY DESIGN: only a local address is accepted, every request to anywhere else is
blocked, sendBeacon is replaced by a recorder, and the booking form is never submitted.
Starts no server. Headless, one browser at a time.

Works on the source folder and on the built site (serve dist/ instead).

stage_a_baseline.json holds what the page looked like BEFORE stage A (text hashes and
section positions), with three known changes swapped in: the reworded booking sentence,
the hidden "needs JavaScript" line, and a space between the two lines of the headline.

What was added to the homepage on purpose since then is listed in ADDED. Those elements
are hidden here before measuring, so everything else must still match to the pixel. If Karine has
published new wording since, the text checks will differ for that reason: look at which
section is named before assuming something broke.

Needs: python3 with playwright, and its chromium or webkit.
"""
import argparse, datetime, hashlib, json, os, re, sys, urllib.request
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'stage_a_baseline.json')
ADDED = '.more-links,.welcome-who,.where-i-am,.footer-pages,#voucherAmountNote'
# The one sentence of hers that was changed on purpose: Reiki is in person only. Now, then before.
REWORDED = ('a reading, in person or online, or a Reiki healing in person.', 'a reading or a Reiki healing, in person or online.')
ADDED_IDS = {'welcomeWho', 'journeyMore', 'vouchersMore', 'whereIAm', 'footerPages', 'voucherAmountNote', 'aboutMore'}
SIZES = ((390, 664), (1440, 900))
LOCAL = ('localhost', '127.0.0.1', '::1')

# ?book= value -> the session the form should have ticked. None = left as it was.
BOOK_KEYS = {
    'readings': 'readings-90', 'readings-30': 'readings-90', 'readings-60': 'readings-150',
    'reiki': 'reiki-110', 'reiki-60': 'reiki-110',
    '': None, 'nonsense': None, 'readings-150': None, 'reiki-30': None, '%22%5D%3Cb%3E': None, '%E0%A4%A': None,
}
SILENT = ('http://localhost', 'http://127.0.0.1', 'http://[::1]', 'http://10.0.0.5', 'http://192.168.1.20',
          'http://172.16.0.9', 'http://nicks-mac.local', 'https://a-b-c.trycloudflare.com',
          'https://abc.ngrok-free.app', 'https://abc.ngrok.io', 'https://abc.loca.lt')
# The live site must still count. The dashboard preview is unaffected by the guard: it still
# sends, and the platform drops anything whose path starts /site-preview/.
COUNTED = ('https://karinesmatthews.com', 'https://www.karinesmatthews.com')

RECORD = """(()=>{window.__beacons=[];
  Object.defineProperty(navigator,'sendBeacon',{value:(u,d)=>{window.__beacons.push([u,d]);return true}});})()"""

STATE = r"""()=>{
  const secs=[...document.querySelectorAll('header[id],section[id],main>*[id],footer,#drawer')], sections={};
  secs.forEach(s=>{const r=s.getBoundingClientRect();
    const c=s.cloneNode(true); c.querySelectorAll('noscript,ADDED').forEach(n=>n.remove());
    sections[s.id||s.tagName.toLowerCase()]={raw:c.textContent.replace(/\s+/g,' ').trim(),
      box:[r.left+scrollX,r.top+scrollY,r.width,r.height]}});
  return {sections, ids:[...document.querySelectorAll('[id]')].map(e=>e.id),
    jsonld:JSON.parse(document.querySelector('#ldSchema').textContent)['@graph']}}""".replace('ADDED', ADDED)

# Measured with every photo in, on the original site and here, so a slow photo cannot move the result.
PHOTOS = """()=>{document.querySelectorAll('img').forEach(i=>{i.loading='eager'});
  return [...document.images].filter(i=>i.getAttribute('src')).every(i=>i.complete)}"""

FORM = """()=>{const s=document.querySelector('#bookingForm input[name=session]:checked');
  const r=document.querySelector('#book').getBoundingClientRect();
  return {session:s&&s.value, onlineOff:document.querySelector('#bkFormat input[value=Online]').disabled,
    top:r.top, bottom:r.bottom, vh:innerHeight, panel:!document.querySelector('#bkHandoff').hidden,
    sendOff:document.querySelector('#book button[type=submit]').disabled, href:location.href}}"""


def text_hash(text):
    """The voucher example's dates and the footer year follow the calendar. The example shows today
    and today in three years, so both are put back to the day the baseline was taken."""
    now = datetime.date.today()
    for years in (0, 3):
        text = text.replace(f'{now.day} {now:%B} {now.year + years}', f'29 December {2026 + years}')
    text = re.sub(r'\b\d{1,2} [A-Z][a-z]+ 20\d\d\b', '<date>', text)
    text = re.sub(r'© 20\d\d', '© <year>', text)
    return hashlib.sha256(text.encode('utf-8')).hexdigest()[:16]


class Checks:
    def __init__(self): self.passed, self.failed = 0, []
    def ok(self, cond, label):
        if cond: self.passed += 1
        else: self.failed.append(label); print('FAIL', label)


def open_page(browser, base, size, motion):
    """A page that can only talk to `base`. Returns it with its outside-request and error logs."""
    w, h = size
    ctx = browser.new_context(viewport={'width': w, 'height': h}, reduced_motion=motion,
                              is_mobile=w < 500, has_touch=w < 500, service_workers='block')
    ctx.add_init_script(RECORD)
    page, outside, errors, posts = ctx.new_page(), [], [], []
    host = urlparse(base).netloc
    def route(r):
        q = r.request
        if q.method != 'GET': posts.append(q.method + ' ' + q.url)
        if q.method == 'GET' and (urlparse(q.url).netloc == host or q.url.startswith(('data:', 'blob:'))): r.continue_()
        else: outside.append(q.url); r.abort()
    ctx.route('**/*', route)
    # The blocked font stylesheet logs one "failed to load"; that is this script's doing.
    def console(m):
        ours = ('Failed to load resource' in m.text or 'Blocked by Web Inspector' in m.text) and host not in m.location.get('url', '')
        if m.type == 'error' and not ours: errors.append(m.text)
    page.on('console', console)
    page.on('pageerror', lambda e: errors.append(str(e)))
    return ctx, page, outside, errors, posts


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('base'); ap.add_argument('--browser', default='chromium', choices=('chromium', 'webkit'))
    a = ap.parse_args()
    base = a.base.rstrip('/')
    if urlparse(base).hostname not in LOCAL: sys.exit('Refusing: this check only runs against a local address.')
    want = json.load(open(BASELINE, encoding='utf-8'))[a.browser]
    script = urllib.request.urlopen(base + '/analytics.js').read().decode('utf-8')
    c = Checks()

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)

        # 1. The page itself: same words, same places, no beacon, no errors.
        for size in SIZES:
            for motion in ('reduce', 'no-preference'):
                name = f'{size[0]}x{size[1]}-{motion}'
                ctx, page, outside, errors, posts = open_page(browser, base, size, motion)
                page.goto(base + '/', wait_until='load')
                c.ok(page.evaluate('s=>document.querySelectorAll(s).length', ADDED) == 11, f'{name}: the additions to the homepage are not all there')
                page.add_style_tag(content=ADDED + '{display:none!important}'); page.wait_for_timeout(4500)
                height = page.evaluate('document.documentElement.scrollHeight')
                for y in range(0, height, 500):
                    page.evaluate("y=>window.scrollTo({top:y,behavior:'instant'})", y); page.wait_for_timeout(40)
                page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
                page.wait_for_function(PHOTOS, timeout=30000); page.wait_for_timeout(1500)
                got = page.evaluate(STATE); exp = want[name]
                c.ok([i for i in got['ids'] if i not in ADDED_IDS] == exp['ids'], f'{name}: element ids changed')
                c.ok(list(got['sections']) == list(exp['sections']), f'{name}: sections changed')
                for key, e in exp['sections'].items():
                    g = got['sections'].get(key)
                    if not g: continue
                    c.ok(text_hash(g['raw'].replace(*REWORDED)) == e['text'], f'{name}: text of #{key} changed')
                    c.ok(all(abs(x - y) <= 1 for x, y in zip(g['box'], e['box'])),
                         f"{name}: #{key} moved, was {e['box']} now {g['box']}")
                c.ok(page.evaluate('window.__beacons.length') == 0 and not posts, f'{name}: a beacon was attempted')
                c.ok(all('fonts.googleapis.com' in u or 'fonts.gstatic.com' in u for u in outside), f'{name}: outside request {outside}')
                c.ok(not errors, f'{name}: console errors {errors}')

                nodes = {n['name']: n for n in got['jsonld'] if n['@type'] == 'Service'}
                places = {k: [x['name'] for x in n['areaServed']] for k, n in nodes.items()}
                reiki = next(v for k, v in places.items() if 'Reiki' in k)
                reads = next(v for k, v in places.items() if 'Reading' in k)
                c.ok(len(reiki) == 1 and 'Gilston' in reiki[0], f'{name}: Reiki areaServed is {reiki}')
                c.ok(len(reads) == 2 and 'Gilston' in reads[0] and 'nline' in reads[1], f'{name}: readings areaServed is {reads}')
                c.ok(not re.search(r'aggregateRating|"review"|streetAddress', json.dumps(got['jsonld'])), f'{name}: rating, review or street address in JSON-LD')
                ctx.close()

        # 2. ?book= ticks the right session, shows the form, and sends nothing.
        for size in SIZES:
            for key, session in BOOK_KEYS.items():
                name = f'{size[0]}x{size[1]} ?book={key}'
                ctx, page, outside, errors, posts = open_page(browser, base, size, 'no-preference')
                url = f'{base}/?book={key}#book'
                page.goto(url, wait_until='load'); page.wait_for_timeout(3200)
                f = page.evaluate(FORM)
                c.ok(f['session'] == (session or 'readings-90'), f"{name}: ticked {f['session']}")
                c.ok(f['onlineOff'] == (session == 'reiki-110'), f'{name}: Online choice wrong')
                c.ok(abs(f['top']) <= 60, f"{name}: form not in view, top {f['top']}")
                c.ok(not posts and not f['panel'] and not f['sendOff'] and f['href'] == url
                     and page.evaluate('window.__beacons.length') == 0, f'{name}: something was sent or opened')
                c.ok(not errors, f'{name}: console errors {errors}')
                if session:   # the page's own Book buttons still win afterwards
                    other = 'readings' if session == 'reiki-110' else 'reiki'
                    page.evaluate("k=>document.querySelector(`#servicesGrid [data-book=${k}]`).click()", other)
                    c.ok(page.evaluate(FORM)['session'] == {'readings': 'readings-90', 'reiki': 'reiki-110'}[other],
                         f'{name}: data-book click no longer works')
                ctx.close()

        # 3. The guard by address. Every address is faked here; nothing leaves this computer.
        for origin in SILENT + COUNTED:
            ctx = browser.new_context(service_workers='block'); ctx.add_init_script(RECORD)
            ctx.route('**/*', lambda r: r.fulfill(status=200, content_type='text/html', body='<!doctype html><title>t</title>'))
            page = ctx.new_page(); page.goto(origin + '/')
            page.evaluate(script)
            n = page.evaluate('window.__beacons.length')
            c.ok(n == (1 if origin in COUNTED else 0), f'{origin}: {n} pageviews')
            ctx.close()
        browser.close()

    print(f'{a.browser}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
