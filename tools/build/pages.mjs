// ============================================================
// THE PAGES THIS SITE HAS
// ------------------------------------------------------------
// One entry per page. build.mjs, sitemap.xml and build_check.mjs all read this list.
//
//   file      where it goes in dist ('reiki-gold-coast/index.html' for a folder address)
//   path      its public address after the domain ('' is the homepage)
//   index     false keeps it out of the sitemap and tells search engines to skip it
//   sources   the files whose last commit is this page's "last changed" date
//   scaffold  the HTML file the words are written into
//   entry     the module the page runs, so the browser can fetch its parts early
//   head      title and description (missing ones come from the scaffold)
//   ops       what to write into the scaffold, from render/
//   graph     its structured data
//   root      '../' for a page one folder deep, '/' for 404.html. Leave it out at the top level
//
// ADDING A LANDING PAGE
//  • Give it one file in pages/ exporting a function (content, year) => entry, and add it
//    to sitePages(). Everything else (versions, preloads, canonical, sitemap, checks) follows.
//  • Write every path as if from the top level: 'assets/…', 'terms.html', './#book'.
//    `root: '../'` then re-points all of them in one pass, the shared parts included.
//  • Header and footer: slimHeader() and siteFooter() in render/legal.js. The homepage's own
//    header can be lifted from the finished homepage with outer(html, 'nav') in html.mjs, once
//    its "#services" links are turned into "./#services".
//  • Booking form: there is one, on the homepage. Link to './?book=reiki#book'.
//  • serviceNode() and faqNode() in render/schema.js take the page's own services and questions.
//  • faqItems(), voiceCard() and panelHtml() in render/home.js are the same cards the homepage
//    uses, all escaped. publicQuotes() is the list a {{review: Author | source}} looks in, so
//    the held-back review can never be found by one.
//  • A {{token}} that finds nothing must fall back or warn, not throw, when it reads something
//    Karine can edit or remove (faq, testimonials, journey, shop). Otherwise renaming a question
//    in her dashboard would block her own publish.
// ============================================================
import { esc, legalKeys } from '../../render/html.js';
import { homeOps } from '../../render/home.js';
import { legalOps } from '../../render/legal.js';
import { homeGraph, legalGraph } from '../../render/schema.js';

function home(content, year) {
  return {
    file: 'index.html',
    path: '',
    index: true,
    sources: ['index.html', 'content.js', 'content.client.js', 'render/home.js'],
    scaffold: 'index.html',
    entry: 'script.js',
    head: {},                                    // her title and description, as typed in index.html
    ops: homeOps(content, { prerender: true, year }),
    graph: homeGraph(content)
  };
}

function legal(content, key, year) {
  const doc = content.legal.docs[key];
  return {
    file: doc.slug,
    path: doc.slug,
    index: true,
    sources: [doc.slug, 'content.js', 'render/legal.js'],
    scaffold: doc.slug,
    entry: 'legal.js',
    head: { title: `${doc.title} — ${content.brand.name}`, description: doc.metaDescription },
    ops: legalOps(content, key, { year }),
    graph: legalGraph(content, doc)
  };
}

// The page shown for an address that does not exist. GitHub serves it at any depth, so
// every path on it is from the root.
function notFound(content, year) {
  const html = `
    <header class="legal-head">
      <h1>This page is not here</h1>
      <p class="legal-intro">The page you were after has moved, or the link has a small mistake in it.</p>
    </header>
    <section class="legal-section">
      <h2>Where would you like to go?</h2>
      <ul class="legal-list">
        <li><a href="./">The homepage</a></li>
        <li><a href="./#services">Sessions and prices</a></li>
        <li><a href="./#book">Book a session</a></li>
      </ul>
      <p>If you still cannot find it, call or text me and I will help.</p>
    </section>
    <aside class="legal-aside">
      <p><a class="btn btn-ghost" href="${esc(content.booking.phoneHref)}">Call ${esc(content.brand.phone)}</a></p>
    </aside>`;
  return {
    file: '404.html',
    path: '404.html',
    index: false,
    root: '/',
    sources: [],
    scaffold: content.legal.docs[legalKeys(content)[0]].slug,
    entry: 'legal.js',
    head: {
      title: `Page not found | ${content.brand.name}`,
      description: 'This page is not here. Find readings, Reiki and gift vouchers with Karine S. Matthews in Gilston, Gold Coast Hinterland.'
    },
    ops: [
      ...legalOps(content, null, { year }),
      { id: 'legalDoc', html, attrs: { 'data-doc': null } }
    ],
    graph: null
  };
}

export function sitePages(content, year) {
  return [
    home(content, year),
    ...legalKeys(content).map(k => legal(content, k, year)),
    notFound(content, year)
  ];
}
