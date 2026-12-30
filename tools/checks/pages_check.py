#!/usr/bin/env python3
"""The pages built from _pages/, checked in a browser. Finds them itself from the sitemap.

  node build.mjs
  python3 -m http.server 8862 --bind 127.0.0.1 --directory dist
  python3 tools/checks/pages_check.py http://127.0.0.1:8862 [--browser webkit]

SAFE BY DESIGN, the same as the other checks here: a local address only, everything else
blocked, nothing ever sent and no message opened.
"""
import argparse, re, sys, urllib.error, urllib.request
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks, FORM, LOCAL, RECORD, SIZES, open_page
from prerender_check import CLS, UNSEEN

LIVE = 'https://karinesmatthews.com'
VOUCHER = """()=>{const $=s=>document.querySelector(s), out=[], snap=()=>out.push([$('#voucherAmount').innerText,$('#voucherCta').innerText,$('#voucherCta').getAttribute('href')]);
  const type=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new Event('input',{bubbles:true}))}; snap();
  document.querySelectorAll('#voucherOptions input').forEach(r=>{r.click();snap()}); type('#voucherAmountInput','75'); type('#voucherFor','Jo'); type('#voucherFrom','Sam'); snap(); return out}"""
FIRST = """()=>{const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [r.top,r.bottom]};
  return {nav:b('#nav'),h1:b('h1'),prices:b('.page-hero .svc-options'),button:b('.page-hero .btn-primary'),vh:innerHeight}}"""
SMALL = """()=>[...document.querySelectorAll('#nav a,#burger,.crumbs a,.footer a,.btn,.page-table a,.page-list a,.faq-q')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<43.5)
  .map(e=>e.innerText.trim().slice(0,30)+' '+Math.round(e.getBoundingClientRect().height))"""

# The round booking button: where it is, whether it can be seen, and anything it sits on that it must not.
FLOAT = """()=>{const b=document.querySelector('#floatMsg'), r=b.getBoundingClientRect(), s=getComputedStyle(b);
  const on=s.display!=='none'&&s.visibility==='visible'&&+s.opacity>0.01;
  const hit=on?[...document.querySelectorAll('#next a,#next input,#next label,.footer a')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top}).map(e=>e.innerText.trim().slice(0,30)):[];
  return {on,hit,size:r.width,inside:r.right<=innerWidth&&r.bottom<=innerHeight,href:b.getAttribute('href'),label:b.getAttribute('aria-label')}}"""


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('base'); ap.add_argument('--browser', default='chromium', choices=('chromium', 'webkit'))
    a = ap.parse_args(); base = a.base.rstrip('/')
    if urlparse(base).hostname not in LOCAL: sys.exit('Refusing: this check only runs against a local address.')
    sitemap = urllib.request.urlopen(base + '/sitemap.xml').read().decode()
    paths = [p for p in re.findall(r'<loc>https://[^/]+(/[^<]*)</loc>', sitemap) if p != '/' and p.endswith('/')]
    c = Checks(); c.ok(len(paths) >= 6, f'only {len(paths)} pages in the sitemap')

    def quiet(name, page, outside, errors, posts):
        c.ok(not errors, f'{name}: console errors {errors}')
        c.ok(not posts and page.evaluate('window.__beacons.length') == 0, f'{name}: something was sent')
        c.ok(all('fonts.g' in u for u in outside), f'{name}: outside request {outside}')

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)
        links = {}
        for path in paths + ['/404.html']:
            for size in SIZES + ((360, 640),):
                for motion in ('no-preference', 'reduce'):
                    name = f'{path} {size[0]}x{size[1]}-{motion}'
                    ctx, page, outside, errors, posts = open_page(browser, base, size, motion)
                    ctx.add_init_script(CLS); page.goto(base + path, wait_until='load'); page.wait_for_timeout(250)
                    for y in range(0, page.evaluate('document.documentElement.scrollHeight'), 400):
                        page.evaluate("y=>window.scrollTo({top:y,behavior:'instant'})", y); page.wait_for_timeout(30)
                    page.evaluate("window.scrollTo({top:0,behavior:'instant'})"); page.wait_for_timeout(100)
                    c.ok(page.evaluate('window.__cls') < 0.02, f"{name}: the page jumps, layout shift {page.evaluate('window.__cls'):.3f}")
                    c.ok(page.evaluate("[...document.images].every(i=>i.naturalWidth>0&&(!i.getAttribute('width')||Math.abs(i.getAttribute('width')/i.getAttribute('height')-i.naturalWidth/i.naturalHeight)<0.01))"), f'{name}: a photo is missing or has the wrong size written on it')
                    c.ok(page.evaluate('document.documentElement.scrollWidth<=innerWidth') and
                         page.evaluate("[...document.querySelectorAll('main *')].every(e=>e.getBoundingClientRect().right<=innerWidth+1||e.closest('[hidden]'))"), f'{name}: wider than the screen')
                    u = page.evaluate(UNSEEN); c.ok(u['n'] > 5 and not u['bad'], f"{name}: cannot be seen: {u['bad'][:5]}")
                    small = page.evaluate(SMALL); c.ok(not small, f'{name}: too small to tap: {small}')
                    f = page.evaluate(FIRST)
                    c.ok(f['h1'][0] >= f['nav'][1] - 1, f'{name}: the header covers the heading')
                    if size == SIZES[0]:
                        for k in ('h1', 'prices', 'button'):
                            if f[k]: c.ok(f[k][1] <= f['vh'], f"{name}: {k} is below the first screen ({f[k][1]:.0f} of {f['vh']})")
                    if size[0] < 500 and motion == 'reduce':
                        page.evaluate("document.querySelector('#burger').click()"); page.wait_for_timeout(500)
                        c.ok(page.evaluate("(()=>{const d=document.querySelector('#drawer');const r=d.getBoundingClientRect();return !d.inert&&r.top===0&&d.contains(document.activeElement)})()"), f'{name}: the menu does not open')
                        page.keyboard.press('Escape'); page.wait_for_timeout(500)
                        c.ok(page.evaluate("document.querySelector('#drawer').inert&&document.body.style.overflow===''&&document.activeElement.id==='burger'"), f'{name}: the menu does not close')
                    c.ok(not page.evaluate(FLOAT)['on'], f'{name}: the round button is there before any scrolling')
                    if size == SIZES[0]:
                        end = page.evaluate("(document.querySelector('#next')||document.querySelector('.footer')).getBoundingClientRect().top+scrollY-innerHeight"); shown = 0
                        for y in list(range(0, page.evaluate('document.documentElement.scrollHeight'), 330)) + [99999]:
                            page.evaluate("y=>window.scrollTo({top:y,behavior:'instant'})", y); page.wait_for_timeout(420)
                            b = page.evaluate(FLOAT); shown += b['on']
                            c.ok(b['on'] == (601 <= y < end) and not b['hit'], f"{name}: the round button at {y}: seen {b['on']}, on top of {b['hit']}")
                            if b['on']: c.ok(b['size'] >= 44 and b['inside'], f'{name}: the round button is not whole at {y}')
                        c.ok(shown > 0 or path == '/404.html', f'{name}: the round button never shows')
                        own = {'/psychic-parties-gold-coast/': r'^sms:.*psychic%20party', '/gift-vouchers/': r'^#next$', '/reiki-gold-coast/': r'\?book=reiki#book$', '/online-psychic-readings/': r'\?book=readings-30&format=online#book$', '/404.html': r'#book$'}
                        c.ok(re.search(own.get(path, r'\?book=readings-30#book$'), b['href']) and b['label'], f"{name}: the round button goes to {b['href']}")
                        page.evaluate("window.scrollTo({top:0,behavior:'instant'})"); page.wait_for_timeout(420)
                    if page.locator('.faq-q').count():
                        page.locator('.faq-q').first.click()
                        c.ok(page.evaluate("document.querySelector('.faq-a').getBoundingClientRect().height") > 10, f'{name}: a question does not open')
                    if size == SIZES[1]:
                        c.ok(page.evaluate("[...document.querySelectorAll('.nav-links a')].filter(e=>e.offsetParent).length") == 6, f'{name}: header links missing')
                    for h in page.evaluate("[...document.querySelectorAll('a[href*=\"?book=\"]')].map(x=>x.getAttribute('href'))"): links.setdefault(urljoin(path, h), path)
                    quiet(name, page, outside, errors, posts); ctx.close()
            ctx = browser.new_context(viewport={'width': 390, 'height': 664}, java_script_enabled=False, service_workers='block')
            ctx.route('**/*', lambda r: r.continue_() if r.request.method == 'GET' and urlparse(r.request.url).netloc == urlparse(base).netloc else r.abort())
            page = ctx.new_page(); page.goto(base + path); u = page.evaluate(UNSEEN)
            c.ok(u['n'] > 5 and not u['bad'], f"{path} no JavaScript: cannot be seen: {u['bad'][:5]}")
            if page.locator('.faq-q').count():
                page.locator('.faq-q').first.click(); c.ok(page.evaluate("document.querySelector('.faq-a').getBoundingClientRect().height") > 10, f'{path} no JavaScript: a question does not open')
            ctx.close()

        # Follow every different booking link by clicking it, from the page it is on.
        want = {'readings': 'readings-90', 'readings-30': 'readings-90', 'readings-60': 'readings-150', 'reiki': 'reiki-110', 'reiki-60': 'reiki-110'}
        c.ok(len(links) >= 3, f'booking links found: {links}')
        for size in SIZES:
            for target, path in links.items():
                key, online = re.search(r'book=([^#&]*)', target)[1], 'format=online' in target; name = f'{size[0]}x{size[1]} {path} to ?book={key}'
                ctx, page, outside, errors, posts = open_page(browser, base, size, 'no-preference')
                page.goto(base + path, wait_until='load')
                page.evaluate("h=>[...document.querySelectorAll('main a')].find(a=>a.getAttribute('href').endsWith(h)).click()", '?' + target.split('?')[1])
                page.wait_for_url(re.compile(r'\?book=')); page.wait_for_timeout(3200)
                f = page.evaluate(FORM)
                c.ok(f['session'] == want[key] and f['onlineOff'] == (key.startswith('reiki')), f"{name}: ticked {f['session']}")
                c.ok(abs(f['top']) <= 60 and not f['panel'], f"{name}: the form is not in view, top {f['top']}")
                c.ok(page.evaluate("document.querySelector('input[name=format]:checked').value") == ('Online' if online else 'In person, Gilston'), f'{name}: wrong format ticked')
                c.ok(online == (path == '/online-psychic-readings/'), f'{name}: only the online page should ask for Online')
                quiet(name, page, outside, errors, posts); ctx.close()

        # The party text and the voucher order are the homepage's own, word for word.
        got = {}
        for path in ('/', '/psychic-parties-gold-coast/', '/gift-vouchers/'):
            ctx, page, outside, errors, posts = open_page(browser, base, SIZES[1], 'reduce')
            page.goto(base + path, wait_until='load'); page.wait_for_timeout(600)
            party = "[...document.querySelectorAll('main a.btn-primary')].map(a=>a.getAttribute('href')).filter(h=>/psychic%20party/.test(h))"
            got[path] = (page.evaluate(party), page.evaluate(VOUCHER) if page.locator('#voucherForm').count() else None); ctx.close()
        c.ok(got['/'][0] and set(got['/psychic-parties-gold-coast/'][0]) == set(got['/'][0]), 'the party text differs from the homepage')
        c.ok(got['/'][1] and got['/gift-vouchers/'][1] == got['/'][1], 'the voucher order differs from the homepage')

        # As if live: each page counts itself under its own address, with only the four known
        # event names, and a wrong address at any depth still gets a whole, styled page.
        def live(r):
            u = urlparse(r.request.url)
            if r.request.method != 'GET' or u.netloc != urlparse(LIVE).netloc: return r.abort()
            for path, status in ((u.path, 200), ('/404.html', 404)):
                try:
                    with urllib.request.urlopen(base + path) as x: return r.fulfill(status=status, body=x.read(), content_type=x.headers['Content-Type'])
                except urllib.error.HTTPError: continue
        for path in ['/', '/privacy.html'] + paths + ['/no/such/page']:
            ctx = browser.new_context(service_workers='block', reduced_motion='reduce', viewport={'width': 390, 'height': 664}); ctx.add_init_script(RECORD); ctx.route('**/*', live)
            page = ctx.new_page(); page.goto(LIVE + path, wait_until='load'); page.wait_for_timeout(300)
            page.evaluate("addEventListener('click',e=>e.preventDefault()); ['tel','sms'].forEach(k=>document.querySelector(`a[href^=\"${k}:\"]`).click())")
            sent = page.evaluate('window.__beacons.map(b=>JSON.parse(b[1]))')
            c.ok([s['type'] for s in sent] == ['pageview', 'call', 'sms'] and all(s['path'] == path for s in sent), f'{path}: counted as {sent}')
            if path.startswith('/no'): c.ok(page.evaluate("getComputedStyle(document.querySelector('#nav')).position") == 'fixed' and 'not here' in page.inner_text('h1'), 'a wrong address does not get the 404 page')
            ctx.close()
        browser.close()
    print(f'{a.browser}: {len(paths)} pages, {len(links)} booking links, {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
