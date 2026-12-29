// ============================================================
// Text-side twin of render/dom.js: puts the same operations into an HTML file.
// It only understands this site's own hand-written, well-formed pages, and it
// throws rather than guess. A thrown error stops the build and the old site stays up.
// ============================================================
import { esc } from '../../render/html.js';

const VOID = new Set(['img', 'input', 'br', 'meta', 'link', 'source', 'hr']);

// Where one element starts and ends, found by an attribute on its opening tag.
function locate(html, attr, value, from = 0) {
  const re = new RegExp(`<([a-z][a-z0-9]*)\\b[^<>]*\\s${attr}="${value}"[^<>]*>`, 'g');
  re.lastIndex = from;
  const m = re.exec(html);
  if (!m) return null;
  const el = { tag: m[1], start: m.index, open: m[0], innerStart: m.index + m[0].length };
  if (VOID.has(el.tag)) return { ...el, innerEnd: el.innerStart, end: el.innerStart };
  const tags = new RegExp(`<(/?)${el.tag}\\b[^<>]*>`, 'g');
  tags.lastIndex = el.innerStart;
  for (let depth = 1, t; (t = tags.exec(html));) {
    depth += t[1] ? -1 : 1;
    if (!depth) return { ...el, innerEnd: t.index, end: t.index + t[0].length };
  }
  throw new Error(`No closing </${el.tag}> for ${attr}="${value}"`);
}

export function byId(html, id) {
  const el = locate(html, 'id', id);
  if (!el) throw new Error(`The page has no element with id="${id}"`);
  if (locate(html, 'id', id, el.innerStart)) throw new Error(`The page has two elements with id="${id}"`);
  return el;
}

function setAttr(open, name, value) {
  const bare = open.replace(new RegExp(`\\s${name}(="[^"]*")?(?=[\\s/>])`), '');
  if (value === null) return bare;
  const at = bare.search(/\s*\/?>$/);
  return `${bare.slice(0, at)} ${name}${value === '' ? '' : `="${esc(value)}"`}${bare.slice(at)}`;
}

function setClass(open, add, drop) {
  const now = ((open.match(/\sclass="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(Boolean);
  const next = now.filter(c => c !== drop);
  if (add && !next.includes(add)) next.push(add);
  return setAttr(open, 'class', next.length ? next.join(' ') : null);
}

export function applyOps(html, ops) {
  for (const op of ops) {
    if (op.drop) {
      for (let el; (el = locate(html, op.drop[0], op.drop[1]));) {
        const li = op.li && html.lastIndexOf('<li>', el.start);
        // The link's own <li>, when that is all the <li> holds.
        const box = op.li && html.slice(li + 4, el.start).trim() === '' ? { start: li, end: html.indexOf('</li>', el.end) + 5 } : el;
        html = html.slice(0, box.start) + html.slice(box.end);
      }
      continue;
    }
    const el = byId(html, op.id);
    let open = el.open;
    if (op.addClass || op.dropClass) open = setClass(open, op.addClass, op.dropClass);
    for (const [k, v] of Object.entries(op.attrs || {})) open = setAttr(open, k, v);
    const inner = op.html === undefined ? html.slice(el.innerStart, el.innerEnd) : op.html;
    html = html.slice(0, el.start) + open + inner + html.slice(el.innerEnd);
  }
  return html;
}

// Whole element, tags included. For lifting shared parts out of a finished page.
export function outer(html, id) {
  const el = byId(html, id);
  return html.slice(el.start, el.end);
}

// Our own notes stay in the source. They are written for us, not for visitors.
export const stripComments = (html) => html.replace(/[ \t]*<!--[\s\S]*?-->\n?/g, '');

// Re-point every path on a page that is not at the site root ('../' one folder deep,
// '/' for 404.html, which GitHub serves at any address). Links to a place on the same
// page, full addresses, tel: and sms: are left alone.
export function rebase(html, root) {
  const fix = (p) => (/^(#|\/|[a-z][a-z0-9+.-]*:)/i.test(p) || p === '') ? p : root + p.replace(/^\.\//, '');
  return html
    .replace(/(\s(?:href|src|poster|data-inclusion-video|data-poster)=")([^"]*)(")/g, (_, a, p, b) => a + fix(p) + b)
    .replace(/(\ssrcset=")([^"]*)(")/g, (_, a, list, b) => a + list.split(', ').map(fix).join(', ') + b)
    .replace(/(url\(&quot;)([^&]*)(&quot;\))/g, (_, a, p, b) => a + fix(p) + b);
}
