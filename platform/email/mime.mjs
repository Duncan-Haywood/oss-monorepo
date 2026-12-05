// A small MIME reader that runs in a Worker, in Lambda and in Node: no
// Buffer, no dependencies. It reads what support mail looks like (bodies in
// base64 or quoted-printable, text nested in multipart/*, HTML-only mail,
// RFC 2047 subjects and names, RFC 2231 filenames, 8bit bodies in any
// declared charset) and lists attachments without decoding them.
// Grown from platform/edge/read-inbox.mjs, which keeps its own copy for the
// old /inbox route.
//
// Internally the message is a "binary string": one char per byte (0-255), so
// an 8bit ISO-8859-1 or Shift_JIS body keeps its bytes until the part's own
// charset decodes them (round 111 audit: decoding the whole message as UTF-8
// first turned 'Caf' + 0xE9 into 'Caf\uFFFD').

const ENC = new TextEncoder();

/** Bytes as a binary string (one char per byte). */
export function bytesToBinary(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return out;
}

function binaryToBytes(bin) {
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
  return out;
}

/** Is this valid UTF-8, allowing a sequence cut off at the end (a truncated parse)? */
function looksUtf8(bytes) {
  // stream: true leaves an incomplete final sequence pending instead of throwing on it.
  try { new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true }); return true; } catch { return false; }
}

/** Decode with the declared charset; with none, UTF-8 if it is valid, else Windows-1252
 *  (what undeclared 8-bit mail from older clients almost always is). */
function decodeBytes(bytes, charset = '') {
  const cs = String(charset || '').trim().toLowerCase();
  if (cs && cs !== 'utf-8' && cs !== 'utf8') {
    try { return new TextDecoder(cs).decode(bytes); } catch { /* unknown label: guess below */ }
  }
  if (cs === 'utf-8' || cs === 'utf8' || looksUtf8(bytes)) return new TextDecoder('utf-8').decode(bytes);
  return new TextDecoder('windows-1252').decode(bytes);
}

function qpBytes(text, underscoreIsSpace = false) {
  // RFC 2045 6.7: trailing whitespace on an encoded line is transport padding, and a
  // soft line break is '=' then optional padding then the line end.
  const src = text.replace(/[ \t]+(?=\r?\n|$)/g, '').replace(/=\r?\n/g, '');
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const code = src.charCodeAt(i);
    if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(src.slice(i + 1, i + 3))) {
      out.push(Number.parseInt(src.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (c === '_' && underscoreIsSpace) out.push(0x20);
    else if (code < 0x100) out.push(code);
    else out.push(...ENC.encode(c));
  }
  return Uint8Array.from(out);
}

function b64Bytes(text) {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  try {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array();
  }
}

/** RFC 2047 encoded words decoded; adjacent words join. */
export function decodeWords(value = '') {
  return String(value)
    .replace(/(=\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)\s+(?==\?[^?\s]+\?[BbQq]\?)/g, '$1')
    .replace(/=\?([^?\s*]+)(?:\*[^?\s]*)?\?([BbQq])\?([^?\s]*)\?=/g, (_, charset, enc, text) =>
      decodeBytes(enc.toUpperCase() === 'B' ? b64Bytes(text) : qpBytes(text, true), charset));
}

/** Headers (unfolded, names lower-cased, every value kept) and the body. Given a
 *  binary string, header bytes are read as UTF-8 (RFC 6532) when valid, else
 *  Windows-1252; the body stays binary for its part's charset. */
export function splitEntity(raw) {
  const at = raw.search(/\r?\n\r?\n/);
  const headBin = at < 0 ? raw : raw.slice(0, at);
  const head = /[\x80-\xff]/.test(headBin) ? decodeBytes(binaryToBytes(headBin)) : headBin;
  const body = at < 0 ? '' : raw.slice(at).replace(/^\r?\n\r?\n/, '');
  const headers = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const m = /^([!-9;-~]+):\s*(.*)$/.exec(line);
    if (m) (headers[m[1].toLowerCase()] ||= []).push(m[2]);
  }
  return { headers, body };
}

const first = (headers, name) => (headers[name] || [])[0] || '';

function pctBytes(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '%' && /^[0-9A-Fa-f]{2}$/.test(text.slice(i + 1, i + 3))) { out.push(Number.parseInt(text.slice(i + 1, i + 3), 16)); i += 2; }
    else out.push(...ENC.encode(text[i]));
  }
  return Uint8Array.from(out);
}

/** A header parameter's value: plain `name=v`, or RFC 2231 `name*=charset'lang'pct`
 *  and `name*0=`/`name*1*=` continuations, joined and decoded. */
export function param(value, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|;)\\s*${esc}(\\*(\\d+))?(\\*)?\\s*=\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^;\\s]+))`, 'gi');
  const pieces = [];
  let plain;
  for (const m of String(value || '').matchAll(re)) {
    const v = m[4] !== undefined ? m[4].replace(/\\(.)/g, '$1') : m[5];
    if (m[1] === undefined && m[3] === undefined) { plain ??= v; continue; }
    pieces.push({ n: m[2] === undefined ? 0 : Number(m[2]), ext: m[3] !== undefined, v });
  }
  if (!pieces.length) return plain;
  pieces.sort((a, b) => a.n - b.n);
  let charset = '';
  const bytes = [];
  for (const [i, p] of pieces.entries()) {
    let v = p.v;
    if (p.ext && i === 0) {
      const m = /^([^']*)'[^']*'(.*)$/.exec(v);
      if (m) { charset = m[1]; v = m[2]; }
    }
    bytes.push(...(p.ext ? pctBytes(v) : ENC.encode(v)));
  }
  return decodeBytes(Uint8Array.from(bytes), charset);
}

function decodeBody(body, headers) {
  const cte = first(headers, 'content-transfer-encoding').trim().toLowerCase();
  const charset = param(first(headers, 'content-type'), 'charset');
  if (cte === 'base64') return decodeBytes(b64Bytes(body), charset);
  if (cte === 'quoted-printable') return decodeBytes(qpBytes(body), charset);
  return decodeBytes(binaryToBytes(body), charset); // 7bit, 8bit, binary
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Readable text from HTML: scripts, styles and head dropped, blocks as lines. */
export function htmlText(html) {
  const untilStable = (s, re, by) => {
    let prev;
    let out = s;
    do { prev = out; out = out.replace(re, by); } while (out !== prev);
    return out;
  };
  const noRaw = untilStable(html, /<(script|style|head)\b[\s\S]*?<\/\1\b[^>]*>/gi, '');
  const lines = noRaw.replace(/<br\s*\/?>|<\/(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, '\n');
  return untilStable(lines, /<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1].toLowerCase() === 'x' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n');
}

function walk(raw, acc, depth = 0) {
  const { headers, body } = splitEntity(raw);
  const ctype = first(headers, 'content-type') || 'text/plain';
  const type = ctype.split(';')[0].trim().toLowerCase();
  const disp = first(headers, 'content-disposition');
  const filename = decodeWords(param(disp, 'filename') || param(ctype, 'name') || '');
  if (type.startsWith('multipart/') && depth < 8) {
    const boundary = param(ctype, 'boundary');
    if (!boundary) { acc.plain ??= decodeBody(body, headers).trim(); return; }
    const delim = new RegExp(`^--${boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(--)?[ \t]*\r?$`, 'm');
    // split() with the capture group gives [preamble, cap, part1, cap, part2, cap, ...]; a '--' capture closes the
    // body, and RFC 2046 5.1.1 says the epilogue after it is ignored (it used to parse as an empty text/plain part).
    const pieces = body.split(delim);
    for (let i = 2; i < pieces.length; i += 2) {
      walk(pieces[i].replace(/^\r?\n/, ''), acc, depth + 1);
      if (pieces[i + 1] === '--') break;
    }
    return;
  }
  const isAttachment = depth > 0 && (/^\s*attachment\b/i.test(disp) || (filename && !type.startsWith('text/')));
  if (isAttachment) {
    const cte = first(headers, 'content-transfer-encoding').trim().toLowerCase();
    const size = cte === 'base64' ? Math.floor(body.replace(/[^A-Za-z0-9+/]/g, '').length * 3 / 4) : body.length;
    if (acc.attachments.length < 50) acc.attachments.push({ filename: filename.slice(0, 200), type: type.slice(0, 100), size });
    return;
  }
  if (type === 'text/html') { acc.htmlPresent = true; acc.html ??= htmlText(decodeBody(body, headers)); return; }
  if (type === 'text/plain' || !first(headers, 'content-type')) acc.plain ??= decodeBody(body, headers).trim();
}

/** Addresses in a header value: `Name <a@b>, c@d` → [{name, address}]. The list is
 *  split first and each name decoded after (RFC 2047 6.1), so an encoded comma in a
 *  display name ('=?UTF-8?Q?Doe=2C_John?=') does not split it. */
export function parseAddressList(value = '') {
  const out = [];
  // Split on commas that are outside quotes and angle brackets.
  let depth = 0, quoted = false, cur = '';
  const parts = [];
  for (const ch of String(value)) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === '<') depth++;
    else if (!quoted && ch === '>') depth = Math.max(0, depth - 1);
    if (ch === ',' && !quoted && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  for (const p of parts) {
    const angle = /<([^<>\s]+@[^<>\s]+)>/.exec(p);
    const bare = /([^\s<>"(),;:]+@[^\s<>"(),;:]+)/.exec(p);
    const address = (angle?.[1] || bare?.[1] || '').toLowerCase();
    if (!address) continue;
    const name = angle ? decodeWords(p.slice(0, p.indexOf('<')).replace(/["']/g, '').trim()).trim() : '';
    out.push({ name: name.slice(0, 200), address: address.slice(0, 320) });
  }
  return out;
}

const msgIds = (value = '') => (String(value).match(/<[^<>\s]+>/g) || []).slice(0, 50);

/** Is this mail a machine's (an auto-reply, a bounce, a list)? RFC 3834 says
 *  never answer those automatically, and answering them is how mail loops start. */
export function isAutomated(headers, from = '') {
  const auto = first(headers, 'auto-submitted').toLowerCase();
  if (auto && auto !== 'no') return true;
  if (headers['list-id'] || headers['list-unsubscribe']) return true;
  if (/^(bulk|junk|list|auto_reply)$/i.test(first(headers, 'precedence').trim())) return true;
  if (headers['x-autoreply'] || headers['x-autorespond']) return true;
  return /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounces?)([+@.-]|$)/i.test(String(from));
}

/** Everything the store keeps about one message.
 *  `raw` is the message's bytes (a Uint8Array, so each part's charset applies) or a
 *  string, which is read as UTF-8 text. */
export function parseMessage(input, { maxText = 64 * 1024 } = {}) {
  const raw = typeof input === 'string' ? bytesToBinary(ENC.encode(input)) : bytesToBinary(input);
  const { headers } = splitEntity(raw);
  const acc = { attachments: [], htmlPresent: false };
  walk(raw, acc);
  const from = parseAddressList(first(headers, 'from'))[0] || { name: '', address: '' };
  const replyTo = parseAddressList(first(headers, 'reply-to'))[0]?.address || '';
  const text = (acc.plain ?? acc.html ?? '').trim();
  return {
    from: from.address,
    fromName: from.name,
    replyTo,
    to: parseAddressList((headers.to || []).join(', ')).map((a) => a.address),
    cc: parseAddressList((headers.cc || []).join(', ')).map((a) => a.address),
    subject: decodeWords(first(headers, 'subject')).replace(/[\r\n]+/g, ' ').trim().slice(0, 300),
    messageId: msgIds(first(headers, 'message-id'))[0] || '',
    inReplyTo: msgIds(first(headers, 'in-reply-to'))[0] || '',
    references: msgIds((headers.references || []).join(' ')),
    date: first(headers, 'date').slice(0, 100),
    text: text.slice(0, maxText),
    textTruncated: text.length > maxText,
    htmlPresent: acc.htmlPresent,
    attachments: acc.attachments,
    automated: isAutomated(headers, from.address),
    authResults: (headers['authentication-results'] || []).join(' | ').slice(0, 1000),
  };
}

/** Subject with reply/forward prefixes removed, for matching a thread. */
export function baseSubject(subject = '') {
  let s = String(subject).trim();
  for (;;) {
    const next = s.replace(/^\s*(re|fw|fwd|aw|sv|antw)\s*(\[\d+\])?\s*:\s*/i, '').replace(/^\[[^\]]{1,40}\]\s*/, '');
    if (next === s) return s.toLowerCase();
    s = next;
  }
}

/** RFC 2047 encoded words of at most 75 chars each (45 UTF-8 bytes of base64, never
 *  splitting a character), folded onto continuation lines; ASCII passes through. */
export function encodeHeaderWords(v) {
  if (/^[\x20-\x7e]*$/.test(v)) return v;
  const words = [];
  let chunk = [];
  const flush = () => { if (chunk.length) words.push(`=?UTF-8?B?${btoa(String.fromCharCode(...chunk))}?=`); chunk = []; };
  for (const ch of v) {
    const b = ENC.encode(ch);
    if (chunk.length + b.length > 45) flush();
    chunk.push(...b);
  }
  flush();
  return words.join('\r\n ');
}

/** A display name as RFC 5322 needs it: encoded if non-ASCII, quoted if it holds specials. */
function displayName(name) {
  if (!/^[\x20-\x7e]*$/.test(name)) return encodeHeaderWords(name);
  return /[()<>\[\]:;@\\,."]/.test(name) ? `"${name.replace(/["\\]/g, '\\$&')}"` : name;
}

/** Build a plain-text RFC 5322 message. Header values are stripped of CR/LF,
 *  so a draft's subject cannot inject headers. */
export function buildMime({ from, fromName = '', to, subject, text, messageId, inReplyTo = '', references = [], extraHeaders = {}, date = new Date() }) {
  const clean = (v) => String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
  const lines = [
    `From: ${fromName ? `${displayName(clean(fromName))} <${clean(from)}>` : clean(from)}`,
    `To: ${clean(to)}`,
    `Subject: ${encodeHeaderWords(clean(subject))}`,
    `Date: ${date.toUTCString().replace(/GMT$/, '+0000')}`,
    `Message-ID: ${clean(messageId)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
  ];
  if (inReplyTo) lines.push(`In-Reply-To: ${clean(inReplyTo)}`);
  if (references.length) lines.push(`References: ${clean(references.join(' '))}`);
  for (const [k, v] of Object.entries(extraHeaders)) {
    if (/^[A-Za-z0-9-]+$/.test(k)) lines.push(`${k}: ${clean(v)}`);
  }
  const bytes = ENC.encode(String(text).replace(/\r?\n/g, '\r\n'));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = btoa(bin).replace(/.{1,76}/g, '$&\r\n');
  return `${lines.join('\r\n')}\r\n\r\n${b64}`;
}
