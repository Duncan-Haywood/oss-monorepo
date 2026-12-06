// Maker portal: open an order file, see every line with its route, options,
// option instructions and the client's measurements, work through a checklist
// per line (before cutting, pattern from the client's fit block and, for
// atelier pieces, a fitting; making, QC from the piece's own
// `qc` list, dispatch), record status updates with lib/order.mjs transition(),
// and export: the updated order file (what the client opens on the order
// status page), the maker's progress file (order + checklists, re-openable
// here), and the input file for `python3 apparel/tools/wardrobe.py order`.
//
// Local-first: orders and checklists opened here stay in this browser
// (localStorage, PROGRESS_KEY); nothing is uploaded. The page prints as a
// worksheet (one block per line, tick boxes kept).
//
// Pure helpers are exported for Node tests (js/maker.test.mjs); the DOM part
// runs only in a browser. Order and catalogue text reaches the DOM only through
// esc() or textContent.

import {
  transition, timeline, nextStatuses, toWardrobeOrder, orderFileName, validateOrder,
  STATUS_LABELS, ESTIMATE_NOTE, OrderError,
} from '../lib/order.mjs';
import { lineKey, DEFAULT_ROUTE } from '../lib/cart.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { esc, setHTML } from '../assets/layout.js';
import { ROUTE_LABELS, optionSummary } from './cart.js';
import { parseOrderFile, lastUpdate, formatDate, timelineHTML, historyHTML, MAX_FILE_BYTES } from './order-status.js';
import * as usage from '../assets/usage.js';

export const PROGRESS_KEY = 'pw.maker.v1';
export const PROGRESS_SCHEMA = 'pw-maker-progress';
export const PROGRESS_VERSION = 1;
export const MAX_SAVED = 30;
export const MAX_NOTE = 2000;
export const MAX_QC_ITEMS = 40;

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

/** True when `id` is safe to put in a fetch path (no slashes, no dot-dot). */
export function safePieceId(id) {
  const s = str(id);
  return SAFE_ID.test(s) && !s.includes('..');
}

const toIso = (now) => {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) throw new OrderError(['a valid date/time is required']);
  return d.toISOString();
};

// ---------- checklists ----------

export const GROUPS = [
  { id: 'prep', label: 'Before cutting' },
  // Group id kept as 'toile' so saved ticks survive; fit is settled once, on the client's fit block.
  { id: 'toile', label: 'Pattern and fitting' },
  { id: 'make', label: 'Making' },
  { id: 'qc', label: 'Quality control' },
  { id: 'done', label: 'Dispatch' },
];

export const GENERIC_APPAREL_QC = [
  'Finished measurements within tolerance on the tech pack points of measure',
  'Seams flat and even; no puckering, popped stitches or loose threads',
  'No marks, pulls, shine or needle holes on the face fabric',
  'Fastenings secure and working; buttonholes clean',
];

export const JEWELRY_QC = [
  'Size checked on a mandrel or gauge against the order',
  'Stones secure: no movement under a gentle tap',
  'Even surface finish; no porosity, file or tool marks',
  'Metal matches the order; any stamp the maker applies is correct',
];

/** Clean QC strings from a piece file (piece.qc), or [] when it has none. */
export function pieceQc(piece) {
  const qc = piece && Array.isArray(piece.qc) ? piece.qc : [];
  return qc.map((q) => str(q).slice(0, 300)).filter(Boolean).slice(0, MAX_QC_ITEMS);
}

/** Tailoring-option instructions for the options chosen on this line: [{label, choice, instructions}]. */
export function optionInstructions(piece, line) {
  const opts = (line && isObj(line.options) && line.options) || {};
  const defs = (piece && (piece.tailoringOptions || piece.tailoring_options)) || [];
  const out = [];
  for (const [k, v] of Object.entries(opts)) {
    const def = defs.find((d) => d && d.id === k);
    const choice = def && (def.choices || []).find((c) => c && c.id === v);
    out.push({
      label: def ? str(def.label) || k : k,
      choice: choice ? str(choice.label) || str(v) : str(v),
      instructions: choice ? str(choice.instructions) : '',
    });
  }
  return out;
}

/**
 * The checklist for one order line: [{id, group, label}], ids stable so saved
 * ticks survive a reload. `qc` is the piece's own QC list (pieceQc); with none,
 * a generic list is used and each item says so.
 */
export function checklistFor(line, piece = null, qc = []) {
  const units = (line && line.qty) > 1 ? ` (all ${line.qty} units)` : '';
  const items = [];
  const add = (group, id, label) => items.push({ id: `${group}:${id}`, group, label });
  const qcList = Array.isArray(qc) && qc.length ? qc : null;
  if (line && line.kind === 'jewelry') {
    add('prep', 'spec', 'Ring size or length, metal and stone confirmed with the client in writing');
    add('prep', 'cad', 'CAD model reviewed against the order (size, metal, stone)');
    add('make', 'cast', `Printed or cast${units}`);
    add('make', 'set', 'Stones set (if any)');
    add('make', 'finish', 'Cleaned up, polished and finished');
    JEWELRY_QC.forEach((q, i) => add('qc', String(i), q));
    add('done', 'packed', 'Packed with care notes; order number on the box');
    return items;
  }
  const opts = optionSummary(piece, line);
  add('prep', 'measure', "Client measurements checked against the piece's made-to-measure points");
  if (opts) add('prep', 'options', `Options applied to the pattern: ${opts}`);
  add('prep', 'fabric', `Fabric and trims sourced${line && str(line.colour) ? ` in ${str(line.colour)}` : ''}; swatch approved`);
  const route = str(line && line.route) || DEFAULT_ROUTE;
  if (route === 'bulk_factory') {
    add('toile', 'pattern', 'Production pattern graded to the size run');
    add('toile', 'sample', 'Sample round approved; size set checked');
  } else {
    // Fit is settled once per client: the fit block (block toile, one fitting,
    // corrected block saved) comes before her first garment order is cut.
    add('toile', 'fitblock', "Client's corrected fit block on file (first garment order: block toile fitted and corrected first)");
    add('toile', 'pattern', "Pattern generated from the client's fit block");
    if (route === 'atelier_one_off') {
      add('toile', 'fitting', 'Atelier fitting held for this piece; changes written in the line note');
      add('toile', 'corrected', 'Pattern corrected after the fitting');
    }
  }
  add('make', 'cut', `Fabric cut; grain and nap checked${units}`);
  add('make', 'sewn', 'Made to the tech pack construction spec');
  if (qcList) qcList.forEach((q, i) => add('qc', String(i), q));
  else GENERIC_APPAREL_QC.forEach((q, i) => add('qc', `g${i}`, `${q} (generic; the piece file has no QC list)`));
  add('done', 'pressed', 'Pressed, labelled (fibre content and care) and packed');
  return items;
}

// ---------- progress (checklist ticks and notes) ----------

/** A fresh progress record for an order. */
export function createProgress(order, now = null) {
  return {
    schema: PROGRESS_SCHEMA,
    version: PROGRESS_VERSION,
    number: str(order && order.number),
    updatedAt: now == null ? '' : toIso(now),
    lines: {},
  };
}

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']); // never copied into a dictionary

/** Clean a progress record read from a file or storage. Unknown shapes become empty. */
export function normalizeProgress(p, number = '') {
  const out = createProgress({ number: str(number) || str(p && p.number) });
  if (!isObj(p)) return out;
  out.updatedAt = str(p.updatedAt).slice(0, 40);
  const lines = isObj(p.lines) ? p.lines : {};
  for (const [key, entry] of Object.entries(lines)) {
    if (!isObj(entry) || key.length > 2000 || BAD_KEYS.has(key)) continue;
    const checks = {};
    if (isObj(entry.checks)) {
      for (const [id, at] of Object.entries(entry.checks)) {
        if (id.length <= 80 && at && !BAD_KEYS.has(id)) checks[id] = typeof at === 'string' ? at.slice(0, 40) : true;
      }
    }
    out.lines[key] = { checks, note: str(entry.note).slice(0, MAX_NOTE) };
  }
  return out;
}

function entryOf(progress, key) {
  const e = progress && progress.lines && progress.lines[key];
  return isObj(e) ? e : { checks: {}, note: '' };
}

/** Pure: a copy of `progress` with one item ticked (stamped with `now`) or cleared. */
export function toggleCheck(progress, key, id, on, now) {
  const at = toIso(now);
  const e = entryOf(progress, key);
  const checks = { ...e.checks };
  if (on) checks[id] = at; else delete checks[id];
  return { ...progress, updatedAt: at, lines: { ...progress.lines, [key]: { ...e, checks } } };
}

/** Pure: a copy of `progress` with the line's note set. */
export function setNote(progress, key, note, now) {
  const at = toIso(now);
  const e = entryOf(progress, key);
  return { ...progress, updatedAt: at, lines: { ...progress.lines, [key]: { ...e, note: str(note).slice(0, MAX_NOTE) } } };
}

/** {done, total, pct} for one line's checklist. */
export function lineProgress(items, entry) {
  const checks = (entry && entry.checks) || {};
  const total = items.length;
  const done = items.filter((i) => checks[i.id]).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

// ---------- reading files ----------

/**
 * Parse a file opened in the maker portal: an order file (any shape the order
 * status page accepts) or a maker progress file ({schema: PROGRESS_SCHEMA,
 * order, progress}). Returns {order, progress, problems}; order is null when
 * the file cannot be used. progress is null for a plain order file.
 */
export function parseMakerFile(input) {
  let data = input;
  if (typeof input === 'string') {
    if (input.length > MAX_FILE_BYTES) return { order: null, progress: null, problems: ['the file is too large to be an order file'] };
    try { data = JSON.parse(input); } catch { return { order: null, progress: null, problems: ['the file is not valid JSON'] }; }
  }
  if (isObj(data) && data.schema === PROGRESS_SCHEMA) {
    const problems = validateOrder(data.order);
    if (problems.length) return { order: null, progress: null, problems };
    const progress = normalizeProgress(data.progress, data.order.number);
    return { order: data.order, progress, problems: [] };
  }
  const { order, problems } = parseOrderFile(data);
  return { order, progress: null, problems };
}

// ---------- saved in this browser ----------

/** [{order, progress}], newest activity first. Never throws; drops anything invalid. */
export function loadSaved(storage) {
  try {
    const raw = storage && storage.getItem(PROGRESS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter((e) => isObj(e) && validateOrder(e.order).length === 0)
      .map((e) => ({ order: e.order, progress: normalizeProgress(e.progress, e.order.number) }))
      .sort((a, b) => (activity(b) > activity(a) ? 1 : activity(b) < activity(a) ? -1 : 0))
      .slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

function activity(e) {
  const a = lastUpdate(e.order);
  const b = str(e.progress && e.progress.updatedAt);
  return a > b ? a : b;
}

/**
 * Store one order and its progress, replacing the saved copy with the same
 * number. An incoming order whose history is older than the saved one keeps
 * the saved order (the maker's later updates are not rolled back) but still
 * takes the incoming progress when that is newer.
 * Returns {list, saved, kept: 'new' | 'updated' | 'older'}.
 */
export function saveEntry(storage, order, progress) {
  const list = loadSaved(storage);
  const i = list.findIndex((e) => e.order.number === order.number);
  let kept = 'new';
  let entry = { order, progress: normalizeProgress(progress, order.number) };
  if (i >= 0) {
    const old = list[i];
    const older = lastUpdate(order) < lastUpdate(old.order)
      || (lastUpdate(order) === lastUpdate(old.order) && order.history.length < old.order.history.length);
    const prog = str(entry.progress.updatedAt) >= str(old.progress.updatedAt) ? entry.progress : old.progress;
    kept = older ? 'older' : 'updated';
    entry = { order: older ? old.order : order, progress: prog };
  }
  const next = [entry, ...list.filter((e) => e.order.number !== order.number)].slice(0, MAX_SAVED);
  let saved = true;
  try {
    if (!storage) saved = false;
    else storage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    saved = false;
  }
  return { list: next, saved, kept, entry };
}

export function removeSaved(storage, number) {
  const next = loadSaved(storage).filter((e) => e.order.number !== number);
  try { if (storage) storage.setItem(PROGRESS_KEY, JSON.stringify(next)); } catch { /* storage refused */ }
  return next;
}

// ---------- status ----------

/** Statuses this order may move to next, limited to its own path (jewelry skips toile and fitting). */
export function statusChoices(order) {
  const path = timeline(order).map((t) => t.status);
  return nextStatuses(order).filter((s) => path.includes(s)).map((s) => ({ status: s, label: STATUS_LABELS[s] }));
}

/** Record a status update. Returns {order, error}: order is unchanged when the move is refused. */
export function applyStatus(order, to, { now, note } = {}) {
  try {
    return { order: transition(order, to, { now, note }), error: '' };
  } catch (e) {
    return { order, error: e instanceof OrderError ? e.problems.join('; ') : String(e && e.message) };
  }
}

// ---------- exports ----------

/** The updated order file the client opens on the order status page. */
export function exportOrder(order) {
  return { name: orderFileName(order), text: `${JSON.stringify(order, null, 2)}\n` };
}

/** The maker's own file: the order plus checklist ticks and notes. Opens again here. */
export function exportProgress(order, progress) {
  const body = {
    schema: PROGRESS_SCHEMA,
    version: PROGRESS_VERSION,
    exportedFor: 'maker',
    order,
    progress: normalizeProgress(progress, order.number),
  };
  return { name: `petal-and-wing-${order.number}-maker.json`, text: `${JSON.stringify(body, null, 2)}\n` };
}

/** Same folder name wardrobe.py derives from the client name (lowercase, non-alphanumerics to '-'). */
export function wardrobeSlug(name) {
  const s = Array.from(String(name || 'client').toLowerCase()).map((ch) => (/[\p{L}\p{N}]/u.test(ch) ? ch : '-')).join('');
  return s.replace(/^-+|-+$/g, '');
}

/**
 * The wardrobe.py input file for the order's apparel lines and the commands
 * that turn it into tech packs. Returns null when the order has no apparel.
 * {name, text, slug, commands: [string]}
 */
export function exportWardrobe(order, measurementItems = null) {
  let w;
  try { w = toWardrobeOrder(order, { measurementItems }); } catch { return null; }
  const name = `wardrobe-order-${order.number}.json`;
  const slug = wardrobeSlug(w.client.name);
  return {
    name,
    text: `${JSON.stringify(w, null, 2)}\n`,
    slug,
    commands: [
      'cd ventures/petal-and-wing/apparel',
      `python3 tools/wardrobe.py order ~/Downloads/${name}`,
      `node tools/pdf.mjs out/orders/${slug}/html`,
    ],
  };
}

// ---------- view models ----------

/** Client measurements as [{id, label, value}] with labels from catalog.measure.items. */
export function measurementRows(client, items = null) {
  const c = client || {};
  const unit = c.unit === 'in' ? 'in' : 'cm';
  const labels = new Map();
  const order = new Map();
  (Array.isArray(items) ? items : []).forEach((it, i) => { if (it && it.id) { labels.set(it.id, str(it.label) || it.id); order.set(it.id, i); } });
  const ms = isObj(c.measurements) ? c.measurements : {};
  return Object.entries(ms)
    .filter(([, v]) => Number.isFinite(Number(v)))
    .map(([id, v]) => ({ id, label: labels.get(id) || id, value: `${Number(Number(v).toFixed(2))} ${unit}` }))
    .sort((a, b) => (order.has(a.id) ? order.get(a.id) : 1e9) - (order.has(b.id) ? order.get(b.id) : 1e9) || a.label.localeCompare(b.label));
}

/**
 * Made-to-measure points the piece asks for, with the client's value where a
 * measurement label matches exactly (case-insensitive). The rest show as
 * "check": the order may carry them under a different name, or not at all.
 */
export function mtmRows(piece, client, items = null) {
  const pts = (piece && (piece.mtmMeasurements || piece.mtm_measurements)) || [];
  const rows = measurementRows(client, items);
  const byLabel = new Map(rows.map((r) => [r.label.toLowerCase(), r.value]));
  return pts.map((p) => str(p)).filter(Boolean).map((label) => ({ label, value: byLabel.get(label.toLowerCase()) || '' }));
}

/** One line for the maker: names, route, options with instructions, checklist and progress. */
export function lineModel(line, index, cat, qcMap = {}, progress = null, measureItems = null, client = null) {
  const piece = cat && cat.get ? cat.get(line.id) : null;
  const key = lineKey(line);
  const qc = pieceQc({ qc: qcMap[line.id] });
  const items = checklistFor(line, piece, qc);
  const entry = entryOf(progress, key);
  return {
    index,
    key,
    kind: line.kind,
    id: line.id,
    name: piece && piece.name ? piece.name : line.id,
    known: Boolean(piece),
    qty: line.qty || 1,
    colour: str(line.colour),
    route: line.kind === 'apparel' ? str(line.route) : '',
    routeLabel: line.kind === 'apparel' ? ROUTE_LABELS[line.route] || str(line.route) : 'Jewelry CAD pipeline',
    options: optionInstructions(piece, line),
    mtm: line.kind === 'apparel' ? mtmRows(piece, client, measureItems) : [],
    qcFromPiece: qc.length > 0,
    items,
    checks: entry.checks,
    note: entry.note,
    progress: lineProgress(items, entry),
  };
}

// ---------- HTML (every value escaped) ----------

export function checklistHTML(model) {
  return GROUPS.map((g) => {
    const its = model.items.filter((i) => i.group === g.id);
    if (!its.length) return '';
    const rows = its.map((i) => {
      const at = model.checks[i.id];
      const when = typeof at === 'string' ? formatDate(at) : '';
      const domId = `mk-${model.index}-${i.id.replace(/[^a-z0-9]/gi, '-')}`;
      return `<li><label class="check mk-check" for="${esc(domId)}"><input type="checkbox" id="${esc(domId)}" data-line="${model.index}" data-check="${esc(i.id)}"${at ? ' checked' : ''}> <span>${esc(i.label)}${when ? ` <small class="muted">${esc(when)}</small>` : ''}</span></label></li>`;
    }).join('');
    return `<fieldset class="mk-group"><legend>${esc(g.label)}</legend><ul class="mk-checks">${rows}</ul></fieldset>`;
  }).join('');
}

export function lineHTML(m) {
  const title = m.known && m.kind === 'apparel'
    ? `<a href="product.html?id=${esc(encodeURIComponent(m.id))}">${esc(m.name)}</a>`
    : esc(m.name);
  const meta = [m.kind === 'jewelry' ? 'Jewelry' : '', `Qty ${m.qty}`, m.colour, m.routeLabel].filter(Boolean).join(' · ');
  const opts = m.options.length
    ? `<dl class="mk-opts">${m.options.map((o) => `<dt>${esc(o.label)}: ${esc(o.choice)}</dt><dd>${o.instructions ? esc(o.instructions) : '<span class="muted">No pattern change listed.</span>'}</dd>`).join('')}</dl>`
    : '<p class="muted">Base options (no changes chosen).</p>';
  const mtm = m.mtm.length
    ? `<h4 class="mk-sub">Made-to-measure points</h4><div class="table-wrap"><table class="table mk-mtm"><tbody>${m.mtm.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td class="num">${r.value ? esc(r.value) : '<span class="mk-blank">check</span>'}</td></tr>`).join('')}</tbody></table></div>`
    : '';
  const qcNote = m.kind === 'apparel' && !m.qcFromPiece
    ? '<p class="field__hint">This piece has no QC list in the catalogue here, so generic checks are shown. The tech pack has the full spec.</p>'
    : '';
  return `<article class="card card--panel mk-line" id="mk-line-${m.index}" aria-labelledby="mk-line-${m.index}-title">
  <header class="mk-line__head">
    <div>
      <p class="eyebrow">Line ${m.index + 1} · ${esc(m.id)}</p>
      <h3 class="mk-line__title" id="mk-line-${m.index}-title">${title}</h3>
      <p class="mk-line__meta">${esc(meta)}</p>
    </div>
    <p class="mk-line__pct"><strong data-pct="${m.index}">${m.progress.done}/${m.progress.total}</strong> <span class="muted">done</span></p>
  </header>
  <h4 class="mk-sub">Options</h4>
  ${opts}
  ${mtm}
  <h4 class="mk-sub">Checklist</h4>
  ${qcNote}
  ${checklistHTML(m)}
  <div class="field mk-note">
    <label class="field__label" for="mk-note-${m.index}">Line note (fitting changes, fabric lot, issues)</label>
    <textarea class="textarea" id="mk-note-${m.index}" data-note="${m.index}" rows="3" maxlength="${MAX_NOTE}">${esc(m.note)}</textarea>
  </div>
</article>`;
}

export function clientHTML(order, measureItems = null) {
  const c = order.client || {};
  const rows = measurementRows(c, measureItems);
  const facts = [
    ['Name', c.name], ['Email', c.email], ['Phone', c.phone], ['Usual size', c.size], ['Units', c.unit === 'in' ? 'inches' : 'cm'],
  ].filter(([, v]) => str(v));
  const table = rows.length
    ? `<div class="table-wrap"><table class="table mk-measure"><thead><tr><th>Measurement</th><th class="num">Value</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${esc(r.value)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="notice">This order carries no measurements. Ask the client to complete them on the Measure page before the pattern is cut.</p>';
  return `<dl class="summary mk-facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
${str(c.notes) ? `<p class="mk-client-notes"><strong>Client notes:</strong> ${esc(c.notes)}</p>` : ''}
${table}
<p class="field__hint">Client details are personal data: keep printed copies with the order and shred them when the order is closed.</p>`;
}

export function techPackHTML(order, measureItems = null) {
  const w = exportWardrobe(order, measureItems);
  const jewelry = (order.lines || []).filter((l) => l && l.kind === 'jewelry').length;
  const jewel = jewelry ? `<p>${jewelry} jewelry line${jewelry === 1 ? '' : 's'}: these go to the jewelry CAD pipeline (<code>jewelry/</code> in the repository), not to wardrobe.py.</p>` : '';
  if (!w) return `<p>This order has no apparel lines, so there are no tech packs to generate.</p>${jewel}`;
  return `<p>Tech packs (one per apparel line, with this client's options, colour, quantity and measurements applied) come from the repository's <code>wardrobe.py</code>. Download the input file, then run:</p>
<pre class="mk-cmd"><code>${w.commands.map(esc).join('\n')}</code></pre>
<p class="field__hint">This writes <code>out/orders/${esc(w.slug)}/order-sheet.html</code>, <code>order-summary.json</code> and one HTML tech pack per line; the second command turns them into PDFs. Measurements are sent in cm with their labels. Adjust the download path if your browser saves elsewhere.</p>
<p class="mk-actions"><button type="button" class="btn btn--soft" data-act="wardrobe">Download ${esc(w.name)}</button></p>
${jewel}`;
}

export function statusHTML(order) {
  const choices = statusChoices(order);
  const form = choices.length
    ? `<form class="mk-status-form stack" id="mk-status-form">
  <div class="field"><label class="field__label" for="mk-next">Move to</label>
    <select id="mk-next" class="select">${choices.map((c) => `<option value="${esc(c.status)}">${esc(c.label)}</option>`).join('')}</select></div>
  <div class="field"><label class="field__label" for="mk-status-note">Note for the client (optional)</label>
    <input id="mk-status-note" class="input" maxlength="500" placeholder="e.g. Fit block corrected: shoulders taken in 1 cm"></div>
  <button type="submit" class="btn btn--primary">Record update</button>
  <p class="field__error" id="mk-status-error" role="alert" hidden></p>
</form>`
    : '<p class="muted">This order is complete; there is no further status.</p>';
  return `<p>Now at <strong>${esc(STATUS_LABELS[order.status] || order.status)}</strong>.</p>
${timelineHTML(order)}
${form}
<h3 class="mk-sub">History</h3>
${historyHTML(order)}
<p class="field__hint">After recording an update, use <em>Export updated order</em> and send the file to the client; they open it on the order status page.</p>`;
}

export function savedHTML(list, currentNumber = '') {
  if (!list.length) return '<p class="muted">No orders opened here yet.</p>';
  return `<ul class="mk-saved">${list.map(({ order: o }) => {
    const cur = o.number === currentNumber;
    return `<li class="mk-saved__item${cur ? ' is-current' : ''}">
  <button type="button" class="btn btn--ghost btn--sm mk-saved__open" data-open="${esc(o.number)}"${cur ? ' aria-current="true"' : ''}>
    <span class="mk-saved__num">${esc(o.number)}</span>
    <span class="muted">${esc((o.client && o.client.name) || '')} · ${esc(STATUS_LABELS[o.status] || o.status)}</span>
  </button>
  <button type="button" class="btn btn--ghost btn--sm" data-forget="${esc(o.number)}" aria-label="Forget order ${esc(o.number)} in this browser">Forget</button>
</li>`;
  }).join('')}</ul>`;
}

/** The whole worksheet for one order. */
export function orderHTML(order, progress, cat, qcMap = {}, measureItems = null) {
  const c = order.client || {};
  const models = (order.lines || []).map((l, i) => lineModel(l, i, cat, qcMap, progress, measureItems, c));
  const done = models.reduce((s, m) => s + m.progress.done, 0);
  const total = models.reduce((s, m) => s + m.progress.total, 0);
  const created = formatDate(order.createdAt);
  return `<div class="mk-head">
  <p class="eyebrow">Maker worksheet</p>
  <h2 class="mk-number">${esc(order.number)}</h2>
  <p class="muted">For ${esc(c.name)}${created ? ` · requested ${esc(created)}` : ''} · ${models.length} line${models.length === 1 ? '' : 's'} · status <strong>${esc(STATUS_LABELS[order.status] || order.status)}</strong> · checklist <strong id="mk-total">${done}/${total}</strong></p>
  <div class="btn-row mk-toolbar">
    <button type="button" class="btn" data-act="print">Print worksheet</button>
    <button type="button" class="btn btn--primary" data-act="export-order">Export updated order</button>
    <button type="button" class="btn" data-act="export-progress">Export maker file</button>
  </div>
</div>
<div class="split mk-grid">
  <div class="stack">
    <section aria-labelledby="mk-lines-title" class="stack">
      <h2 id="mk-lines-title" class="mk-h2">Lines</h2>
      ${models.map(lineHTML).join('')}
    </section>
  </div>
  <div class="stack">
    <section class="card card--panel" aria-labelledby="mk-client-title">
      <h2 id="mk-client-title" class="mk-h2">Client and measurements</h2>
      ${clientHTML(order, measureItems)}
    </section>
    <section class="card card--panel mk-noprint" aria-labelledby="mk-status-title">
      <h2 id="mk-status-title" class="mk-h2">Status</h2>
      ${statusHTML(order)}
    </section>
    <section class="card card--panel mk-noprint" aria-labelledby="mk-tp-title">
      <h2 id="mk-tp-title" class="mk-h2">Tech packs</h2>
      ${techPackHTML(order, measureItems)}
    </section>
  </div>
</div>
<p class="notice notice--estimate">${esc(ESTIMATE_NOTE)} Any price in the order file is the client's estimate, not a maker quote.</p>`;
}

// ---------- browser ----------

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch {
    return fallback;
  }
}

/**
 * QC lists per piece id. Uses piece.qc from the catalogue when the build
 * carries it, else tries the piece file next to the store (../apparel/pieces/
 * when the repository is served as a whole). Missing files just mean the
 * generic list.
 */
export async function loadQc(order, cat, fetchJSON = getJSON, base = '../apparel/pieces/') {
  const ids = [...new Set((order.lines || []).filter((l) => l && l.kind === 'apparel').map((l) => l.id))];
  const out = {};
  await Promise.all(ids.map(async (id) => {
    const p = cat && cat.get ? cat.get(id) : null;
    if (p && Array.isArray(p.qc) && p.qc.length) { out[id] = pieceQc(p); return; }
    if (!safePieceId(id)) return;
    const file = await fetchJSON(`${base}${encodeURIComponent(id)}.json`, null);
    if (file && str(file.id) === id) out[id] = pieceQc(file);
  }));
  return out;
}

function storageOrNull() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function download(name, text, doc) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const store = storageOrNull();
  const raw = await getJSON('data/catalog.json', null);
  const cat = loadCatalog(raw || {});
  const measureItems = cat.measure && Array.isArray(cat.measure.items) ? cat.measure.items : null;
  const status = $('#mk-status');
  const view = $('#mk-view');
  const savedBox = $('#mk-saved');
  const input = $('#mk-file');
  const drop = $('#mk-drop');
  const errBox = $('#mk-error');
  let current = null; // {order, progress, qc, models}

  const showError = (msg) => { errBox.textContent = msg; errBox.hidden = !msg; };
  const renderSaved = () => { setHTML(savedBox, savedHTML(loadSaved(store), current ? current.order.number : '')); };
  const persist = () => {
    const res = saveEntry(store, current.order, current.progress);
    renderSaved();
    return res;
  };

  async function show(order, progress, { scroll = true } = {}) {
    const qc = await loadQc(order, cat);
    current = { order, progress: progress || createProgress(order), qc };
    render();
    status.textContent = `Showing order ${order.number} (${STATUS_LABELS[order.status]}).`;
    try {
      const u = new URL(globalThis.location.href);
      u.searchParams.delete('order');
      u.hash = `order=${encodeURIComponent(order.number)}`;
      globalThis.history?.replaceState(null, '', u);
    } catch { /* file:// */ }
    if (scroll) view.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    setHTML(view, orderHTML(current.order, current.progress, cat, current.qc, measureItems));
    view.hidden = false;
    renderSaved();
  }

  function refreshCounts() {
    const models = (current.order.lines || []).map((l, i) => lineModel(l, i, cat, current.qc, current.progress, measureItems, current.order.client));
    let done = 0; let total = 0;
    for (const m of models) {
      done += m.progress.done; total += m.progress.total;
      const el = view.querySelector(`[data-pct="${m.index}"]`);
      if (el) el.textContent = `${m.progress.done}/${m.progress.total}`;
    }
    const t = view.querySelector('#mk-total');
    if (t) t.textContent = `${done}/${total}`;
  }

  const keyAt = (i) => {
    const l = current && current.order.lines[Number(i)];
    return l ? lineKey(l) : null;
  };

  async function openFile(file) {
    if (!file) return;
    showError('');
    if (file.size > MAX_FILE_BYTES) { showError('That file is too large to be an order file.'); return; }
    let text = '';
    try { text = await file.text(); } catch { showError('That file could not be read.'); return; }
    const { order, progress, problems } = parseMakerFile(text);
    if (!order) {
      showError(`That is not a Petal & Wing order or maker file: ${problems.slice(0, 3).join('; ')}.`);
      usage.count('maker:bad_file');
      return;
    }
    usage.count('maker:open_file');
    const res = saveEntry(store, order, progress || (loadSaved(store).find((e) => e.order.number === order.number) || {}).progress || createProgress(order));
    await show(res.entry.order, res.entry.progress);
    if (res.kept === 'older') status.textContent += ' This browser already had a newer status for this order, so that is kept.';
    if (!res.saved) status.textContent += ' This browser is not saving, so export your work before closing the tab.';
  }

  input.addEventListener('change', () => { openFile(input.files && input.files[0]); input.value = ''; });
  if (drop) {
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
      openFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
  }

  savedBox.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    const forget = e.target.closest('[data-forget]');
    if (open) {
      const entry = loadSaved(store).find((x) => x.order.number === open.dataset.open);
      if (entry) show(entry.order, entry.progress);
    } else if (forget) {
      const n = forget.dataset.forget;
      if (globalThis.confirm && !globalThis.confirm(`Forget order ${n} and its checklist in this browser? Export the maker file first if you need it.`)) return;
      removeSaved(store, n);
      if (current && current.order.number === n) { current = null; view.hidden = true; setHTML(view, ''); status.textContent = `Order ${n} removed from this browser.`; }
      renderSaved();
    }
  });

  view.addEventListener('change', (e) => {
    const box = e.target.closest('input[data-check]');
    if (!box || !current) return;
    const key = keyAt(box.dataset.line);
    if (!key) return;
    current.progress = toggleCheck(current.progress, key, box.dataset.check, box.checked, new Date());
    persist();
    refreshCounts();
  });

  let noteTimer = null;
  view.addEventListener('input', (e) => {
    const ta = e.target.closest('textarea[data-note]');
    if (!ta || !current) return;
    const key = keyAt(ta.dataset.note);
    if (!key) return;
    current.progress = setNote(current.progress, key, ta.value, new Date());
    clearTimeout(noteTimer);
    noteTimer = setTimeout(persist, 400);
  });

  view.addEventListener('submit', (e) => {
    if (e.target.id !== 'mk-status-form' || !current) return;
    e.preventDefault();
    const to = $('#mk-next').value;
    const note = $('#mk-status-note').value;
    const { order, error } = applyStatus(current.order, to, { now: new Date(), note });
    const errEl = $('#mk-status-error');
    if (error) { errEl.textContent = `Could not record that update: ${error}.`; errEl.hidden = false; return; }
    current.order = order;
    persist();
    usage.count('maker:status');
    render();
    status.textContent = `Recorded: ${STATUS_LABELS[order.status]}. Export the updated order and send it to the client.`;
  });

  view.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || !current) return;
    const act = btn.dataset.act;
    if (act === 'print') { usage.count('maker:print'); globalThis.print?.(); return; }
    let out = null;
    if (act === 'export-order') out = exportOrder(current.order);
    else if (act === 'export-progress') out = exportProgress(current.order, current.progress);
    else if (act === 'wardrobe') out = exportWardrobe(current.order, measureItems);
    if (!out) return;
    usage.count(`maker:${act}`);
    download(out.name, out.text, doc);
    status.textContent = `Downloaded ${out.name}.`;
  });

  const saved = loadSaved(store);
  const wanted = (() => {
    try {
      const u = new URL(globalThis.location.href);
      return new URLSearchParams(u.hash.slice(1)).get('order') || u.searchParams.get('order');
    } catch { return null; }
  })();
  const pick = saved.find((e) => e.order.number === wanted) || saved[0];
  renderSaved();
  if (pick) await show(pick.order, pick.progress, { scroll: false });
  else status.textContent = 'Open an order file to start a worksheet.';
  if (!raw) status.textContent += ' The catalogue could not be loaded, so piece names and options may show as codes.';
}

if (typeof document !== 'undefined' && document.getElementById('mk-view')) {
  init().catch(() => {
    const s = document.getElementById('mk-status');
    if (s) s.textContent = 'Something went wrong loading this page. Please refresh.';
  });
}
