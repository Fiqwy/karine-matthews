// ============================================================
// KARINE S. MATTHEWS — SHARED TEMPLATE HELPERS
// ------------------------------------------------------------
// The templates in render/ are pure: content in, HTML string out. No document, no
// window. That is what lets the SAME templates run in two places: in the browser (her
// dashboard preview and plain local source, where nothing is pre-rendered) and in
// build.mjs (the published site). Three files here are browser only, because they
// touch the page: dom.js, drawer.js and voucher-form.js. The build never imports them.
//
// ⚠️ Every value from content goes through esc() or em(). Many of them are hers
// to type in her dashboard, so none may ever be parsed as markup.
// Paths are written as if from the site root ("assets/…", "terms.html", "./#book");
// build.mjs re-points them for pages that sit one folder deep.
// ============================================================

import { IMAGES } from './images.js';

export const esc = (s) => String(s === undefined || s === null ? '' : s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

// Where a link may go. Some addresses come from content, and escaping alone would let
// "javascript:…" through as a perfectly tidy link. Browsers ignore spaces and control
// characters in front of and inside a scheme, so they are taken out before looking.
// Returns null when the address may not be used.
export function safeHref(href) {
  const h = String(href === undefined || href === null ? '' : href);
  // No real address has "&" before its first ":", "/", "?" or "#". One that does is hiding its
  // scheme behind a character code, such as "&#x6a;avascript:" or "javascript&colon;".
  if (/^[^:/?#]*&/.test(h)) return null;
  const scheme = h.replace(/[\u0000-\u0020\u007f-\u009f]+/g, '').match(/^([^/?#]*?):/);
  return !scheme || /^(https?|mailto|tel|sms)$/i.test(scheme[1]) ? h : null;
}
// The same rule over finished markup: a link that may not be used loses its address and keeps
// its words. Every page goes through it, in the browser (dom.js) and in build.mjs.
// It looks at the address as it was before esc(), so a template that forgets esc() is caught too.
export function safeLinks(html, onDrop) {
  return html.replace(/<a\b([^>]*?)\shref="([^"]*)"/g, (all, before, href) => {
    if (safeHref(href.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')) !== null) return all;
    if (onDrop) onDrop(href);
    return `<a${before}`;
  });
}

// The gold-foil accent lines are authored with a bare <em>. That one tag survives; nothing else does.
export const em = (s) => esc(s).replace(/&lt;(\/?)em&gt;/g, '<$1em>');

// Karine writes her copy in paragraphs. Split on blank lines so her
// intended breaks survive instead of collapsing into one block.
export function paras(text, cls) {
  return String(text || '').split(/\n{2,}/).map(t => `<p class="${cls}">${esc(t.trim())}</p>`).join('');
}

export const eyebrow = (text) => `<span class="dot"></span> ${esc(text)}`;

// Currency — plain AUD, no decimals (prices are whole dollars).
export function currencyAU(n) { return '$' + Number(n).toLocaleString('en-AU'); }
// Karine asked for prices to read "$90 AUD". priceSuffix lives in content.js.
export function priceAUD(content, n) {
  const sfx = content.booking && content.booking.priceSuffix;
  return currencyAU(n) + (sfx ? ' ' + sfx : '');
}

// Words for the end of a link. Half an emoji, left where a box cut a name short, would stop the
// browser making the link at all, so it is dropped.
export const textBody = (s) => encodeURIComponent(String(s || '').replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, m => m.length === 2 ? m : ''));

// A pre-filled SMS link. `?&body=` is the form that works on both iPhone and Android.
export function smsLink(content, body) {
  return `${content.booking.smsHref}?&body=${textBody(body)}`;
}
export function bookingSms(content, intro) {
  return smsLink(content, `Hi Karine! ${intro} My name: `);
}

// Hero title words, wrapped for the reveal. The string twin of splitElement() in
// script.js; the title is split here so its space is reserved from first paint.
export function splitWords(line) {
  let i = 0;
  const word = (inner) => `<span class="split-word" style="--i: ${i++};"><span>${inner}</span></span>`;
  return em(line).split(/(<em>.*?<\/em>)/).map(part =>
    part.startsWith('<em>') ? word(part)
      : part.split(/(\s+)/).map(t => (t === '' || /^\s+$/.test(t)) ? t : word(t)).join('')
  ).join('');
}

// ---- PHOTOS ----
// Width and height always, so the page never moves as a photo arrives. The smaller copies
// (tools/images/make_sizes.py) are offered on the published site only: her dashboard's live
// preview swaps a photo by changing `src`, and a srcset would hide the change.
// A photo with no copies, such as one she uploads herself, is simply its plain `src`.
export function photoAttrs(src, sizes, prerender) {
  const known = IMAGES[src];
  if (!known) return {};
  const [width, height, widths] = known;
  const copy = (w) => `${src.replace(/^assets\//, 'assets/sized/').replace(/\.\w+$/, '')}-${w}.webp ${w}w`;
  return { width, height, ...(prerender && sizes && widths.length ? { srcset: widths.map(copy).join(', '), sizes } : {}) };
}
// She can clear a photo in her dashboard. Then there is no picture, never a broken one.
export const hasPhoto = (src) => !!String(src === undefined || src === null ? '' : src).trim();
export function photo(src, alt, { sizes, prerender, extra = '' } = {}) {
  if (!hasPhoto(src)) return '';
  const own = photoAttrs(src, sizes, prerender);
  // A 480 pixel copy cannot hold exactly the original's proportions, so they are stated: the
  // photo takes the same space, to the pixel, whichever copy the browser picks.
  if (own.srcset) own.style = `aspect-ratio:${own.width}/${own.height}`;
  const more = Object.entries(own).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  return `<img src="${esc(src)}" alt="${esc(alt)}"${more}${extra ? ' ' + extra : ''}>`;
}

// Where the portrait block on every page from _pages/ links to.
export const ABOUT_HREF = './about/';

// ---- EVERY PAGE, listed in the footer of every page ----
// build.mjs passes the real list, read from _pages/, so the published site can never be
// behind. This copy is only for the unbuilt files (her dashboard preview, local source).
// The build warns when the two differ.
export const SITE_PAGES = [
  { label: 'Home', href: './' },
  { label: 'Psychic readings and prices', href: './psychic-readings-gold-coast/' },
  { label: 'Reiki', href: './reiki-gold-coast/' },
  { label: 'Online readings', href: './online-psychic-readings/' },
  { label: 'Psychic parties', href: './psychic-parties-gold-coast/' },
  { label: 'Order a gift voucher', href: './gift-vouchers/' },
  { label: 'The drive from your suburb', href: './areas/' },
  { label: 'About Karine', href: './about/' },
  { label: 'Guides', href: './guides/' },
  { label: 'Your first reading', href: './guides/your-first-reading/' },
  { label: 'What a reading costs', href: './guides/psychic-reading-cost/' },
  { label: 'Psychic or medium?', href: './guides/psychic-medium-clairvoyant-tarot/' }
];
export const pageLinks = (pages) => pages.map(p => `<a href="${esc(p.href)}">${esc(p.label)}</a>`).join('');

// The quiet "More about …" links from a homepage section to the page about it.
export const moreLinks = (list) => (list && list.length)
  ? `<div class="more-links">${list.map(l => `<a href="${esc(l.href)}" class="svc-link">${esc(l.label)}</a>`).join('')}</div>`
  : '';

// ---- FOOTER PARTS, shared by the homepage and every other page ----
export const FOOTER_BLURB =
  'Intuitive psychic mediumship readings and Reiki healing. In person in Gilston, or online worldwide.';

export function footerDirect(content) {
  return `
            <li><a href="${esc(bookingSms(content, "I'd like to book a session."))}">Text Karine</a></li>
            <li><a href="${esc(content.booking.phoneHref)}">${esc(content.booking.phone)}</a></li>`;
}
export function footerSocials(content) {
  return content.socials.map(so =>
    `<li><a href="${esc(so.url)}" target="_blank" rel="noopener">${esc(so.label)}</a></li>`
  ).join('');
}
// The year sits in its own span so the browser can move it on without touching her words.
export function footerCopy(content, year) {
  const b = content.brand;
  return `© <span data-year>${esc(year)}</span> ${esc(b.name)}${b.abn ? ` · ABN ${esc(b.abn)}` : ''}`;
}
// Privacy · Terms · Disclaimer, from content.legal, so no page can fall out of step.
export function legalKeys(content) {
  const L = content.legal;
  return (L && L.docs) ? (L.order || Object.keys(L.docs)).filter(k => L.docs[k]) : [];
}
export function footerLegal(content) {
  return legalKeys(content).map(k => {
    const d = content.legal.docs[k];
    return `<a href="${esc(d.slug)}">${esc(d.navLabel)}</a>`;
  }).join('');
}

// ---- ICONS (stroke glyphs) ----
const stroke = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
const g32 = (inner) => `<svg viewBox="0 0 32 32" ${stroke} stroke-width="1.6">${inner}</svg>`;
const g24 = (inner) => `<svg width="20" height="20" viewBox="0 0 24 24" ${stroke} stroke-width="2">${inner}</svg>`;

export const GLYPHS = {
  home:   g32('<path d="M5 15 16 6l11 9"/><path d="M8 13v12h16V13"/><path d="M13 25v-6h6v6"/>'),
  globe:  g32('<circle cx="16" cy="16" r="11"/><path d="M5 16h22M16 5c3 3.5 4.5 7 4.5 11S19 24 16 27c-3-3-4.5-7-4.5-11S13 8.5 16 5z"/>'),
  moon:   g32('<path d="M22 20a8 8 0 1 1-6-13 6.5 6.5 0 1 0 6 13z"/>'),
  portal: g32('<ellipse cx="16" cy="16" rx="6" ry="11"/><ellipse cx="16" cy="16" rx="11" ry="11"/>'),
  cards:  g32('<rect x="7" y="5" width="13" height="19" rx="2" transform="rotate(-8 13 14)"/><rect x="12" y="8" width="13" height="19" rx="2" transform="rotate(6 18 17)"/>'),
  gift:   g32('<path d="M6 13h20v4H6zM8 17v9h16v-9M16 13v13"/><path d="M16 13s-5 0-6-3 3-3 6 3c3-6 7-5 6 3 0 3-6 0-6 0z"/>'),
  star:   '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 6.9L21 11l-6.6 2.1L12 20l-2.4-6.9L3 11l6.6-2.1z"/></svg>'
};

export const SOCIAL_ICONS = {
  instagram: g24('<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/>'),
  facebook:  g24('<path d="M15 3h-3a4 4 0 0 0-4 4v3H5v4h3v7h4v-7h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>'),
  tiktok:    g24('<path d="M16 4c.5 2.5 2 4 4.5 4.3M16 4v9.5a4.5 4.5 0 1 1-4-4.47"/>')
};

export const CHANNEL_ICONS = {
  msg:   g24('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"/>'),
  phone: g24('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>')
};
