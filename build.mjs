// ============================================================
// KARINE S. MATTHEWS — SITE BUILD
//
//   node build.mjs        writes the finished site into dist/
//
// Plain Node, nothing to install. It runs the same templates the browser runs
// (render/) over the same content (content.js with her dashboard's content.client.js
// on top) and writes each page with its words already in the HTML.
//
// .github/workflows/pages.yml runs this on every push to main, which includes every
// time Karine publishes from her dashboard. If it throws, nothing is deployed and the
// site that is already up stays up.
//
// ⚠️ index.html and the legal pages must also keep working WITHOUT this build: her
// dashboard preview serves the repo files as they are.
// ============================================================
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auMobile, content } from './content.js';
import { overrides } from './content.client.js';
import { esc, safeLinks } from './render/html.js';
import { jsonLd } from './render/schema.js';
import { lastChanged } from './tools/build/dates.mjs';
import { applyOps, byId, rebase, stripComments } from './tools/build/html.mjs';
import { sitePages } from './tools/build/pages.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const DIST = join(ROOT, 'dist');
const ORIGIN = content.schema.url;                    // ends in a slash
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const rootFiles = readdirSync(ROOT);

const warn = (m) => console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING '}${m}`);

// Her phone number, typed in her dashboard. See onePhone() in content.js.
if (overrides.brand && 'phone' in overrides.brand && !auMobile(overrides.brand.phone)) {
  warn(`Her phone number in the dashboard is ${String(overrides.brand.phone || '').trim() ? `"${String(overrides.brand.phone).slice(0, 30)}", which is not an Australian mobile` : 'empty'}. The site keeps using ${content.brand.phone}.`);
}
content.services.length || warn('There are no services, so every booking button opens the form with nothing chosen.');

function write(file, body) {
  mkdirSync(dirname(join(DIST, file)), { recursive: true });
  writeFileSync(join(DIST, file), body);
}

// ------------------------------------------------------------
// WHAT IS PUBLISHED. An allow-list: anything not named here stays private.
// ------------------------------------------------------------
const SCRIPTS = [
  'analytics.js', 'script.js', 'legal.js', 'page.js', 'voucher-page.js', 'content.js', 'content.client.js',
  ...readdirSync(join(ROOT, 'render')).filter(f => f.endsWith('.js')).sort().map(f => `render/${f}`),
  ...readdirSync(join(ROOT, 'vendor')).filter(f => f.endsWith('.js')).sort().map(f => `vendor/${f}`)
];
const AS_IS = [
  'CNAME', 'robots.txt', 'sw.js', 'favicon.ico', 'favicon.svg', 'icon-192.png', 'apple-touch-icon.png',
  // Search Console ownership. Without this file Google drops the verification.
  ...rootFiles.filter(f => /^google[0-9a-f]+\.html$/.test(f)),
  // The IndexNow key (tools/build/indexnow.mjs).
  ...rootFiles.filter(f => /^[0-9a-f]{32}\.txt$/.test(f))
];
const PHOTO = /\.(jpe?g|png|webp|avif|gif)$/i;
const ASSET = /\.(jpe?g|png|webp|avif|gif|svg|ico|mp4|webm|woff2)$/i;

// ------------------------------------------------------------
// CACHE SAFETY. GitHub caches pages and scripts separately for ten minutes, so a new
// page could meet an old script. Every script and stylesheet address carries a hash of
// its content, and each hash covers the files it imports, so a page can only ever load
// the exact files it was built with. content.client.js itself is published untouched,
// byte for byte: the dashboard looks for its content-hash line after a publish.
// ------------------------------------------------------------
const IMPORT = /^((?:import|export)\b[^;'"]*?\bfrom\s+['"])(\.{1,2}\/[^'"]+\.js)(['"])/gm;
const built = new Map();
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

function script(file) {
  if (!built.has(file)) {
    if (!SCRIPTS.includes(file)) throw new Error(`${file} is imported but is not a published script`);
    const deps = [];
    const body = read(file).replace(IMPORT, (_, a, spec, b) => {
      const dep = posix.join(posix.dirname(file), spec);
      deps.push(dep, ...script(dep).deps);
      return `${a}${spec}?v=${script(dep).v}${b}`;
    });
    built.set(file, { body, v: hash(body), deps: [...new Set(deps)] });
  }
  return built.get(file);
}
const css = { 'styles.css': { body: read('styles.css'), v: hash(read('styles.css')) } };
const versioned = (file) => `${file}?v=${(css[file] || script(file)).v}`;

// ------------------------------------------------------------
// PAGES (listed in tools/build/pages.mjs)
// ------------------------------------------------------------
const plain = (s) => s.replace(/&mdash;/g, '—').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const metaIn = (html, attr, name) => {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)">`));
  return m && plain(m[1]);
};

function headTags(page, html) {
  const title = page.head.title || plain(html.match(/<title>([^<]*)<\/title>/)[1]);
  const description = page.head.description || metaIn(html, 'name', 'description');
  const own = !page.head.title;                       // only index.html carries its own share wording
  const ogTitle = (own && metaIn(html, 'property', 'og:title')) || title;
  const ogDescription = (own && metaIn(html, 'property', 'og:description')) || description;
  const url = ORIGIN + page.path;
  const meta = (attr, name, value) => `  <meta ${attr}="${name}" content="${esc(value)}">\n`;
  return `  <title>${esc(title)}</title>\n` +
    meta('name', 'description', description) +
    (page.index ? `  <link rel="canonical" href="${esc(url)}">\n` : meta('name', 'robots', 'noindex')) +
    meta('property', 'og:title', ogTitle) +
    meta('property', 'og:description', ogDescription) +
    meta('property', 'og:type', 'website') +
    (page.index ? meta('property', 'og:url', url) : '') +
    meta('property', 'og:image', content.schema.image) +
    meta('property', 'og:site_name', content.brand.name) +
    meta('property', 'og:locale', 'en_AU') +
    meta('name', 'twitter:card', 'summary_large_image') +
    meta('name', 'twitter:title', ogTitle) +
    meta('name', 'twitter:description', ogDescription) +
    meta('name', 'twitter:image', content.schema.image);
}

function buildPage(page) {
  let html = stripComments(read(page.scaffold));

  const head = headTags(page, html);
  html = html
    .replace(/^[ \t]*<(title>.*<\/title|meta (name="description"|name="twitter:[a-z]+"|property="og:[a-z:_]+")[^>]*|link rel="canonical"[^>]*)>\n/gm, '')
    .replace(/(<meta name="theme-color"[^>]*>\n)/, (m) => m + head);
  if (html.split('<title>').length !== 2) throw new Error(`${page.file}: the head was not written`);

  // A page from _pages/ keeps the homepage's <head> and brings its own body.
  if (page.body) html = html.replace(/<body[\s\S]*<\/body>/, () => page.body);
  html = applyOps(html, page.ops);
  html = safeLinks(html, (href) => warn(`${page.file}: the link "${href.slice(0, 60)}" is not one a page may use. Its words stay, the link is gone.`));

  const ld = page.graph && jsonLd(page.graph);
  if (html.includes('id="ldSchema"')) html = applyOps(html, [{ id: 'ldSchema', html: ld }]);
  else if (ld) html = html.replace('</head>', () => `  <script type="application/ld+json" id="ldSchema">${ld}</script>\n</head>`);

  html = html.replace(/<html\b/, '<html data-prerendered');

  // The entry module's own imports, so they are fetched side by side instead of one by one.
  // On the homepage the film's poster is the first picture seen, but it sits in a style that is
  // only read late, so it is asked for here.
  const poster = page.entry.includes('script.js') && content.hero.poster
    ? `  <link rel="preload" as="image" href="${esc(content.hero.poster)}" fetchpriority="high">\n` : '';
  const preload = poster + [...new Set(page.entry.flatMap(e => script(e).deps))].map(d => `  <link rel="modulepreload" href="${d}">\n`).join('');
  html = html.replace('</head>', () => `${preload}</head>`);
  html = html.replace(/(\s(?:src|href)=")([^":?#]+\.(?:js|css))(")/g, (_, a, f, b) => a + versioned(f) + b);

  if (page.root) html = rebase(html, page.root);
  byId(html, page.holds);                               // still a whole page
  return html.replace(/\n{3,}/g, '\n\n');
}

// ------------------------------------------------------------
// SITEMAP. "Last changed" is the last commit that touched the page's own sources.
// ------------------------------------------------------------
function sitemap(pages) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.filter(p => p.index).map(p => {
      const date = lastChanged(p.sources);
      if (!date) console.warn(`No commit date for ${p.file}: left out of the sitemap entry`);
      return `  <url>\n    <loc>${esc(ORIGIN + p.path)}</loc>\n${date ? `    <lastmod>${date}</lastmod>\n` : ''}  </url>\n`;
    }).join('') + '</urlset>\n';
}

// ------------------------------------------------------------
// WRITE. Everything is worked out before the old dist is replaced.
// ------------------------------------------------------------
const started = Date.now();
const pages = sitePages(content, new Date().getFullYear());
const out = new Map(pages.map(p => [p.file, buildPage(p)]));
SCRIPTS.forEach(f => out.set(f, script(f).body));
Object.entries(css).forEach(([f, c]) => out.set(f, c.body));
out.set('sitemap.xml', sitemap(pages));

rmSync(DIST, { recursive: true, force: true });
out.forEach((body, file) => write(file, body));
AS_IS.forEach(f => cpSync(join(ROOT, f), join(DIST, f)));
cpSync(join(ROOT, 'content.client.js'), join(DIST, 'content.client.js'));
cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), {
  recursive: true,
  filter: (src) => {
    const name = basename(src);
    // Her dashboard's photos go out whatever they are called. Two kinds cannot: a name that
    // starts with a dot (the deploy leaves those behind) and a type browsers do not show.
    if (basename(dirname(src)) === 'uploads') {
      if (name === '.DS_Store') return false;
      const good = PHOTO.test(name) && !name.startsWith('.');
      if (!good) warn(`assets/uploads/${name} cannot be shown on a website, so it is not published. It needs to be a JPG, PNG, WebP, AVIF or GIF.`);
      return good;
    }
    return !/^[._]/.test(name) && (!/\.[^.]+$/.test(name) || ASSET.test(name));
  }
});
if (!existsSync(join(DIST, 'index.html'))) throw new Error('dist/index.html was not written');
console.log(`Built ${pages.length} pages into dist/ in ${Date.now() - started} ms`);
