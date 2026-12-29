#!/usr/bin/env python3
"""Details that were once wrong and must stay right (round B4, 29 Dec 2026).

  node build.mjs
  python3 -m http.server 8861 --bind 127.0.0.1                    (the source folder)
  python3 -m http.server 8862 --bind 127.0.0.1 --directory dist   (the built site)
  python3 tools/checks/details_check.py http://127.0.0.1:8861 http://127.0.0.1:8862 [--browser webkit]
      [--axe path/to/axe.min.js]      accessibility too, when there is a copy to point at

The voucher amount, the online booking link, the phone menu's button, the headings, and the
sections that make a page look like hers. Local addresses only, everything else blocked,
nothing sent.
"""
import argparse, glob, json, os, re, sys
from urllib.parse import unquote, urlparse
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks, LOCAL, SIZES, open_page

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
AMOUNTS = (   # typed, the amount it means, is the note shown
    ('75.50', 75, True), ('-20', None, True), ('0', None, True), ('abc', None, True), ('', None, False), ('100', 100, False),
    ('$1,000', 1000, False), ('75 or 80', None, True), ('7,5', None, True))
AMOUNT = """v=>{const $=s=>document.querySelector(s); const r=[...document.querySelectorAll('#voucherOptions input')]; r[r.length-1].click();
  const i=$('#voucherAmountInput'); i.value=v; i.dispatchEvent(new Event('input',{bubbles:true}));
  return {button:$('#voucherCta').innerText, text:$('#voucherCta').getAttribute('href'), card:$('#voucherAmount').innerText,
    note:!$('#voucherAmountNote').hidden&&$('#voucherAmountNote').getBoundingClientRect().height>10}}"""
FORM = """()=>{const q=s=>document.querySelector(s); return {session:q('input[name=session]:checked').value, format:q('input[name=format]:checked').value,
  platforms:!q('#bkPlatform').hidden, onlineOff:q('#bkFormat input[value=Online]').disabled, hint:q('#bkPayHint').innerText, panel:!q('#bkHandoff').hidden, top:q('#book').getBoundingClientRect().top}}"""
BUTTON = """()=>{const d=document.querySelector('#drawer a.btn'), g=document.querySelector('main .btn-primary'); const f=e=>{const c=getComputedStyle(e);
  return [c.paddingLeft,c.paddingRight,c.paddingTop,c.fontFamily.split(',')[0],c.fontWeight,c.fontSize,c.color,c.borderBottomWidth]}; return [f(d),f(g)]}"""
MUST = {   # what makes each page hers: the portrait, the dark chapter, the wide room, words from a client by the first button
    'psychic-readings-gold-coast': ('#karine img', '.page-dusk .journey-step', '.page-hero .page-quote'),
    'reiki-gold-coast': ('#karine img', '.page-wide img', '.supports .support-chip', '.page-hero .page-quote'),
    'online-psychic-readings': ('#karine img', '.page-dusk .mode-card', '.page-hero .page-quote'),
    'psychic-parties-gold-coast': ('.page-dusk .journey-step', '.page-photo'),
    'gift-vouchers': ('.page-dusk .journey-step', '.page-hero .svc-options', '.voucher-sample'),
    'your-first-reading': ('#karine img', '.page-dusk .journey-step'),
    'areas': ('#karine img', '.page-table--drives', '.page-dusk .page-table', '.page-hero .page-photo img'),
    'about': ('.page-hero img[src*="about/"]', 'img[src*="expo/"]', '.page-wide img', '.page-dusk .journey-step', '#reviews .voice-card'),
    'guides': ('.page-cards a[href*="your-first-reading"]', '.page-cards a[href*="psychic-reading-cost"]', '.page-cards a[href*="clairvoyant"]'),
    'psychic-reading-cost': ('.page-dusk', '.page-hero .svc-options'),
    'psychic-medium-clairvoyant-tarot': ('.page-dusk', '.page-table'),
}

# Her dashboard's one phone field, as typed, and the number that must then be everywhere.
OURS = ('0404 098 706', '+61404098706'); NEW = ('0411 222 333', '+61411222333')
PHONES = (('0411 222 333', NEW), ('+61 411 222 333', NEW), ('0411222333', NEW), ('', OURS), ('call me', OURS))
PHONE = """()=>{const b=document.body.cloneNode(true); b.querySelectorAll('script,style,noscript').forEach(e=>e.remove()); const t=b.textContent, ld=document.querySelector('#ldSchema');
  return {links:[...document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]')].map(a=>a.getAttribute('href').split('?')[0]), shown:t.match(/(?:\\+61 ?|\\b0)4\\d\\d ?\\d{3} ?\\d{3}\\b/g)||[],
    empty:/call me on\\s*\\./.test(t), schema:ld&&ld.textContent.trim()?JSON.parse(ld.textContent)['@graph'][0].telephone:''}}"""


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('source'); ap.add_argument('built'); ap.add_argument('--axe')
    ap.add_argument('--browser', default='chromium', choices=('chromium', 'webkit'))
    a = ap.parse_args(); source, built = a.source.rstrip('/'), a.built.rstrip('/')
    if any(urlparse(b).hostname not in LOCAL for b in (source, built)): sys.exit('Refusing: this check only runs against local addresses.')
    c = Checks()
    pages = {}
    for f in glob.glob(os.path.join(ROOT, '_pages', '**', '*.md'), recursive=True):
        t = open(f, encoding='utf-8').read(); pages[re.search(r'^url: (.*)$', t, re.M)[1]] = re.search(r'^h1: (.*)$', t, re.M)[1].replace('*', '').replace(' ~ ', ' ')

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)

        for where in (source + '/', built + '/', built + '/gift-vouchers/'):
            ctx, page, outside, errors, posts = open_page(browser, where.split('/', 3)[0] + '//' + where.split('/')[2], SIZES[0], 'reduce')
            page.goto(where, wait_until='load'); page.wait_for_timeout(700)
            for typed, means, note in AMOUNTS:
                g = page.evaluate(AMOUNT, typed); text = unquote(g['text']); name = f'{where} voucher "{typed}"'
                if means:
                    shown = f'${means:,} AUD'
                    c.ok(shown in g['button'] and shown in text and g['card'] == shown, f'{name}: {g}')
                else: c.ok(not re.search(r'\d', g['button']) and '$' not in text and not re.search(r'\d', g['card']), f'{name}: still holds an amount {g}')
                c.ok(g['note'] == note, f'{name}: note shown {g["note"]}')
            c.ok(not errors and not posts, f'{where}: {errors} {posts}'); ctx.close()

        for base in (source, built):
            for size in SIZES:
                for query, session, fmt in (('book=readings-60&format=online', 'readings-150', 'Online'), ('book=readings-30&format=online', 'readings-90', 'Online'),
                                            ('book=reiki&format=online', 'reiki-110', 'In person, Gilston'), ('book=readings-60', 'readings-150', 'In person, Gilston'),
                                            ('book=readings-60&format=phone', 'readings-150', 'In person, Gilston'), ('format=online', 'readings-90', 'In person, Gilston')):
                    ctx, page, outside, errors, posts = open_page(browser, base, size, 'no-preference')
                    page.goto(f'{base}/?{query}#book', wait_until='load'); page.wait_for_timeout(3000)
                    f = page.evaluate(FORM); name = f'{base} {size[0]} ?{query}'
                    c.ok(f['session'] == session and f['format'] == fmt and f['platforms'] == (fmt == 'Online') and f['onlineOff'] == session.startswith('reiki'), f'{name}: {f}')
                    c.ok(not posts and not f['panel'] and abs(f['top']) <= 60 and not errors, f'{name}: sent, opened or out of view: {posts} {f} {errors}'); ctx.close()

        # The files as they are, drawn by script: this is what her dashboard's preview shows her.
        hers = open(os.path.join(ROOT, 'content.client.js'), encoding='utf-8').read(); field = re.compile(r'"phone": "[^"]*"')
        c.ok(len(field.findall(hers)) == 1, 'her content no longer has exactly one phone field')
        for typed, (shown, dial) in PHONES:
            now = field.sub(lambda _: '"phone": ' + json.dumps(typed), hers)
            for path in ('/', '/privacy.html', '/terms.html', '/disclaimer.html'):
                ctx, page, outside, errors, posts = open_page(browser, source, SIZES[0], 'reduce')
                page.route('**/content.client.js*', lambda r: r.fulfill(body=now, content_type='text/javascript'))
                page.goto(source + path, wait_until='load'); page.wait_for_timeout(600); g = page.evaluate(PHONE); name = f'{path} by script, phone typed as "{typed}"'
                c.ok(len(g['links']) > 1 and set(g['links']) == {'tel:' + dial, 'sms:' + dial}, f"{name}: links go to {set(g['links'])}")
                c.ok(g['shown'] and set(g['shown']) == {shown} and not g['empty'], f"{name}: shows {set(g['shown'])}")
                c.ok(g['schema'] == (dial if path == '/' else ''), f"{name}: the structured data has {g['schema']}")
                c.ok(not errors and not posts, f'{name}: {errors} {posts}'); ctx.close()

        # Her portrait cleared: no broken picture and no empty frame, and the words take the space.
        ctx, page, outside, errors, posts = open_page(browser, source, SIZES[1], 'reduce')
        page.route('**/content.client.js*', lambda r: r.fulfill(body=hers.replace('"about": {', '"about": {"photo": "",', 1), content_type='text/javascript'))
        page.goto(source + '/', wait_until='load'); page.wait_for_timeout(600)
        c.ok(page.evaluate("!document.querySelector('.about-portrait').offsetParent&&document.querySelector('.about-text').getBoundingClientRect().width>innerWidth*0.6") and not errors, f'no portrait: an empty frame is left {errors}'); ctx.close()

        for path in ['/'] + sorted(pages):
            for w in (360, 390):
                ctx, page, outside, errors, posts = open_page(browser, built, (w, 664), 'reduce')
                page.goto(built + path, wait_until='load'); page.wait_for_timeout(500)
                page.evaluate("document.querySelector('#burger').click()"); page.wait_for_timeout(500)
                d, g = page.evaluate(BUTTON)
                c.ok(d == g and float(d[0][:-2]) >= 20, f'{path} {w}: menu button {d} is not like the others {g}')
                c.ok(page.evaluate("(()=>{const r=document.querySelector('#drawer a.btn').getBoundingClientRect();return r.height>=44&&r.right<=innerWidth&&r.bottom<=innerHeight})()"), f'{path} {w}: menu button does not fit on the first screen')
                if path != '/':
                    c.ok(page.locator('h1').count() == 1 and re.sub(r'\s+', ' ', page.inner_text('h1')).strip() == pages[path], f'{path}: h1 reads "{page.inner_text("h1")}"')
                    c.ok(page.locator('h1 em').count() == 1, f'{path}: the heading has lost its gold half')
                    c.ok('About Karine' in page.inner_text('#drawer'), f'{path}: no About Karine in the menu')
                    for s in MUST.get(path.strip('/').split('/')[-1], ()): c.ok(page.locator(s).count() > 0, f'{path}: {s} is missing')
                ctx.close()

        ctx, page, *_ = open_page(browser, built, (360, 664), 'reduce'); page.goto(built + '/areas/', wait_until='load'); page.wait_for_timeout(300)
        rows = page.evaluate("[...document.querySelectorAll('.page-table--drives tbody tr')].map(r=>[...r.children].map(c=>c.innerText.trim()))")
        c.ok(len(rows) == 18 and len({r[0] for r in rows}) == 18 and all(len(r) == 3 and all(r) and re.search('minutes|hour', r[1]) for r in rows), f'/areas/: drive tables hold {len(rows)} rows')
        c.ok(page.locator('iframe').count() == 0, '/areas/: something is embedded'); ctx.close()

        # On a wide screen a text button always has the number beside it.
        for path in ('/psychic-parties-gold-coast/', '/gift-vouchers/', '/psychic-readings-gold-coast/', '/reiki-gold-coast/', '/online-psychic-readings/'):
            ctx, page, *_ = open_page(browser, built, SIZES[1], 'reduce'); page.goto(built + path, wait_until='load'); page.wait_for_timeout(300)
            c.ok(page.evaluate("[...document.querySelectorAll('main a.btn[href^=\"sms:\"]')].every(b=>{const n=b.nextElementSibling;return n&&n.matches('a.or-call[href^=\"tel:\"]')&&n.offsetParent})"), f'{path}: a text button without the phone number')
            ctx.close()

        if a.axe:
            axe = open(a.axe, encoding='utf-8').read()
            for path in ['/'] + sorted(pages):
                for size in SIZES:
                    ctx, page, *_ = open_page(browser, built, size, 'reduce'); page.goto(built + path, wait_until='load'); page.wait_for_timeout(700); page.evaluate(axe)
                    bad = page.evaluate("axe.run().then(r=>r.violations.filter(v=>/serious|critical/.test(v.impact)).map(v=>v.id+' '+v.nodes.length+' '+v.nodes[0].target))")
                    c.ok(not bad, f'{path} {size[0]}: axe {bad}'); ctx.close()
        browser.close()
    print(f'{a.browser}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
