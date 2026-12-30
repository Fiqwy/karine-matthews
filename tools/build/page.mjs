// ============================================================
// Turns one file in _pages/ into a page body, in the site's own components.
//
// The files use a small part of Markdown: ## and ### headings, paragraphs, **bold**,
// [links](/address/), - lists, "1. **Title** words" steps, | tables |,
// <!-- image: file | description | caption --> and the {{tokens}} explained in tokens.mjs.
// Every word is escaped, hers and ours alike.
//
// *Stars* round part of the h1 or a ## heading set it in her gold italic. The words themselves
// do not change. ` ~ ` in an h1 states a line break. A line starting [NEEDS KARINE: is a question for her and is never printed.
//
// How a section looks follows from what is in it:
//   holds {{review: …}}            review cards, the same card as the homepage
//   starts "Questions people ask"  the homepage's question accordion, and the FAQ schema
//   the last one                   the closing call to action
// A line starting "@ " under a heading is the small gold label above it.
//   {{style: dusk}}                the homepage's dark chapter. Steps become its numbered cards
//   {{style: photo}}               its first photo runs the full width, above the words
//   {{style: centre}}              the homepage's centred, sand coloured section
//   anything else                  heading on the left, words on the right
// {{karine: Karen P. | facebook | Her words.}} on a line of its own, between sections, is the
// portrait block: her photo, her own words about herself, that quote and a link to About.
// ============================================================
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { ABOUT_HREF, GLYPHS, esc, em, eyebrow as eyebrowHtml, paras, bookingSms, priceAUD, hasPhoto, photo as picture } from '../../render/html.js';
import { IMAGES } from '../../render/images.js';
import { driveTime } from '../../render/drives.js';
import { bookingSessions, faqItem, partyButton, priced, reikiChips, voiceCard } from '../../render/home.js';
import { TOKEN, Missing, fillText, resolve } from './tokens.mjs';

const ARROW = '<span class="arrow">→</span>';
const GONE = 'onerror="this.parentElement.remove()"';      // a photo that never arrived leaves no hole, as on the homepage
const FROM = { google: 'Google', facebook: 'Facebook', instagram: 'Instagram' };

// *part* of a heading becomes the gold italic half. plainTitle() is the same words without it.
// ` ~ ` in an h1 states a line break. Only for a long title that would otherwise pack into fewer
// lines in the stand-in font and push the page down when the real one arrives.
export const plainTitle = (s) => s.replace(/\*/g, '').replace(/ ~ /g, ' ');
const twoTone = (s) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/ ~ /g, ' <br>');

const IMAGE = /^<!-- image: (.+?) \| (.+?)(?: \| (.+?))? -->$/;

export function parseFile(file) {
  const m = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: no front matter`);
  const meta = Object.fromEntries(m[1].split('\n').map(l => {
    const at = l.indexOf(':');
    if (at < 1) throw new Error(`${file}: cannot read "${l}"`);
    return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
  }));
  for (const k of ['url', 'title', 'description', 'h1', 'crumb']) if (!meta[k]) throw new Error(`${file}: needs ${k}`);
  return { file, name: basename(file), meta, blocks: m[2].split(/\n{2,}|\n(?=#{2,3} )|(?<=^#{2,3} [^\n]*)\n/m).map(b => b.trim()).filter(b => b && !b.startsWith('[NEEDS KARINE:')) };
}

// Addresses are written from the top of the site ('/reiki-gold-coast/'). './' is what the
// rest of the templates use, and build.mjs re-points those for the page's own depth.
const address = (href) => esc(href.startsWith('/') ? '.' + href : href);

// The booking names the homepage form knows are built from each session's length. If a length is
// ever renamed, a link falls back to the service itself, then to the form with nothing chosen.
function bookable(content, key) {
  const known = bookingSessions(content);
  if (known.some(s => s.keys.includes(key))) return key;
  const service = key.split('-')[0];
  return known.some(s => s.keys.includes(service)) ? service : '';
}
const mend = (content, href) => href.replace(/\?book=([^&#]*)(&format=online)?/, (_, key, online = '') => {
  const k = bookable(content, key);
  return k ? `?book=${k}${online}` : '';
});

export function renderPage(content, page, parts) {
  const { meta } = page;
  const warn = (e, what) => {
    if (!(e instanceof Missing)) throw e;
    console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING '}${meta.url}: ${e.message} was not found, so ${what} is left out`);
  };
  const attempt = (what, f, otherwise = '') => { try { return f(); } catch (e) { warn(e, what); return otherwise; } };

  // ---- words inside a line ----
  const link = (href, words) => `<a href="${address(href)}"${/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}>${words}</a>`;
  const INLINE = /\*\*(.+?)\*\*|\[((?:\{\{.+?\}\}|[^\]])+)\]\(((?:\{\{.+?\}\}|[^)])+)\)|\{\{(.+?)\}\}/;
  function inline(s) {
    const m = s.match(INLINE);
    if (!m) return esc(s);
    const before = esc(s.slice(0, m.index)), after = s.slice(m.index + m[0].length);
    const mid = m[1] ? `<strong>${inline(m[1])}</strong>`
      : m[2] ? link(mend(content, fillText(content, m[3])), inline(m[2]))
      : esc(fillText(content, m[0]));
    return before + mid + inline(after);
  }

  // ---- buttons ----
  const sessions = bookingSessions(content);
  function bookButton(key, look = 'btn-primary') {
    const s = sessions.find(x => x.keys.includes(bookable(content, key)));
    const label = s ? content.services.find(x => x.id === s.serviceId).cta.label : 'Book a session';
    return `<a href="${bookHref(content, meta, key)}" class="btn ${look}">${esc(label)} ${look === 'btn-primary' ? ARROW : ''}</a>`;
  }
  const button = () => {
    if (meta.book) return bookButton(meta.book);
    if (meta.button === 'party') return partyButton(content, 'Text Karine about a party') + orCall;
    const [label, href] = meta.button.split('|').map(x => x.trim());
    return `<a href="${address(href)}" class="btn btn-primary">${esc(label)} ${ARROW}</a>`;
  };
  // A text link does nothing on most desktop computers, so there it always has the number beside it.
  const orCall = `<a class="or-call" href="${esc(content.booking.phoneHref)}">or call <b>${esc(content.booking.phone)}</b></a>`;
  const textButton = () => `<a href="${esc(bookingSms(content, "I'd like to book a session."))}" class="btn btn-ghost">Text Karine</a>${orCall}`;
  // Both ways to reach her, as buttons.
  const contactButtons = () => `<a href="${esc(bookingSms(content, "I'd like to book a session."))}" class="btn btn-primary">Text Karine ${ARROW}</a><a href="${esc(content.booking.phoneHref)}" class="btn btn-ghost">Call ${esc(content.booking.phone)}</a>`;
  // The last button of the page: `close` and `close_link` when they differ from the first.
  const closingButtons = () => {
    if (!meta.close) return button() + (meta.book ? textButton() : '');
    // `close_link: book reiki` is a second booking button; otherwise 'Label | /address/'.
    const too = meta.close_link.match(/^book (\S+)$/);
    if (too) return bookButton(meta.close) + bookButton(too[1], 'btn-ghost');
    const [label, href] = meta.close_link.split('|').map(x => x.trim());
    return `${bookButton(meta.close)}<a href="${address(href)}" class="btn btn-ghost">${esc(label)}</a>`;
  };

  // ---- photos ----
  const photo = (from, alt, { eager, caption } = {}) => {
    const src = fillText(content, from);                     // {{content: about.photo}} follows her own choice of photo
    const extra = `${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" ${GONE}`;
    const tall = IMAGES[src] && IMAGES[src][1] > IMAGES[src][0];
    return `<figure class="page-photo${tall ? ' page-photo--tall' : ''}">${picture(src, alt, { sizes: `(max-width: 1024px) 92vw, ${eager ? 540 : 680}px`, prerender: true, extra })}${caption ? `<figcaption class="page-caption">${inline(caption)}</figcaption>` : ''}</figure>`;
  };
  const wide = (src, alt) => `<figure class="page-wide">${picture(src, alt, { sizes: '(max-width: 1300px) 92vw, 1200px', prerender: true, extra: `loading="lazy" decoding="async" ${GONE}` })}</figure>`;

  // ---- a client's words, set large ----
  const quote = (q, more = '') => `<figure class="page-quote"><blockquote>“${esc(q.words || q.quote)}”</blockquote><figcaption>${esc(q.author)}, ${q.note ? `${esc(q.note)}, ` : ''}on ${FROM[q.source] || 'her page'}${more}</figcaption></figure>`;

  // ---- Karine herself: the homepage's About section, in short ----
  function karine(token) {
    const a = content.about;
    const about = String(a.bio || '').split(/\n{2,}/).map(t => t.trim()).filter(Boolean);
    const words = about[1] || about[0];                      // the first paragraph is only her hello
    const said = attempt('that quote', () => quote(resolve(content, token).value));
    const portrait = attempt('the photo beside it', () => {
      if (!hasPhoto(a.photo)) throw new Missing('{{content: about.photo}}');
      return `<div class="about-portrait">${picture(a.photo, `${a.name}, ${a.role}`, { sizes: '(max-width: 1024px) 108vw, 520px', prerender: true, extra: `loading="lazy" decoding="async" ${GONE}` })}</div>`;
    });
    return `
    <section class="about" id="karine"><div class="container"><div${portrait ? ' class="about-grid"' : ''}>
      ${portrait}
      <div class="about-text">
        <p class="eyebrow">${eyebrowHtml('About Karine')}</p>
        <h2>The heart behind every <em>session.</em></h2>
        ${words ? paras(words, 'page-p') : ''}
        ${said}
        <a class="about-link" href="${ABOUT_HREF}">More about Karine</a>
      </div>
    </div></div></section>`;
  }

  // ---- whole blocks ----
  function table(rows) {
    const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    const head = cells(rows[0]);
    const body = rows.slice(2).map(r => attempt('a table row', () => {
      const [first, ...rest] = cells(r).map(inline);
      const figure = (x, i) => /^\$/.test(x) || (rest.length === 1 && toText(x).length <= 28);   // short facts stand out, sentences do not
      return `<tr><th scope="row">${first}</th>${rest.map((x, i) => `<td${figure(x, i) ? ' class="is-figure"' : ''}>${x}</td>`).join('')}</tr>`;
    })).join('');
    if (!body) throw new Missing('every row of a table');
    return `<table class="page-table">${head.some(Boolean) ? `<thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body}</tbody></table>`;
  }
  const driveTable = (list) => `<table class="page-table page-table--drives"><thead><tr><th scope="col">Suburb</th><th scope="col">Drive</th><th scope="col">Usual way in</th></tr></thead><tbody>${list.map(d =>
    `<tr><th scope="row">${esc(d.suburb)}</th><td class="is-figure">${esc(driveTime(d))}</td><td>${esc(way(d))}</td></tr>`).join('')}</tbody></table>`;
  const way = (d) => { const s = [d.via, d.far].filter(Boolean).join(', '); return s[0].toUpperCase() + s.slice(1); };
  // The homepage's dark cards with their gold numerals.
  const stepCards = (list) => `<ol class="page-cards page-cards--${list.length}">${list.map(s =>
    `<li class="journey-card"><div class="journey-step" aria-hidden="true">${esc(s.step)}</div><h3 class="journey-card-title">${esc(s.title)}</h3><p class="journey-card-body">${esc(s.body)}</p></li>`).join('')}</ol>`;
  function listed(path, value) {
    if (/journey\.modes/.test(path)) return `<div class="journey-modes">${value.map(m =>
      `<div class="mode-card"><span class="mode-glyph">${GLYPHS[m.glyph] || ''}</span><div><h3 class="mode-title">${esc(m.title)}</h3><p class="mode-body">${esc(m.body)}</p></div></div>`).join('')}</div>`;
    if (typeof value[0] === 'object') return stepCards(value);
    if (/reikiSupports\.items/.test(path)) return `<ul class="supports-grid">${reikiChips(content)}</ul>`;
    return `<ul class="voucher-terms-list">${value.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  }
  function block(b) {
    const image = b.match(IMAGE);
    if (image) return photo(image[1], image[2], { caption: image[3] });
    if (/^1\. \*\*/.test(b)) return stepCards(b.split('\n').map((l, i) => {
      const [, title, body] = l.match(/^\d+\. \*\*(.+?)\*\* (.+)$/);
      return { step: String(i + 1).padStart(2, '0'), title, body };
    }));
    if (b.startsWith('|')) return table(b.split('\n'));
    if (b.startsWith('- ')) return `<ul class="page-list${b.startsWith('- [') ? ' page-list--links' : ''}">${b.split('\n').map(l => `<li>${inline(l.replace(/^- /, ''))}</li>`).join('')}</ul>`;
    const alone = b.match(/^\{\{(.+?)\}\}$/);
    if (alone) {
      const { kind, value } = resolve(content, alone[1]);
      if (kind === 'button') return `<div class="cta-strip-ctas">${value === 'contact' ? contactButtons() : closingButtons()}</div>`;
      if (kind === 'block') {
        if (!parts[value]) throw new Missing(`{{block: ${value}}}`);
        return parts[value];
      }
      if (kind === 'review') return { review: value };
      if (kind === 'quote') return quote(value);
      if (kind === 'drives') return driveTable(value);
      return typeof value === 'object' ? listed(alone[1], value) : paras(value, 'page-p');
    }
    return `<p class="page-p">${inline(b)}</p>`;
  }

  // ---- sections ----
  const sections = [];
  let heroImage = null;
  for (const b of page.blocks) {
    const who = b.match(/^\{\{(karine:.+?)\}\}$/);
    if (who) { sections.push({ karine: who[1], blocks: [], subs: [] }); continue; }
    if (b.startsWith('## ')) { sections.push({ title: b.slice(3), blocks: [], subs: [] }); continue; }
    const s = sections[sections.length - 1];
    if (!s) throw new Error(`${meta.url}: words before the first heading`);
    const style = b.match(/^\{\{style: (\w+)\}\}$/);
    if (style) { s.style = style[1]; continue; }
    if (b.startsWith('@ ')) { s.label = b.slice(2); continue; }
    if (b.startsWith('### ')) { s.subs.push({ title: b.slice(4), blocks: [] }); continue; }
    // The first photo opens the page.
    const image = !heroImage && !meta.sample && b.match(IMAGE);
    if (image) { heroImage = [image[1], image[2]]; continue; }
    (s.subs.length ? s.subs[s.subs.length - 1] : s).blocks.push(b);
  }
  const render = (blocks) => blocks.map(b => attempt('that block', () => block(b), null)).filter(x => x !== null);
  // Under a ### question the lines build on each other. When one of her answers is no longer
  // there, whatever we wrote to follow it goes too; if it opened the answer, so does the question.
  const renderAnswer = (blocks) => {
    const out = [];
    for (const b of blocks) {
      const x = attempt('it and whatever follows it in that answer', () => block(b), null);
      if (x === null) break;
      out.push(x);
    }
    return out;
  };
  const faq = [];

  // The small gold label over a heading, as every homepage section has.
  const label = (s, usual = '') => {
    const words = s.label ? attempt('a label', () => fillText(content, s.label)) : usual;
    return words ? `<p class="eyebrow">${eyebrowHtml(words)}</p>` : '';
  };
  const head = (s, more = '', usual = '') => `<div class="section-head">${label(s, usual)}<h2>${twoTone(s.title)}</h2>${more}</div>`;
  const slug = (t) => plainTitle(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const html = sections.map((s, i) => {
    if (s.karine) return karine(s.karine);
    const closing = i === sections.length - 1 && meta.closing !== 'no';
    const inner = render(s.blocks);
    const subs = s.subs.map(sub => ({ title: sub.title, html: renderAnswer(sub.blocks) })).filter(sub => sub.html.length);

    if (s.blocks.some(b => /^\{\{review:/.test(b))) {
      const cards = inner.filter(x => x.review);
      if (!cards.length) return '';                                  // no review left, so nothing to introduce
      // The words before the reviews lead in to them; anything after (the care line) follows.
      const from = inner.findIndex(x => x.review), to = inner.length - [...inner].reverse().findIndex(x => x.review);
      return `
    <section class="voices" id="reviews"><div class="container">
      ${head(s, inner.slice(0, from).join(''), 'Voices')}
      <div class="page-voices page-voices--${cards.length}">${cards.map((x, n) => voiceCard(x.review, n, { clamp: false })).join('')}</div>
      ${to < inner.length ? `<div class="page-after">${inner.slice(to).join('')}</div>` : ''}
    </div></section>`;
    }
    if (/^Questions people ask/.test(s.title)) {
      if (!subs.length) return '';
      subs.forEach(q => faq.push({ q: q.title, a: toText(q.html.join('')) }));
      return `
    <section class="faq" id="questions"><div class="container">
      ${head(s, '', 'Questions')}
      <div class="faq-list">${subs.map(q => faqItem(q.title, q.html.join(''))).join('')}</div>
    </div></section>`;
    }
    if (s.style === 'dusk' || s.style === 'centre') {
      // Words lead in under the heading, centred. Cards, chips and photos follow at full width.
      const at = inner.findIndex(x => !/^<p class="page-p"/.test(x)), cut = at < 0 ? inner.length : at;
      return `
    <section class="${s.style === 'dusk' ? 'page-dusk band--dusk' : 'supports'}" id="${slug(s.title)}"><div class="container">
      ${head(s, inner.slice(0, cut).join(''))}
      ${inner[cut] || ''}
      ${inner.length > cut + 1 ? `<div class="page-after">${inner.slice(cut + 1).join('')}</div>` : ''}
    </div></section>`;
    }
    if (closing) {
      const form = s.blocks.findIndex(b => /^\{\{block:/.test(b)) >= 0;
      const own = s.blocks.some(b => /^\{\{(button|block):/.test(b));
      const at = inner.findIndex(x => /^<div class="(cta-strip-ctas|vouchers-grid)/.test(x));
      const lead = own && at >= 0 ? inner.slice(0, at) : inner.slice(0, 1), rest = own && at >= 0 ? inner.slice(at + 1) : inner.slice(1);
      return `
    <section class="cta-strip${form ? ' cta-strip--form' : ''}" id="next"><div class="container">
      ${label(s)}<h2>${twoTone(s.title)}</h2>
      ${lead.join('')}
      ${own && at >= 0 ? inner[at] : `<div class="cta-strip-ctas">${closingButtons()}</div>`}
      ${rest.length ? `<div class="page-after">${rest.join('')}</div>` : ''}
    </div></section>`;
    }
    if (!inner.length && !subs.length) return '';
    let banner = '';
    if (s.style === 'photo') {
      const image = s.blocks.map(b => b.match(IMAGE)).find(Boolean);
      if (image) { banner = wide(image[1], image[2]); inner.splice(inner.findIndex(x => /^<figure class="page-photo/.test(x)), 1); }
    }
    return `
    <section class="page-section" id="${slug(s.title)}">${banner && `<div class="container">${banner}</div>`}<div class="container page-row">
      <div class="page-head">${label(s)}<h2>${twoTone(s.title)}</h2></div>
      <div class="page-words">${inner.join('')}${subs.map(x => `<h3>${inline(x.title)}</h3>${x.html.join('')}`).join('')}</div>
    </div></section>`;
  }).join('');

  // ---- the opening ----
  const chips = (list) => `<div class="svc-options">${list.map(([label, price]) =>
    `<span class="svc-opt"><span class="svc-opt-label">${esc(label)}</span><span class="svc-opt-price">${esc(priceAUD(content, price))}</span></span>`).join('')}</div>`;
  const prices = meta.prices && attempt('the price', () => {
    if (meta.prices === 'vouchers') {
      const of = (kind) => (content.vouchers.options || []).filter(o => String(o.id).startsWith(kind) && priced(o.amount)).map(o => o.amount);
      const reading = of('reading'), reiki = of('reiki');
      if (!reading.length && !reiki.length) throw new Missing('voucher amounts');
      return chips([...(reading.length ? [['Readings from', Math.min(...reading)]] : []), ...(reiki.length ? [['Reiki', Math.min(...reiki)]] : [])]);
    }
    const s = content.services.find(x => x.id === meta.prices);
    if (!s || !(s.options || []).length) throw new Missing(`prices for ${meta.prices}`);
    const known = s.options.filter(o => priced(o.price));
    if (!known.length) throw new Missing(`prices for ${meta.prices}`);
    return chips(known.map(o => [o.label, o.price]));
  });
  const said = meta.quote ? attempt('the quote at the top', () => quote(resolve(content, meta.quote.replace(/^\{\{|\}\}$/g, '')).value,
    html.includes('id="reviews"') ? '<a href="#reviews">Read more reviews</a>' : '')) : '';
  // Her own photo can be cleared in her dashboard. The page then opens with its words alone.
  const top = heroImage ? attempt('the photo at the top', () => photo(...heroImage, { eager: true })) : '';
  const sample = !heroImage && meta.sample ? parts[meta.sample] || '' : '';
  const line = (key) => meta[key] ? attempt(`the ${key}`, () => fillText(content, meta[key])) : '';
  const eyebrow = line('eyebrow'), lead = line('lead'), where = meta.where ? attempt('the line under the prices', () => inline(meta.where)) : '';
  const opening = `
    <section class="page-hero${top ? ' has-photo' : sample ? ' has-sample' : ''}"><div class="container page-hero-grid">
      <div class="page-hero-words">
        <nav class="crumbs" aria-label="Breadcrumb"><ol>${page.trail.map((t, i) => i === page.trail.length - 1 ? `<li aria-current="page">${esc(t.name)}</li>` : `<li><a href="./${esc(t.path)}">${esc(t.name)}</a></li>`).join('')}</ol></nav>
        ${eyebrow ? `<p class="eyebrow"><span class="dot"></span> ${esc(eyebrow)}</p>` : ''}
        <h1${/ ~ /.test(meta.h1) ? ' class="is-set"' : ''}>${twoTone(meta.h1)}</h1>
        ${lead ? `<p class="page-lead">${em(lead)}</p>` : ''}
        ${prices || ''}
        ${where ? `<p class="page-where">${where}</p>` : ''}
        <div class="hero-ctas">${button()}</div>
        ${said}
      </div>
      ${top ? top.replace('page-photo--tall', meta.portrait === 'yes' ? 'page-photo--portrait' : 'page-photo--tall') : sample}
    </div></section>`;

  return { main: opening + html, faq };
}

// Where a booking button goes. `format: online` in the front matter ticks Online as well.
export const bookHref = (content, meta, key) => esc('.' + mend(content, `/?book=${key}${meta.format === 'online' ? '&format=online' : ''}#book`));

// The same words a visitor reads, without the markup. Used for the FAQ schema.
export function toText(html) {
  return html.replace(/<\/?(a|strong|em)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}
