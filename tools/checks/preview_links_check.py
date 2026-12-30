#!/usr/bin/env python3
"""In her dashboard preview, a link to a page the build makes opens the published page.

  node build.mjs
  python3 -m http.server 8861 --bind 127.0.0.1                    (the unbuilt files)
  python3 -m http.server 8862 --bind 127.0.0.1 --directory dist   (the built site)
  python3 tools/checks/preview_links_check.py http://127.0.0.1:8861 http://127.0.0.1:8862 [--browser webkit]

Her dashboard shows the unbuilt files from its own address, in a folder of their own. The
pages the build makes are not in that folder, so a link to one led nowhere. This opens the
unbuilt files the way her dashboard does and reads where every link goes: each link to a
built page must go to the published page in a new tab, and every other link must be exactly
as it is on a local copy. It then proves nothing changes anywhere else: on her own domain,
and on the built site wherever it is shown.

HOW IT STAYS SAFE. The browser is told it is on another address, but EVERY request is
answered here from the two local servers, and a request to any other address is refused.
No link is clicked and nothing is sent.
"""
import argparse, re, sys, urllib.error, urllib.request
from urllib.parse import urljoin, urlparse
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks

LIVE = 'https://karinesmatthews.com'
STUDIO = 'https://studio.example'       # stands in for her dashboard's address
FOLDER = '/site-preview/abc123'         # the folder her preview is served from
LINKS = """[...document.querySelectorAll('a[href]')].map(a => ({
  raw: a.getAttribute('href'), href: a.href, target: a.getAttribute('target') || '', rel: a.getAttribute('rel') || '' }))"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('source'); ap.add_argument('built'); ap.add_argument('--browser', default='chromium')
    a = ap.parse_args()
    source, built = a.source.rstrip('/'), a.built.rstrip('/')
    c = Checks()

    # The pages only the build makes: every folder in the built site's own sitemap.
    with urllib.request.urlopen(built + '/sitemap.xml') as x: locs = re.findall(r'<loc>([^<]+)</loc>', x.read().decode())
    made = {urlparse(u).path for u in locs if urlparse(u).path.endswith('/') and urlparse(u).path != '/'}
    c.ok(len(made) >= 11, f'the sitemap lists only {len(made)} built pages')

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)

        def links(origin, folder, base, name=''):
            """Every link on one page, read from `base` but shown at origin + folder."""
            def route(r):
                u = urlparse(r.request.url)
                if r.request.method != 'GET' or f'{u.scheme}://{u.netloc}' != origin or not u.path.startswith(folder + '/'): return r.abort()
                try:
                    with urllib.request.urlopen(base + u.path[len(folder):]) as x: r.fulfill(body=x.read(), content_type=x.headers['Content-Type'])
                except urllib.error.HTTPError: r.fulfill(status=404, body='')
            ctx = browser.new_context(viewport={'width': 390, 'height': 664}, reduced_motion='reduce', service_workers='block')
            ctx.route('**/*', route)
            page = ctx.new_page(); page.goto(f'{origin}{folder}/{name}', wait_until='load'); page.wait_for_timeout(700)
            found = page.evaluate(LINKS); ctx.close()
            return found

        same = lambda x, y: (x['raw'], x['target'], x['rel']) == (y['raw'], y['target'], y['rel'])

        for name in ('', 'privacy.html'):
            at = name or 'homepage'
            local = links(source, '', source, name)
            # A link is to a built page when, on a local copy, it lands on one of the sitemap's folders.
            to_made = [urlparse(l['href']).netloc == urlparse(source).netloc and urlparse(l['href']).path in made for l in local]
            c.ok(sum(to_made) >= len(made), f'{at}: only {sum(to_made)} links to built pages, so there is nothing to test')
            c.ok({urlparse(l['href']).path for l, m in zip(local, to_made) if m} == made, f'{at}: its links do not reach every built page')

            # 1. As her dashboard shows it.
            shown = links(STUDIO, FOLDER, source, name)
            c.ok(len(shown) == len(local), f'{at} in the preview: {len(shown)} links, {len(local)} on a local copy')
            for l, s, m in zip(local, shown, to_made):
                if m:
                    want = urljoin(LIVE + '/', l['raw'])
                    c.ok(s['href'] == want, f'{at} in the preview: "{l["raw"]}" goes to {s["href"]}, not {want}')
                    c.ok(s['target'] == '_blank' and 'noopener' in s['rel'].split(), f'{at} in the preview: "{l["raw"]}" does not open in a new tab')
                else:
                    c.ok(same(l, s), f'{at} in the preview: "{l["raw"]}" changed to "{s["raw"]}" {s["target"]}')
            dead = [s['href'] for s in shown if s['href'].startswith(STUDIO + FOLDER + '/') and urlparse(s['href']).path.endswith('/') and urlparse(s['href']).path != FOLDER + '/']
            c.ok(not dead, f'{at} in the preview: still links to a folder that is not there: {dead[:3]}')

            # 2. On her own domain, unbuilt (the site as it was served before the build): nothing changes.
            own = links(LIVE, '', source, name)
            c.ok(len(own) == len(local) and all(same(l, o) for l, o in zip(local, own)), f'{at} on her own domain: a link changed')

            # 3. The built site, wherever it is shown: nothing changes.
            b_local = links(built, '', built, name)
            b_shown = links(STUDIO, FOLDER, built, name)
            c.ok(len(b_shown) == len(b_local) and all(same(l, s) for l, s in zip(b_local, b_shown)), f'{at}, built, at another address: a link changed')
            c.ok(len(b_local) > 0, f'{at}, built: no links found')

        browser.close()
    print(f'{a.browser}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
