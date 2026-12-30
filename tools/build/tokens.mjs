// ============================================================
// {{tokens}} in a page file, looked up in the merged content at build time, so the page
// always shows Karine's current words.
//
//   {{content: services[reiki].options[60].price}}           a value. [name] finds a list entry by its
//                                                            id, step or heading, never by words she could change
//   {{faq: What is Reiki like?}}                             the answer to one of her questions
//   {{review: Karen P. | facebook}}                          one of the public reviews, whole
//   {{quote: Karen P. | facebook | Her exact words. | note}}  part of one, set large. The words must be
//                                                            in the review letter for letter, or it is left
//                                                            out. The note is optional ("about a reading").
//   {{drive: Tamborine Mountain}}  {{drive-line: Nerang, Robina}}  {{drive-most: near}}  {{drive-range: south}}
//   {{drives: near}}                                         drive times, from render/drives.js only.
//                                                            The last is a table. A list or a group name
//   {{open-days: all}}  {{platforms: all}}                   when she sees people, and how she reads
//                                                            online, from the booking form's own lists
//   … | without Some exact words.                            on content or faq: leaves those words out,
//                                                            for a sentence the page says elsewhere
//
// ⚠️ She can rename a question or take a review down in her dashboard. A token that finds
// nothing throws Missing, which the renderer catches: that block is left out and the build
// warns. It must never fail the build, because that would block her own publish.
// ============================================================
import { publicQuotes } from '../../render/home.js';
import { driveLine, driveMost, driveRange, driveTime, drivesFor } from '../../render/drives.js';

export class Missing extends Error {}

const NAMES = ['id', 'step', 'h'];

export function lookup(content, path) {
  let node = content;
  for (const m of path.matchAll(/([\w-]+)|\[([^\]]+)\]/g)) {
    if (node === undefined || node === null) break;
    node = m[2] !== undefined
      ? (Array.isArray(node) ? node.find(x => x && NAMES.some(n => x[n] === m[2])) : undefined)
      : node[m[1]];
  }
  if (node === undefined || node === null || (typeof node === 'string' && !node.trim()) || (Array.isArray(node) && !node.length)
    || (/\.(price|amount)$/.test(path) && !(Number(node) > 0))) throw new Missing(`{{content: ${path}}}`);
  return node;
}

export function resolve(content, token) {
  const [, kind, whole] = token.match(/^([\w-]+):\s*(.*)$/s) || [];
  const [arg, without] = /^(content|faq)$/.test(kind) ? whole.split(/ \| without /) : [whole || ''];
  const trim = (v) => (without && typeof v === 'string') ? v.replace(without, '').replace(/ {2,}/g, ' ').trim() : v;
  if (kind === 'content') return { kind, value: trim(fill(content, lookup(content, arg.trim()))) };
  const drive = { drive: (n) => driveTime(drivesFor(n)[0]), 'drive-line': driveLine, 'drive-most': driveMost, 'drive-range': driveRange }[kind];
  if (drive) return { kind: 'content', value: drive(whole) };
  if (kind === 'drives') return { kind, value: drivesFor(whole) };
  if (kind === 'open-days') return { kind: 'content', value: openDays(content) };
  if (kind === 'platforms') {
    const p = content.booking.platforms || [];
    if (!p.length) throw new Missing('{{platforms}}');
    return { kind: 'content', value: p.length > 1 ? `${p.slice(0, -1).join(', ')} or ${p[p.length - 1]}` : p[0] };
  }
  if (kind === 'faq') {
    const f = content.faq.find(x => String(x.q || '').trim() === arg.trim());
    if (!f || !f.a) throw new Missing(`{{${token}}}`);
    return { kind: 'content', value: trim(f.a) };
  }
  if (kind === 'review' || kind === 'quote' || kind === 'karine') {
    const [author, source, words, note] = arg.split('|').map(s => s.trim());
    const q = publicQuotes(content).find(x => x.author === author && x.source === source);
    if (!q || (words && !q.quote.includes(words))) throw new Missing(`{{${token}}}`);
    return { kind, value: words ? { ...q, words, note } : q };
  }
  if (kind === 'button' || kind === 'block' || kind === 'style') return { kind, value: arg.trim() };
  throw new Error(`Unknown token {{${token}}}`);        // a typing mistake of ours, so do stop
}

// "I am closed on Wednesdays, and weekends are afternoons only." Said only when it is true of the
// days on the booking form; any other pattern says nothing rather than something wrong.
function openDays(content) {
  const days = new Map((content.booking.days || []).map(d => typeof d === 'string' ? [d, content.booking.dayParts || []] : [d.name, d.parts || []]));
  const closed = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].filter(d => !(days.get(d) || []).length);
  const late = (d) => String(days.get(d)) === 'Afternoon';
  if (closed.length !== 1 || !late('Saturday') || !late('Sunday')) throw new Missing('{{open-days}}');
  return `I am closed on ${closed[0]}s, and weekends are afternoons only.`;
}

// {phone} inside her legal wording, as on the legal pages.
const fill = (content, v) => typeof v === 'string' ? v.replace(/\{phone\}/g, () => content.brand.phone) : v;

export const TOKEN = /\{\{(.+?)\}\}/;
// Tokens inside a plain line (title, description, a table cell's link).
export const fillText = (content, s) => s.replace(new RegExp(TOKEN, 'g'), (_, t) => {
  const { kind, value } = resolve(content, t);
  if (kind !== 'content' || typeof value === 'object') throw new Error(`{{${t}}} cannot sit inside a line of text`);
  return String(value);
});

// For a line that must never be missing, such as a page's description: a sentence whose token
// finds nothing is left out, and if none is left the page's own heading stands in.
export function softText(content, s, otherwise, warn) {
  const kept = s.split(/(?<=[.?!])\s+(?![^{]*\}\})/).filter(part => {
    try { fillText(content, part); return true; } catch (e) { if (!(e instanceof Missing)) throw e; warn(e); return false; }
  }).map(part => fillText(content, part)).join(' ').trim();
  return kept || otherwise;
}
