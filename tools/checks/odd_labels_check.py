#!/usr/bin/env python3
"""The booking form when a session is called something without a number in it.

  python3 tools/checks/odd_labels_check.py

Copies the site to a temporary folder, renames "30 minutes" to "Half an hour" there (with no
id to fall back on), gives a third session the same price, points her social links
at addresses a page may not use, builds it, and books every session
on both the unbuilt and the built homepage. Chromium then WebKit, headless. Starts and stops
its own local servers; bookings go to a stand-in and nothing is ever sent.
"""
import json, os, shutil, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from old_html_check import book, serve
from stage_a_check import Checks, SIZES, open_page

ROOT = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
CHANGE = r"""
import { readFileSync, writeFileSync } from 'node:fs';
const { overrides } = await import('./content.client.js'); const { content } = await import('./content.js');
const s = JSON.parse(JSON.stringify(content.services));
s[0].options = [{ label: 'Half an hour', price: 90 }, { label: 'An hour', price: 150 }, { label: 'A longer sitting', price: 150 }];
const bad = content.socials.map((x, i) => ({ ...x, url: [' JaVaScRiPt:alert(1)', '\tjava\nscript:alert(1)', 'data:text/html,x'][i] }));
writeFileSync('content.client.js', 'export const overrides = ' + JSON.stringify({ ...overrides, services: s, socials: bad }) + ';\n');
"""


def main():
    c = Checks(); folder = tempfile.mkdtemp(prefix='karine-odd-labels-')
    shutil.copytree(ROOT, folder, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.git', 'dist', 'node_modules'))
    subprocess.run(['node', '--input-type=module', '-e', CHANGE], cwd=folder, check=True)
    for step in ('build.mjs', 'tools/checks/build_check.mjs'):
        r = subprocess.run(['node', step], cwd=folder, capture_output=True, text=True); c.ok(r.returncode == 0, f'{step} failed: {r.stderr[-300:]}')
    source, stop1 = serve(folder); built, stop2 = serve(os.path.join(folder, 'dist'))
    want = ['Reading · Half an hour ($90 AUD)', 'Reading · An hour ($150 AUD)', 'Reading · A longer sitting ($150 AUD)', 'Reiki healing · 60 minutes ($110 AUD)']
    with sync_playwright() as p:
        for name in ('chromium', 'webkit'):
            browser = getattr(p, name).launch(headless=True)
            for where, base in (('source', source), ('built', built)):
                for i, label in enumerate(want):
                    ctx, page, outside, errors, posts = open_page(browser, base, SIZES[0], 'reduce'); page.goto(base + '/', wait_until='load'); page.wait_for_timeout(700)
                    ids = page.evaluate("[...document.querySelectorAll('#bkSessions input')].map(r=>r.value)"); c.ok(len(ids) == 4 and len(set(ids)) == 4, f'{name} {where}: session ids {ids}')
                    page.evaluate("i=>document.querySelectorAll('#bkSessions input')[i].click()", i)
                    tried, said = book(page, {'ok': True, 'owner_texted': True})
                    c.ok([t['session'] for t in tried] == [label] and said == 'Karine has your booking', f'{name} {where}: chose "{label}", sent {tried}, page says "{said}"')
                    c.ok(not errors, f'{name} {where}: {errors}'); ctx.close()
                # The unsafe addresses are gone, in the browser's own render too, and the words are still there.
                ctx, page, outside, errors, posts = open_page(browser, base, SIZES[0], 'reduce'); page.goto(base + '/', wait_until='load'); page.wait_for_timeout(700)
                c.ok(page.evaluate("[...document.querySelectorAll('a')].every(a=>/^(https?|tel|sms|mailto):$/.test(a.protocol)||!a.hasAttribute('href'))"), f'{name} {where}: an unsafe link got through')
                c.ok(page.locator('.social-pill').count() == 3 and page.locator('.social-pill[href]').count() == 0 and 'Instagram' in page.text_content('#sacredSocials'), f'{name} {where}: the social names did not stay as plain words'); ctx.close()
                # A link to a name that is gone gives the ordinary form, as if it had not been there.
                for query, session in (('book=readings-30', 0), ('book=readings-45&format=online', 0), ('book=readings-2', 1), ('book=reiki-60', 3)):
                    ctx, page, outside, errors, posts = open_page(browser, base, SIZES[0], 'reduce'); page.goto(f'{base}/?{query}#book', wait_until='load'); page.wait_for_timeout(700)
                    got = page.evaluate("[[...document.querySelectorAll('#bkSessions input')].findIndex(r=>r.checked), document.querySelector('input[name=format]:checked').value, document.querySelector('#bkHandoff').hidden]")
                    c.ok(got == [session, 'In person, Gilston', True] and not errors and not posts, f'{name} {where} ?{query}: {got} {errors} {posts}'); ctx.close()
            browser.close()
    stop1(); stop2(); shutil.rmtree(folder)
    print(f'odd_labels_check: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
