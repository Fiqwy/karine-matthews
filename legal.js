// ============================================================
// KARINE S. MATTHEWS — LEGAL PAGE RENDERER
// ------------------------------------------------------------
// Fills privacy.html, terms.html and disclaimer.html from content.js → `legal`.
// Each source page is a thin stub that says which document it is
// (`<article data-doc="privacy">`); the markup, including the header and the
// footer, comes from render/legal.js so the three pages can never drift apart.
// On the published site build.mjs has already done this, so only the year is left.
//
// ⚠️ This deliberately does NOT load script.js. That file drives the
// hero canvas, Lenis, GSAP, the booking builder and the voucher
// preview, and it reaches straight into elements that only exist on
// index.html, so importing it here would throw. No Lenis on these
// pages also means no second rAF, which keeps the mobile-smoothness
// gate honest by construction.
//
// ⚠️ `has-js` is never added to <html> here on purpose: styles.css
// hides [data-reveal] and .foil-line behind it and waits for an
// IntersectionObserver that does not exist on these pages. Plain
// headings only.
// ============================================================

import { content } from './content.js';
import { legalOps } from './render/legal.js';
import { PRERENDERED, applyOps, previewLinks, refreshYear } from './render/dom.js';

if (!PRERENDERED) {
  const host = document.getElementById('legalDoc');
  const key = host && host.dataset.doc;
  const doc = content.legal && content.legal.docs && content.legal.docs[key];
  if (doc) {
    document.title = `${doc.title} — ${content.brand.name}`;
    const desc = document.querySelector('meta[name="description"]');
    if (desc && doc.metaDescription) desc.setAttribute('content', doc.metaDescription);
  }
  applyOps(legalOps(content, key, { year: new Date().getFullYear() }));
  previewLinks(content.schema.url);
}
refreshYear();
