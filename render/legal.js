// ============================================================
// KARINE S. MATTHEWS — LEGAL PAGE TEMPLATES
// Header, document and footer for privacy.html, terms.html and disclaimer.html, from
// content.js → `legal`. Used by legal.js in the browser and by build.mjs.
// Same shape as homeOps(): a list of { id, html }.
// ============================================================
import {
  esc, smsLink, FOOTER_BLURB, footerDirect, footerSocials, footerCopy, footerLegal, legalKeys,
  SITE_PAGES, pageLinks
} from './html.js';

// Slim by design: this is a document, not a landing page. One way home and one
// way to book, both at least 44px tall.
export function slimHeader(content) {
  return `
    <div class="container legal-nav-inner">
      <a href="./" class="legal-brand">${esc(content.brand.wordmark)}</a>
      <a href="./#book" class="btn btn-primary legal-nav-cta">Book a session <span class="arrow">→</span></a>
    </div>`;
}

// `{phone}` lives in exactly one place — brand.phone — so the number can never
// go stale in one document and not the others.
const fill = (content, s) => esc(s).replace(/\{phone\}/g, () => esc(content.brand.phone));

function legalDoc(content, key) {
  const L = content.legal;
  const doc = L.docs[key];

  // Business line. The ABN appears the moment brand.abn is filled in and stays
  // out of the way entirely while it is empty — no empty label, no "ABN: TBC".
  const abn = (content.brand.abn || '').trim();
  const business = [content.brand.name, abn ? `ABN ${abn}` : '', content.brand.region]
    .filter(Boolean).map(esc).join(' · ');

  const ps = (list) => (list || []).map(t => `<p>${fill(content, t)}</p>`).join('');
  const sections = doc.sections.map((s) => {
    const list = (s.list && s.list.length)
      ? `<ul class="legal-list">${s.list.map(t => `<li>${fill(content, t)}</li>`).join('')}</ul>`
      : '';
    return `<section class="legal-section"${s.id ? ` id="${esc(s.id)}"` : ''}><h2>${esc(s.h)}</h2>${ps(s.p)}${list}${ps(s.after)}</section>`;
  }).join('');

  // Cross-links to the other two documents, so no page is a dead end.
  const others = legalKeys(content).filter(k => k !== key)
    .map(k => `<a href="${esc(L.docs[k].slug)}">${esc(L.docs[k].title)}</a>`)
    .join('');

  return `
    <p class="legal-back"><a href="./">← ${esc(L.backLabel)}</a></p>
    <header class="legal-head">
      <h1>${esc(doc.title)}</h1>
      ${doc.intro ? `<p class="legal-intro">${fill(content, doc.intro)}</p>` : ''}
      <p class="legal-meta">
        <span>${esc(L.updatedLabel)} ${esc(L.updated)}</span>
        <span class="legal-meta-business">${business}</span>
      </p>
    </header>
    ${sections}
    <aside class="legal-aside">
      <p class="legal-aside-lead">Any questions about any of this, please just ask.</p>
      <p><a class="btn btn-ghost" href="${esc(smsLink(content, 'I have a question about your terms.'))}">Text Karine on ${esc(content.brand.phone)}</a></p>
      ${others ? `<p class="legal-crosslinks">Also worth reading: ${others}</p>` : ''}
    </aside>`;
}

// Same markup and the same classes as the footer in index.html. The Explore links
// go to the homepage's sections, so they work from any other page.
export function siteFooter(content, year, pages = SITE_PAGES) {
  return `
    <div class="container">
      <div class="footer-grid">
        <div>
          <div class="footer-tag">KARINE S. MATTHEWS</div>
          <p class="footer-blurb">${FOOTER_BLURB}</p>
        </div>
        <div>
          <h3>Explore</h3>
          <ul>
            <li><a href="./#services">Sessions</a></li>
            <li><a href="./#journey">How it works</a></li>
            <li><a href="./#vouchers">Gift vouchers</a></li>
            <li><a href="./#about">About</a></li>
            <li><a href="./#faq">FAQ</a></li>
          </ul>
        </div>
        <div>
          <h3>Connect</h3>
          <ul>${footerDirect(content)}
          </ul>
        </div>
        <div>
          <h3>Follow</h3>
          <ul>${footerSocials(content)}</ul>
        </div>
      </div>
      <nav class="footer-pages" aria-label="All pages">${pageLinks(pages)}</nav>
      <div class="footer-bottom">
        <span>${footerCopy(content, year)}</span>
        <span>${esc(content.brand.region)}</span>
        <nav class="footer-legal" aria-label="Legal">${footerLegal(content)}</nav>
      </div>
    </div>`;
}

export function legalOps(content, key, { year, pages }) {
  const known = !!(content.legal && content.legal.docs && content.legal.docs[key]);
  return [
    { id: 'legalNav', html: slimHeader(content) },
    ...(known ? [{ id: 'legalDoc', html: legalDoc(content, key) }] : []),   // honest empty state: nothing rather than a shell
    { id: 'legalFooter', html: siteFooter(content, year, pages) }
  ];
}
