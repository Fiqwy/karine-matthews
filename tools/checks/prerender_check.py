#!/usr/bin/env python3
"""Is the built site the same site? Compares dist/ with the source folder in a browser.

  node build.mjs
  python3 -m http.server 8861 --bind 127.0.0.1                    (the source folder)
  python3 -m http.server 8862 --bind 127.0.0.1 --directory dist   (the built site)
  python3 tools/checks/prerender_check.py http://127.0.0.1:8861 http://127.0.0.1:8862
  ... --browser webkit

SAFE BY DESIGN, the same as stage_a_check.py: local addresses only, everything else is
blocked. The booking form IS sent here, into that block, to compare what each version
would have posted. Nothing leaves this computer and no message is ever opened.
Run stage_a_check.py against both addresses too: it covers ?book= and the visitor counter.
"""
import argparse, json, re, sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks, LOCAL, SIZES, open_page

LEGAL = ('/privacy.html', '/terms.html', '/disclaimer.html')
CARDS = ('.svc-card', '.inclusion', '.support-chip', '.journey-card', '.mode-card', '.voice-card', '.voice-more',
         '.atmosphere-tile', '.pendulum-card', '.cs-card', '.sacred-card', '.social-pill', '.faq-item', '.faq-q',
         '.faq-a', '.bk-session', '.bk-slot', '.bk-radio', '.channel', '.split-word', '.foil-line', '.disclose', '.disclose-static')
ONCE = ('.hero-video', '.swing', '.sun-dial', '.constellation', '.inclusion-video')

STATE = r"""()=>{
  const secs=[...document.querySelectorAll('header[id],section[id],main>*[id],footer,#drawer,article[id]')], sections={};
  secs.forEach(s=>{const r=s.getBoundingClientRect(); sections[s.id||s.tagName.toLowerCase()]=
    {text:s.innerText.replace(/\s+/g,' ').trim(), box:[r.left+scrollX,r.top+scrollY,r.width,r.height]}});
  return {sections, title:document.title, ids:[...document.querySelectorAll('[id]')].map(e=>e.id).filter(i=>i!=='ldSchema'),   // only built legal pages carry structured data
    links:[...document.querySelectorAll('a')].map(a=>a.getAttribute('href')),
    controls:[...document.querySelectorAll('input,textarea,button')].map(e=>[e.id,e.name,e.type,e.value,!!e.checked,e.disabled,e.placeholder||'']),
    stuck:[...document.querySelectorAll('[data-reveal],.split,.foil-line,.stagger')].filter(e=>!e.classList.contains('is-in')).length,
    overture:!!document.querySelector('#overture'), stamp:document.documentElement.hasAttribute('data-prerendered')}}"""
CLS = """window.__cls=0;try{new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.hadRecentInput)window.__cls+=e.value}))
  .observe({type:'layout-shift',buffered:true})}catch(e){}"""
# Every piece of text a visitor needs, and whether they could actually see it.
UNSEEN = r"""()=>{const bad=[];let n=0;
  const walk=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
  const skip='[hidden],noscript,script,style,.overture,.faq-a,.booking-form,.disclose-toggle,.voice-more,.tagline-dot,.voices-cta-sr,.or-call,.voucher-sample';   // the last four are out of sight by design, some only on a phone
  while(walk.nextNode()){const t=walk.currentNode,p=t.parentElement; if(!t.data.trim()||p.closest(skip)) continue; n++;
    const r=document.createRange(); r.selectNodeContents(t); const b=r.getBoundingClientRect(); let ok=b.width>0&&b.height>0;
    for(let e=p;e&&ok;e=e.parentElement){const s=getComputedStyle(e); if(s.visibility==='hidden'||s.display==='none'||+s.opacity<0.1) ok=false;
      if(ok&&/hidden|clip/.test(s.overflowY)){const c=e.getBoundingClientRect(); if(b.bottom<=c.top+1||b.top>=c.bottom-1) ok=false}}
    if(!ok) bad.push(t.data.trim().slice(0,60))}
  return {n,bad}}"""


def settle(page, home):
    page.wait_for_timeout(4500 if home else 700)
    for y in range(0, page.evaluate('document.documentElement.scrollHeight'), 500):
        page.evaluate("y=>window.scrollTo({top:y,behavior:'instant'})", y); page.wait_for_timeout(40)
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    page.wait_for_function('window.scrollY===0'); page.wait_for_timeout(1200 if home else 200)


def use_it(c, page, posts, name):
    """Work every control once. Returns what the page showed and would have sent."""
    seen = {}
    panel = "document.querySelector('.disclose-panel')"
    works = True
    for done in (f"{panel}.style.height==='auto' && {panel}.offsetHeight>50", f'{panel}.offsetHeight===0'):
        page.evaluate("document.querySelector('.disclose-toggle').click()")
        try: page.wait_for_function(done, timeout=5000)
        except Exception: works = False
    c.ok(works, f'{name}: accordion does not open and close')
    more = page.evaluate("""()=>{const b=[...document.querySelectorAll('.voice-card.is-clamped .voice-more')][0]; if(!b) return null;
      const q=b.closest('.voice-card').querySelector('.voice-quote'),a=q.clientHeight; b.click(); return [a,q.clientHeight,b.innerText.trim()]}""")
    c.ok(more and more[1] > more[0] and more[2] == 'Show less', f'{name}: a long review does not open: {more}')
    page.evaluate("document.querySelector('#shopRail [data-rail-next]').click()"); page.wait_for_timeout(900)
    c.ok(page.evaluate("document.querySelector('#shopGrid').scrollLeft") > 50, f'{name}: the shop rail does not move')
    seen['voucher'] = page.evaluate("""()=>{const $=s=>document.querySelector(s), out=[];
      const snap=()=>out.push([$('#voucherAmount').innerText,$('#voucherDetail').innerText,$('#voucherLines').innerText,$('#voucherCta').innerText,$('#voucherCta').getAttribute('href'),$('#voucherCustomField').hidden]);
      const type=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new Event('input',{bubbles:true}))};
      snap(); const r=[...document.querySelectorAll('#voucherOptions input')]; r[1].click(); snap(); r[r.length-1].click(); snap();
      type('#voucherAmountInput','75'); type('#voucherFor','Jo <b>&'); type('#voucherFrom','Sam'); snap();
      out.push($('#voucherLines b')===null); return out}""")
    c.ok(seen['voucher'][3][0] == '$75 AUD' and seen['voucher'][4] is True, f"{name}: voucher card wrong: {seen['voucher'][3]}")

    page.evaluate("document.querySelector('#bookingForm button[type=submit]').click()"); page.wait_for_timeout(200)
    c.ok(not posts and page.evaluate("!document.querySelector('#bkError').hidden"), f'{name}: an empty booking was not stopped')
    page.evaluate("""()=>{const $=s=>document.querySelector(s); $('#bkFormat input[value=Online]').click(); $('#bkWhen input').click();
      $('#bkFocus').value='Test focus'; $('#bkName').value='Test Person'; $('#bkPhone').value='0400000000'}""")
    seen['online'] = page.evaluate("[!document.querySelector('#bkPlatform').hidden, document.querySelector('#bkPayOpts input:checked').value, document.querySelector('#bkPayHint').innerText]")
    page.evaluate("document.querySelector('#bookingForm button[type=submit]').click()"); page.wait_for_timeout(1500)
    seen['panel'] = page.evaluate("document.querySelector('#bkHandoff').innerText")
    c.ok(len(posts) == 1 and posts[0].endswith('/api/webhook/site-lead'), f'{name}: one booking should have been tried, got {posts}')
    c.ok('has your booking' not in seen['panel'] and seen['panel'].strip(), f'{name}: a blocked booking was reported as received')
    return seen


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('source'); ap.add_argument('built')
    ap.add_argument('--browser', default='chromium', choices=('chromium', 'webkit'))
    a = ap.parse_args()
    bases = {'source': a.source.rstrip('/'), 'built': a.built.rstrip('/')}
    if any(urlparse(b).hostname not in LOCAL for b in bases.values()): sys.exit('Refusing: this check only runs against local addresses.')
    c = Checks()

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)
        for size in SIZES:
            for motion in ('no-preference', 'reduce'):
                for path in ('/',) + LEGAL:
                    home, got, used = path == '/', {}, {}
                    name = f'{size[0]}x{size[1]}-{motion} {path}'
                    for kind, base in bases.items():
                        ctx, page, outside, errors, posts = open_page(browser, base, size, motion)
                        ctx.add_init_script(CLS); page.goto(base + path, wait_until='load')
                        if home and motion != 'reduce':
                            page.wait_for_timeout(500)
                            c.ok(page.evaluate("document.querySelectorAll('#overtureMark .char').length") == 6, f'{name} {kind}: the opening did not play')
                        settle(page, home)
                        s = page.evaluate(STATE); s['cls'] = page.evaluate('window.__cls')
                        s['cards'] = {k: page.evaluate('k=>document.querySelectorAll(k).length', k) for k in CARDS + ONCE}
                        if home and motion != 'reduce':
                            page.evaluate('window.scrollTo(0,700)'); page.wait_for_timeout(120)
                            c.ok(page.evaluate("getComputedStyle(document.querySelector('.swing')).getPropertyValue('--a')") not in ('', '0deg', '0.000deg'), f'{name} {kind}: the pendulum does not swing')
                            page.evaluate('window.scrollTo(0,0)')
                        c.ok(not errors, f'{name} {kind}: console errors {errors}')
                        c.ok(not posts and page.evaluate('window.__beacons.length') == 0, f'{name} {kind}: something was sent')
                        c.ok(all('fonts.g' in u for u in outside), f'{name} {kind}: outside request {outside}')
                        c.ok(not s['overture'], f'{name} {kind}: the opening cover is still there')
                        c.ok(not home or s['stuck'] == 0, f"{name} {kind}: {s['stuck']} things never appeared")
                        if home and motion != 'reduce': used[kind] = use_it(c, page, posts, f'{name} {kind}')
                        got[kind] = s; ctx.close()
                    x, y = got['source'], got['built']
                    c.ok(y['stamp'] and not x['stamp'], f'{name}: stamp is on the wrong version')
                    for k in ('title', 'ids', 'links', 'controls', 'cards'): c.ok(x[k] == y[k], f'{name}: {k} differ')
                    c.ok(list(x['sections']) == list(y['sections']), f'{name}: sections differ')
                    for k, e in x['sections'].items():
                        g = y['sections'].get(k, {'text': '', 'box': [-9] * 4})
                        c.ok(g['text'] == e['text'], f'{name}: visible text of #{k} differs')
                        c.ok(all(abs(i - j) <= 1 for i, j in zip(e['box'], g['box'])), f"{name}: #{k} moved, {e['box']} to {g['box']}")
                    if home:
                        still = motion == 'reduce'
                        want = {'.hero-video': not still, '.swing': not still, '.inclusion-video': not still, '.constellation': True, '.sun-dial': not still and size[0] > 1024}
                        for k, on in want.items(): c.ok(y['cards'][k] == int(on), f"{name}: {y['cards'][k]} of {k}")
                        c.ok(used.get('source') == used.get('built'), f'{name}: the forms behave differently')
                    c.ok(y['cls'] <= max(0.1, x['cls'] + 0.005), f"{name}: layout shift {x['cls']:.3f} to {y['cls']:.3f}")
                    print(f"{name}: layout shift source {x['cls']:.3f}, built {y['cls']:.3f}")

            # No JavaScript at all.
            for path in ('/',) + LEGAL + ('/404.html',):
                name = f'{size[0]}x{size[1]} no JavaScript {path}'
                ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, java_script_enabled=False, service_workers='block')
                host = urlparse(bases['built']).netloc
                ctx.route('**/*', lambda r: r.continue_() if r.request.method == 'GET' and urlparse(r.request.url).netloc == host else r.abort())
                page = ctx.new_page(); page.goto(bases['built'] + path, wait_until='load'); page.wait_for_timeout(500)
                u = page.evaluate(UNSEEN)
                c.ok(u['n'] > (250 if path == '/' else 5) and not u['bad'], f"{name}: {len(u['bad'])} of {u['n']} pieces of text cannot be seen: {u['bad'][:5]}")
                c.ok(page.evaluate("[...document.querySelectorAll('h1,h2')].filter(e=>!e.closest('[hidden]')&&e.getBoundingClientRect().height<10).length") == 0, f'{name}: a heading has no size')
                c.ok(page.locator('a[href^="tel:"]').count() > 0 and page.locator('a[href^="sms:"]').count() > 0, f'{name}: no phone or text link')
                if path == '/':
                    c.ok(page.evaluate("getComputedStyle(document.querySelector('#overture')).display") == 'none', f'{name}: the cover hides the page')
                    c.ok(page.evaluate("document.querySelector('.bk-nojs').getBoundingClientRect().height") > 10, f'{name}: nothing explains the missing booking form')
                    page.locator('.faq-q').first.click()
                    c.ok(page.evaluate("document.querySelector('.faq-a').getBoundingClientRect().height") > 10, f'{name}: a question does not open')
                ctx.close()

        # Films: the right size for the screen, and the sage film only once it is close.
        for size in SIZES:
            for motion in ('no-preference', 'reduce'):
                name = f'{size[0]}x{size[1]}-{motion} films'; asked = []
                ctx, page, outside, errors, posts = open_page(browser, bases['built'], size, motion)
                page.on('request', lambda r: asked.append(urlparse(r.url).path.split('/')[-1]))
                page.goto(bases['built'] + '/', wait_until='load'); page.wait_for_timeout(3500)
                films = {f for f in asked if f.endswith('.mp4')}
                want = set() if motion == 'reduce' else {'hero-phone.mp4' if size[0] <= 640 else 'hero.mp4'}
                c.ok(films == want, f'{name}: first load fetched {films}, expected {want}')
                c.ok(motion == 'reduce' or 'sage-poster.jpg' not in asked, f'{name}: the sage poster loads before it is near')
                if motion != 'reduce':
                    c.ok(page.evaluate("(v=>v.currentTime>0&&!v.paused)(document.querySelector('.hero-video'))"), f'{name}: the hero film is not playing')
                    # Arrive a screen and a half early, as a scroll would: it must be ready before it is seen.
                    page.evaluate("()=>{const r=document.querySelector('.inclusion-video').getBoundingClientRect();window.scrollTo({top:scrollY+r.top-innerHeight*2.2,behavior:'instant'})}"); page.wait_for_timeout(1500)
                    v = "document.querySelector('.inclusion-video')"
                    c.ok('sage.mp4' in asked and page.evaluate(f"{v}.poster.endsWith('sage-poster.jpg')&&{v}.readyState>=2&&{v}.paused"), f'{name}: the sage film is not ready and waiting before it is in view')
                    page.evaluate(f"{v}.scrollIntoView({{block:'center',behavior:'instant'}})"); page.wait_for_timeout(1500)
                    c.ok(page.evaluate(f"{v}.currentTime>0&&!{v}.paused"), f'{name}: the sage film does not play in view')
                    page.evaluate("window.scrollTo({top:0,behavior:'instant'})"); page.wait_for_timeout(800)
                    c.ok(page.evaluate(f"{v}.paused"), f'{name}: the sage film keeps playing out of view')
                ctx.close()

        # JavaScript is on but the script never arrives: the cover must still lift, and Send must stay off.
        ctx, page, outside, errors, posts = open_page(browser, bases['built'], SIZES[0], 'no-preference')
        page.route(re.compile(r'/script\.js'), lambda r: r.abort())
        page.goto(bases['built'] + '/', wait_until='load'); page.wait_for_timeout(9200)
        c.ok(page.evaluate("getComputedStyle(document.querySelector('#overture')).visibility") == 'hidden', 'script lost: the cover never lifts')
        # Its captions sit on photos that load as they are scrolled to, so fetch them all now.
        page.evaluate("document.querySelectorAll('img').forEach(i=>{i.loading='eager'})")
        page.wait_for_function("[...document.images].filter(i=>i.getAttribute('src')).every(i=>i.complete)", timeout=20000)
        u = page.evaluate(UNSEEN); c.ok(not u['bad'], f"script lost: cannot be seen: {u['bad'][:5]}")
        c.ok(page.evaluate("document.querySelector('#bookingForm button[type=submit]').disabled"), 'script lost: Send is live, so it would put their number in the address')
        ctx.close()
        browser.close()

    print(f'{a.browser}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
