#!/usr/bin/env python3
"""Is the homepage hero pixel for pixel what it was? She loves it as it is.

Serve two builds and compare them, the older one first:
  python3 tools/checks/hero_check.py http://127.0.0.1:8863 http://127.0.0.1:8862

Local addresses only, everything else blocked. Needs Pillow. Motion is off, so the film's
first frame stands still and any difference is a real one.
"""
import io, sys
from urllib.parse import urlparse
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

old, new = (a.rstrip('/') for a in sys.argv[1:3])
if any(urlparse(a).hostname not in ('localhost', '127.0.0.1') for a in (old, new)): sys.exit('Refusing: local addresses only.')
bad = 0


def route(r):
    if r.request.method == 'GET' and urlparse(r.request.url).hostname in ('localhost', '127.0.0.1'): r.continue_()
    else: r.abort()


with sync_playwright() as p:
    for name in ('chromium', 'webkit'):
        browser = getattr(p, name).launch(headless=True)
        for w, h in ((360, 640), (390, 664), (768, 1024), (1440, 900), (1920, 1080)):
            shots = []
            for base in (old, new):
                ctx = browser.new_context(viewport={'width': w, 'height': h}, reduced_motion='reduce'); page = ctx.new_page(); page.route('**/*', route)
                page.goto(base + '/'); page.wait_for_timeout(1500)
                shots.append(Image.open(io.BytesIO(page.screenshot())).convert('RGB')); ctx.close()
            where = ImageChops.difference(*shots).getbbox()
            bad += where is not None
            print(name, f'{w}x{h}', 'identical' if where is None else f'DIFFERS in {where}')
        browser.close()
sys.exit(1 if bad else 0)
