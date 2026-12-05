// Account page: a local-first profile. Nothing here talks to a server.
//
// What it shows, all read from this browser's localStorage:
// - client details (the same record the cart's checkout form uses, pw.checkout.v1)
// - the measurement profile (pw.measure.v1) as a summary, with "your figure":
//   the custom body model the measure page draws from the client's own
//   shoulder, bust, waist and hip, plus a link back to edit
// - wardrobe plans: the working plan (pw.plan.v1) and named copies saved here
//   (pw.plans.v1), which can be opened again in the planner
// - past order files (pw.orders.v1): order files the client adds here, or that
//   the cart records with recordOrder() when it downloads one
// - export all data as one JSON file, import it back, and delete everything
//
// Pure helpers are exported for Node tests (js/account.test.mjs); the DOM part
// runs only in a browser. Stored and catalogue text reaches the DOM only
// through esc() or textContent.

import { loadCatalog } from '../lib/catalog.mjs';
import { loadLines, countUnits } from '../lib/cart.mjs';
import {
  loadProfile, normalizeProfile, completeness, formatValue,
} from '../lib/measurements.mjs';
import {
  validateOrder, orderFileName, parseOrderNumber, STATUS_LABELS, ESTIMATE_NOTE,
} from '../lib/order.mjs';
import { DEFAULT_DEPOSIT_PCT } from '../lib/pricing.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { loadClient, saveClient } from './cart.js';
import { figureSVG, figureGeometry } from './measure.js';
import {
  loadPlan, savePlan, summarize, normalizeAnswers, MAX_SIZE, STORAGE_KEY as PLAN_KEY,
} from './plan.js';
import { formatRange } from './shop.js';
import { setDisplay } from '../lib/money.mjs';

export const ORDERS_KEY = 'pw.orders.v1';
export const PLANS_KEY = 'pw.plans.v1';
export const MAX_ORDERS = 50;
export const MAX_PLANS = 20;
/** Largest import file accepted, in characters (localStorage holds about 5 MB). */
export const MAX_IMPORT = 4_000_000;
export const EXPORT_KIND = 'petal-and-wing.local-data';
export const EXPORT_VERSION = 1;
/** Keys this store writes. Every key starts with "pw."; KEY_RE is what import accepts. */
export const KEY_RE = /^pw\.[a-z0-9][a-z0-9._-]{0,40}$/;
/** Kept by "Delete all": it records a choice not to be counted, and removing it would switch counting back on. */
export const KEEP_ON_DELETE = new Set([usage.OPT_OUT_KEY]);

export const LOCAL_NOTE =
  'Everything on this page is stored in this browser only (localStorage). There is no account on a server: nothing here is sent anywhere until you send an order file yourself. Clearing your browser data, or using another browser or device, means it is not there. Export a copy to keep it or move it.';

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

function readJSON(storage, key, fallback) {
  try {
    const raw = storage && storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(storage, key, value) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- orders

/**
 * The order inside a file the cart downloads: either an order, or a
 * wardrobe.py file with the order under `order`. Null when it is not a valid
 * Petal & Wing order.
 */
export function extractOrder(json) {
  if (!isObj(json)) return null;
  const o = isObj(json.order) ? json.order : json;
  return validateOrder(o).length ? null : o;
}

/** Saved order records [{number, savedAt, file}], newest first. Bad entries are dropped. Never throws. */
export function loadOrders(storage) {
  const list = readJSON(storage, ORDERS_KEY, []);
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const r of list) {
    if (!isObj(r)) continue;
    const order = extractOrder(r.file);
    if (!order || seen.has(order.number)) continue;
    seen.add(order.number);
    out.push({ number: order.number, savedAt: str(r.savedAt) || order.createdAt, file: r.file });
  }
  return out.sort((a, b) => (orderOf(b).createdAt || '').localeCompare(orderOf(a).createdAt || '')).slice(0, MAX_ORDERS);
}

const orderOf = (rec) => extractOrder(rec.file) || {};

/**
 * Keep an order file in this browser (the cart can call this when it downloads
 * one). The same order number replaces the earlier copy. Returns
 * {ok, number, reason}.
 */
export function recordOrder(storage, file, now = new Date()) {
  const order = extractOrder(file);
  if (!order) return { ok: false, number: '', reason: 'This is not a Petal & Wing order file.' };
  const rest = loadOrders(storage).filter((r) => r.number !== order.number);
  const list = [{ number: order.number, savedAt: new Date(now).toISOString(), file }, ...rest].slice(0, MAX_ORDERS);
  const ok = writeJSON(storage, ORDERS_KEY, list);
  return { ok, number: order.number, reason: ok ? '' : 'This browser is not saving data (private window or blocked storage).' };
}

export function removeOrder(storage, number) {
  return writeJSON(storage, ORDERS_KEY, loadOrders(storage).filter((r) => r.number !== number));
}

/** What the page shows for one order record. */
export function orderView(rec, cat = null) {
  const o = orderOf(rec);
  const lines = Array.isArray(o.lines) ? o.lines : [];
  const names = lines.map((l) => {
    const p = cat && cat.get ? cat.get(l.id) : null;
    const name = p ? p.name || p.title || l.id : l.id;
    return l.qty > 1 ? `${name} × ${l.qty}` : name;
  });
  const price = o.totals && Array.isArray(o.totals.price) ? o.totals.price : null;
  return {
    number: o.number,
    date: str(o.createdAt).slice(0, 10),
    status: STATUS_LABELS[o.status] || o.status,
    units: lines.reduce((n, l) => n + (Number(l.qty) || 0), 0),
    names,
    price: price ? formatRange(price) : '',
    filename: orderFileName(o),
  };
}

// ---------------------------------------------------------------- plans

/** Saved plan copies [{id, name, savedAt, answers, items: [{id, colour}]}]. Never throws. */
export function loadSavedPlans(storage) {
  const list = readJSON(storage, PLANS_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter((p) => isObj(p) && str(p.id) && Array.isArray(p.items)).slice(0, MAX_PLANS).map((p) => ({
    id: str(p.id).slice(0, 40),
    name: str(p.name).slice(0, 80) || 'Wardrobe plan',
    savedAt: str(p.savedAt),
    answers: normalizeAnswers(p.answers),
    items: p.items.slice(0, MAX_SIZE)
      .map((it) => ({ id: str(it && it.id).slice(0, 120), colour: str(it && it.colour).slice(0, 120) }))
      .filter((it) => it.id),
  }));
}

/** Save a named copy of the working plan. Returns the copy, or null when there is no plan or storage refused. */
export function savePlanCopy(storage, plan, name = '', now = new Date()) {
  if (!plan || !Array.isArray(plan.items) || !plan.items.length) return null;
  const at = new Date(now).toISOString();
  const copy = {
    id: `p${new Date(now).getTime().toString(36)}`,
    name: str(name).slice(0, 80) || `Plan of ${plan.items.length} pieces, ${at.slice(0, 10)}`,
    savedAt: at,
    answers: normalizeAnswers(plan.answers),
    items: plan.items.map(({ id, colour }) => ({ id, colour: colour || '' })),
  };
  const list = [copy, ...loadSavedPlans(storage).filter((p) => p.id !== copy.id)].slice(0, MAX_PLANS);
  return writeJSON(storage, PLANS_KEY, list) ? copy : null;
}

export function removeSavedPlan(storage, id) {
  return writeJSON(storage, PLANS_KEY, loadSavedPlans(storage).filter((p) => p.id !== id));
}

/** Make a saved copy the working plan the planner opens. */
export function openSavedPlan(storage, id) {
  const p = loadSavedPlans(storage).find((x) => x.id === id);
  if (!p) return false;
  return savePlan(storage, { answers: p.answers, items: p.items });
}

// ---------------------------------------------------------------- measurements

/**
 * Summary of the measurement profile against every item in the guide.
 * Returns {profile, filled, needed, pct, rows: [{id, label, value}], updated, hasAny, personal}.
 */
export function measureSummary(profile, measure) {
  const p = normalizeProfile(profile);
  const items = measure && Array.isArray(measure.items) ? measure.items.filter((i) => i && i.id) : [];
  const c = completeness(p, items);
  const known = new Set(items.map((i) => i.id));
  const rows = items.filter((i) => i.id in p.values).map((i) => ({ id: i.id, label: i.label || i.id, value: formatValue(p.values[i.id], p.units) }));
  for (const [id, v] of Object.entries(p.values)) if (!known.has(id)) rows.push({ id, label: id, value: formatValue(v, p.units) });
  return {
    profile: p,
    filled: c.filled,
    needed: c.needed,
    pct: c.pct,
    rows,
    updated: p.updatedAt ? p.updatedAt.slice(0, 10) : '',
    hasAny: Object.keys(p.values).length > 0,
    personal: figureGeometry(p.values).personal,
  };
}

// ---------------------------------------------------------------- export, import, delete

/** Every "pw." key in storage (uses length/key() when the storage has them, else the known keys). */
export function storeKeys(storage) {
  const keys = new Set();
  try {
    if (storage && typeof storage.key === 'function' && Number.isFinite(storage.length)) {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (typeof k === 'string' && k.startsWith('pw.')) keys.add(k);
      }
    }
  } catch { /* blocked storage */ }
  for (const k of KNOWN_KEYS) {
    try { if (storage && storage.getItem(k) != null) keys.add(k); } catch { /* ignore */ }
  }
  return [...keys].sort();
}

export const KNOWN_KEYS = [
  'pw.cart.v1', 'pw.measure.v1', 'pw.checkout.v1', PLAN_KEY, PLANS_KEY, ORDERS_KEY,
  usage.STORAGE_KEY, usage.OPT_OUT_KEY,
];

/** All of this store's data as one object, ready to download. */
export function exportAll(storage, now = new Date()) {
  const data = {};
  const rawKeys = [];
  for (const k of storeKeys(storage)) {
    let raw = null;
    try { raw = storage.getItem(k); } catch { raw = null; }
    if (raw == null) continue;
    try { data[k] = JSON.parse(raw); } catch { data[k] = raw; rawKeys.push(k); }
  }
  return {
    kind: EXPORT_KIND,
    version: EXPORT_VERSION,
    exportedAt: new Date(now).toISOString(),
    note: 'Petal & Wing data from one browser: cart, measurements, details, plans and order files. Keep it private: it holds your measurements and contact details.',
    data,
    rawKeys,
  };
}

/** The stored text for one exported value (raw keys were not JSON in storage). */
function storedText(k, v, rawKeys) {
  return rawKeys.includes(k) && typeof v === 'string' ? v : JSON.stringify(v);
}

/** File name for the export. */
export function exportFileName(now = new Date()) {
  return `petal-and-wing-my-data-${new Date(now).toISOString().slice(0, 10)}.json`;
}

/**
 * Check an export before importing it. Accepts text or a parsed object.
 * Returns {ok, entries: [[key, jsonText]], skipped: [key], error}.
 * Only "pw." keys are taken; each value is re-serialised from parsed JSON,
 * and each page's own loader normalises it again on read.
 */
export function parseImport(input) {
  const fail = (error) => ({ ok: false, entries: [], skipped: [], error });
  let obj = input;
  if (typeof input === 'string') {
    if (input.length > MAX_IMPORT) return fail('That file is too large to be a Petal & Wing export.');
    try { obj = JSON.parse(input); } catch { return fail('That file is not readable JSON.'); }
  }
  if (!isObj(obj) || obj.kind !== EXPORT_KIND || !isObj(obj.data)) {
    if (extractOrder(obj)) return fail('That is an order file, not a full export. Add it under "Past orders" instead.');
    return fail('That file is not a Petal & Wing data export.');
  }
  if (Number(obj.version) > EXPORT_VERSION) return fail('That export comes from a newer version of the store. Refresh the page and try again.');
  const entries = [];
  const skipped = [];
  const rawKeys = Array.isArray(obj.rawKeys) ? obj.rawKeys.filter((k) => typeof k === 'string') : [];
  for (const [k, v] of Object.entries(obj.data)) {
    if (!KEY_RE.test(k) || v === undefined) { skipped.push(k); continue; }
    const text = storedText(k, v, rawKeys);
    if (typeof text !== 'string' || text.length > MAX_IMPORT) { skipped.push(k); continue; }
    entries.push([k, text]);
  }
  if (!entries.length) return fail('That export holds no data.');
  return { ok: true, entries, skipped, error: '' };
}

/**
 * Write an import. mode 'replace' (default) deletes this browser's data first
 * so the result matches the file; 'merge' only overwrites the keys the file has.
 * Returns {ok, written: [key], error}.
 */
export function applyImport(storage, parsed, { mode = 'replace' } = {}) {
  if (!parsed || !parsed.ok) return { ok: false, written: [], error: (parsed && parsed.error) || 'Nothing to import.' };
  if (!storage) return { ok: false, written: [], error: 'This browser is not saving data (private window or blocked storage).' };
  const backup = exportAll(storage);
  try {
    if (mode === 'replace') deleteAll(storage, { keep: new Set() });
    const written = [];
    for (const [k, text] of parsed.entries) { storage.setItem(k, text); written.push(k); }
    return { ok: true, written, error: '' };
  } catch {
    // Put back what was there (quota errors land here).
    try {
      deleteAll(storage, { keep: new Set() });
      for (const [k, v] of Object.entries(backup.data)) storage.setItem(k, storedText(k, v, backup.rawKeys));
    } catch { /* best effort */ }
    return { ok: false, written: [], error: 'The import did not fit in this browser’s storage. Nothing was changed.' };
  }
}

/** Remove every "pw." key except those in `keep`. Returns the removed keys. */
export function deleteAll(storage, { keep = KEEP_ON_DELETE } = {}) {
  const removed = [];
  for (const k of storeKeys(storage)) {
    if (keep.has(k)) continue;
    try { storage.removeItem(k); removed.push(k); } catch { /* ignore */ }
  }
  return removed;
}

// ---------------------------------------------------------------- HTML pieces

export function measureHTML(sum) {
  if (!sum.hasAny) {
    return `<div class="empty"><h3>No measurements yet</h3>
<p>The guided session takes about fifteen minutes with a friend and a soft tape.</p>
<a class="btn btn--primary" href="measure.html">Start measuring</a></div>`;
  }
  const fig = figureSVG('', sum.profile.values);
  const shaped = sum.personal.length
    ? `Shaped by your ${sum.personal.join(', ').replace(/_/g, ' ')}.`
    : 'Add shoulder, bust, waist and hip to shape it to you.';
  const rows = sum.rows.map((r) => `<li><span class="ac-kv__k">${esc(r.label)}</span><span class="ac-kv__v num">${esc(r.value)}</span></li>`).join('');
  return `<div class="ac-measure">
<figure class="ac-figure">${fig}<figcaption>Your figure: a guide drawn from your measurements, not a fitting. ${esc(shaped)}</figcaption></figure>
<div>
<p><strong>${sum.filled} of ${sum.needed}</strong> measurements given${sum.updated ? `, last changed ${esc(sum.updated)}` : ''}.${sum.profile.name ? ` Profile name: ${esc(sum.profile.name)}.` : ''}</p>
<div class="ac-meter" role="img" aria-label="${sum.pct}% of measurements given"><span style="width:${Math.max(0, Math.min(100, sum.pct))}%"></span></div>
<details class="ac-details"><summary>Show your measurements (${sum.rows.length})</summary><ul class="ac-kv">${rows}</ul></details>
<div class="btn-row"><a class="btn btn--primary" href="measure.html?all=1">Edit measurements</a></div>
</div></div>`;
}

export function planHTML(plan, sum) {
  if (!plan || !plan.items.length) {
    return `<p>No working plan in this browser yet.</p><a class="btn btn--soft" href="plan.html">Plan a wardrobe</a>`;
  }
  return `<p><strong>${plan.items.length}</strong> pieces in your working plan${sum && sum.totals ? `, estimated <span class="num">${esc(formatRange(sum.totals.price))}</span> <span class="badge badge--estimate">Estimate</span>` : ''}.</p>
<div class="btn-row"><a class="btn btn--soft" href="plan.html">Open in the planner</a>
<button class="btn" type="button" data-act="plan-save">Save a copy</button></div>`;
}

export function savedPlansHTML(list) {
  if (!list.length) return '<p class="muted">No saved copies. "Save a copy" keeps this plan while you try another.</p>';
  return `<ul class="ac-list">${list.map((p) => `<li class="ac-item" data-id="${esc(p.id)}">
<div class="ac-item__main"><p class="ac-item__title">${esc(p.name)}</p><p class="ac-item__meta">${p.items.length} pieces · saved ${esc(p.savedAt.slice(0, 10))}</p></div>
<div class="btn-row"><button class="btn btn--sm" type="button" data-act="plan-open">Open</button>
<button class="btn btn--sm btn--ghost" type="button" data-act="plan-remove" aria-label="Remove ${esc(p.name)}">Remove</button></div></li>`).join('')}</ul>`;
}

export function ordersHTML(views) {
  if (!views.length) return '<p class="muted">No order files kept here yet. When you request a quote, the cart downloads an order file; add it here to keep a copy with your profile.</p>';
  return `<ul class="ac-list">${views.map((v) => `<li class="ac-item" data-number="${esc(v.number)}">
<div class="ac-item__main"><p class="ac-item__title num">${esc(v.number)}</p>
<p class="ac-item__meta">${esc(v.date)} · ${v.units} piece${v.units === 1 ? '' : 's'} · ${esc(v.status)} (as of the file)${v.price ? ` · <span class="num">${esc(v.price)}</span> estimate` : ''}</p>
<p class="ac-item__meta">${esc(v.names.slice(0, 6).join(', '))}${v.names.length > 6 ? ` and ${v.names.length - 6} more` : ''}</p></div>
<div class="btn-row"><button class="btn btn--sm" type="button" data-act="order-download">Download</button>
<button class="btn btn--sm btn--ghost" type="button" data-act="order-remove" aria-label="Remove order ${esc(v.number)}">Remove</button></div></li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- browser

function storageOrNull() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch {
    return fallback;
  }
}

function download(filename, data, doc) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('no file')); return; }
    if (file.size > MAX_IMPORT) { reject(new Error('too large')); return; }
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error || new Error('read failed'));
    r.readAsText(file);
  });
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const store = storageOrNull();
  const [raw, config] = await Promise.all([getJSON('data/catalog.json', null), getJSON('config.json', {})]);
  setDisplay(config);
  const cat = raw ? loadCatalog(raw) : null;
  const markup = typeof config.markup === 'number' ? config.markup : null;
  const depositPct = typeof config.depositPct === 'number' ? config.depositPct : DEFAULT_DEPOSIT_PCT;
  const status = $('#ac-status');
  const say = (t) => { status.textContent = t; };

  $('#ac-local-note').textContent = LOCAL_NOTE;
  if (!store) {
    $('#ac-storage-warning').hidden = false;
  }

  // Client details
  const form = $('#ac-client');
  const fields = ['name', 'email', 'phone', 'notes'].reduce((o, k) => ({ ...o, [k]: $(`#ac-${k}`) }), {});
  function fillClient() {
    const c = loadClient(store);
    for (const k of Object.keys(fields)) fields[k].value = c[k] || '';
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const prev = loadClient(store);
    const next = { ...prev, ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])) };
    const email = str(next.email);
    const err = $('#ac-email-error');
    const bad = email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    err.hidden = !bad;
    err.textContent = bad ? 'That email address looks incomplete.' : '';
    fields.email.setAttribute('aria-invalid', bad ? 'true' : 'false');
    if (bad) { fields.email.focus(); return; }
    say(saveClient(store, next) ? 'Details saved in this browser.' : 'This browser is not saving data, so your details were not kept.');
    usage.count('account:save_details');
  });

  function renderMeasure() {
    const box = $('#ac-measure');
    if (!cat || !cat.measure) { setHTML(box, '<p>The measurement guide could not load. Please refresh the page.</p>'); return; }
    setHTML(box, measureHTML(measureSummary(loadProfile(store), cat.measure)));
  }

  let plan = null;
  function renderPlans() {
    plan = cat ? loadPlan(store, cat) : null;
    let sum = null;
    if (plan && plan.items.length) {
      try { sum = summarize(cat, plan, { env: cat.env, markup, depositPct }); } catch { sum = null; }
    }
    setHTML($('#ac-plan'), planHTML(plan, sum));
    setHTML($('#ac-plans'), savedPlansHTML(loadSavedPlans(store)));
  }

  function renderOrders() {
    setHTML($('#ac-orders'), ordersHTML(loadOrders(store).map((r) => orderView(r, cat))));
    $('#ac-estimate-note').textContent = ESTIMATE_NOTE;
  }

  function renderCart() {
    const n = (() => { try { return countUnits(loadLines(store)); } catch { return 0; } })();
    $('#ac-cart').textContent = n ? `${n} piece${n === 1 ? '' : 's'} in your cart.` : 'Your cart is empty.';
  }

  function renderAll() {
    fillClient();
    renderMeasure();
    renderPlans();
    renderOrders();
    renderCart();
  }

  doc.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'plan-save') {
      const name = globalThis.prompt ? globalThis.prompt('Name this copy (optional)', '') : '';
      if (name === null) return;
      const copy = savePlanCopy(store, plan, name || '');
      say(copy ? `Saved a copy: ${copy.name}.` : 'The copy could not be saved in this browser.');
      if (copy) usage.count('account:plan_copy');
      renderPlans();
    } else if (act === 'plan-open') {
      const id = b.closest('[data-id]').dataset.id;
      if (plan && plan.items.length && globalThis.confirm
        && !globalThis.confirm('This replaces your working plan. Save a copy of it first if you want to keep it. Continue?')) return;
      if (openSavedPlan(store, id)) { usage.count('account:plan_open'); globalThis.location.href = 'plan.html'; } else say('That plan could not be opened.');
    } else if (act === 'plan-remove') {
      const id = b.closest('[data-id]').dataset.id;
      if (globalThis.confirm && !globalThis.confirm('Remove this saved plan from this browser?')) return;
      removeSavedPlan(store, id);
      say('Saved plan removed.');
      renderPlans();
    } else if (act === 'order-download') {
      const n = b.closest('[data-number]').dataset.number;
      const rec = loadOrders(store).find((r) => r.number === n);
      if (rec) download(orderFileName(orderOf(rec)), rec.file, doc);
    } else if (act === 'order-remove') {
      const n = b.closest('[data-number]').dataset.number;
      if (globalThis.confirm && !globalThis.confirm(`Remove order ${n} from this browser? Download it first if you need it.`)) return;
      removeOrder(store, n);
      say(`Order ${n} removed from this browser.`);
      renderOrders();
    }
  });

  $('#ac-order-file').addEventListener('change', async (e) => {
    const input = e.target;
    const files = [...(input.files || [])];
    const msgs = [];
    for (const f of files) {
      try {
        const res = recordOrder(store, JSON.parse(await readFile(f)));
        msgs.push(res.ok ? `Kept order ${res.number}.` : `${f.name}: ${res.reason}`);
      } catch {
        msgs.push(`${f.name}: not a readable order file.`);
      }
    }
    input.value = '';
    say(msgs.join(' '));
    usage.count('account:order_add');
    renderOrders();
  });

  $('#ac-export').addEventListener('click', () => {
    const now = new Date();
    download(exportFileName(now), exportAll(store, now), doc);
    say('Your data file is downloading. It holds your measurements and contact details: keep it somewhere private.');
    usage.count('account:export');
  });

  $('#ac-import-file').addEventListener('change', async (e) => {
    const input = e.target;
    const f = input.files && input.files[0];
    input.value = '';
    if (!f) return;
    let parsed;
    try { parsed = parseImport(await readFile(f)); } catch { parsed = { ok: false, error: 'That file could not be read.' }; }
    if (!parsed.ok) { say(parsed.error); return; }
    const mode = $('#ac-import-merge').checked ? 'merge' : 'replace';
    if (mode === 'replace' && globalThis.confirm
      && !globalThis.confirm('Importing replaces the Petal & Wing data in this browser with the file. Continue?')) return;
    const res = applyImport(store, parsed, { mode });
    say(res.ok
      ? `Imported ${res.written.length} item${res.written.length === 1 ? '' : 's'}${parsed.skipped.length ? ` (skipped ${parsed.skipped.length} unknown)` : ''}.`
      : res.error);
    globalThis.dispatchEvent?.(new Event('pw:cart'));
    renderAll();
  });

  $('#ac-delete').addEventListener('click', () => {
    if (globalThis.confirm && !globalThis.confirm('Delete your cart, measurements, details, plans and kept order files from this browser? This cannot be undone. Export a copy first if you want one.')) return;
    const removed = deleteAll(store);
    globalThis.dispatchEvent?.(new Event('pw:cart'));
    say(removed.length ? 'Deleted. Nothing from Petal & Wing is left in this browser except your choice about usage counting, if you made one.' : 'There was nothing to delete.');
    renderAll();
  });

  globalThis.addEventListener('storage', (e) => {
    if (!e.key || e.key.startsWith('pw.')) renderAll();
  });

  renderAll();
  if (!raw) say('The catalogue could not be loaded, so plan estimates and piece names are missing. Please refresh the page.');
  usage.count('account:view');
}

if (typeof document !== 'undefined' && document.getElementById('ac-client')) {
  init().catch(() => {
    const s = document.getElementById('ac-status');
    if (s) s.textContent = 'Something went wrong loading your profile. Please refresh the page.';
  });
}
