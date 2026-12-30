#!/usr/bin/env python3
"""Turns favicon.svg into the other icon files, so they are always the same mark.

  python3 tools/images/make_icons.py          (from the site folder)

Run it only if favicon.svg changes, and commit what it writes. Google wants an icon it can
fetch as a file; phones want a bigger one. Needs python3 with playwright and Pillow. The site
build does not run this and needs nothing.
"""
import io, os
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
svg = open(os.path.join(ROOT, 'favicon.svg'), encoding='utf-8').read()
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)

    def draw(size, mark=svg):
        page = browser.new_page(viewport={'width': size, 'height': size})
        page.set_content(f'<style>*{{margin:0}}svg{{display:block;width:{size}px;height:{size}px}}</style>{mark}')
        shot = Image.open(io.BytesIO(page.screenshot(omit_background=True))).convert('RGBA'); page.close()
        return shot

    draw(192).save(os.path.join(ROOT, 'icon-192.png'), optimize=True)
    # An iPhone rounds the corners itself and paints anything see-through black, so this one is square.
    draw(180, svg.replace("rx='8' ", '')).convert('RGB').save(os.path.join(ROOT, 'apple-touch-icon.png'), optimize=True)
    small = [draw(s) for s in (16, 32, 48)]
    small[2].save(os.path.join(ROOT, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)], append_images=small[:2])
    browser.close()
for f in ('favicon.svg', 'favicon.ico', 'icon-192.png', 'apple-touch-icon.png'): print(f, os.path.getsize(os.path.join(ROOT, f)))
