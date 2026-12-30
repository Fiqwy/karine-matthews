// ============================================================
// THE PAGES THIS SITE HAS
// ------------------------------------------------------------
// The homepage and the legal pages are described here. Every other page is one file in
// _pages/, found by itself.
//
// ADDING A PAGE: add one file to _pages/. Nothing else. Its menus, footer entry, address,
// sitemap line, structured data and checks all follow from its front matter:
//
//   url          '/reiki-gold-coast/'. Any depth.
//   title        up to 60 characters        description  up to 160
//   h1           the heading                crumb        its name in the breadcrumb
//   nav          its name in the header menu (leave out to keep it off the menu)
//   footer       its name in the footer list of all pages and the phone menu
//   menu         no keeps it out of the phone menu (single guides: the Guides page is there)
//   order        its place in both
//   eyebrow, lead, prices    the small line, the gold line and the price chips at the top
//   where, quote  a plain line under the prices, and a {{quote: …}} under the first button
//   sample       a part to stand beside the words when there is no photo (voucher-sample)
//   book         a booking the homepage form knows: readings-30, readings-60, reiki …
//   format       online: every booking button also ticks Online
//   close, close_link   the last booking button and the link beside it ('Label | /address/', or
//                'book reiki' for a second booking), when not the same as the first
// A page whose address sits inside another's ('/guides/…') gets that page in its breadcrumb.
//   button       instead of book: 'party', or 'Label | /address/'
//   service      for the structured data: readings, reiki, online or parties
//   about        yes for the page about Karine herself
//   article      yes for a guide            script   one more module the page needs
//   summary      a guide's one line on the Guides page, in her voice
//   portrait     yes when the first photo is of Karine, so a phone never crops her
//   index        no keeps it out of search  closing  no when the last section is an ordinary one
//
// The words are explained in page.mjs, the {{tokens}} in tokens.mjs.
// ⚠️ The folder starts with an underscore on purpose: GitHub's branch hosting would try to
// turn anything with front matter into a page of its own.
//
// What build.mjs gets for each page:
//   file, path   where it goes in dist, and its address after the domain
//   root         '../' for each folder deep, '/' for 404.html, nothing at the top level
//   index        false keeps it out of the sitemap and tells search engines to skip it
//   sources      the files whose last commit is this page's "last changed" date. Her
//                publishes (content.client.js) count for the homepage only. Most of them
//                change nothing on the other pages, and a date that moves on every publish
//                is one search engines learn to ignore. So an inner page's date can lag a
//                change she makes to a question or review that is shown on it.
//   scaffold     the HTML file it starts from, and `body` when it brings its own
//   ops          what to write into it, from render/         holds  an id it must end up with
//   entry        the modules it runs, so the browser can fetch their parts early
//   head, graph  its title and description, and its structured data
// ============================================================
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SITE_PAGES, esc, legalKeys, priceAUD } from '../../render/html.js';
import { homeOps, partySms, priced } from '../../render/home.js';
import { legalOps, siteFooter } from '../../render/legal.js';
import { homeGraph, legalGraph, pageGraph } from '../../render/schema.js';
import { applyOps, outer, stripComments } from './html.mjs';
import { firstPublished, lastChanged } from './dates.mjs';
import { bookHref, parseFile, plainTitle, renderPage, toText } from './page.mjs';
import { softText } from './tokens.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const warn = (m) => console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING '}${m}`);

// ---- header, phone menu and footer of every page from _pages/ ----
function shell(content, files, page, main, year, list, floatButton) {
  const { meta } = page;
  const party = meta.button === 'party';
  const first = meta.book || meta.close;
  const book = party ? esc(partySms(content)) : first ? bookHref(content, meta, first) : './#book';
  const bookLabel = party ? 'Ask about a party' : 'Book a session';
  // The round button on phones: this page's own way to book. The voucher page has its form on it.
  const near = meta.script === 'voucher-page.js' ? { href: '#next', label: 'Order a voucher' } : { href: book, label: party ? 'Text Karine about a party' : bookLabel };
  const here = (f) => f === page ? ' aria-current="page"' : '';
  const link = (f, label) => `<a href=".${esc(f.meta.url)}"${here(f)}>${esc(label)}</a>`;
  return `<body class="page">

  <a href="#main" class="skip-link">Skip to content</a>

  <header class="nav" id="nav">
    <div class="container nav-inner">
      <a href="./" class="brand-mark">${esc(content.brand.wordmark)}</a>
      <nav aria-label="Primary">
        <ul class="nav-links">${files.filter(f => f.meta.nav).map(f => `
          <li>${link(f, f.meta.nav)}</li>`).join('')}
        </ul>
      </nav>
      <div class="nav-cta">
        <a href="${book}" class="btn btn-primary">${bookLabel} <span class="arrow">→</span></a>
        <button class="burger" id="burger" aria-label="Open menu" aria-expanded="false" aria-controls="drawer">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </header>

  <div class="drawer" id="drawer" aria-hidden="true" inert>
    <a href="./">Home</a>${files.filter(f => f.meta.footer && f.meta.menu !== 'no').map(f => `
    ${link(f, f.meta.footer)}`).join('')}
    <a href="${book}" class="btn btn-primary">${bookLabel}</a>
  </div>

  <main id="main">${main}
  </main>

  <footer class="footer">${siteFooter(content, year, list)}
  </footer>

  ${floatButton.replace(/href="[^"]*"/, () => `href="${near.href}"`).replace(/aria-label="[^"]*"/, () => `aria-label="${near.label}"`)}

  <script defer src="analytics.js"></script>
  <script type="module" src="page.js"></script>${meta.script ? `
  <script type="module" src="${esc(meta.script)}"></script>` : ''}
</body>`;
}

// Her prices can change under a description, so a sentence that no longer resolves is left out.
const describe = (content, page) => softText(content, page.meta.description, plainTitle(page.meta.h1),
  (e) => warn(`${page.meta.url}: ${e.message} was not found, so that part of its description is left out`));

function fromFile(content, files, page, year, list, parts) {
  const { meta } = page;
  const path = meta.url.replace(/^\//, '');
  const flat = path.endsWith('.html');
  const inside = files.filter(f => f !== page && f.meta.url !== '/' && meta.url.startsWith(f.meta.url));
  const trail = [{ name: 'Home', path: '' }, ...inside.map(f => ({ name: f.meta.crumb, path: f.meta.url.slice(1) })), { name: meta.crumb, path }];
  const { main, faq } = renderPage(content, { ...page, trail }, parts);
  const url = content.schema.url + path;
  const description = describe(content, page);
  // The first words of the page, for the schema, so it can never say more than the page does.
  const summary = toText((main.match(/<p class="page-p">([\s\S]*?)<\/p>/) || [])[1] || '');
  const index = meta.index !== 'no';
  return {
    file: flat ? path : `${path}index.html`,
    path,
    root: flat ? '/' : '../'.repeat(path.split('/').length - 1),
    index,
    sources: [page.file, 'content.js'],
    scaffold: 'index.html',
    body: shell(content, files, page, main, year, list, parts['float-button']),
    ops: [],
    holds: 'main',
    entry: ['page.js', ...(meta.script ? [meta.script] : [])],
    head: { title: meta.title, description },
    graph: index ? pageGraph(content, { url, h1: plainTitle(meta.h1), trail, description, summary, service: meta.service,
      article: meta.article === 'yes', about: meta.about === 'yes', dates: { published: firstPublished(page.file), changed: lastChanged([page.file]) }, faq }) : null
  };
}

export function sitePages(content, year) {
  const files = readdirSync(ROOT + '_pages', { recursive: true }).map(f => `_pages/${f}`)
    .filter(f => f.endsWith('.md')).map(f => ({ ...parseFile(ROOT + f), file: f }))
    .sort((a, b) => (a.meta.order || 99) - (b.meta.order || 99));
  const list = [{ label: 'Home', href: './' }, ...files.filter(f => f.meta.footer).map(f => ({ label: f.meta.footer, href: '.' + f.meta.url }))];
  if (JSON.stringify(list) !== JSON.stringify(SITE_PAGES)) warn('SITE_PAGES in render/html.js no longer matches _pages/. The site is right; her dashboard preview shows the older footer list.');

  const homeOpsNow = homeOps(content, { prerender: true, year, pages: list });
  const home = applyOps(stripComments(readFileSync(ROOT + 'index.html', 'utf8')), homeOpsNow);
  // Parts lifted from the finished homepage, so there is only ever one copy of them.
  const orCall = `<a class="or-call" href="${esc(content.booking.phoneHref)}">or call <b>${esc(content.booking.phone)}</b></a>`;
  const v = content.vouchers;
  const first = v && (v.options || []).find(o => priced(o.amount));
  const parts = first ? {
    'voucher-form': `<div class="vouchers-grid">${outer(home, 'voucherPreview')}${outer(home, 'voucherForm').replace(/(id="voucherCta"[\s\S]*?<\/a>)/, (m) => m + orCall)}</div>`,
    // The same card with nothing filled in, only to be looked at. The live one sits by the form.
    'voucher-sample': `<div class="voucher-sample" aria-hidden="true"><div class="voucher-card">
        <span class="voucher-corner voucher-corner--tl"></span><span class="voucher-corner voucher-corner--br"></span>
        <p class="voucher-kicker">${esc(v.preview.kicker)}</p><p class="voucher-brand">${esc(content.brand.name)}</p>
        <p class="voucher-amount">${esc(priceAUD(content, first.amount))}</p><p class="voucher-detail">${esc(first.label)}</p>
        <div class="voucher-lines"><span class="voucher-line"><span class="voucher-line-label">${esc(v.preview.forLabel)}</span><span class="voucher-line-value is-blank">${esc(v.preview.forPlaceholder)}</span></span>
        <span class="voucher-line"><span class="voucher-line-label">${esc(v.preview.fromLabel)}</span><span class="voucher-line-value is-blank">${esc(v.preview.fromPlaceholder)}</span></span></div>
      </div></div>`
  } : {};

  parts['float-button'] = outer(home, 'floatMsg');
  // The guides as her numbered cards, each with its own heading and its line from `summary`.
  const guides = files.filter(f => f.meta.article === 'yes');
  parts.guides = `<ol class="page-cards page-cards--${guides.length}">${guides.map((f, i) =>
    `<li class="journey-card"><div class="journey-step" aria-hidden="true">0${i + 1}</div><h3 class="journey-card-title"><a href=".${esc(f.meta.url)}">${esc(plainTitle(f.meta.h1))}</a></h3><p class="journey-card-body">${esc(f.meta.summary || describe(content, f))}</p></li>`).join('')}</ol>`;

  return [
    {
      file: 'index.html', path: '', index: true,
      sources: ['index.html', 'content.js', 'content.client.js', 'render/home.js'],
      scaffold: 'index.html', entry: ['script.js'], holds: 'bookingForm',
      head: {},                                  // its title and description are typed in index.html
      ops: homeOpsNow,
      graph: homeGraph(content)
    },
    ...files.map(f => fromFile(content, files, f, year, list, parts)),
    ...legalKeys(content).map(key => {
      const doc = content.legal.docs[key];
      return {
        file: doc.slug, path: doc.slug, index: true,
        sources: [doc.slug, 'content.js', 'render/legal.js'],
        scaffold: doc.slug, entry: ['legal.js'], holds: 'legalDoc',
        head: { title: `${doc.title} — ${content.brand.name}`, description: doc.metaDescription },
        ops: legalOps(content, key, { year, pages: list }),
        graph: legalGraph(content, doc)
      };
    })
  ];
}
