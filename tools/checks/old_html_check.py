#!/usr/bin/env python3
"""Does yesterday's page still work with today's scripts?

GitHub ignores the ?v= on our script addresses, so for about ten minutes after a deploy a
visitor can hold the OLD page from their browser's cache and be given the NEW scripts and
styles. This puts those two together and uses the page.

  node build.mjs
  python3 tools/checks/old_html_check.py <git ref>          c052590 is the site before the rebuild

Starts and stops its own local server. Chromium then WebKit, headless. Everything outside
this computer is blocked; the booking goes to a stand-in and nothing is ever sent.
"""
import json, os, shutil, subprocess, sys, tempfile, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks, SIZES, open_page

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
PAGES = ('index.html', 'privacy.html', 'terms.html', 'disclaimer.html')
LEAD = '**/api/webhook/site-lead'
# Every section of the homepage and the least it must hold once it has rendered.
SECTIONS = {'welcome': 60, 'proof-early': 20, 'services': 60, 'reiki-supports': 40, 'journey': 80, 'voices': 300, 'about': 80,
            'atmosphere': 20, 'gatherings': 60, 'vouchers': 80, 'shop': 100, 'comingSoon': 30, 'sacred': 50, 'faq': 40, 'cta': 8, 'book': 150, 'footerCopy': 4}


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def serve(folder):
    """A local server for a folder on a free port, and the way to stop it."""
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}', server.shutdown


def book(page, answer):
    """Fill in the form and send it to a stand-in. Returns what it tried to send and what the page then said."""
    tried = []
    def stand_in(r):
        tried.append(json.loads(r.request.post_data)); r.fulfill(status=201, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(answer))
    page.route(LEAD, stand_in)
    page.evaluate("()=>{const $=s=>document.querySelector(s); $('#bkWhen input').click(); $('#bkFocus').value='Test'; $('#bkName').value='Test Person'; $('#bkPhone').value='0400000000'; $('#bookingForm button[type=submit]').click()}")
    page.wait_for_selector('#bkHandoff:not([hidden])', timeout=14000); page.wait_for_timeout(200)
    return tried, page.inner_text('#bkHandoffHeading')


def main():
    if len(sys.argv) != 2: sys.exit(__doc__)
    ref = sys.argv[1]; c = Checks()
    folder = tempfile.mkdtemp(prefix='karine-old-html-')
    shutil.copytree(os.path.join(ROOT, 'dist'), folder, dirs_exist_ok=True)
    for f in PAGES:
        old = subprocess.run(['git', 'show', f'{ref}:{f}'], cwd=ROOT, capture_output=True, check=True).stdout
        open(os.path.join(folder, f), 'wb').write(old)
    base, stop = serve(folder)
    with sync_playwright() as p:
        for name in ('chromium', 'webkit'):
            browser = getattr(p, name).launch(headless=True); start = c.passed
            for size in SIZES:
                for motion in ('no-preference', 'reduce'):
                    at = f'{name} {size[0]}-{motion}'
                    ctx, page, outside, errors, posts = open_page(browser, base, size, motion)
                    page.add_init_script("addEventListener('unhandledrejection',e=>console.error('unhandled: '+e.reason))")
                    page.goto(base + '/', wait_until='load'); page.wait_for_timeout(3600)
                    c.ok(page.locator('#overture').count() == 0, f'{at}: the opening cover is still there')
                    words = page.evaluate("ids=>Object.fromEntries(ids.map(i=>{const e=document.getElementById(i);return [i,e&&!e.hidden&&e.getBoundingClientRect().height>5?(e.innerText.match(/\\S+/g)||[]).length:0]}))", list(SECTIONS))
                    for k, least in SECTIONS.items(): c.ok(words[k] >= least, f'{at}: #{k} holds {words[k]} words, expected at least {least}')
                    c.ok(page.evaluate("[...document.querySelectorAll('[data-reveal],.split,.foil-line,.stagger')].every(e=>e.classList.contains('is-in'))"), f'{at}: something never appeared')
                    if motion != 'reduce': c.ok(page.locator('.hero-video').count() == 1 and page.locator('.inclusion-video').count() == 1, f'{at}: a film is missing or doubled')
                    v = page.evaluate("()=>{const $=s=>document.querySelector(s), r=[...document.querySelectorAll('#voucherOptions input')]; r[1].click(); const a=$('#voucherAmount').innerText; r[r.length-1].click(); const i=$('#voucherAmountInput'); i.value='75.50'; i.dispatchEvent(new Event('input',{bubbles:true})); return [a,$('#voucherAmount').innerText,$('#voucherCta').getAttribute('href')]}")
                    c.ok(v[0] == '$150 AUD' and v[1] == '$75 AUD' and '$75 AUD' in unquote(v[2]), f'{at}: the voucher form is wrong {v}')
                    tried, said = book(page, {'ok': True, 'owner_texted': True})
                    c.ok(len(tried) == 1 and tried[0]['name'] == 'Test Person' and tried[0]['session'].startswith('Reading'), f'{at}: the booking sent {tried}')
                    c.ok(said == 'Karine has your booking', f'{at}: after sending, the page says "{said}"')
                    c.ok(not errors, f'{at}: console errors {errors}')
                    c.ok(all('fonts.g' in u for u in outside), f'{at}: outside request {outside}'); ctx.close()
                for f, least in (('privacy.html', 1200), ('terms.html', 900), ('disclaimer.html', 400)):
                    ctx, page, outside, errors, posts = open_page(browser, base, size, 'reduce'); page.goto(f'{base}/{f}', wait_until='load'); page.wait_for_timeout(600)
                    n = page.evaluate("(document.querySelector('#legalDoc').innerText.match(/\\S+/g)||[]).length")
                    c.ok(n >= least and page.locator('#legalDoc h1').count() == 1 and page.locator('#legalFooter a').count() > 10, f'{name} {size[0]} {f}: holds {n} words')
                    c.ok(not errors, f'{name} {size[0]} {f}: console errors {errors}'); ctx.close()
            browser.close(); print(f'{name}: {c.passed - start} passed, {len(c.failed)} failed so far')
    stop(); shutil.rmtree(folder)
    print(f'old_html_check {ref}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
