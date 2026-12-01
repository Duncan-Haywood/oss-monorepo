// Images: AI lookbook images with a safe fallback to the piece's flat sketch.
// Pure, no DOM; works in the browser and in Node. Run tests: node --test store/lib/images.test.mjs
//
// sanitizeSvg(svg) rebuilds an SVG string from an allowlist: only shape
// elements, only presentation attributes, no text nodes, no comments, no
// scripts, no foreignObject, no on* handlers, no href/xlink:href, no style,
// no url() except a local url(#id). Output is re-serialised from parsed
// tokens with every attribute value escaped, so nothing in the input is
// copied through verbatim.
//
// imageFor(piece, kind, imagesJson) looks the piece up in
// store/data/images.json (written by the lookbook CI job, see
// apparel/tools/lookbook.py; kinds there are "product", "model", "tryon")
// and returns { src, alt, ai: true, label: 'AI visualisation' } for an AI
// image, else { svg, alt, ai: false } with the sanitised flat sketch.

export const AI_LABEL = 'AI visualisation';

// Canonical (SVG) case for each allowed element, keyed by lower case.
const ELEMENTS = new Map(
  ['svg', 'g', 'defs', 'clipPath', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']
    .map((n) => [n.toLowerCase(), n]),
);

const ATTRS = new Map(
  [
    'viewBox', 'width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
    'd', 'points', 'transform', 'id', 'preserveAspectRatio', 'clipPathUnits',
    'fill', 'fill-opacity', 'fill-rule', 'opacity',
    'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linejoin', 'stroke-linecap',
    'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit',
    'clip-path', 'clip-rule', 'vector-effect',
  ].map((n) => [n.toLowerCase(), n]),
);

const SVG_NS = 'http://www.w3.org/2000/svg';
// Elements whose content a browser reads as raw text: skip straight to the end tag.
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext']);
// HTML void elements never have an end tag, so there is no subtree to skip.
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const MAX_INPUT = 2_000_000;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')' };
function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);?/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Value check after entity decoding. Plain geometry and colours only.
function cleanValue(name, raw) {
  const v = decodeEntities(raw).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (v.length > 200_000) return null;
  const squashed = v.replace(/\s+/g, '').toLowerCase();
  if (/javascript:|vbscript:|data:|expression\(|@import|\\/.test(squashed)) return null;
  if (!/^[\w\s.,#%()+\-/]*$/.test(v)) return null;
  if (/url\(/i.test(v) && !/^url\(\s*#[A-Za-z][\w.-]*\s*\)$/.test(v)) return null;
  if (name === 'id' && !/^[A-Za-z][\w.-]*$/.test(v)) return null;
  return v;
}

function readName(s, i) {
  const m = /^[A-Za-z][^\s/>\u0000]*/.exec(s.slice(i, i + 256));
  return m ? m[0] : '';
}

// Parse one start tag at s[i] === '<'. Returns { name, attrs, selfClose, end }.
function parseStartTag(s, i) {
  const name = readName(s, i + 1);
  let j = i + 1 + name.length;
  const attrs = [];
  let selfClose = false;
  while (j < s.length) {
    while (j < s.length && /[\s/]/.test(s[j])) {
      if (s[j] === '/' && s[j + 1] === '>') selfClose = true;
      j++;
    }
    if (j >= s.length) break;
    if (s[j] === '>') { j++; return { name, attrs, selfClose, end: j }; }
    selfClose = false;
    const an = /^[^\s"'>/=]+/.exec(s.slice(j, j + 256));
    const aname = an ? an[0] : s[j];
    j += aname.length;
    while (j < s.length && /\s/.test(s[j])) j++;
    let value = null;
    if (s[j] === '=') {
      j++;
      while (j < s.length && /\s/.test(s[j])) j++;
      const q = s[j];
      if (q === '"' || q === "'") {
        const k = s.indexOf(q, j + 1);
        const stop = k === -1 ? s.length : k;
        value = s.slice(j + 1, stop);
        j = stop + 1;
      } else {
        const m = /^[^\s>]*/.exec(s.slice(j));
        value = m[0];
        j += value.length;
      }
    }
    attrs.push([aname, value]);
  }
  return { name, attrs, selfClose, end: s.length };
}

// Index just past the matching end tag of a skipped element (counting nesting).
function skipElement(s, i, lname) {
  if (RAW_TEXT.has(lname)) {
    const re = new RegExp(`</${lname}[\\s/>]`, 'ig');
    re.lastIndex = i;
    const m = re.exec(s);
    if (!m) return s.length;
    const gt = s.indexOf('>', m.index);
    return gt === -1 ? s.length : gt + 1;
  }
  let depth = 1;
  let j = i;
  while (j < s.length && depth > 0) {
    const lt = s.indexOf('<', j);
    if (lt === -1) return s.length;
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); j = e === -1 ? s.length : e + 3; continue; }
    if (s[lt + 1] === '/') {
      const n = readName(s, lt + 2).toLowerCase();
      const gt = s.indexOf('>', lt);
      j = gt === -1 ? s.length : gt + 1;
      if (n === lname) depth--;
      continue;
    }
    if (/[A-Za-z]/.test(s[lt + 1] || '')) {
      const t = parseStartTag(s, lt);
      const tl = t.name.toLowerCase();
      if (RAW_TEXT.has(tl) && !t.selfClose) { j = skipElement(s, t.end, tl); continue; }
      if (tl === lname && !t.selfClose) depth++;
      j = t.end;
      continue;
    }
    j = lt + 1;
  }
  return j;
}

export function sanitizeSvg(svg) {
  if (typeof svg !== 'string' || !svg) return '';
  const s = svg.length > MAX_INPUT ? '' : svg;
  const out = [];
  const stack = [];
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt === -1) break; // text nodes are dropped
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt + 4); i = e === -1 ? s.length : e + 3; continue; }
    if (s[lt + 1] === '!' || s[lt + 1] === '?') { const e = s.indexOf('>', lt); i = e === -1 ? s.length : e + 1; continue; }
    if (s[lt + 1] === '/') {
      const n = readName(s, lt + 2).toLowerCase();
      const gt = s.indexOf('>', lt);
      i = gt === -1 ? s.length : gt + 1;
      const canon = ELEMENTS.get(n);
      const at = canon ? stack.lastIndexOf(canon) : -1;
      if (at !== -1) while (stack.length > at) out.push(`</${stack.pop()}>`);
      continue;
    }
    if (!/[A-Za-z]/.test(s[lt + 1] || '')) { i = lt + 1; continue; }
    const t = parseStartTag(s, lt);
    i = t.end;
    const lname = t.name.toLowerCase();
    const canon = ELEMENTS.get(lname);
    // Unknown element, or a shape outside any <svg>: drop it with its whole subtree.
    if (!canon || (canon !== 'svg' && stack.length === 0)) {
      if (!t.selfClose && !VOID.has(lname)) i = skipElement(s, i, lname);
      continue;
    }
    const seen = new Set();
    let attrs = '';
    for (const [rawName, rawVal] of t.attrs) {
      const ln = rawName.toLowerCase();
      if (seen.has(ln) || rawVal == null) continue;
      if (ln === 'xmlns') {
        if (canon === 'svg' && decodeEntities(rawVal).trim() === SVG_NS) { seen.add(ln); attrs += ` xmlns="${SVG_NS}"`; }
        continue;
      }
      const an = ATTRS.get(ln); // on*, href, xlink:*, style, etc. are not in the list
      if (!an) continue;
      const v = cleanValue(an, rawVal);
      if (v == null) continue;
      seen.add(ln);
      attrs += ` ${an}="${escAttr(v)}"`;
    }
    if (canon === 'svg' && !seen.has('xmlns')) attrs = ` xmlns="${SVG_NS}"` + attrs;
    if (t.selfClose) out.push(`<${canon}${attrs}/>`);
    else { out.push(`<${canon}${attrs}>`); stack.push(canon); }
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join('');
}

// --- AI images ------------------------------------------------------------

// Remote AI images load only from hosts named here (for example the store's
// own CloudFront domain, once the owner sets one). Any other https host would
// see visitors' IPs and referrers, which breaks the local-first privacy line.
// Empty by default: only relative paths and data: URIs pass.
export const IMAGE_HOSTS = [];

const SAFE_LOCAL = [
  /^(?!\/\/)(?:\.{0,2}\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:png|jpe?g|webp|avif)(?:\?[\w=&.-]*)?$/i,
  /^data:image\/(?:png|jpeg|webp|avif);base64,[A-Za-z0-9+/]+=*$/,
];
const SAFE_REMOTE = /^https:\/\/([A-Za-z0-9.-]+)(?::\d+)?\/[\w\-./%~]*\.(?:png|jpe?g|webp|avif)(?:\?[\w=&.%-]*)?$/i;

/** The src if it is a relative image path, a data: image or an https image on an allowed host; else null. */
export function safeSrc(src, hosts = IMAGE_HOSTS) {
  if (typeof src !== 'string' || src.length > 4_000_000) return null;
  if (SAFE_LOCAL.some((re) => re.test(src))) return src;
  const m = SAFE_REMOTE.exec(src);
  const allowed = Array.isArray(hosts) ? hosts.map((h) => String(h).toLowerCase()) : [];
  return m && allowed.includes(m[1].toLowerCase()) ? src : null;
}

const str = (v) => (typeof v === 'string' ? v : '');
const FLAT_SIDES = ['front', 'back', 'detail'];

function lookup(images, id, kind, hosts) {
  if (!images || typeof images !== 'object' || !id) return null;
  const own = (o, k) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const byPiece = own(images, id);
  let e = own(byPiece, kind);
  if (e === undefined) e = own(images, `${id}-${kind}`);
  if (typeof e === 'string') e = { src: e };
  if (!e || typeof e !== 'object') return null;
  const src = safeSrc(str(e.src) || str(e.file), hosts);
  return src ? { ...e, src } : null;
}

/**
 * The image to show for a piece.
 * @param piece  catalogue piece ({ id, name, flats: { front, back } })
 * @param kind   "product" (default), "model", "tryon" for AI images, or a flat side ("front", "back")
 * @param imagesJson the parsed store/data/images.json ({ images: { [id]: { [kind]: {src, alt, model} } } })
 * @param opts   { hosts: extra allowed https image hosts (default IMAGE_HOSTS),
 *                 private: true to allow kind "tryon" }. Try-ons are made from a
 *                 client's photo and are private to her order, so a public page
 *                 never gets one: without private: true, "tryon" falls back to the flat.
 */
export function imageFor(piece, kind = 'product', imagesJson = null, opts = {}) {
  const p = piece && typeof piece === 'object' ? piece : {};
  const id = str(p.id);
  const name = str(p.name) || id || 'piece';
  const k = str(kind) || 'product';
  const isPrivate = !!(opts && opts.private);
  const hosts = opts && Array.isArray(opts.hosts) ? opts.hosts : IMAGE_HOSTS;
  const hit = k === 'tryon' && !isPrivate ? null : lookup(imagesJson && imagesJson.images, id, k, hosts);
  if (hit) {
    const alt = str(hit.alt).trim().slice(0, 300) || `${name}`;
    const res = { src: hit.src, alt: alt.startsWith(AI_LABEL) ? alt : `${AI_LABEL}: ${alt}`, ai: true, label: AI_LABEL };
    const model = str(hit.model).trim();
    if (model && /^[\w.:/@-]{1,120}$/.test(model)) res.model = model;
    return res;
  }
  const flats = p.flats && typeof p.flats === 'object' ? p.flats : {};
  const side = FLAT_SIDES.includes(k) && str(flats[k]) ? k : 'front';
  return { svg: sanitizeSvg(str(flats[side])), alt: `Flat sketch (${side}) of ${name}`, ai: false };
}
