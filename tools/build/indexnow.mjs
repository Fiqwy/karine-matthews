// Tells Bing and the engines that share its list which pages have just gone live.
// Run by .github/workflows/pages.yml after a successful deploy, never by hand or by a build.
// The key proves we own the site: it is the name and the content of <key>.txt at its root,
// and is meant to be public.
import { readFileSync, readdirSync } from 'node:fs';

const DIST = new URL('../../dist/', import.meta.url);
const key = readdirSync(DIST).find(f => /^[0-9a-f]{32}\.txt$/.test(f)).slice(0, -4);
const urlList = [...readFileSync(new URL('sitemap.xml', DIST), 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
const site = new URL(urlList[0]);

const answer = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: site.host, key, keyLocation: `${site.origin}/${key}.txt`, urlList }),
  signal: AbortSignal.timeout(15000)
});
console.log(`IndexNow answered ${answer.status} for ${urlList.length} pages`);
if (!answer.ok) process.exitCode = 1;
