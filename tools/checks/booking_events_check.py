#!/usr/bin/env python3
"""A booking is counted when it has reached Karine, and only then.

  node build.mjs
  python3 -m http.server 8862 --bind 127.0.0.1 --directory dist
  python3 tools/checks/booking_events_check.py http://127.0.0.1:8862 [--browser webkit]

HOW IT STAYS SAFE. The visitor counter is silent on a local address, on purpose, so most of
this has to look like the live site. The browser is told it is on karinesmatthews.com, but
EVERY request is answered here: the pages come from the local server, the booking endpoint
is a stand-in with an answer chosen by the test, and the counter's calls are recorded in the
page and go nowhere. Nothing can leave this computer, so no message ever reaches her.
The last part runs on the plain local address to prove the guard still keeps it silent, even
when the stand-in says a booking arrived.
"""
import argparse, json, sys, urllib.error, urllib.request
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode = True
from stage_a_check import Checks, LOCAL, RECORD

LIVE = 'https://karinesmatthews.com'
LEAD = '/api/webhook/site-lead'
CORS = {'Access-Control-Allow-Origin': '*'}
OK = {'ok': True, 'owner_texted': True}
CASES = [   # what the platform answers, how many bookings that is, what the page then says
    ('confirmed', dict(status=201, body=json.dumps(OK)), 1, 'Karine has your booking'),
    ('stored, but her phone was not told', dict(status=201, body=json.dumps({'ok': True, 'owner_texted': False})), 0, None),
    ('stored, by a server that does not say', dict(status=201, body=json.dumps({'ok': True})), 0, None),
    ('an answer that cannot be read', dict(status=201, body='<html>'), 0, None),
    ('turned away', dict(status=400, body='{}'), 0, None),
    ('too many tries', dict(status=429, body='{}'), 0, None),
    ('server error', dict(status=500, body='{}'), 0, None),
    ('no connection', 'abort', 0, None),
    ('no answer in ten seconds', 'hang', 0, None),
]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('base'); ap.add_argument('--browser', default='chromium', choices=('chromium', 'webkit'))
    a = ap.parse_args(); base = a.base.rstrip('/')
    if urlparse(base).hostname not in LOCAL: sys.exit('Refusing: this check only runs against a local address.')
    c = Checks()

    with sync_playwright() as p:
        browser = getattr(p, a.browser).launch(headless=True)

        def visit(origin, answer):
            """One page, one stand-in answer. Returns the page and the list of bookings it tried to send."""
            tried = []
            def route(r):
                u = urlparse(r.request.url)
                if u.path == LEAD and r.request.method == 'POST':
                    tried.append(r.request.post_data)
                    if answer == 'abort': return r.abort()
                    if answer == 'hang': return None
                    return r.fulfill(content_type='application/json', headers=CORS, **answer)
                if r.request.method != 'GET' or f'{u.scheme}://{u.netloc}' != origin: return r.abort()
                try:
                    with urllib.request.urlopen(base + u.path) as x: r.fulfill(body=x.read(), content_type=x.headers['Content-Type'])
                except urllib.error.HTTPError: r.fulfill(status=404, body='')
            ctx = browser.new_context(viewport={'width': 390, 'height': 664}, reduced_motion='reduce', service_workers='block')
            ctx.add_init_script(RECORD); ctx.route('**/*', route)
            page = ctx.new_page(); page.goto(origin + '/', wait_until='load'); page.wait_for_timeout(700)
            return ctx, page, tried

        events = lambda page: page.evaluate('window.__beacons.map(b=>JSON.parse(b[1]))')
        send = "document.querySelector('#bookingForm button[type=submit]').click()"
        fill = "document.querySelector('#bkName').value='Test Person';document.querySelector('#bkPhone').value='0400000000'"

        for name, answer, booked, says in CASES:
            ctx, page, tried = visit(LIVE, answer)
            page.evaluate(send); page.wait_for_timeout(200)
            c.ok([e['type'] for e in events(page)] == ['pageview'] and not tried, f'{name}: an empty form was counted or sent')
            page.evaluate(fill); page.evaluate(send + ';' + send)                          # a double tap
            page.wait_for_selector('#bkHandoff:not([hidden])', timeout=14000); page.wait_for_timeout(300)
            got = events(page)
            c.ok(len(tried) == 1, f'{name}: {len(tried)} bookings sent')
            c.ok([e['type'] for e in got] == ['pageview'] + ['book'] * booked, f"{name}: counted {[e['type'] for e in got]}")
            c.ok(all(set(e) == {'slug', 'type', 'path', 'ref'} for e in got) and 'Test' not in json.dumps(got) and '0400' not in json.dumps(got), f'{name}: something personal in {got}')
            heading = page.inner_text('#bkHandoffHeading')
            c.ok((heading == 'Karine has your booking') == bool(booked), f'{name}: counted {booked} but the page says "{heading}"')
            if says: c.ok(heading == says, f'{name}: page says "{heading}"')
            else:
                # The gold "Text Karine now" link. The tap is stopped before any message can open.
                page.evaluate("addEventListener('click',e=>e.preventDefault()); document.querySelector('#bkHandoff a[href^=\"sms:\"]').click()")
                c.ok([e['type'] for e in events(page)] == ['pageview', 'sms'], f'{name}: the fallback text was not counted as sms')
            ctx.close()

        # Only a booking can be counted this way, whatever a script asks for.
        ctx, page, _ = visit(LIVE, CASES[0][1])
        page.evaluate("['pageview','call','sms','purchase',undefined].forEach(t=>window.siteCount(t))")
        c.ok([e['type'] for e in events(page)] == ['pageview'], 'siteCount took something other than book'); ctx.close()

        # Where a visitor came from is sent without its ? and # parts, which can name them to an ad network.
        for came_from, sent in (('https://l.facebook.com/l.php?fbclid=abc#x', 'https://l.facebook.com/l.php'), ('https://www.google.com/?fbclid=abc#x', 'https://www.google.com/'), (LIVE + '/?gclid=1', LIVE + '/'), (None, '')):
            ctx, page, _ = visit(LIVE, CASES[0][1])
            page.add_init_script("Object.defineProperty(document,'referrer',{get:()=>%s})" % json.dumps(came_from or ''))
            page.goto(LIVE + '/areas/', wait_until='load'); page.wait_for_timeout(300)
            got = events(page); c.ok([e['ref'] for e in got] == [sent], f'referrer {came_from}: sent {got}'); ctx.close()

        # On a local address: silent, even for a confirmed booking.
        ctx, page, tried = visit(base, CASES[0][1])
        page.evaluate(fill); page.evaluate(send); page.wait_for_selector('#bkHandoff:not([hidden])', timeout=14000); page.wait_for_timeout(300)
        c.ok(len(tried) == 1 and page.inner_text('#bkHandoffHeading') == 'Karine has your booking', 'local: the stand-in booking did not go through')
        c.ok(events(page) == [] and page.evaluate('typeof window.siteCount') == 'undefined', f'local: counted {events(page)}'); ctx.close()
        browser.close()
    print(f'{a.browser}: {c.passed} passed, {len(c.failed)} failed')
    sys.exit(1 if c.failed else 0)


if __name__ == '__main__':
    main()
