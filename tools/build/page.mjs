// ============================================================
// Turns one file in _pages/ into a page body, in the site's own components.
//
// The files use a small part of Markdown: ## and ### headings, paragraphs, **bold**,
// [links](/address/), - lists, | tables |, <!-- image: file | description --> and the
// {{tokens}} explained in tokens.mjs. Every word is escaped, hers and ours alike.
//
// How a section looks follows from what is in it:
//   holds {{review: …}}            review cards, the same card as the homepage
//   starts "Questions people ask"  the homepage's question accordion, and the FAQ schema
//   the last one                   the closing call to action
//   anything else                  heading on the left, words on the right
// ============================================================
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { esc, em, paras, bookingSms, priceAUD } from '../../render/html.js';
import { bookingSessions, faqItem, partyButton, reikiChips, voiceCard } from '../../render/home.js';
import { TOKEN, Missing, fillText, resolve } from './tokens.mjs';

const ARROW = '<span class="arrow">→</span>';

export function parseFile(file) {
  const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: no front matter`);
  const meta = Object.fromEntries(m[1].split('\n').map(l => {
    const at = l.indexOf(':');
    if (at < 1) throw new Error(`${file}: cannot read "${l}"`);
    return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
  }));
  for (const k of ['url', 'title', 'description', 'h1', 'crumb']) if (!meta[k]) throw new Error(`${file}: needs ${k}`);
  return { file, name: basename(file), meta, blocks: m[2].split(/\n{2,}|\n(?=#{2,3} )|(?<=^#{2,3} [^\n]*)\n/m).map(b => b.trim()).filter(Boolean) };
}

// Addresses are written from the top of the site ('/reiki-gold-coast/'). './' is what the
// rest of the templates use, and build.mjs re-points those for the page's own depth.
const address = (href) => esc(href.startsWith('/') ? '.' + href : href);

export function renderPage(content, page, parts) {
  const { meta } = page;
  const warn = (e, what) => {
    if (!(e instanceof Missing)) throw e;
    console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING '}${meta.url}: ${e.message} was not found, so ${what} is left out`);
  };
  const attempt = (what, f, otherwise = '') => { try { return f(); } catch (e) { warn(e, what); return otherwise; } };

  // ---- words inside a line ----
  const INLINE = /\*\*(.+?)\*\*|\[((?:\{\{.+?\}\}|[^\]])+)\]\(((?:\{\{.+?\}\}|[^)])+)\)|\{\{(.+?)\}\}/;
  function inline(s) {
    const m = s.match(INLINE);
    if (!m) return esc(s);
    const before = esc(s.slice(0, m.index)), after = s.slice(m.index + m[0].length);
    const mid = m[1] ? `<strong>${inline(m[1])}</strong>`
      : m[2] ? `<a href="${address(fillText(content, m[3]))}">${inline(m[2])}</a>`
      : esc(fillText(content, m[0]));
    return before + mid + inline(after);
  }

  // ---- buttons ----
  const sessions = bookingSessions(content);
  function bookButton(key) {
    const s = sessions.find(x => x.keys.includes(key));
    if (!s) throw new Error(`${meta.url}: "${key}" is not a booking the form knows`);
    const label = content.services.find(x => x.id === s.serviceId).cta.label;
    return `<a href="./?book=${esc(key)}#book" class="btn btn-primary">${esc(label)} ${ARROW}</a>`;
  }
  const button = () => {
    if (meta.book) return bookButton(meta.book);
    if (meta.button === 'party') return partyButton(content);
    const [label, href] = meta.button.split('|').map(x => x.trim());
    return `<a href="${address(href)}" class="btn btn-primary">${esc(label)} ${ARROW}</a>`;
  };
  const textButton = () => `<a href="${esc(bookingSms(content, "I'd like to book a session."))}" class="btn btn-ghost">Text Karine</a>`;

  // ---- photos ----
  const photo = (src, alt, eager) => {
    const size = jpegSize(src);
    return `<figure class="page-photo"><img src="${esc(src)}" alt="${esc(alt)}"${size ? ` width="${size[0]}" height="${size[1]}"` : ''}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></figure>`;
  };

  // ---- whole blocks ----
  function table(rows) {
    const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    const head = cells(rows[0]);
    const body = rows.slice(2).map(r => attempt('a table row', () => {
      const [first, ...rest] = cells(r).map(inline);
      return `<tr><th scope="row">${first}</th>${rest.map(x => `<td>${x}</td>`).join('')}</tr>`;
    })).join('');
    if (!body) throw new Missing('every row of a table');
    return `<table class="page-table">${head.some(Boolean) ? `<thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body}</tbody></table>`;
  }
  function listed(path, value) {
    if (typeof value[0] === 'object') return `<ol class="page-steps">${value.map(s =>
      `<li><span class="page-step-no" aria-hidden="true">${esc(s.step)}</span><div><h3>${esc(s.title)}</h3><p>${esc(s.body)}</p></div></li>`).join('')}</ol>`;
    if (/reikiSupports\.items/.test(path)) return `<ul class="supports-grid">${reikiChips(content)}</ul>`;
    return `<ul class="voucher-terms-list">${value.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  }
  function block(b) {
    const image = b.match(/^<!-- image: (.+?) \| (.+?) -->$/);
    if (image) return photo(image[1], image[2]);
    if (b.startsWith('|')) return table(b.split('\n'));
    if (b.startsWith('- ')) return `<ul class="page-list">${b.split('\n').map(l => `<li>${inline(l.replace(/^- /, ''))}</li>`).join('')}</ul>`;
    const alone = b.match(/^\{\{(.+?)\}\}$/);
    if (alone) {
      const { kind, value } = resolve(content, alone[1]);
      if (kind === 'button') return `<div class="cta-strip-ctas">${button()}</div>`;
      if (kind === 'block') {
        if (!parts[value]) throw new Missing(`{{block: ${value}}}`);
        return parts[value];
      }
      if (kind === 'review') return { review: value };
      return typeof value === 'object' ? listed(alone[1], value) : paras(value, 'page-p');
    }
    return `<p class="page-p">${inline(b)}</p>`;
  }

  // ---- sections ----
  const sections = [];
  let heroImage = null;
  for (const b of page.blocks) {
    if (b.startsWith('## ')) { sections.push({ title: b.slice(3), blocks: [], subs: [] }); continue; }
    const s = sections[sections.length - 1];
    if (!s) throw new Error(`${meta.url}: words before the first heading`);
    if (b.startsWith('### ')) { s.subs.push({ title: b.slice(4), blocks: [] }); continue; }
    // The first photo opens the page.
    const image = !heroImage && b.match(/^<!-- image: (.+?) \| (.+?) -->$/);
    if (image) { heroImage = [image[1], image[2]]; continue; }
    (s.subs.length ? s.subs[s.subs.length - 1] : s).blocks.push(b);
  }
  const render = (blocks) => blocks.map(b => attempt('that block', () => block(b), null)).filter(x => x !== null);
  const faq = [];

  const head = (title) => `<div class="section-head"><h2>${inline(title)}</h2></div>`;
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const html = sections.map((s, i) => {
    const closing = i === sections.length - 1 && meta.closing !== 'no';
    const inner = render(s.blocks);
    const subs = s.subs.map(sub => ({ title: sub.title, html: render(sub.blocks) })).filter(sub => sub.html.length);

    if (s.blocks.some(b => /^\{\{review:/.test(b))) {
      const cards = inner.filter(x => x.review);
      if (!cards.length) return '';                                  // no review left, so nothing to introduce
      // The words before the reviews lead in to them; anything after (the care line) follows.
      const from = inner.findIndex(x => x.review), to = inner.length - [...inner].reverse().findIndex(x => x.review);
      return `
    <section class="voices" id="${slug(s.title)}"><div class="container">
      <div class="section-head"><h2>${inline(s.title)}</h2>${inner.slice(0, from).join('')}</div>
      <div class="page-voices page-voices--${cards.length}">${cards.map((x, n) => voiceCard(x.review, n, { clamp: false })).join('')}</div>
      ${to < inner.length ? `<div class="page-after">${inner.slice(to).join('')}</div>` : ''}
    </div></section>`;
    }
    if (/^Questions people ask/.test(s.title)) {
      if (!subs.length) return '';
      subs.forEach(q => faq.push({ q: q.title, a: toText(q.html.join('')) }));
      return `
    <section class="faq" id="questions"><div class="container">
      ${head(s.title)}
      <div class="faq-list">${subs.map(q => faqItem(q.title, q.html.join(''))).join('')}</div>
    </div></section>`;
    }
    if (closing) {
      const form = s.blocks.findIndex(b => /^\{\{block:/.test(b)) >= 0;
      const own = s.blocks.some(b => /^\{\{(button|block):/.test(b));
      const at = inner.findIndex(x => /^<div class="(cta-strip-ctas|vouchers-grid)/.test(x));
      const lead = own && at >= 0 ? inner.slice(0, at) : inner.slice(0, 1), rest = own && at >= 0 ? inner.slice(at + 1) : inner.slice(1);
      return `
    <section class="cta-strip${form ? ' cta-strip--form' : ''}" id="next"><div class="container">
      <h2>${inline(s.title)}</h2>
      ${lead.join('')}
      ${own && at >= 0 ? inner[at] : `<div class="cta-strip-ctas">${button()}${meta.book ? textButton() : ''}</div>`}
      ${rest.length ? `<div class="page-after">${rest.join('')}</div>` : ''}
    </div></section>`;
    }
    if (!inner.length && !subs.length) return '';
    return `
    <section class="page-section" id="${slug(s.title)}"><div class="container page-row">
      <h2>${inline(s.title)}</h2>
      <div class="page-words">${inner.join('')}${subs.map(x => `<h3>${inline(x.title)}</h3>${x.html.join('')}`).join('')}</div>
    </div></section>`;
  }).join('');

  // ---- the opening ----
  const prices = meta.prices && attempt('the price', () => {
    const s = content.services.find(x => x.id === meta.prices);
    if (!s || !(s.options || []).length) throw new Missing(`prices for ${meta.prices}`);
    return `<div class="svc-options">${s.options.map(o =>
      `<span class="svc-opt"><span class="svc-opt-label">${esc(o.label)}</span><span class="svc-opt-price">${esc(priceAUD(content, o.price))}</span></span>`).join('')}</div>`;
  });
  const line = (key) => meta[key] ? attempt(`the ${key}`, () => fillText(content, meta[key])) : '';
  const eyebrow = line('eyebrow'), lead = line('lead');
  const opening = `
    <section class="page-hero${heroImage ? ' has-photo' : ''}"><div class="container page-hero-grid">
      <div class="page-hero-words">
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="./">Home</a></li><li aria-current="page">${esc(meta.crumb)}</li></ol></nav>
        ${eyebrow ? `<p class="eyebrow"><span class="dot"></span> ${esc(eyebrow)}</p>` : ''}
        <h1>${esc(meta.h1)}</h1>
        ${lead ? `<p class="page-lead">${em(lead)}</p>` : ''}
        ${prices || ''}
        <div class="hero-ctas">${button()}</div>
      </div>
      ${heroImage ? photo(...heroImage, true) : ''}
    </div></section>`;

  return { main: opening + html, faq };
}

// The same words a visitor reads, without the markup. Used for the FAQ schema.
export function toText(html) {
  return html.replace(/<\/?(a|strong|em)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

// Width and height from the file itself, so a photo never moves the page as it loads.
// Some of her photos are stored on their side with a note saying which way is up, and the
// browser turns them, so the note is read too.
function jpegSize(src) {
  if (!/\.jpe?g$/i.test(src)) return null;
  const b = readFileSync(new URL(`../../${src}`, import.meta.url));
  let onItsSide = false;
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) return null;
    const type = b[i + 1];
    if (type === 0xe1 && b.toString('latin1', i + 4, i + 8) === 'Exif') {
      const at = i + 10, le = b.toString('latin1', at, at + 2) === 'II';
      const u16 = (o) => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = (o) => le ? b.readUInt32LE(o) : b.readUInt32BE(o);
      const dir = at + u32(at + 4);
      for (let n = 0; n < u16(dir); n++) if (u16(dir + 2 + n * 12) === 0x0112) onItsSide = u16(dir + 10 + n * 12) >= 5;
    }
    if (type >= 0xc0 && type <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(type)) {
      const size = [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      return onItsSide ? size.reverse() : size;
    }
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
