/* ==========================================================================
 * Karine S. Matthews — first-party visitor beacon
 * Cookieless. Reports a pageview on load, Call/Text taps and confirmed bookings to the
 * Applied Intelligence backend, so Karine sees visitor stats in her dashboard.
 * Plain script (NOT a module) — dependency-free, isolated, and must NEVER
 * throw or block the page. Loaded before the module script on every page.
 * ========================================================================== */
(function () {
  'use strict';

  var ENDPOINT = 'https://donny.appliedintelligence.biz/api/beacon';
  var SLUG = 'karine-matthews';

  // Never report from a local preview. Without this every reload while working on
  // the site (localhost, a LAN address, a file:// open) landed in her live visitor
  // stats as a pageview. Added 2026-12-29.
  var HOST = location.hostname;
  if (location.protocol === 'file:' || HOST === 'localhost' || HOST === '[::1]' ||
      /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(HOST) || /\.(local|localhost|test)$/.test(HOST) ||
      /\.(trycloudflare\.com|ngrok(-free)?\.(app|dev|io)|loca\.lt)$/.test(HOST)) return;   // preview tunnels too

  // De-dupe rapid double-fires (a fast double-tap, a synthetic + real click).
  var lastType = '', lastAt = 0;

  // Fire one beacon. Wrapped so it can never surface an error to the page.
  function beacon(type) {
    try {
      var payload = JSON.stringify({
        slug: SLUG,
        type: type,
        path: location.pathname,
        // Where they came from, without the ? and # parts, which can carry an ad click's id.
        ref: String(document.referrer || '').split(/[?#]/)[0]
      });
      // sendBeacon of a JSON STRING is a "simple" (text/plain) request — no CORS
      // preflight, survives page unload. Preferred path.
      if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, payload)) return;
      // Fallback 1: keepalive POST, no-cors (also text/plain for a string body).
      if (window.fetch) {
        fetch(ENDPOINT, { method: 'POST', body: payload, keepalive: true, mode: 'no-cors' })
          .catch(function () {});
        return;
      }
      // Fallback 2 (very old browsers): a pixel with the payload on the query string.
      new Image().src = ENDPOINT + '?d=' + encodeURIComponent(payload) + '&t=' + Date.now();
    } catch (e) { /* a beacon must never break the site */ }
  }

  // Send, but swallow a same-type repeat inside a 600ms window.
  function fire(type) {
    var now = Date.now();
    if (type === lastType && (now - lastAt) < 600) return;
    lastType = type; lastAt = now;
    beacon(type);
  }

  // ONE delegated listener, capture phase, so it catches CTAs that script.js
  // injects dynamically. Call first, then text.
  document.addEventListener('click', function (e) {
    try {
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('a[href^="tel:"]')) { fire('call'); return; }
      if (t.closest('a[href^="sms:"], [data-sms-body]')) { fire('sms'); return; }
      // Anything else is a non-CTA click — never beaconed.
    } catch (e2) { /* never throw from a click */ }
  }, true);

  // A booking counts only when script.js knows it arrived (changed 2026-12-29). It used to
  // count every tap on Send, including ones the form turned away or that never got through.
  // Only 'book' is accepted here.
  window.siteCount = function (type) { if (type === 'book') fire('book'); };

  // Pageview once on load (defer means the DOM is already parsed).
  fire('pageview');
})();
