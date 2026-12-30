// ============================================================
// KARINE S. MATTHEWS — HOMEPAGE TEMPLATES
// ------------------------------------------------------------
// index.html is the scaffold: every place that takes content is an element with
// an id. homeOps() returns the list of things to put there:
//
//   { id, html, attrs, addClass, dropClass }   fill one element (attrs: null removes)
//   { drop: ['data-nav', 'shop'], li }         remove links that point at nothing
//
// script.js applies the list to the live page when it was not pre-rendered, and
// build.mjs applies the very same list to index.html as text. One template each.
//
// ⚠️ The ids and card classes are a contract with her dashboard's live preview,
// which finds text by them (#heroSub, #faqList .faq-item .faq-q …). Do not rename.
//
// options: reduced   build the still, everything-open version (reduced motion)
//          prerender true only in build.mjs: adds the no-JavaScript fallbacks
//          year      the footer year
//          pages     every page, for the footer (build.mjs only)
// ============================================================
import {
  esc, em, paras, eyebrow, currencyAU, priceAUD, smsLink, bookingSms, splitWords,
  FOOTER_BLURB, footerDirect, footerSocials, footerCopy, footerLegal, legalKeys,
  SITE_PAGES, pageLinks, moreLinks, hasPhoto, photo, photoAttrs,
  GLYPHS, SOCIAL_ICONS, CHANNEL_ICONS
} from './html.js';
import { WHERE_I_AM, driveLine } from './drives.js';

const show = (id, on) => ({ id, attrs: { hidden: on ? null : '' } });
const ARROW = '<span class="arrow">→</span>';
export const priced = (n) => Number(n) > 0;               // a blank price is never "$0"

// The foil accent headings are written into an <h2 class="split">, but they fade in
// as one line instead of word by word.
const foil = (id, text) => ({
  id, html: em(text), dropClass: 'split', addClass: 'foil-line', attrs: { 'data-split': 'skip' }
});

// ============================================================
// DISCLOSURE (accordion) — Nicholas, 2026-08-10: "make them a drop-down so
// that there's not as much writing at once."
//
// Rules this obeys:
//  • real <button> with aria-expanded + aria-controls, so it is keyboard
//    operable and announced correctly. No div-with-onclick.
//  • height is animated with a plain CSS transition, not JS per-frame work,
//    so it never adds a second raf and never fights Lenis.
//  • under reduced motion it returns the content RAW — no button, no panel,
//    everything visible and static (hard rule 6). A pre-rendered page cannot
//    know, so script.js settles it there (settleReduced).
//  • the price, duration and Book CTA are never inside a panel. They are the
//    conversion path and stay visible whether it is open or shut.
//  • styles.css only closes a panel under .has-js, so with no JavaScript the
//    words are simply there.
// ============================================================
function disclosure(o, label, innerHtml, cls) {
  if (!innerHtml) return '';
  if (o.reduced) return `<div class="${cls || ''} disclose-static">${innerHtml}</div>`;
  const id = `disclose-${++o.seq}`;
  return `
    <div class="disclose ${cls || ''}">
      <button type="button" class="disclose-toggle" aria-expanded="false" aria-controls="${id}">
        <span class="disclose-label">${esc(label)}</span>
        <span class="disclose-chev" aria-hidden="true"></span>
      </button>
      <div class="disclose-panel" id="${id}">
        <div class="disclose-inner">${innerHtml}</div>
      </div>
    </div>`;
}

// The still that stands in for an inclusion video (reduced motion, or no JavaScript).
export function posterHtml(poster, label) {
  return photo(poster, label, { extra: 'decoding="async" onerror="this.parentElement.remove()"' });
}

// How wide each kind of photo is shown, so the browser can pick the right copy.
const SIZES = {
  card: '(max-width: 760px) 92vw, 600px',
  panel: '(max-width: 760px) 92vw, 380px',            // a landscape photo cropped into a tall column
  shot: '(max-width: 760px) 84vw, 320px',
  tile: '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 400px',
  product: '280px',
  portrait: '(max-width: 1024px) 108vw, 640px'
};

// ============================================================
// SECTIONS
// ============================================================
function hero(c) {
  const h = c.hero;
  const secondaryHref = h.secondaryCta.intent === 'sms'
    ? bookingSms(c, "I'd like to book a session.")
    : h.secondaryCta.href;
  return [
    { id: 'heroKicker', html: esc(h.kicker) },
    // Her four pillars, gold-dot separated exactly as they sit on her banner.
    { id: 'heroTagline', html: (h.tagline || []).map(t => `<span>${esc(t)}</span>`).join('<i class="tagline-dot" aria-hidden="true">·</i>') },
    { id: 'heroTitle', html: h.headlineLines.map(l => `<span class="line">${splitWords(l)}</span>`).join(' '), attrs: { 'data-split': 'done' } },
    { id: 'heroSub', html: esc(h.sub) },
    { id: 'heroCtas', html: `
    <a href="${esc(h.primaryCta.href)}" class="btn btn-primary">${esc(h.primaryCta.label)} ${ARROW}</a>
    <a href="${esc(secondaryHref)}" class="btn btn-ghost">${esc(h.secondaryCta.label)}</a>
  ` },
    ...(Array.isArray(h.trust) ? [{ id: 'heroTrust', html: h.trust.map(t => `<li>${esc(t)}</li>`).join('') }] : []),
    // The poster paints immediately; mountHeroVideo() layers the video over it.
    ...(h.poster ? [{ id: 'heroMedia', attrs: { style: `background-image: url("${h.poster}");` } }] : [])
  ];
}

function intro(c) {
  const i = c.intro;
  return [
    { id: 'welcomeEyebrow', html: eyebrow(i.eyebrow) },
    { id: 'welcomeQuestions', addClass: 'stagger', html: (i.questions || []).map(t => `<li>${esc(t)}</li>`).join('') },
    { id: 'welcomeEmotional', html: em(i.emotional) },
    // Her closing copy is two paragraphs (2026-08-10), so it goes through paras().
    // #welcomeBody is a <div> for exactly this reason — <p> inside <p> is invalid.
    { id: 'welcomeBody', html: paras(i.body, 'welcome-body-p') },
    // Ours, beside her copy and never inside it: who she is and where, in one plain line.
    { ...show('welcomeWho', !!i.who), html: esc(i.who) }
  ];
}

// ---- EARLY PROOF: one featured, real reflection placed high (hide if none) ----
function earlyProof(c) {
  // `featured` is its own key (2026-12-08), separate from the `quotes` list her
  // content portal edits, so adding or removing a review can never hide this section.
  const feat = c.testimonials && c.testimonials.featured;
  if (!feat || !feat.quote) return [show('proof-early', false)];   // honest: no featured quote → no section
  return [
    show('proof-early', true),
    { id: 'proofEarlyQuote', html: esc(feat.quote) },
    { id: 'proofEarlyMeta', html: esc([feat.name, feat.service].filter(Boolean).join(' · ')) }
  ];
}

function serviceCard(c, o, s) {
  const priceRow = s.enquireOnly
    ? `<div class="svc-price svc-price-enquire">By enquiry</div>`
    : `<div class="svc-options">${s.options.map(op =>
        `<span class="svc-opt"><span class="svc-opt-label">${esc(op.label)}</span><span class="svc-opt-price">${esc(priced(op.price) ? priceAUD(c, op.price) : 'Enquire')}</span></span>`
      ).join('')}</div>`;
  // Her real photo heads the card so the sessions section is not a wall of type.
  const media = s.image ? `
      <div class="svc-media">
        ${photo(s.image, s.imageAlt, { sizes: SIZES.card, prerender: o.prerender, extra: 'loading="lazy" decoding="async" onerror="this.parentElement.remove()"' })}
      </div>` : '';
  // Her full description lives behind the toggle. Price + duration + Book
  // stay outside it, always visible — they are the conversion path.
  const detail = disclosure(o, 'About this session', paras(s.blurb, 'svc-blurb'), 'svc-disclose');
  return `
    <article class="svc-card" data-reveal>
      <div class="svc-card-glow" aria-hidden="true"></div>
      ${media}
      <h3 class="svc-name">${esc(s.name)}</h3>
      <p class="svc-modality">${esc(s.modality)}</p>
      ${s.tagline ? `<p class="svc-tagline">${esc(s.tagline)}</p>` : ''}
      ${detail}
      ${priceRow}
      <div class="svc-cta">
        <a href="#book" class="btn ${s.enquireOnly ? 'btn-ghost' : 'btn-primary'}" data-book="${esc(s.id)}">${esc(s.cta.label)} ${ARROW}</a>
        ${s.supportsRef ? `<a href="#${esc(s.supportsRef)}" class="svc-link">What it may support →</a>` : ''}
      </div>
      ${moreLinks(s.more)}
    </article>`;
}

// Mindset coaching is an INCLUSION, not a service. Hidden if she ever removes it.
// Inclusion panels (mindset coaching, sage clearing...). Same honest-empty-state
// rule as #shop: no data, no section. Multi-paragraph blurbs go through paras()
// so Karine's own paragraph breaks survive.
function inclusions(c, o) {
  const list = c.inclusions || [];
  return [{ ...show('inclusions', list.length > 0), html: list.map(p => panelHtml(o, p)).join('') }];
}

// Shared panel markup for the inclusion-style blocks (mindset coaching, sage
// cleansing, psychic parties, expos). An optional real photo sits beside the
// copy, and a long blurb can be folded behind a disclosure button.
export function panelHtml(o, c) {
  const body = paras(c.blurb, 'inclusion-p');
  const copy = c.collapsible
    ? disclosure(o, `Read about ${c.title}`, body, 'inclusion-disclose')
    : `<div>${body}</div>`;
  // The media block is OPTIONAL: a panel with neither `video` nor `image`
  // (mindset coaching) renders as a plain single-column panel, untouched.
  // A `video` panel is deliberately narrower than a photo panel — see the
  // .inclusion.has-video rule. Reduced motion gets the poster as a still and
  // no video element is ever created, exactly like the hero.
  let media = '';
  if (c.video) {
    media = o.reduced
      ? `<div class="inclusion-media inclusion-media--video">
           ${posterHtml(c.poster, c.videoAlt)}
         </div>`
      : `<div class="inclusion-media inclusion-media--video"
              data-inclusion-video="${esc(c.video)}"
              data-poster="${esc(c.poster)}"
              data-label="${esc(c.videoAlt)}">${o.prerender && c.poster ? `<noscript>${posterHtml(c.poster, c.videoAlt)}</noscript>` : ''}</div>`;
  } else if (c.image) {
    media = `
    <div class="inclusion-media">
      ${photo(c.image, c.imageAlt, { sizes: SIZES.panel, prerender: o.prerender, extra: 'loading="lazy" decoding="async" onerror="this.parentElement.remove()"' })}
    </div>`;
  }
  const hasMedia = !!(c.video || c.image);
  // `images[]` is the OTHER media shape: a full-width row of uncropped photos
  // under the copy, instead of one cropped photo in a side column. The expos
  // panel uses it because its shots are portrait and `.inclusion-media`'s
  // object-fit: cover would slice Karine out of both. Same rules as the
  // atmosphere grid: natural height, nothing cropped, honest empty state if a
  // file 404s (the figure removes itself, and an empty row collapses).
  const gallery = (Array.isArray(c.images) && c.images.length)
    ? `<div class="inclusion-gallery">${c.images.filter(im => hasPhoto(im.src)).map(im => `
        <figure class="inclusion-shot">
          ${photo(im.src, im.alt, { sizes: SIZES.shot, prerender: o.prerender, extra: 'loading="lazy" decoding="async" onerror="this.parentElement.remove()"' })}
        </figure>`).join('')}</div>`
    : '';
  return `
    <aside class="inclusion${hasMedia ? ' has-media' : ''}${c.video ? ' has-video' : ''}" data-reveal>
      ${media}
      <div class="inclusion-body">
        ${c.eyebrow ? `<p class="eyebrow">${eyebrow(c.eyebrow)}</p>` : ''}
        <h3 class="inclusion-title">${esc(c.title)}</h3>
        ${c.emotional ? `<p class="inclusion-emotional">${em(c.emotional)}</p>` : ''}
        ${copy}
        ${gallery}
      </div>
    </aside>`;
}

function reikiSupports(c) {
  const r = c.reikiSupports;
  return [
    { id: 'supportsEyebrow', html: eyebrow(r.eyebrow) },
    foil('supportsTitle', r.emotional),
    { id: 'supportsNote', html: esc(r.note) },
    { id: 'supportsGrid', html: reikiChips(c) }
  ];
}
export const reikiChips = (c) => c.reikiSupports.items.map(it => `<li class="support-chip" data-reveal>${esc(it)}</li>`).join('');

function journey(c) {
  const j = c.journey;
  return [
    { id: 'journeyEyebrow', html: eyebrow(j.eyebrow) },
    foil('journeyTitle', j.emotional),
    { id: 'journeyTrack', html: j.steps.map(s => `
    <article class="journey-card" data-reveal>
      <div class="journey-step">${esc(s.step)}</div>
      <h3 class="journey-card-title">${esc(s.title)}</h3>
      <p class="journey-card-body">${esc(s.body)}</p>
    </article>
  `).join('') },
    { id: 'journeyModes', html: j.modes.map(m => `
    <div class="mode-card" data-reveal>
      <span class="mode-glyph">${GLYPHS[m.glyph] || ''}</span>
      <div>
        <h4 class="mode-title">${esc(m.title)}</h4>
        <p class="mode-body">${esc(m.body)}</p>
      </div>
    </div>
  `).join('') },
    { id: 'journeyMore', html: moreLinks(j.more) }
  ];
}

// ---- SHOP: checkoutUrl-or-SMS, price from single source, hide if empty ----
const shopEmpty = (c) => !c.shop || !Array.isArray(c.shop.products) || c.shop.products.length === 0;
const productBuyHref = (c, p) => p.checkoutUrl || smsLink(c,
  `Hi Karine! I'd like to order the ${p.name} pendulum${p.price ? ` (${priceAUD(c, p.price)})` : ''}. My name: , Delivery postcode: `);
const productBuyLabel = (p) => p.soldOut ? 'Sold out' : (p.checkoutUrl ? 'Add to cart' : 'Order by text');

function shop(c, o) {
  if (shopEmpty(c)) return [show('shop', false)];   // honest: no placeholders, hide until real products exist
  const s = c.shop;
  return [
    show('shop', true),
    { id: 'shopEyebrow', html: eyebrow(s.eyebrow) },
    foil('shopTitle', s.emotional),
    { id: 'shopNote', html: esc(s.note) },
    // The "Prefer email?" fallback was removed 2026-08-10 at Karine's request.
    // Orders are SMS-first; her phone number is on every card's button.
    { id: 'shopGrid', html: s.products.map(p => `
    <article class="pendulum-card" data-reveal>
      <div class="pendulum-media">
        ${photo(p.image, p.alt, { sizes: SIZES.product, prerender: o.prerender, extra: `loading="lazy" onerror="this.parentElement.style.background='var(--surface-3)';this.remove()"` })}
        ${p.soldOut ? `<span class="pendulum-flag">Sold out</span>` : ''}
      </div>
      <h3 class="pendulum-name">${esc(p.name)}</h3>
      ${p.material ? `<p class="pendulum-material">${esc(p.material)}</p>` : ''}
      ${p.blurb ? `<p class="pendulum-blurb">${esc(p.blurb)}</p>` : ''}
      ${p.price ? `<div class="pendulum-price" data-price="${esc(p.id)}">${esc(currencyAU(p.price))} <small>AUD</small></div>` : `<div class="pendulum-price pendulum-price-enquire">Enquire to order</div>`}
      <a class="btn ${p.soldOut ? 'btn-ghost is-disabled' : 'btn-primary'}" href="${p.soldOut ? '#book' : esc(productBuyHref(c, p))}"${p.checkoutUrl ? ' rel="nofollow"' : ''}${p.soldOut ? ' aria-disabled="true"' : ''}>${productBuyLabel(p)} ${ARROW}</a>
    </article>`).join('') }
  ];
}

// ---- ATMOSPHERE / GALLERY: real photos only, hide if empty ----
function gallery(c, o) {
  const g = c.gallery;
  if (!g || !Array.isArray(g.items) || g.items.length === 0) return [show('atmosphere', false)];
  return [
    show('atmosphere', true),
    { id: 'atmosphereEyebrow', html: eyebrow(g.eyebrow) },
    foil('atmosphereTitle', g.emotional),
    { id: 'atmosphereNote', html: esc(g.note) },
    // No more `wide` / `tall` span classes: the grid is now a masonry column
    // layout and every tile takes the photo's own height, so nothing is cropped.
    // The old fixed 240px row + object-fit:cover was slicing her portrait shots
    // roughly in half on a laptop (see the 2026-08-10 fix).
    { id: 'atmosphereGrid', html: g.items.filter(it => hasPhoto(it.src)).map(it => {
      const cat = (g.categories || []).find(x => x.id === it.category);
      return `
      <figure class="atmosphere-tile" data-reveal>
        ${photo(it.src, it.alt, { sizes: SIZES.tile, prerender: o.prerender, extra: 'loading="lazy" decoding="async" onerror="this.parentElement.remove()"' })}
        ${cat ? `<figcaption class="tag">${esc(cat.label)}</figcaption>` : ''}
      </figure>`;
    }).join('') }
  ];
}

// ---- GATHERINGS: psychic parties + psychic expos ----
// The two ways to meet Karine outside a private one-to-one session. Neither is
// priced or separately bookable, so the only action is an enquiry text.
// Same honest-empty-state rule as #shop: no items, no section.
function gatherings(c, o) {
  const g = c.gatherings;
  const items = (g && Array.isArray(g.items)) ? g.items : [];
  if (!items.length) return [show('gatherings', false)];
  return [
    show('gatherings', true),
    { id: 'gatheringsEyebrow', html: eyebrow(g.eyebrow) },
    foil('gatheringsTitle', g.emotional),
    { id: 'gatheringsPanels', html: items.map(it => panelHtml(o, it)).join('') },
    { id: 'gatheringsCta', html: (g.cta && g.cta.label)
      ? partyButton(c) + moreLinks(g.more)
      : '' }
  ];
}
// Opens a text to her with the enquiry started. Also the button on the parties page.
// The message leaves a line for each thing she needs to know, so nobody has to remember them.
export const partySms = (c) => smsLink(c, `Hi Karine! ${c.gatherings.cta.intro}\nDate: \nSuburb: \nGuests: \nOccasion: \nMy name: `);
export const partyButton = (c, label = c.gatherings.cta.label) =>
  `<a class="btn btn-primary" href="${esc(partySms(c))}">${esc(label)} ${ARROW}</a>`;

// ---- GIFT VOUCHERS ----
// Denominations are her REAL session prices, plus a free amount. There is no
// payment processing on this site, so the only action is a pre-filled SMS,
// exactly like the pendulum shop. Nothing is ever "purchased" here and there
// is no fake success state. The card on the left is a live preview of the
// voucher she sends, so "show an example of it" is answered literally.
// Markup here; wireVouchers() in script.js makes it respond.
export function voucherChoices(c) {
  const v = c.vouchers;
  const opts = (v && Array.isArray(v.options)) ? v.options : [];
  return opts.length && v.custom ? opts.concat(Object.assign({ isCustom: true, amount: null }, v.custom)) : opts;
}

// Everything on the card and the button that depends on what the visitor chose or typed.
export function voucherView(c, option, { amount, to, from }) {
  const v = c.vouchers, p = v.preview;
  const price = amount ? priceAUD(c, amount) : '';
  const line = (label, value, blank) =>
    `<span class="voucher-line"><span class="voucher-line-label">${esc(label)}</span><span class="voucher-line-value${value ? '' : ' is-blank'}">${esc(value || blank)}</span></span>`;
  // The words never claim an amount the visitor has not chosen.
  const bits = [`I'd like to order a gift voucher: ${option.label}${price ? ` (${price})` : ''}.`];
  if (to) bits.push(`It's for ${to}.`);
  if (from) bits.push(`It's from ${from}.`);
  return [
    { id: 'voucherAmount', html: esc(price || '$ —') },
    { id: 'voucherDetail', html: esc(option.detail) },
    { id: 'voucherLines', html: `
      ${line(p.forLabel, to, p.forPlaceholder)}
      ${line(p.fromLabel, from, p.fromPlaceholder)}` },
    { id: 'voucherCta', html: `${esc(v.cta.label)}${price ? ` · ${esc(price)}` : ''} ${ARROW}`, attrs: { href: bookingSms(c, bits.join(' ')) } }
  ];
}

// ⚖️ VALIDITY ON THE CARD. The example is dated today, because that is what a
// voucher bought today would actually say. Both dates are printed: the ACL
// wants the expiry displayed prominently, and where validity is expressed as
// a period ("3 years") the issue date has to be there as well so the holder
// can work the expiry out. `validityYears` is the single source of the term.
// Only ever filled in the browser: a built page would print the build date.
export function voucherValidity(c, issued) {
  const v = c.vouchers;
  const years = Number(v.validityYears) || 3;
  const expires = new Date(issued.getFullYear() + years, issued.getMonth(), issued.getDate());
  const longDate = (d) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const row = (label, d) =>
    `<span class="voucher-validity-row"><span class="voucher-validity-label">${esc(label)}</span> ${esc(longDate(d))}</span>`;
  return { id: 'voucherValidity', html: row(v.preview.issuedLabel, issued) + row(v.preview.expiresLabel, expires) };
}

function vouchers(c) {
  const all = voucherChoices(c);
  if (!all.length) return [show('vouchers', false)];   // honest empty state
  const v = c.vouchers;
  // ⚖️ The short terms. Rendered from content so the wording lives in one file.
  // ⚠️ The change-of-mind line must keep its ACL sentence — see content.js.
  const terms = v.terms || [];
  return [
    show('vouchers', true),
    { id: 'vouchersEyebrow', html: eyebrow(v.eyebrow) },
    foil('vouchersTitle', v.emotional),
    { id: 'vouchersNote', html: esc(v.note) },
    { id: 'voucherKicker', html: esc(v.preview.kicker) },
    { id: 'voucherFoot', html: esc(v.preview.foot) },
    { id: 'voucherPaymentNote', html: esc(v.paymentNote) },
    { id: 'voucherCaption', html: 'An example of the voucher Karine sends through.' },
    ...(v.custom && v.custom.hint ? [{ id: 'voucherCustomHint', html: esc(v.custom.hint) }] : []),
    { ...show('voucherTerms', terms.length > 0), html: terms.length
      ? `<h3 class="voucher-terms-title">${esc(v.termsHeading || 'The fine print')}</h3>` +
        `<ul class="voucher-terms-list">${terms.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` +
        (v.termsLink ? `<p class="voucher-terms-link"><a href="${esc(v.termsLink.href)}">${esc(v.termsLink.label)}</a></p>` : '')
      : '' },
    { id: 'voucherOptions', html: all.map((o, i) => `
    <label class="bk-session${i === 0 ? ' is-selected' : ''}">
      <input type="radio" name="voucher" value="${esc(o.id)}" data-custom="${!!o.isCustom}" ${i === 0 ? 'checked' : ''}>
      <span class="bk-session-main">
        <span class="bk-session-title">${esc(o.label)}</span>
        <span class="bk-session-dur">${esc(o.detail)}</span>
      </span>
      <span class="bk-session-price">${o.amount ? esc(priceAUD(c, o.amount)) : 'You choose'}</span>
    </label>`).join('') },
    ...voucherView(c, all[0], { amount: all[0].amount, to: '', from: '' }),
    { id: 'vouchersMore', html: moreLinks(v.more) }
  ];
}

// Where a review was publicly left, in this site's own words. `direct` (private
// feedback sent to Karine) deliberately has NO entry, so it gets no source line.
// Anything unrecognised gets no line either, rather than printing a raw key at a visitor.
const VOICE_SOURCES = {
  google: 'Publicly shared on her Google Business Profile',
  facebook: 'Publicly shared on her Facebook page',
  instagram: 'Publicly shared on her Instagram'
};
// Private feedback is ALWAYS shown anonymously, whatever was typed as the author.
// That is the policy her own intro copy describes, enforced here rather than trusted.
const VOICE_ANON = 'A recent client';

// One review card. These words can come from her content portal, and from reviews
// imported from Google, so every one of them goes through esc() and can never be
// parsed as markup. No spaces between the tags: that is how the cards have always
// been built. Reviewers write in paragraphs too, so quotes go through paras().
// `clamp: false` is for a page that shows a few in full, with no button to open them.
export function voiceCard(q, i, { clamp = true } = {}) {
  const isPrivate = q.source === 'direct';
  const sourceLine = isPrivate ? '' : (VOICE_SOURCES[q.source] || '');
  return `<article class="voice-card${clamp ? ' is-clamped' : ''}" data-reveal="">` +
    '<span class="voice-quote-mark" aria-hidden="true">“</span>' +
    `<div class="voice-quote" id="voiceQuote${i}">${paras(q.quote, 'voice-quote-p')}</div>` +
    (clamp ? `<button class="voice-more" type="button" aria-expanded="false" aria-controls="voiceQuote${i}">` +
      '<span class="voice-more-label">Read the rest</span><span class="voice-more-chev" aria-hidden="true"></span></button>' : '') +
    '<div class="voice-meta">' +
      `<span class="voice-name">${esc(isPrivate ? VOICE_ANON : q.author)}</span>` +
      (q.service ? `<span class="voice-service">${esc(q.service)}</span>` : '') +
      (sourceLine ? `<span class="voice-source"><span class="voice-source-dot" aria-hidden="true"></span>${sourceLine}</span>` : '') +
    '</div></article>';
}

// `quotes` is the ONE list of reviews shown in the rail (2026-12-08). The featured
// reflection up top lives in its own key (`featured`), so it can never repeat here.
// Belt and braces: an entry whose author is still a CONFIRM placeholder is skipped.
// We will not invent an attribution, and we will not pass a named public review off
// as anonymous.
export function publicQuotes(c) {
  const t = c.testimonials;
  return ((t && Array.isArray(t.quotes)) ? t.quotes : [])
    .filter(q => q && q.quote && q.author && !/CONFIRM/.test(q.author));
}

function voices(c) {
  const t = c.testimonials;
  const quotes = publicQuotes(c);
  const proofPoints = (t && Array.isArray(t.proofPoints)) ? t.proofPoints : [];
  // Honest empty state: nothing real to show and no proof points → no section.
  if (!quotes.length && !proofPoints.length) return [show('voices', false)];
  return [
    show('voices', true),
    { id: 'voicesTitle', html: esc(t.headline) },
    ...(t.subhead ? [{ id: 'voicesSubhead', html: esc(t.subhead) }] : []),
    { id: 'voicesSub', html: paras(t.sub, 'voices-sub-p') },
    // ATTRIBUTION (2026-08-10, kept 2026-12-08): these quotes are a MIX and the
    // difference is shown, not hidden. A review the person chose to publish
    // themselves (source google / facebook / instagram) carries a name AND a quiet
    // source line. Private feedback sent to her (source direct) stays
    // "A recent client" and gets NO source line. That is exactly the policy
    // Karine describes in her own intro copy above the grid.
    //
    // Every card renders `is-clamped` + a Read-the-rest button; initVoiceClamp()
    // then MEASURES and strips the class off any quote that already fits, so the
    // button only ever appears where words are actually hidden.
    { id: 'voicesGrid', html: quotes.length ? quotes.map(voiceCard).join('')
      // Honest proof points until real quotes are supplied.
      : proofPoints.map(p => `
      <article class="voice-card voice-proof" data-reveal>
        <div class="voice-metric">${esc(p.metric)}</div>
        <div class="voice-label">${esc(p.label)}</div>
        <p class="voice-sub">${esc(p.sub)}</p>
      </article>`).join('') },
    voicesCta(t.reviewCta)
  ];
}

// LEAVE A GOOGLE REVIEW (2026-09-30). A plain outbound link to the "write a
// review" form on her Google Business Profile — Google owns the form, the
// rating and the moderation, so nothing is posted or stored here. Same CONFIRM
// rule as everywhere else: no verified link, no button. Ghost style on purpose
// so it never competes with the gold Book CTA.
function voicesCta(c) {
  const href = c && c.href;
  if (!href || /CONFIRM/.test(href)) return { ...show('voicesCta', false), html: '' };
  return { ...show('voicesCta', true), html: `
    <div class="voices-cta-inner" data-reveal>
      ${c.lead ? `<p class="voices-cta-lead">${esc(c.lead)}</p>` : ''}
      ${c.body ? paras(c.body, 'voices-cta-body') : ''}
      <a class="btn btn-ghost voices-cta-btn" href="${esc(href)}" target="_blank" rel="noopener">
        <svg class="g-mark" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4z"/>
          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"/>
          <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14z"/>
          <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z"/>
        </svg>
        ${esc(c.label || 'Leave a Google review')} ${ARROW}<span class="voices-cta-sr">(opens Google in a new tab)</span>
      </a>
      ${c.note ? `<p class="voices-cta-note">${esc(c.note)}</p>` : ''}
    </div>` };
}

function about(c, o) {
  const a = c.about;
  return [
    { id: 'aboutPhoto', attrs: !hasPhoto(a.photo) ? { hidden: '' } : { src: a.photo, alt: `${a.name}, ${a.role}`, ...photoAttrs(a.photo, SIZES.portrait, o.prerender) } },
    ...(a.eyebrow ? [{ id: 'aboutEyebrow', html: esc(a.eyebrow) }] : []),
    { id: 'aboutBio', html: paras(a.bio, 'about-bio-p') },
    { id: 'aboutSig', html: esc(a.signature) },
    { id: 'aboutMore', html: moreLinks(a.more) }
  ];
}

function sacred(c) {
  const s = c.sacredContent;
  return [
    { id: 'sacredEyebrow', html: eyebrow(s.eyebrow) },
    { id: 'sacredEmotional', html: em(s.emotional) },
    { id: 'sacredBody', html: esc(s.body) },
    { id: 'sacredGrid', html: s.cards.map(k => `
    <article class="sacred-card" data-reveal>
      <span class="sacred-glyph">${GLYPHS[k.glyph] || GLYPHS.star}</span>
      <h3 class="sacred-card-title">${esc(k.title)}</h3>
      <p class="sacred-card-body">${esc(k.body)}</p>
    </article>
  `).join('') },
    { id: 'sacredSocials', html: c.socials.map(so => `
    <a class="social-pill" href="${esc(so.url)}" target="_blank" rel="noopener">
      <span class="social-glyph">${SOCIAL_ICONS[so.id] || ''}</span>
      <span class="social-meta"><span class="social-label">${esc(so.label)}</span><span class="social-handle">${esc(so.handle)}</span></span>
    </a>
  `).join('') }
  ];
}

// Coming soon — recorded meditations + workshops.
function comingSoon(c) {
  const s = c.comingSoon;
  if (!s) return [show('comingSoon', false)];
  return [
    { id: 'csEyebrow', html: eyebrow(s.eyebrow) },
    { id: 'csEmotional', html: em(s.emotional) },
    { id: 'csGrid', html: s.items.map(it => `
    <article class="cs-card" data-reveal>
      <span class="cs-glyph">${GLYPHS[it.glyph] || GLYPHS.star}</span>
      <h3 class="cs-title">${esc(it.title)}<span class="cs-badge">Coming soon</span></h3>
      <p class="cs-body">${esc(it.body)}</p>
    </article>`).join('') },
    { id: 'csCta', html: `<a href="${esc(bookingSms(c, s.cta.intro))}" class="btn btn-ghost">${esc(s.cta.label)} ${ARROW}</a>` }
  ];
}

// `answer` is finished HTML, already escaped by whoever made it.
export function faqItem(q, answer) {
  return `
    <details class="faq-item" data-reveal>
      <summary class="faq-q">${esc(q)}</summary>
      <div class="faq-a">${answer}</div>
    </details>
  `;
}
// A question with no answer yet, or the other way round, is not shown.
export const answered = (list) => (list || []).filter(f => f && String(f.q || '').trim() && String(f.a || '').trim());
export const faqItems = (list) => answered(list).map(f => faqItem(f.q, esc(f.a))).join('');

function cta(c) {
  const k = c.cta;
  return [
    { id: 'ctaEyebrow', html: eyebrow(k.eyebrow) },
    { ...foil('ctaTitle', k.emotional), attrs: { 'data-split': 'done' } },
    { id: 'ctaBody', html: esc(k.body) },
    { id: 'ctaCtas', html: `
    <a href="#book" class="btn btn-primary">Book a session ${ARROW}</a>
    <a href="#services" class="btn btn-ghost">See the sessions</a>
  ` }
  ];
}

function contact(c) {
  const b = c.booking;
  // Two channels only. The Email channel was removed 2026-08-10 at Karine's
  // request; the address it pointed at was a dead placeholder anyway.
  const channels = [
    { href: bookingSms(c, "I'd like to book a session."), glyph: 'msg', label: 'Text Karine', value: b.phone },
    { href: b.phoneHref, glyph: 'phone', label: 'Call direct', value: b.phone }
  ];
  return [
    { id: 'contactChannels', html: channels.map(k => `
    <a class="channel" href="${esc(k.href)}">
      <span class="channel-icon">${CHANNEL_ICONS[k.glyph]}</span>
      <div class="channel-meta">
        <span class="channel-label">${k.label}</span>
        <span class="channel-value">${esc(k.value)}</span>
      </div>
    </a>
  `).join('') },
    { id: 'formNote', html: esc(b.responseTimeLabel) },
    whereIAm(c)
  ];
}

// The suburb and the drive to it. ⚠️ Never the street address.
function whereIAm(c) {
  const w = c.whereIAm;
  if (!w) return { ...show('whereIAm', false), html: '' };
  return { ...show('whereIAm', true), html: `
              <h3>${esc(w.title)}</h3>
              <p>${esc(w.intro)} ${esc(driveLine(WHERE_I_AM))}</p>
              <p>${esc(w.far)}</p>
              ${moreLinks(w.more)}
            ` };
}

// ============================================================
// BOOKING BUILDER — session + format + days/times + focus.
// Markup here; wireBooking() in script.js makes it work and sends it.
// ============================================================
// `keys` are the names another page can use in /?book=<name>#book: `<service id>-<minutes>`
// for each option, and the service id alone for its first. The number is the option's `id` in
// content.js. An option without one falls back to the minutes in its label, then its place in
// the list. `id` is the form's own value, and is made unique if two sessions share a price.
export function bookingSessions(c) {
  const out = [], taken = new Set();
  const unique = (id) => {
    let n = 1, name = id;
    while (taken.has(name)) name = `${id}-${++n}`;
    taken.add(name); return name;
  };
  c.services.forEach(s => {
    const kind = s.id === 'reiki' ? 'Reiki healing' : (s.id === 'coaching' ? 'Mindset coaching' : 'Reading');
    if (s.options && s.options.length) {
      // `formats` is the one place that says where a service can happen.
      const inPersonOnly = !!s.formats && !s.formats.includes('online');
      s.options.forEach((o, i) => out.push({ id: unique(`${s.id}-${priced(o.price) ? o.price : `option-${i + 1}`}`), keys: [...(i === 0 ? [s.id] : []), `${s.id}-${o.id || parseInt(o.label, 10) || i + 1}`], serviceId: s.id, title: kind, duration: o.label, price: o.price, inPersonOnly }));
    } else {
      out.push({ id: s.id, keys: [s.id], serviceId: s.id, title: kind, duration: '', price: null, enquire: true, inPersonOnly: false });
    }
  });
  return out;
}

export const FORMAT_HINT = {
  inPersonOnly: 'Reiki healing is held in person in Gilston only.',
  both: 'Readings are available in person, or online worldwide.'
};

// Does this site upload the chosen photo? Both switches, because the platform ties the upload
// token to the stored booking details: with sendFullDetails off the form never says a photo is
// coming, so no token should ever come back, and this makes sure none is ever used if one did.
export function photoIsSent(c) {
  const b = c.booking || {};
  return b.sendFullDetails === true && b.sendPhoto === true;
}

function booking(c) {
  const b = c.booking;
  const parts = b.dayParts || [];
  const payOpts = (b.payment && b.payment.options) || [];
  const ph = b.photo || {};
  const slot = (name, p) => `${esc(name)} ${esc(p.toLowerCase())}`;
  return [
    { id: 'bkSessions', html: bookingSessions(c).map((s, i) => `
    <label class="bk-session${i === 0 ? ' is-selected' : ''}">
      <input type="radio" name="session" value="${esc(s.id)}" data-service="${esc(s.serviceId)}" data-inperson="${s.inPersonOnly}" ${i === 0 ? 'checked' : ''}>
      <span class="bk-session-main">
        <span class="bk-session-title">${esc(s.title)}</span>
        ${s.duration ? `<span class="bk-session-dur">${esc(s.duration)}</span>` : ''}
        ${s.inPersonOnly ? `<span class="bk-session-note">In person only</span>` : ''}
      </span>
      <span class="bk-session-price">${s.enquire || !s.price ? 'Enquire' : esc(priceAUD(c, s.price))}</span>
    </label>`).join('') },
    { id: 'bkFormatHint', html: FORMAT_HINT.both },
    // Platform choice — only relevant once Online is picked.
    { id: 'bkPlatformOpts', html: (b.platforms || []).map((p, i) => `
    <label class="bk-radio"><input type="radio" name="platform" value="${esc(p)}" ${i === 0 ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('') },
    // Day × time-of-day grid. Karine asked for specific slots, not a free-text
    // "Saturday morning" - she wants to see exactly which days suit.
    { id: 'bkWhen', attrs: { style: `--bk-parts: ${parts.length};` }, html: `
    <div class="bk-when-head"><span></span>${parts.map(p => `<span>${esc(p)}</span>`).join('')}</div>
    ${(b.days || []).map(d => {
      // A day is either a plain string (all parts) or { name, parts } when her
      // real hours only cover some of them — weekends are afternoon-only.
      const name = typeof d === 'string' ? d : d.name;
      const open = typeof d === 'string' ? parts : (d.parts || []);
      return `
      <div class="bk-when-row">
        <span class="bk-when-day">${esc(name)}</span>
        ${parts.map(p => open.includes(p) ? `
          <label class="bk-slot">
            <input type="checkbox" name="when" value="${slot(name, p)}" aria-label="${slot(name, p)}">
            <span></span>
          </label>` : `
          <span class="bk-slot bk-slot--closed" aria-hidden="true"></span>`).join('')}
      </div>`;
    }).join('')}
    ${b.hoursNote ? `<p class="bk-hours-note">${esc(b.hoursNote)}</p>` : ''}` },
    { id: 'bkFocus', attrs: { placeholder: b.focusPlaceholder || '' } },
    { id: 'bkSelfie', html: esc(b.selfieNote) },
    // APP 5 collection notice, rendered from content so it stays with the other copy.
    { id: 'bkCollection', html: esc(b.collectionNotice) },
    // ⭐ PAYMENT QUESTION — she was asking every enquirer by hand. Options carry
    // an `inPersonOnly` flag; applySelection() gates them on the format.
    ...(payOpts.length ? [
      { id: 'bkPayLegend', html: esc(b.payment.question || 'How would you like to pay?') },
      { id: 'bkPayOpts', html: payOpts.map((o, i) =>
        `<label class="bk-radio"><input type="radio" name="payment" value="${esc(o.value)}" data-inperson="${!!o.inPersonOnly}"${i === 0 ? ' checked' : ''}><span>${esc(o.value)}</span></label>`
      ).join('') },
      { id: 'bkPayHint', html: esc(b.payment.hint) }
    ] : [show('bkPayField', false)]),
    // ⭐ PHOTO PICKER — labels only; the file handling is initPhotoPicker().
    { id: 'bkPhotoLabel', html: esc(ph.label) },
    { id: 'bkPhotoBtn', html: esc(ph.chooseLabel || 'Choose a photo') },
    { id: 'bkPhotoChange', html: esc(ph.changeLabel || 'Change') },
    { id: 'bkPhotoRemove', html: esc(ph.removeLabel || 'Remove') },
    // Which note is true depends on whether this site uploads the photo (booking.sendPhoto,
    // 2026-12-08). The old "stays on your phone" note is only ever shown when it does not.
    { id: 'bkPhotoNote', html: esc(photoIsSent(c) ? ph.privacyNote : ph.privacyNoteNotSent) },
    ...(b.payment ? [{ id: 'bkPayment', html: `
      <h3>${esc(b.payment.heading)}</h3>
      <ul>
        <li>${esc(b.payment.inPerson)}</li>
        <li>${esc(b.payment.online)}</li>
        <li>${esc(b.payment.methods)}</li>
      </ul>` }] : [])
  ];
}

function footer(c, o) {
  return [
    { id: 'footerBlurb', html: FOOTER_BLURB },
    { id: 'footerDirect', html: footerDirect(c) },
    { id: 'footerSocials', html: footerSocials(c) },
    { id: 'footerCopy', html: footerCopy(c, o.year) },
    { id: 'footerRegion', html: esc(c.brand.region) },
    { id: 'footerPages', html: pageLinks(o.pages) },
    { ...show('footerLegal', legalKeys(c).length > 0), html: footerLegal(c) }
  ];
}

function nav(c) {
  return [
    ...['navBook', 'drawerBook', 'floatMsg'].map(id => ({ id, attrs: { href: '#book' } })),
    // Remove Shop links when the shop has no real products yet. Same rule for gift
    // vouchers: no denominations, no section, no link to it.
    ...(shopEmpty(c) ? [{ drop: ['data-nav', 'shop'] }] : []),
    ...(voucherChoices(c).length ? [] : [{ drop: ['data-nav', 'vouchers'], li: true }])
  ];
}

export function homeOps(content, options) {
  const o = Object.assign({ reduced: false, prerender: false, year: '', pages: SITE_PAGES }, options, { seq: 0 });
  return [
    ...hero(content),
    ...intro(content),
    ...earlyProof(content),
    { id: 'servicesGrid', html: content.services.map(s => serviceCard(content, o, s)).join('') },
    ...reikiSupports(content),
    ...inclusions(content, o),
    ...journey(content),
    ...shop(content, o),
    ...gallery(content, o),
    ...gatherings(content, o),
    ...vouchers(content),
    ...voices(content),
    ...about(content, o),
    ...sacred(content),
    ...comingSoon(content),
    { id: 'faqList', html: faqItems(content.faq) },
    ...cta(content),
    ...contact(content),
    ...booking(content),
    ...footer(content, o),
    ...nav(content)
  ];
}
