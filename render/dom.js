// ============================================================
// KARINE S. MATTHEWS — BROWSER SIDE OF THE TEMPLATES
// Writes what the templates make into the page. Shared by script.js and legal.js.
// Browser only, like drawer.js and voucher-form.js: the build never imports these three.
// ============================================================

import { safeHref, safeLinks } from './html.js';

// build.mjs stamps <html data-prerendered> on every page it writes. With the stamp the
// words are already there and are never written again, only wired up. Without it (her
// dashboard preview, plain local source) the templates run in the browser.
export const PRERENDERED = document.documentElement.hasAttribute('data-prerendered');

export function applyOps(ops) {
  ops.forEach(op => {
    if (op.drop) {
      document.querySelectorAll(`[${op.drop[0]}="${op.drop[1]}"]`)
        .forEach(a => ((op.li && a.closest('li')) || a).remove());
      return;
    }
    const el = document.getElementById(op.id);
    if (!el) return;
    if (op.dropClass) el.classList.remove(op.dropClass);
    if (op.addClass) el.classList.add(op.addClass);
    Object.entries(op.attrs || {}).forEach(([k, value]) => {
      const v = k === 'href' ? safeHref(value) : value;
      if (v === null) el.removeAttribute(k); else el.setAttribute(k, v);
    });
    if (op.html !== undefined) el.innerHTML = safeLinks(op.html);
  });
}

// ---- HER DASHBOARD PREVIEW ----
// Her dashboard shows these files unbuilt, from its own address. The pages the build makes
// (about/, guides/ and the rest) are not there, so a link to one led nowhere. Each such link
// goes to the published page instead, in a new tab. Nothing changes on her own domain, on
// the built site, or on a local copy (the same addresses analytics.js stays silent on).
const HOST = location.hostname;
const LOCAL = location.protocol === 'file:' || HOST === 'localhost' || HOST === '[::1]' ||
  /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(HOST) || /\.(local|localhost|test)$/.test(HOST) ||
  /\.(trycloudflare\.com|ngrok(-free)?\.(app|dev|io)|loca\.lt)$/.test(HOST);

export function previewLinks(siteUrl) {
  if (PRERENDERED || LOCAL || !/^https:\/\/[a-z0-9.-]+\/$/i.test(siteUrl || '')) return;
  const live = new URL(siteUrl);
  if (HOST === live.hostname || HOST === `www.${live.hostname}`) return;
  const here = new URL('.', location.href);            // the folder these files are served from
  document.querySelectorAll('a[href]').forEach(a => {
    let u;
    try { u = new URL(a.getAttribute('href'), document.baseURI); } catch (_) { return; }
    if (u.origin !== here.origin || !u.pathname.startsWith(here.pathname)) return;
    const path = u.pathname.slice(here.pathname.length);
    if (!/^([a-z0-9-]+\/)+$/i.test(path)) return;      // a folder of its own: only the build makes those
    a.setAttribute('href', live.href + path + u.search + u.hash);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener');
  });
}

// A page built in December must not still say last year in January.
export function refreshYear() {
  document.querySelectorAll('[data-year]').forEach(el => { el.textContent = new Date().getFullYear(); });
}
