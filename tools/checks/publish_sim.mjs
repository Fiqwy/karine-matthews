// ============================================================
// Can anything Karine does in her dashboard stop her own publish?
//
//   node tools/checks/publish_sim.mjs
//
// Copies the site to a temporary folder, changes the copy's content.client.js the way her
// dashboard would, and runs the same two steps the deploy runs (build, then build_check).
// Both must succeed every time, whatever she typed: her content may only ever warn.
// The real content.client.js is never touched. Plain Node, no browser, no network.
//
// Some of these change things only we can edit today (services, prices). They are here so
// that giving her those fields later is safe too.
// ============================================================
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const T = mkdtempSync(join(tmpdir(), 'karine-publish-'));
cpSync(ROOT, T, { recursive: true, filter: (s) => !['.git', 'dist', 'node_modules'].includes(basename(s)) });
mkdirSync(join(T, 'assets/uploads'), { recursive: true });
['new-photo.jpg', 'My photo (1) café.JPG', 'IMG 1234 (1).JPG', '_underscore.jpg', '.dotfile.jpg', 'from-an-iphone.heic'].forEach(n => cpSync(join(T, 'assets/about/karine.jpg'), join(T, 'assets/uploads', n)));

const { overrides } = await import(pathToFileURL(join(ROOT, 'content.client.js')).href);
const { content } = await import(pathToFileURL(join(ROOT, 'content.js')).href);
const copy = (x) => JSON.parse(JSON.stringify(x));
// Every object inside a piece of structured data, however deep.
const nodes = (v, out = []) => { if (v && typeof v === 'object') { out.push(v); Object.values(v).forEach(x => nodes(x, out)); } return out; };
const HOSTILE = `<script>alert(1)</script> </script> "quotes" & 'more' <img src=x onerror=alert(2)>\nnew line 🦋 {{faq: x}} $& \\u003c <!-- [NEEDS KARINE: x] CONFIRM`;
const LONG = 'A very long answer that keeps going. '.repeat(400).trim();
// Her overrides replace whole lists, so a list she has not overridden is copied in first.
const list = (o, ...path) => {
  let into = o, from = content;
  path.slice(0, -1).forEach(k => { into = into[k] = into[k] || {}; from = from[k]; });
  const last = path[path.length - 1];
  return (into[last] = into[last] || copy(from[last]));
};
const everyText = (v, f) => Array.isArray(v) ? v.map(x => everyText(x, f)) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, everyText(x, f)])) : typeof v === 'string' ? f(v) : v;
const faq = (o, q) => list(o, 'faq').find(x => x.q === q);
const quotes = (o) => list(o, 'testimonials', 'quotes');
const ODD = 'A|B *C* D) E] `F` **G** [H](I) {{J}}';
const OURS = ['0404 098 706', '+61404098706'];
const HALF = JSON.parse('"\\ud83d"');          // half an emoji
const everyPhoto = (o, to) => {
  o.about.photo = to; list(o, 'services').forEach(x => { x.image = to; }); list(o, 'gallery', 'items').forEach(x => { x.src = to; }); list(o, 'shop', 'products').forEach(x => { x.image = to; });
  list(o, 'gatherings', 'items').forEach(x => { if (x.image) x.image = to; (x.images || []).forEach(im => { im.src = to; }); });
};
const without = (o, id) => { o.services = copy(content.services).filter(s => s.id !== id); };
const UNSAFE = ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', '\tjava\nscript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:msgbox(1)', '&#x6a;avascript:alert(1)', 'javascript&colon;alert(1)', 'java&#115;cript:alert(1)'];
const PRICES = { 90: 97, 150: 157, 110: 117 };

const cases = [
  ['nothing changed', () => {}],
  ['a question reworded', (o) => { faq(o, 'What happens in a reading?').q = 'What is a reading like?'; }, { warns: /What happens in a reading\?\}\} was not found/, on: 'psychic-readings-gold-coast', gone: 'or simply stay open to what Spirit wants you to hear' }],
  ['a question removed', (o) => { o.faq = list(o, 'faq').filter(x => x.q !== 'What if I need to cancel or change my time?'); }, { warns: /What if I need to cancel/, on: 'reiki-gold-coast', gone: 'What if I need to cancel' }],
  ['every question removed', (o) => { o.faq = []; }, { warns: /faq: What happens in a reading\?\}\} was not found/, on: 'reiki-gold-coast', gone: 'What if I need to cancel' }],
  ['a review removed', (o) => { o.testimonials.quotes = quotes(o).filter(x => x.author !== 'Shontelle A.'); }, { warns: /Shontelle A\./, on: 'reiki-gold-coast', gone: 'Shontelle' }],
  ['a review reworded under a quote', (o) => { const q = quotes(o).find(x => x.author === 'Kel S.'); q.quote = q.quote.replace('warm, compassionate nature', 'kind way about her'); }, { warns: /quote: Kel S\./, on: 'online-psychic-readings', gone: 'warm, compassionate nature' }],
  ['a review reworded under the portrait', (o) => { const q = quotes(o).find(x => x.author === 'Catherine H.'); q.quote = 'Lovely.'; }, { warns: /karine: Catherine H\./, on: 'psychic-readings-gold-coast', gone: 'warm and nurturing' }],
  ['every review removed', (o) => { quotes(o); o.testimonials.quotes = []; }, { warns: /review: Shontelle A\./, on: 'psychic-readings-gold-coast', gone: 'id="reviews"', goneToo: 'Read more reviews' }],
  ['the same review twice', (o) => { const q = quotes(o); q.push(copy(q[0]), copy(q[5])); }],
  ['all three prices changed', (o) => {
    list(o, 'services').forEach(s => s.options.forEach(x => { x.price = PRICES[x.price]; }));
    list(o, 'vouchers', 'options').forEach(x => { x.amount = PRICES[x.amount]; });
  }, { prices: true, warns: /says \$90/ }],
  ['a price in the thousands', (o) => { list(o, 'services').forEach(s => s.options.forEach(x => { x.price *= 1000; })); }],
  // A length can be called anything: pages and booking links know it by its id.
  ...['30 mins', 'Half an hour'].map(label => [`a session length renamed to "${label}"`, (o) => { list(o, 'services')[0].options[0].label = label; }, { on: 'psychic-readings-gold-coast', has: `book=readings-30#book">Book ${label}<`, hasToo: '$90' }]),
  ['every session length renamed, and no ids', (o) => { list(o, 'services').forEach(s => s.options.forEach((x, i) => { delete x.id; x.label = `Option ${'one two three'.split(' ')[i]}`; })); }, { warns: /options\[30\]/ }],
  ['a session length removed', (o) => { list(o, 'services')[0].options.pop(); }, { warns: /options\[60\]/, on: 'psychic-readings-gold-coast', gone: '$150' }],
  ['a price blanked', (o) => { list(o, 'services')[0].options[0].price = ''; }, { warns: /options\[30\]\.price/, on: 'psychic-readings-gold-coast', gone: '$0' }],
  ['every price blanked', (o) => { list(o, 'services').forEach(s => s.options.forEach(x => { x.price = ''; })); }],
  ['a voucher option removed', (o) => { o.vouchers = { ...(o.vouchers || {}), options: copy(content.vouchers.options).slice(1) }; }, { warns: /reading-30/ }],
  ['every voucher option removed', (o) => { o.vouchers = { ...(o.vouchers || {}), options: [] }; }],
  ['two lengths at one price', (o) => { const s = list(o, 'services')[0]; s.options[1].price = 90; s.options.push({ id: '90', label: '90 minutes', price: 90 }); }, { unique: true }],
  ['where a session happens reworded', (o) => { list(o, 'services').forEach(s => { s.modality = `Come and see me. ${s.id}`; }); }],
  // Her dashboard has one phone field, brand.phone. Everything else must follow it, or keep ours.
  ...['0411 222 333', '+61 411 222 333', '0411222333'].map(phone => [`her phone number typed as ${phone}`, (o) => { o.brand = { ...(o.brand || {}), phone }; }, { phone: ['0411 222 333', '+61411222333'] }]),
  ...['', null, 'call me', '0411 222 33', '07 5555 1234'].map(phone => [`her phone number set to ${JSON.stringify(phone)}`, (o) => { o.brand = { ...(o.brand || {}), phone }; }, { phone: OURS, warns: /Her phone number in the dashboard is/ }]),
  ['her suburb line changed', (o) => { o.brand = { ...(o.brand || {}), region: 'Nerang, about 10 minutes away', servesInPerson: 'Gilston and online', servesOnline: '' }; }],
  ['her bio cut to one line', (o) => { o.about.bio = 'Hello.'; }],
  ['a field emptied', (o) => { o.about.bio = ''; o.about.name = ''; list(o, 'faq')[0].a = ''; }],
  ['every text emptied', (o) => everyText(o, () => '')],
  ['every list emptied', (o) => JSON.parse(JSON.stringify(o), (k, v) => Array.isArray(v) ? [] : v)],
  ['hostile text in one answer', (o) => { faq(o, 'Where are you based?').a = HOSTILE; list(o, 'faq')[0].q = HOSTILE; }],
  ['hostile text everywhere', (o) => everyText(o, () => HOSTILE)],
  ['a very long answer', (o) => { faq(o, 'What happens in a reading?').a = LONG; o.about.bio = `${LONG}\n\n${LONG}`; }],
  ['a page address typed as text', (o) => { faq(o, 'Where are you based?').a = 'See https://example.com/x?y=1#z or /nowhere/ and assets/gone.jpg'; }],
  ['our own marker words', (o) => { faq(o, 'Where are you based?').a = 'Please CONFIRM the DRAFT. These are the times I read.'; }],
  ['words that look like our rules', (o) => { list(o, 'faq').push({ q: 'Review', a: 'Product' }, { q: 'openingHours', a: 'streetAddress' }); quotes(o)[0].quote = 'These are the times I read. Nerang is 7 minutes by car.'; o.about.bio = 'Hello.\n\nThese are the times I read.'; }],
  ['a question our page leans on, reworded', (o) => { faq(o, 'Can I come with a friend?').q = 'Can I bring a friend?'; }, { warns: /Can I come with a friend/, on: 'psychic-readings-gold-coast', gone: 'If you would like something for a group', goneToo: 'Can I bring a friend?' }],
  ['page-format characters in labels and names', (o) => {
    list(o, 'services').forEach(s => { s.name = `${s.name} ${ODD}`; s.modality = `${s.modality} ${ODD}`; s.options.forEach(x => { x.label = `${x.label} ${ODD}`; }); });
    list(o, 'vouchers', 'options').forEach(x => { x.label = `${x.label} ${ODD}`; }); list(o, 'gatherings', 'items').forEach(x => { x.title = ODD; });
    o.booking.priceSuffix = `AUD ${ODD}`; o.about.eyebrow = ODD; list(o, 'journey', 'steps').forEach(x => { x.title = ODD; });
  }, { on: 'areas', shows: ODD }],
  ...UNSAFE.map(bad => [`links to ${JSON.stringify(bad)}`, (o) => {
    list(o, 'socials').forEach(x => { x.url = bad; }); o.testimonials.reviewCta = { ...copy(content.testimonials.reviewCta), href: bad };
    list(o, 'shop', 'products')[0].checkoutUrl = bad; o.hero = { ...(o.hero || {}), primaryCta: { label: 'Book', href: bad }, secondaryCta: { label: 'Text', href: bad } };
    o.vouchers = { ...(o.vouchers || {}), termsLink: { label: 'Terms', href: bad }, more: [{ label: 'More', href: bad }] };
    o.brand = { ...(o.brand || {}), phoneHref: bad }; o.booking = { ...(o.booking || {}), phoneHref: bad, smsHref: bad };
  }, { warns: /is not one a page may use/, on: 'about', shows: 'Instagram' }]),
  ['questions with a side missing', (o) => { list(o, 'faq').unshift({ a: 'No question.' }, { q: 'No answer?' }, { q: '', a: '' }, {}); }, { nowhere: 'No answer?' }],
  ['half-filled list items', (o) => { list(o, 'faq').push({ q: 'Only a question?' }, { a: 'Only an answer.' }); quotes(o).push({ quote: 'No name.' }, { author: 'Jo B.' }); list(o, 'shop', 'products').push({ id: 'x', name: 'No price or photo' }); }],
  ['forty reviews and twenty-four products', (o) => { const q = quotes(o), p = list(o, 'shop', 'products'); for (let i = 0; q.length < 40; i++) q.push(copy(q[i])); for (let i = 0; p.length < 24; i++) p.push({ ...copy(p[i]), id: `extra-${i}` }); }],
  ['a photo she uploaded', (o) => { o.about.photo = 'assets/uploads/new-photo.jpg'; list(o, 'shop', 'products')[0].image = 'assets/uploads/new-photo.jpg'; list(o, 'gallery', 'items')[0].src = 'assets/uploads/new-photo.jpg'; }, { on: 'about', has: 'assets/uploads/new-photo.jpg' }],
  ['a photo with an awkward name', (o) => { o.about.photo = 'assets/uploads/My photo (1) café.JPG'; }, { on: 'about', has: 'My photo (1) café.JPG' }],
  ['a photo called IMG 1234 (1).JPG', (o) => { o.about.photo = 'assets/uploads/IMG 1234 (1).JPG'; }, { on: 'about', has: 'IMG 1234 (1).JPG', file: 'assets/uploads/IMG 1234 (1).JPG' }],
  ['a photo starting with an underscore', (o) => { o.about.photo = 'assets/uploads/_underscore.jpg'; }, { on: 'about', has: '_underscore.jpg', file: 'assets/uploads/_underscore.jpg' }],
  ['a photo starting with a dot', (o) => { o.about.photo = 'assets/uploads/.dotfile.jpg'; }, { warns: /\.dotfile\.jpg cannot be shown/ }],
  ['a photo straight from an iPhone (.heic)', (o) => { o.about.photo = 'assets/uploads/from-an-iphone.heic'; }, { warns: /from-an-iphone\.heic cannot be shown/ }],
  ['a photo that never arrived', (o) => { o.about.photo = 'assets/uploads/gone.jpg'; }, { warns: /gone\.jpg/ }],
  ...['', '  ', null].map(photo => [`her portrait set to ${JSON.stringify(photo)}`, (o) => { o.about.photo = photo; }, { warns: /about\.photo\}\} was not found/, on: 'about', gone: 'page-hero has-photo' }]),
  ...['', null].map(photo => [`every photo set to ${JSON.stringify(photo)}`, (o) => everyPhoto(o, photo), { warns: /about\.photo/, on: 'psychic-readings-gold-coast', gone: 'about-portrait' }]),
  ['readings no longer offered', (o) => without(o, 'readings'), { warns: /services\[readings\]/, on: 'psychic-readings-gold-coast', gone: 'service-readings', goneToo: '$90' }],
  ['Reiki no longer offered', (o) => without(o, 'reiki'), { warns: /services\[reiki\]/, on: 'reiki-gold-coast', gone: 'service-reiki', goneToo: '$110' }],
  ['no services at all', (o) => { o.services = []; }, { warns: /There are no services/, on: 'online-psychic-readings', gone: 'service-readings' }],
  // `formats` is not wording, so a sessions list that comes back without it must not put Reiki online.
  ['the sessions list sent back without where each one happens', (o) => { o.services = copy(content.services).map(({ formats, ...s }) => s); }, { reikiInPerson: true }],
  ['half an emoji in a product name', (o) => { list(o, 'shop', 'products')[0].name = `Amethyst ${HALF}`; }, { on: 'about', has: 'Karine' }],
  ['half an emoji in an answer', (o) => { faq(o, 'Where are you based?').a = `In Gilston ${HALF}`; faq(o, 'What happens in a reading?').a = `${HALF} I read for you.`; }, { on: 'psychic-readings-gold-coast', has: 'I read for you.' }],
  ['half an emoji in every text', (o) => everyText(o, (t) => `${t}${HALF}`)],
  ['nothing overridden at all', () => ({})]
];

const HEAD = "export const overrides = ";
const pagesIn = (dir) => readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html') && !/^google/.test(f));
const plain = (h) => h.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const text = (h) => plain(h).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
let passed = 0, before = null; const failed = [];
const ok = (good, m) => { if (good) passed++; else { failed.push(m); console.error(`FAIL ${m}`); } };

for (const [name, change, want = {}] of cases) {
  const o = copy(overrides);
  const changed = change(o) || o;
  writeFileSync(join(T, 'content.client.js'), `${HEAD}${JSON.stringify(changed, null, 2)};\n`);
  const build = spawnSync('node', ['build.mjs'], { cwd: T, encoding: 'utf8' });
  ok(build.status === 0, `${name}: the build failed: ${(build.stderr.match(/.*Error.*/) || [''])[0]}`);
  if (build.status !== 0) continue;
  const check = spawnSync('node', ['tools/checks/build_check.mjs'], { cwd: T, encoding: 'utf8' });
  ok(check.status === 0, `${name}: the check failed: ${check.stderr.split('\n').slice(0, 3).join(' / ')}`);
  const said = build.stdout + build.stderr + check.stdout + check.stderr;

  const html = Object.fromEntries(pagesIn(join(T, 'dist')).map(f => [f, readFileSync(join(T, 'dist', f), 'utf8')]));
  for (const [f, h] of Object.entries(html)) {
    const at = `${name}: ${f}`;
    ok(/<title>[^<]*\S[^<]*<\/title>/.test(h) && /<meta name="description" content="[^"]*\S[^"]*">/.test(h), `${at} has no title or description`);
    ok((h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/) || [])[1]?.replace(/<[^>]+>/g, '').trim(), `${at} has an empty h1`);
    ok(!/<img\b[^>]*\ssrc="\s*"(?![^>]*\shidden)/.test(h.replace(/<img\b[^>]*bkPhotoThumb[^>]*>/, '')), `${at}: a picture with no file`);
    ok(!h.includes('\ufffd'), `${at}: half an emoji got through`);
    const [shown, dial] = want.phone || OURS;
    const links = [...h.matchAll(/href="((?:tel|sms):[^"]*)"/g)].map(m => m[1]);
    const numbers = [...text(h).matchAll(/(?:\+61 ?|\b0)4\d\d ?\d{3} ?\d{3}\b/g)].map(m => m[0]);
    ok(links.length > 1 && links.every(l => l === `tel:${dial}` || l.startsWith(`sms:${dial}?`)), `${at}: a call or text link is not ${dial}: ${links.find(l => !l.includes(dial))}`);
    ok(numbers.length > 0 && numbers.every(x => x === shown), `${at}: shows ${numbers.find(x => x !== shown) || 'no number'}, not ${shown}`);
    if (f !== '404.html') ok(h.includes(`"telephone": "${dial}"`), `${at}: the structured data has another phone number`);
    if (want.phone && dial !== OURS[1]) ok(!/0404 ?098 ?706|61404098706/.test(h), `${at}: the old number is still there`);
    ok(!/Text or call me on\s*\./.test(text(h)), `${at}: an empty phone number`);
    ok(!/<script>alert|<img src=x|onerror=alert\(2\)>/.test(h.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, '')), `${at}: her text became markup`);
    const blocks = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    let good = blocks.length === (f === '404.html' ? 0 : 1);
    try { blocks.forEach(b => JSON.parse(b[1])); } catch (_) { good = false; }
    ok(good, `${at}: the structured data does not parse`);
    ok(blocks.every(b => !b[1].includes('<')), `${at}: a "<" could close the structured data`);
    const source = existsSync(join(T, '_pages')) && !/\{\{(faq|content|review|quote|karine|drive\S*|block|button|style): /.test(plain(h).replace(/\{\{faq: x\}\}/g, ''));
    ok(source, `${at}: a raw token is showing`);
    for (const m of h.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) ok(!/^[\u0000-\u0020]*(j\s*a\s*v\s*a\s*s|data|vbs|[^:/?#]*&)/i.test(m[1]), `${at}: links to ${m[1].slice(0, 40)}`);
    // A table is still a table: every row as wide as the first, whatever is in the cells.
    for (const [t] of h.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
      const widths = [...t.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(r => (r[1].match(/<t[hd]\b/g) || []).length);
      ok(new Set(widths).size === 1, `${at}: a table has rows of different widths: ${widths}`);
    }
  }
  if (want.warns) ok(want.warns.test(said) && /WARNING|::warning::/.test(said), `${name}: gave no warning`);
  if (want.gone) ok(!html[`${want.on}/index.html`].includes(want.gone), `${name}: "${want.gone}" is still on ${want.on}`);
  if (want.goneToo) ok(!plain(html[`${want.on}/index.html`]).includes(want.goneToo) && !html[`${want.on}/index.html`].includes(`"name": "${want.goneToo}"`), `${name}: "${want.goneToo}" is still on ${want.on} or in its FAQ data`);
  if (want.hasToo) ok(html[`${want.on}/index.html`].includes(want.hasToo), `${name}: "${want.hasToo}" is not on ${want.on}`);
  if (want.shows) ok(text(html[`${want.on}/index.html`]).includes(want.shows), `${name}: "${want.shows}" does not show as typed on ${want.on}`);
  if (want.file) ok(existsSync(join(T, 'dist', want.file)), `${name}: ${want.file} was not published`);
  if (want.reikiInPerson) {
    ok(/value="reiki-[^"]*" data-service="reiki" data-inperson="true"/.test(html['index.html']), `${name}: the booking form offers Reiki online`);
    const reiki = [...html['reiki-gold-coast/index.html'].matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .flatMap(b => nodes(JSON.parse(b[1]))).filter(n => String(n['@id'] || '').endsWith('#service-reiki') && n.areaServed);
    ok(reiki.length > 0 && reiki.every(n => !JSON.stringify(n.areaServed).includes(content.brand.servesOnline)), `${name}: the structured data says Reiki is given online`);
  }
  if (want.unique) { const ids = [...html['index.html'].matchAll(/name="session" value="([^"]*)"/g)].map(m => m[1]); ok(ids.length === 4 && new Set(ids).size === 4, `${name}: two sessions share an id: ${ids}`); }
  if (want.has) ok(html[`${want.on}/index.html`].includes(want.has), `${name}: "${want.has}" is not on ${want.on}`);
  if (want.nowhere && !want.everywhere) for (const [f, h] of Object.entries(html)) ok(!plain(h).includes(want.nowhere), `${name}: ${f} shows "${want.nowhere}"`);
  if (want.everywhere) for (const [f, h] of Object.entries(html)) ok(plain(h).includes(want.everywhere) && !plain(h).includes(want.nowhere), `${name}: ${f} still has the old one`);
  if (want.prices) for (const [f, h] of Object.entries(html)) for (const [was, is] of Object.entries(PRICES)) {
    const had = new RegExp(`\\$${was}\\b`);
    if (had.test(plain(before[f]))) ok(new RegExp(`\\$${is}\\b`).test(plain(h)), `${name}: ${f} does not show $${is}`);
    // The homepage FAQ quotes prices in her own words. That one she changes herself, and the check says so.
    if (f !== 'index.html') ok(!had.test(plain(h)), `${name}: ${f} still says $${was}`);
    const ld = (x) => (x.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/) || [''])[0];
    if (ld(before[f]).includes(`"price": ${was}`)) ok(ld(h).includes(`"price": ${is}`) && !ld(h).includes(`"price": ${was},`), `${name}: ${f}: the structured data has the old price`);
  }
  if (!before) before = html;
}
// A template that forgot to escape an address must not get a hidden one through either.
const { safeLinks } = await import(pathToFileURL(join(ROOT, 'render/html.js')).href);
UNSAFE.forEach(bad => ok(!safeLinks(`<a class="x" href="${bad}">x</a>`).includes('href'), `an unescaped link to ${JSON.stringify(bad)} got through`));
['./?book=reiki&format=online#book', './?book=reiki&amp;format=online#book', 'https://example.com/?a=1&b=2', '#a&b', 'tel:+61404098706', 'terms.html#vouchers'].forEach(good => ok(safeLinks(`<a href="${good}">x</a>`).includes('href'), `an ordinary link was refused: ${good}`));

rmSync(T, { recursive: true, force: true });
console.log(`publish_sim: ${cases.length} kinds of edit, ${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
