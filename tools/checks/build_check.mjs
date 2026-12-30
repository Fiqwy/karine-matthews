// ============================================================
// Checks the finished site in dist/ before it is deployed. Plain Node, no network.
//
//   node build.mjs && node tools/checks/build_check.mjs [folder]
//
// A FAILURE means the output is broken: nothing is deployed and the old site stays up.
// ⚠️ This also runs every time Karine publishes from her dashboard, so nothing she can
// type or remove there may ever fail it. Anything traced to her own content is a WARNING.
// ============================================================
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lastChanged } from '../build/dates.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = resolve(process.argv[2] || join(ROOT, 'dist'));
const read = (f) => readFileSync(join(DIST, f), 'utf8');

let passed = 0;
const failed = [];
const ok = (cond, label) => { if (cond) passed++; else failed.push(label); };
const warn = (msg) => console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'WARNING '}${msg}`);

const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter(d => !d.isDirectory())
  .map(d => posix.relative(DIST, posix.join(d.parentPath || d.path, d.name)));
const { content } = await import(pathToFileURL(join(DIST, 'content.js')).href);
const { DRIVES } = await import(pathToFileURL(join(DIST, 'render/drives.js')).href);
const hers = readFileSync(join(ROOT, 'content.client.js'), 'utf8');
const isHers = (text) => hers.includes(text) || hers.includes(JSON.stringify(text).slice(1, -1));

// ---- 1. Only what is meant to be public ----
const ALLOWED = [
  /^(index|404|privacy|terms|disclaimer)\.html$/, /^google[0-9a-f]+\.html$/, /^[0-9a-f]{32}\.txt$/, /^[a-z0-9-]+(\/[a-z0-9-]+)*\/index\.html$/,
  /^(analytics|script|legal|page|voucher-page|content|content\.client|sw)\.js$/, /^(render|vendor)\/[\w.-]+\.js$/,
  /^(favicon\.(ico|svg)|icon-192\.png|apple-touch-icon\.png)$/, /^(styles\.css|robots\.txt|sitemap\.xml|CNAME)$/, /^assets\/([\w-][\w.-]*\/)*[\w-][\w.-]*\.(jpe?g|png|webp|avif|gif|svg|ico|mp4|webm|woff2)$/i,
  /^assets\/uploads\/[^/]+\.(jpe?g|png|webp|avif|gif)$/i      // hers, whatever the file is called
];
files.forEach(f => ok(ALLOWED.some(re => re.test(f)), `${f} should not be published`));
['index.html', '404.html', 'content.js', 'script.js', 'legal.js', 'analytics.js', 'styles.css', 'sw.js', 'CNAME', 'robots.txt', 'sitemap.xml', 'favicon.ico', 'favicon.svg', 'icon-192.png', 'apple-touch-icon.png']
  .forEach(f => ok(files.includes(f), `${f} is missing`));

// Reviews held back for want of a name live in our private notes, never in a published file.
files.filter(f => /\.(js|html|css|txt|xml)$/.test(f) && !f.startsWith('vendor/')).forEach(f => ok(!/heldBack/.test(read(f)), `${f}: mentions heldBack`));

// ---- 2. Files that must arrive untouched ----
const same = (f) => existsSync(join(DIST, f)) && readFileSync(join(DIST, f)).equals(readFileSync(join(ROOT, f)));
['content.client.js', 'CNAME', 'robots.txt', 'sw.js'].forEach(f => ok(same(f), `${f} is not byte for byte the source file`));
const proof = readdirSync(ROOT).filter(f => /^google[0-9a-f]+\.html$/.test(f));
ok(proof.length > 0, 'No Search Console verification file in the source');
proof.forEach(f => ok(same(f), `${f} (Search Console verification) is missing or changed`));

// ---- 3. Every page ----
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Everything she can edit, as one run of plain words, whatever its line breaks.
const { overrides: asTyped } = await import(pathToFileURL(join(DIST, 'content.client.js')).href);
const { wholeText } = await import(pathToFileURL(join(DIST, 'content.js')).href);
const overrides = wholeText(asTyped);          // as the site reads it
const hersFlat = squash((function flat(v) {
  return typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).map(flat).join(' \n ') : '';
})(overrides));
// And everything we typed. A rule about wording only fails on a line that is wholly ours.
const oursFlat = squash(['content.js', 'index.html', 'render/home.js', 'render/legal.js', ...readdirSync(join(ROOT, '_pages'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => `_pages/${f}`)]
  .map(f => readFileSync(join(ROOT, f), 'utf8').replace(/\\n/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\\(['"])/g, '$1')).join(' '));
const textOf = (html) => squash(decode(html.replace(/^[\s\S]*?<body/, '<body').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, ' ')
  .replace(/<\/?(a|strong|em)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ')));
const one = (html, re) => { const m = [...html.matchAll(re)]; return m.length === 1 ? decode(m[0][1]) : null; };
const ORIGIN = content.schema.url;
const pages = files.filter(f => f.endsWith('.html') && !/^google/.test(f));
const html = Object.fromEntries(pages.map(f => [f, read(f)]));
const addressOf = (f) => ORIGIN + f.replace(/(^|\/)index\.html$/, '$1');
const ids = Object.fromEntries(pages.map(f => [f, [...html[f].matchAll(/\sid="([^"]*)"/g)].map(m => m[1])]));
const seen = { title: new Map(), description: new Map() };
const inPages = readdirSync(join(ROOT, '_pages'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => [`_pages/${f}`, readFileSync(join(ROOT, '_pages', f), 'utf8')]);
const sourceOf = Object.fromEntries(inPages.map(([, t]) => [t.match(/^url: (.*)$/m)[1], t]));

// What a page may put in ?book=, straight from the form that reads it.
const { bookingSessions } = await import(pathToFileURL(join(DIST, 'render/home.js')).href);
const { safeHref } = await import(pathToFileURL(join(DIST, 'render/html.js')).href);
const bookable = new Set(bookingSessions(content).flatMap(x => x.keys));

// Two headings that ask the same thing: the same words, or nearly, whatever the case, commas and "a" or "the".
const wordsOf = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]+/g, '').split(' ').filter(w => w && !/^(a|an|the)$/.test(w)));
const alike = (a, b) => { const x = wordsOf(a), y = wordsOf(b), both = [...x].filter(w => y.has(w)).length; return both > 0 && both / (x.size + y.size - both) >= 0.75; };

const landing = (from, ref) => {
  const path = ref.replace(/[?#].*$/, '');
  let target = path === '' ? from : posix.normalize(path.startsWith('/') ? path.slice(1) : posix.join(posix.dirname(from), path));
  if (/^(\.\/?)?$|\/$/.test(target)) target = posix.join(target, 'index.html');
  return target;
};
const checkFile = (from, ref, what) => {
  const [path, hash] = ref.replace(/\?[^#]*/, '').split('#');
  const target = landing(from, ref);
  const found = files.includes(target);
  if (!found && isHers(path.replace(/^(\.\.\/)+/, ''))) return warn(`${from}: ${what} "${ref}" is not there. It comes from her dashboard.`);
  ok(found, `${from}: ${what} "${ref}" leads nowhere`);
  if (found && hash) ok(ids[target] && ids[target].includes(hash), `${from}: "${ref}" points at a part of the page that does not exist`);
};

for (const f of pages) {
  const h = html[f];
  const indexable = !/<meta name="robots" content="noindex">/.test(h);
  ok(/<html\b[^>]*\sdata-prerendered[\s>]/.test(h), `${f}: no pre-rendered stamp`);
  ok(/<html\b[^>]*\slang="en-AU"/.test(h), `${f}: no language`);
  ok((h.match(/<h1\b/g) || []).length === 1, `${f}: needs exactly one h1`);
  // She can empty a headline in her dashboard, so this only warns. The outcome panel's is filled on send.
  if (/<h[1-6]\b[^>]*>\s*<\/h[1-6]>/.test(h.replace(/<h3 id="bkHandoffHeading"><\/h3>/, ''))) warn(`${f}: a heading is empty`);
  ok(new Set(ids[f]).size === ids[f].length, `${f}: an id is used twice`);

  const title = one(h, /<title>([^<]*)<\/title>/g);
  const description = one(h, /<meta name="description" content="([^"]*)">/g);
  // A description that quotes her prices can grow when she changes one, so it may only warn.
  const quotesHers = /^description: .*\{\{/m.test(sourceOf[addressOf(f).slice(ORIGIN.length - 1)] || '');
  for (const [kind, value, max] of [['title', title, 60], ['description', description, 160]]) {
    ok(!!value, `${f}: needs exactly one ${kind}`);
    if (!value) continue;
    ok(!seen[kind].has(value), `${f}: same ${kind} as ${seen[kind].get(value)}`);
    seen[kind].set(value, f);
    (kind === 'description' && quotesHers ? (good, m) => { if (!good) warn(m); } : ok)(value.length <= max, `${f}: ${kind} is ${value.length} characters, over ${max}`);
  }
  if (indexable) {
    ok(one(h, /<link rel="canonical" href="([^"]*)">/g) === addressOf(f), `${f}: canonical is not its own address`);
    ok(one(h, /<meta property="og:url" content="([^"]*)">/g) === addressOf(f), `${f}: og:url is not its own address`);
  } else ok(!h.includes('rel="canonical"'), `${f}: noindex and canonical together`);
  ['og:title', 'og:description', 'og:image'].forEach(p => ok(!!one(h, new RegExp(`<meta property="${p}" content="([^"]+)">`, 'g')), `${f}: no ${p}`));
  ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'].forEach(p => ok(!!one(h, new RegExp(`<meta name="${p}" content="([^"]+)">`, 'g')), `${f}: no ${p}`));

  // Notes to ourselves must never reach a page. If she typed the word, that is hers to fix.
  const text = textOf(h);
  for (const m of h.matchAll(/\[NEEDS KARINE|\[DRIVE|\{\{|\bCONFIRM\b|\bDRAFT\b/g)) {
    if (hers.includes(m[0])) warn(`${f}: contains "${m[0]}", which is in her dashboard content`);
    else ok(false, `${f}: contains the marker "${m[0]}"`);
  }

  // No heading repeats another. A heading of hers, or one on the pages she wrote, only warns.
  const heads = [...h.matchAll(/<h[123]\b[^>]*>([\s\S]*?)<\/h[123]>/g)].map(m => squash(decode(m[1].replace(/<[^>]+>/g, '')))).filter(Boolean);
  const built = addressOf(f).slice(ORIGIN.length - 1) in sourceOf;
  heads.forEach((x, i) => heads.slice(0, i).filter(y => alike(x, y)).forEach(y =>
    (built && !hersFlat.includes(x) && !hersFlat.includes(y) ? (m) => ok(false, m) : warn)(`${f}: two headings say the same thing: "${y}" and "${x}"`)));

  // A search engine can only show an icon it can fetch as a file.
  const icons = [...h.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]*)"/g)].map(m => m[1]);
  ok(icons.length === 4 && icons.every(i => !i.startsWith('data:') && files.includes(landing(f, i))), `${f}: its icon links are not files that exist: ${icons.join(', ').slice(0, 90)}`);

  // Links and files.
  const refs = [...h.matchAll(/\s(href|src|poster|data-inclusion-video|data-poster)="([^"]*)"/g)].map(m => [m[1], decode(m[2])]);
  refs.push(...[...h.matchAll(/url\(&quot;([^&]*)&quot;\)/g)].map(m => ['background', m[1]]));
  refs.push(...[...h.matchAll(/\ssrcset="([^"]*)"/g)].flatMap(m => m[1].split(', ').map(x => ['srcset', x.split(' ')[0]])));
  refs.filter(([, r]) => r !== '' && !/^[a-z][a-z0-9+.-]*:/i.test(r)).forEach(([k, r]) => checkFile(f, r, k));
  refs.filter(([k, r]) => (k === 'src' || k === 'href') && /\.(js|css)(\?|$)/.test(r) && !/^https?:/.test(r))
    .forEach(([, r]) => ok(/\?v=[0-9a-f]{10}$/.test(r), `${f}: ${r} has no version`));

  // Only addresses a page may use. Hers are cleaned by the build, so one here is our own mistake.
  [...h.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(m => decode(m[1])).forEach(r => ok(safeHref(r) !== null, `${f}: the link "${r.slice(0, 60)}" is not one a page may use`));
  // One phone number: every call and text link is hers, the same everywhere.
  refs.filter(([, r]) => /^(tel|sms):/i.test(r) && !isHers(r)).forEach(([, r]) => ok(r === content.booking.phoneHref || r.startsWith(`${content.booking.smsHref}?`), `${f}: ${r.slice(0, 30)} is not her number`));
  // Every booking link names a session the form knows, and brings the form into view.
  refs.filter(([, r]) => r.includes('?book=')).forEach(([, r]) =>
    ok(/\?book=[^#&]*(&format=online)?#book$/.test(r) && bookable.has((r.match(/\?book=([^#&]*)/) || [])[1]), `${f}: ${r} is not a booking the form knows`));
  // Every page can be reached from every other one by a plain link.
  if (indexable) pages.filter(o => o !== '404.html' && o !== f).forEach(o =>
    ok(refs.some(([k, r]) => k === 'href' && !r.includes(':') && landing(f, r) === o), `${f}: no plain link to ${o}`));
  // Photos: described, sized, and never one big file for every screen. A photo she uploaded has
  // no smaller copies and may have no size here, so for those this only warns.
  for (const [img] of h.matchAll(/<img\b[^>]*>/g)) {
    if (img.includes('bkPhotoThumb')) continue;                         // the visitor's own, chosen in the form
    const src = decode((img.match(/\ssrc="([^"]*)"/) || [])[1] || '');
    const say = isHers(src.replace(/^(\.\.\/)+/, '')) && !/\swidth="/.test(img) ? (good, m) => { if (!good) warn(m); } : ok;
    say(/\swidth="\d+"/.test(img) && /\sheight="\d+"/.test(img), `${f}: ${src} has no width and height`);
    if (!/\salt="[^"]+"/.test(img)) warn(`${f}: ${src} has no description`);
    const file = landing(f, src);
    if (!files.includes(file)) continue;                                // reported with the links
    const small = [...img.matchAll(/([^\s",]+) \d+w/g)].map(m => statSync(join(DIST, landing(f, m[1]))).size);
    say(statSync(join(DIST, file)).size < 130000 || small.some(x => x < 60000), `${f}: ${src} is heavy and has no smaller copy`);
  }

  // Nothing is said twice in the same words. The care line is the one exception, on purpose:
  // it belongs under the list and under the review. Her own words can repeat, so those only warn.
  const lines = [...h.matchAll(/<(p|li)\b[^>]*>((?:(?!<\/?(?:p|li|ul|ol|div)\b)[\s\S])*)<\/\1>/g)]
    .map(m => squash(decode(m[2].replace(/<[^>]+>/g, '')))).filter(x => x.split(' ').length >= 8 && x !== squash(content.reikiSupports.note));
  lines.filter((x, i) => lines.indexOf(x) !== i).forEach(x => (oursFlat.includes(x) && !hersFlat.includes(x) ? (m) => ok(false, m) : warn)(`${f}: says this twice: "${x.slice(0, 70)}"`));
  // One label, one place, in the footer.
  const foot = [...h.slice(h.lastIndexOf('<footer')).matchAll(/<a\b[^>]*>([^<]*)<\/a>/g)].map(m => squash(decode(m[1])));
  foot.filter((x, i) => foot.indexOf(x) !== i).forEach(x => ok(false, `${f}: "${x}" is in the footer twice`));

  // Structured data.
  const blocks = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  ok(blocks.length === (indexable ? 1 : 0), `${f}: ${blocks.length} JSON-LD blocks`);
  for (const block of blocks) {
    let data = null;
    try { data = JSON.parse(block); } catch (_) { /* reported below */ }
    ok(!!data && Array.isArray(data['@graph']), `${f}: JSON-LD does not parse as one graph`);
    if (!data || !data['@graph']) continue;
    // Looked for as types and field names, never in the words, which can be hers.
    const banned = [];
    JSON.stringify(data, (k, v) => {
      if (/^(review|aggregateRating|streetAddress|openingHours\w*)$/.test(k)) banned.push(k);
      if (k === '@type' && /^(Review|AggregateRating|ProfessionalService|Product)$/.test(v)) banned.push(v);
      return v;
    });
    ok(!banned.length, `${f}: JSON-LD holds a type or field this site must not claim: ${banned}`);
    const nodes = data['@graph'];
    const known = new Set(nodes.map(n => n['@id']));
    JSON.stringify(data, (k, v) => { if (k === '@id') ok(known.has(v), `${f}: JSON-LD points at ${v}, which is not in it`); return v; });
    const business = nodes.find(n => n['@id'] === `${ORIGIN}#business`) || {};
    ok(business['@type'] === 'LocalBusiness', `${f}: no LocalBusiness`);
    const served = (business.areaServed || []).map(a => a.name);
    ok(DRIVES.every(d => served.includes(d.suburb) === (d.suburb !== 'Brisbane city')), `${f}: the suburbs served do not match render/drives.js`);
    if (!business.telephone) warn(`${f}: her phone link is not a phone number, so the schema has none`);
    else ok(h.includes(`href="tel:${business.telephone}"`), `${f}: the schema phone number is not on the page`);
    // A guide says when it was published and last changed, once it has been committed.
    const article = nodes.find(n => n['@type'] === 'Article');
    const file = inPages.find(([, t]) => t === sourceOf[addressOf(f).slice(ORIGIN.length - 1)]);
    if (article && file && lastChanged([file[0]])) ok(/^\d{4}-\d\d-\d\dT/.test(article.datePublished) && /^\d{4}-\d\d-\d\dT/.test(article.dateModified) && article.datePublished <= article.dateModified, `${f}: the article has no dates, or they are the wrong way round`);
    const who = nodes.find(n => n['@type'] === 'Person');
    if (who && String(content.about.photo || '').trim() && content.about.bio) ok(who.image && who.description, `${f}: Karine's entry has no photo or description`);
    const reiki = nodes.find(n => n['@id'] === `${ORIGIN}#service-reiki`);
    if (reiki) {
      const areas = reiki.areaServed.map(a => a.name);
      ok(areas.length === 1 && areas[0] === content.brand.servesInPerson, `${f}: Reiki is marked somewhere other than in person`);
    }
    const services = nodes.filter(n => n['@type'] === 'Service');
    if (f.endsWith('/index.html')) {
      const crumbs = nodes.find(n => n['@type'] === 'BreadcrumbList');
      ok(crumbs && crumbs.itemListElement.at(-1).item === addressOf(f) && crumbs.itemListElement.every(i => text.includes(i.name)), `${f}: breadcrumb schema does not match the page`);
      services.forEach(n => ok(text.includes(squash(n.name)) && text.includes(squash(n.description)), `${f}: the schema describes ${n.name} in words that are not on the page`));
    }
    const online = nodes.find(n => n['@id'] === `${ORIGIN}#service-readings-online`);
    if (online) ok(online.areaServed.length === 1 && online.areaServed[0].name === content.brand.servesOnline, `${f}: the online service is marked in person`);
    services.forEach(n => ok(JSON.stringify(business.makesOffer || []).includes(`"${n['@id']}"`), `${f}: the business does not offer ${n.name}`));
    services.flatMap(n => n.offers || [])
      .forEach(o => ok(text.includes(`$${Number(o.price).toLocaleString('en-AU')}`), `${f}: schema price $${o.price} is not on the page`));
    nodes.filter(n => n['@type'] === 'FAQPage').flatMap(n => n.mainEntity).forEach(q =>
      ok(text.includes(squash(q.name)) && text.includes(squash(q.acceptedAnswer.text)), `${f}: schema question not on the page: ${q.name}`));
  }
}

// ---- 4. Scripts load each other, always by version ----
files.filter(f => f.endsWith('.js') && !f.startsWith('vendor/')).forEach(f => {
  for (const m of read(f).matchAll(/^(?:import|export)\b[^;'"]*?\bfrom\s+['"](\.[^'"]+)['"]/gm)) {
    checkFile(f, m[1], 'import');
    ok(/\?v=[0-9a-f]{10}$/.test(m[1]), `${f}: import ${m[1]} has no version`);
  }
});
[content.hero.video, content.hero.videoPhone, content.hero.poster, ...[...read('script.js').matchAll(/src="(assets\/[^"$]+)"/g)].map(m => m[1])]
  .filter(Boolean).forEach(a => checkFile('index.html', a, 'script asset'));

// The phone film is there, used, and worth having.
ok(!!content.hero.videoPhone && read('script.js').includes('h.videoPhone'), 'The phone film is not used');
ok(statSync(join(DIST, content.hero.videoPhone)).size < 1000000, 'The phone film is over 1 MB');

// IndexNow: one key, holding its own name, sent by the workflow after a deploy that worked.
const keys = files.filter(f => /^[0-9a-f]{32}\.txt$/.test(f));
ok(keys.length === 1 && read(keys[0]).trim() === keys[0].slice(0, -4), 'The IndexNow key file is missing or does not hold its own name');
const flow = readFileSync(join(ROOT, '.github/workflows/pages.yml'), 'utf8');
const ping = flow.slice(flow.indexOf('actions/deploy-pages'));
ok(/if: steps\.deploy\.outcome == 'success'\n\s+continue-on-error: true\n\s+run: node tools\/build\/indexnow\.mjs/.test(ping), 'The IndexNow step is missing, or could fail or run before a deploy');

// Her note about hours sits under the time grid on the homepage. Anywhere else it points at nothing.
inPages.forEach(([f, s]) => ok(!/booking\.hoursNote|These are the times I read/.test(s), `${f}: uses her hours note with no times beside it`));

// ---- 5. Drive times live in render/drives.js and nowhere else ----
// A sentence we typed that gives minutes or an hour next to a suburb or a word about driving.
const near = new RegExp(`${DRIVES.map(d => d.suburb.replace(/ city$/, '')).join('|')}|\\bby car\\b|\\bdriv(?:e|es|ing)\\b|\\b(?:minutes|hour) away\\b`);
const typedTime = /\b\d+(?: to \d+)?[ -]min(?:ute)?s?\b|\b(?:an|half an|one) hour\b/;
const ours = [...inPages, ...['content.js', 'index.html', 'render/home.js', 'render/html.js', 'render/legal.js', 'render/schema.js'].map(f => [f, readFileSync(join(ROOT, f), 'utf8')])];
ours.forEach(([f, t]) => t.replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\{.*?\}\}/g, '').split(/(?<=[.?!])\s|\n/)
  .filter(x => typedTime.test(x) && near.test(x)).forEach(x => ok(false, `${f}: a drive time is typed by hand: "${x.trim().slice(0, 90)}"`)));
ok(DRIVES.length === 18 && files.includes('areas/index.html') && DRIVES.every(d => textOf(html['areas/index.html']).includes(d.suburb)), 'A suburb with a drive time is missing from the areas page');

// ---- 6. Sitemap ----
const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]).sort();
const wanted = pages.filter(f => !/<meta name="robots" content="noindex">/.test(html[f])).map(addressOf).sort();
ok(JSON.stringify(listed) === JSON.stringify(wanted), `Sitemap lists ${listed.join(' ')} but the indexable pages are ${wanted.join(' ')}`);
ok(read('robots.txt').includes(`Sitemap: ${ORIGIN}sitemap.xml`), 'robots.txt has no sitemap line');

// ---- 7. Prices typed into an FAQ answer. Hers to write, so only ever a warning ----
const real = new Set([
  ...content.services.flatMap(s => (s.options || []).map(o => o.price)),
  ...((content.vouchers && content.vouchers.options) || []).map(o => o.amount),
  ...((content.shop && content.shop.products) || []).map(p => p.price)
].map(Number));
content.faq.forEach(f => [...String(f.a ?? '').matchAll(/\$\s?(\d[\d,]*)/g)].map(m => Number(m[1].replace(/,/g, '')))
  .filter(n => !real.has(n)).forEach(n => warn(`FAQ "${f.q}" says $${n}, which is not a price anywhere else on the site`)));
// The homepage description is typed by hand, so a price change can leave it behind.
const lowest = Math.min(...content.services.flatMap(s => (s.options || []).map(o => Number(o.price))).filter(n => n > 0));
const typed = (one(html['index.html'], /<meta name="description" content="([^"]*)">/g) || '').match(/from \$(\d+)/);
if (typed && Number(typed[1]) !== lowest) warn(`The homepage description says from $${typed[1]}, but the lowest price is $${lowest}`);

failed.forEach(f => console.error(`${process.env.GITHUB_ACTIONS ? '::error::' : 'FAIL '}${f}`));
console.log(`dist: ${pages.length} pages, ${files.length} files, ${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
