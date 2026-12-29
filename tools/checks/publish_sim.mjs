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
['new-photo.jpg', 'My photo (1) café.JPG'].forEach(n => cpSync(join(T, 'assets/about/karine.jpg'), join(T, 'assets/uploads', n)));

const { overrides } = await import(pathToFileURL(join(ROOT, 'content.client.js')).href);
const { content } = await import(pathToFileURL(join(ROOT, 'content.js')).href);
const copy = (x) => JSON.parse(JSON.stringify(x));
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
const PRICES = { 90: 97, 150: 157, 110: 117 };

const cases = [
  ['nothing changed', () => {}],
  ['a question reworded', (o) => { faq(o, 'What happens in a reading?').q = 'What is a reading like?'; }, { warns: /What happens in a reading\?\}\} was not found/, on: 'psychic-readings-gold-coast', gone: 'or simply stay open to what Spirit wants you to hear' }],
  ['a question removed', (o) => { o.faq = list(o, 'faq').filter(x => x.q !== 'What if I need to cancel or change my time?'); }, { warns: /What if I need to cancel/, on: 'reiki-gold-coast', gone: 'What if I need to cancel' }],
  ['every question removed', (o) => { o.faq = []; }],
  ['a review removed', (o) => { o.testimonials.quotes = quotes(o).filter(x => x.author !== 'Shontelle A.'); }, { warns: /Shontelle A\./, on: 'reiki-gold-coast', gone: 'Shontelle' }],
  ['a review reworded under a quote', (o) => { const q = quotes(o).find(x => x.author === 'Kel S.'); q.quote = q.quote.replace('warm, compassionate nature', 'kind way about her'); }, { warns: /quote: Kel S\./, on: 'online-psychic-readings', gone: 'warm, compassionate nature' }],
  ['a review reworded under the portrait', (o) => { const q = quotes(o).find(x => x.author === 'Catherine H.'); q.quote = 'Lovely.'; }, { warns: /karine: Catherine H\./, on: 'psychic-readings-gold-coast', gone: 'warm and nurturing' }],
  ['every review removed', (o) => { quotes(o); o.testimonials.quotes = []; }],
  ['the same review twice', (o) => { const q = quotes(o); q.push(copy(q[0]), copy(q[5])); }],
  ['all three prices changed', (o) => {
    list(o, 'services').forEach(s => s.options.forEach(x => { x.price = PRICES[x.price]; }));
    list(o, 'vouchers', 'options').forEach(x => { x.amount = PRICES[x.amount]; });
  }, { prices: true, warns: /says \$90/ }],
  ['a price in the thousands', (o) => { list(o, 'services').forEach(s => s.options.forEach(x => { x.price *= 1000; })); }],
  ['a session length renamed', (o) => { list(o, 'services')[0].options[0].label = 'Half an hour'; }, { warns: /30 minutes/ }],
  ['every session length renamed', (o) => { list(o, 'services').forEach(s => s.options.forEach((x, i) => { x.label = `Option ${'one two three'.split(' ')[i]}`; })); }],
  ['where a session happens reworded', (o) => { list(o, 'services').forEach(s => { s.modality = `Come and see me. ${s.id}`; }); }],
  ['her phone number changed', (o) => { o.brand = { ...(o.brand || {}), phone: '0411 222 333', phoneHref: 'tel:+61411222333' }; o.booking = { ...(o.booking || {}), phone: '0411 222 333', phoneHref: 'tel:+61411222333', smsHref: 'sms:+61411222333' }; }, { everywhere: '0411 222 333', nowhere: '0404 098 706' }],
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
  ['half-filled list items', (o) => { list(o, 'faq').push({ q: 'Only a question?' }, { a: 'Only an answer.' }); quotes(o).push({ quote: 'No name.' }, { author: 'Jo B.' }); list(o, 'shop', 'products').push({ id: 'x', name: 'No price or photo' }); }],
  ['forty reviews and twenty-four products', (o) => { const q = quotes(o), p = list(o, 'shop', 'products'); for (let i = 0; q.length < 40; i++) q.push(copy(q[i])); for (let i = 0; p.length < 24; i++) p.push({ ...copy(p[i]), id: `extra-${i}` }); }],
  ['a photo she uploaded', (o) => { o.about.photo = 'assets/uploads/new-photo.jpg'; list(o, 'shop', 'products')[0].image = 'assets/uploads/new-photo.jpg'; list(o, 'gallery', 'items')[0].src = 'assets/uploads/new-photo.jpg'; }, { on: 'about', has: 'assets/uploads/new-photo.jpg' }],
  ['a photo with an awkward name', (o) => { o.about.photo = 'assets/uploads/My photo (1) café.JPG'; }, { on: 'about', has: 'My photo (1) café.JPG' }],
  ['a photo that never arrived', (o) => { o.about.photo = 'assets/uploads/gone.jpg'; }, { warns: /gone\.jpg/ }],
  ['nothing overridden at all', () => ({})]
];

const HEAD = "export const overrides = ";
const pagesIn = (dir) => readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.html') && !/^google/.test(f));
const plain = (h) => h.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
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
    ok(!/<script>alert|<img src=x|onerror=alert\(2\)>/.test(h.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, '')), `${at}: her text became markup`);
    const blocks = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    let good = blocks.length === (f === '404.html' ? 0 : 1);
    try { blocks.forEach(b => JSON.parse(b[1])); } catch (_) { good = false; }
    ok(good, `${at}: the structured data does not parse`);
    ok(blocks.every(b => !b[1].includes('<')), `${at}: a "<" could close the structured data`);
    const source = existsSync(join(T, '_pages')) && !/\{\{(faq|content|review|quote|karine|drive\S*|block|button|style): /.test(plain(h).replace(/\{\{faq: x\}\}/g, ''));
    ok(source, `${at}: a raw token is showing`);
  }
  if (want.warns) ok(want.warns.test(said) && /WARNING|::warning::/.test(said), `${name}: gave no warning`);
  if (want.gone) ok(!html[`${want.on}/index.html`].includes(want.gone), `${name}: "${want.gone}" is still on ${want.on}`);
  if (want.has) ok(html[`${want.on}/index.html`].includes(want.has), `${name}: "${want.has}" is not on ${want.on}`);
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
rmSync(T, { recursive: true, force: true });
console.log(`publish_sim: ${cases.length} kinds of edit, ${passed} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
