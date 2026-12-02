// Cart model: pure logic plus persistence through an injectable storage.
// Works in the browser and in Node. No DOM.
//
// A line is {key, kind: 'apparel'|'jewelry', id, options, colour, qty, route}.
// `key` is derived from everything except qty, so adding an identical
// configuration merges into the existing line (qty adds up), and an update
// that makes two lines identical merges them too.
//
// Storage: anything with getItem/setItem/removeItem (localStorage in the
// browser). Every access is wrapped in try/catch: private windows, blocked
// site data or a full quota fall back to an in-memory cart that still works
// for the session. The cart lives only in the visitor's browser until they
// send an order.
//
// Totals: apparel lines are priced with store/lib/pricing.mjs (orderTotals,
// an exact port of wardrobe.py). Jewelry has no shared pricing module yet, so
// a jewelry line is priced by an injected `jewelryPrice(line, piece)` that
// returns a per-unit [low, high], or by a per-unit `estimate: [low, high]`
// stored on the line by the jewelry configurator. Lines that cannot be
// priced are reported in `unpriced` and left out of the sums. All totals are
// planning estimates until a maker quotes; pages must say so.

import { orderTotals, DEFAULT_DEPOSIT_PCT, DEFAULT_MARKUP, orderLevel } from './pricing.mjs';

export const STORAGE_KEY = 'pw.cart.v1';
export const KINDS = ['apparel', 'jewelry'];
export const DEFAULT_ROUTE = 'mtm_factory';
export const MAX_QTY = 99;

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** Clamp to an integer in 1..MAX_QTY. Non-numbers become 1. */
export function clampQty(q) {
  const n = Math.floor(Number(q));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_QTY);
}

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']); // never copied into a dictionary

/** Options as a plain {string: string} object with sorted keys; empty values dropped. */
function normOptions(o) {
  if (!isObj(o)) return {};
  const out = {};
  for (const k of Object.keys(o).sort()) {
    const v = o[k];
    if (v == null || v === '') continue;
    const sk = str(k);
    if (!sk || BAD_KEYS.has(sk)) continue;
    out[sk] = typeof v === 'number' || typeof v === 'boolean' ? v : str(v);
  }
  return out;
}

function normEstimate(e) {
  if (!Array.isArray(e) || e.length !== 2) return null;
  const lo = Number(e[0]), hi = Number(e[1]);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo < 0 || hi < lo) return null;
  return [lo, hi];
}

const enc = (v) => encodeURIComponent(String(v));

/** Deterministic identity key for a configuration (qty excluded). */
export function lineKey({ kind, id, options, colour, route }) {
  const opts = normOptions(options);
  const optPart = Object.keys(opts).map((k) => `${enc(k)}=${enc(opts[k])}`).join(',');
  return [enc(kind), enc(id), enc(route || ''), enc(colour || ''), optPart].join('|');
}

/**
 * Normalise anything line-shaped into a valid line, or return null.
 * Unknown fields are dropped, except a jewelry `estimate` ([low, high] per unit).
 */
export function normalizeLine(raw) {
  if (!isObj(raw)) return null;
  const kind = str(raw.kind) || 'apparel';
  if (!KINDS.includes(kind)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const options = normOptions(raw.options);
  const colour = str(raw.colour ?? raw.color);
  const route = str(raw.route) || (kind === 'apparel' ? DEFAULT_ROUTE : '');
  const line = { key: '', kind, id, options, colour, qty: clampQty(raw.qty ?? 1), route };
  if (kind === 'jewelry') {
    const est = normEstimate(raw.estimate);
    if (est) line.estimate = est;
  }
  line.key = lineKey(line);
  return line;
}

/** Merge lines that share a key (qty adds, capped at MAX_QTY). Keeps first-seen order. */
export function mergeIdentical(lines) {
  const out = [];
  const at = new Map();
  for (const raw of lines || []) {
    const ln = normalizeLine(raw);
    if (!ln) continue;
    if (at.has(ln.key)) {
      const prev = out[at.get(ln.key)];
      prev.qty = clampQty(prev.qty + ln.qty);
      if (!prev.estimate && ln.estimate) prev.estimate = ln.estimate;
    } else {
      at.set(ln.key, out.length);
      out.push(ln);
    }
  }
  return out;
}

/** Pure: lines with `item` added (merged into an identical line if present). */
export function addLine(lines, item) {
  const ln = normalizeLine(item);
  if (!ln) throw new Error('cart: a line needs a kind (apparel or jewelry) and an id');
  return mergeIdentical([...(lines || []), ln]);
}

/**
 * Pure: apply `patch` (any of options, colour, qty, route, estimate) to the
 * line with `key`. kind and id cannot change. qty <= 0 removes the line.
 * If the edit makes it identical to another line, the two merge.
 */
export function updateLine(lines, key, patch = {}) {
  const list = lines || [];
  const i = list.findIndex((l) => l.key === key);
  if (i < 0) return mergeIdentical(list);
  if (patch.qty != null && Number(patch.qty) <= 0) return removeLine(list, key);
  const cur = list[i];
  const next = normalizeLine({
    ...cur,
    ...(patch.options !== undefined ? { options: patch.options } : {}),
    ...(patch.colour !== undefined ? { colour: patch.colour } : {}),
    ...(patch.qty !== undefined ? { qty: patch.qty } : {}),
    ...(patch.route !== undefined ? { route: patch.route } : {}),
    ...(patch.estimate !== undefined ? { estimate: patch.estimate } : {}),
    kind: cur.kind,
    id: cur.id,
  });
  if (!next) return mergeIdentical(list);
  const copy = list.slice();
  copy[i] = next;
  return mergeIdentical(copy);
}

/** Pure: lines without `key`. */
export function removeLine(lines, key) {
  return (lines || []).filter((l) => l.key !== key);
}

/** Total units across lines. */
export function countUnits(lines) {
  return (lines || []).reduce((n, l) => n + (l.qty || 0), 0);
}

// ---------- persistence ----------

/** In-memory Storage stand-in (tests, and the fallback when storage is blocked). */
export function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

function defaultStorage() {
  try {
    const ls = globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function') return ls;
  } catch { /* access can throw when site data is blocked */ }
  return null;
}

/** Read and validate the stored cart. Never throws; bad data reads as empty. */
export function loadLines(storage, key = STORAGE_KEY) {
  try {
    const raw = storage && storage.getItem(key);
    if (!raw) return [];
    const data = JSON.parse(raw);
    const lines = Array.isArray(data) ? data : isObj(data) ? data.lines : null;
    return Array.isArray(lines) ? mergeIdentical(lines) : [];
  } catch {
    return [];
  }
}

/** Write the cart. Returns true on success, false when storage refused. */
export function saveLines(storage, lines, key = STORAGE_KEY) {
  try {
    if (!storage) return false;
    if (!lines || lines.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ v: 1, lines }));
    return true;
  } catch {
    return false;
  }
}

// ---------- totals ----------

function lookup(pieces, id) {
  if (!pieces) return null;
  if (typeof pieces.get === 'function') return pieces.get(id) || null; // Map or loadCatalog() result
  return pieces[id] || null;
}

// store/build.mjs writes camelCase fields (tailoringOptions, labourMinutes);
// pricing.mjs, like wardrobe.py, reads the raw snake_case piece. Accept both.
function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return {
    ...p,
    tailoring_options: p.tailoring_options || p.tailoringOptions || [],
    labour_minutes: p.labour_minutes || p.labourMinutes,
  };
}

/**
 * Price the cart.
 * opts: {env (environments.json), pieces (catalogue with get(), Map or object),
 *        markup, depositPct, jewelryPrice(line, piece) -> [low, high] per unit}
 * Returns {lines: [{key, kind, id, qty, unitPrice, price}], unpriced: [{key, reason}],
 *          units, price, mid, deposit, balance, markup, depositPct, estimate: true}
 * with [low, high] ranges, unrounded (format with pricing.cents()).
 */
export function cartTotals(lines, opts = {}) {
  const { env = null, pieces = null, jewelryPrice = null } = opts;
  const depositPct = opts.depositPct == null ? DEFAULT_DEPOSIT_PCT : opts.depositPct;
  const markup = opts.markup == null
    ? (env && env.markup && env.markup.default != null ? env.markup.default : DEFAULT_MARKUP)
    : opts.markup;
  const priced = [];
  const unpriced = [];
  const sum = [0, 0];
  let units = 0;

  for (const ln of lines || []) {
    const piece = lookup(pieces, ln.id);
    let unit = null;
    try {
      if (ln.kind === 'apparel') {
        if (!piece) throw new Error('piece not in catalogue');
        // One-line order: same arithmetic as wardrobe.py's order() per line.
        const t = orderTotals([{ piece: forPricing(piece), route: ln.route, qty: ln.qty, options: ln.options }],
          env, markup, depositPct).lines[0];
        unit = t.unitPrice;
      } else if (typeof jewelryPrice === 'function') {
        unit = normEstimate(jewelryPrice(ln, piece));
        if (!unit) throw new Error('no jewelry estimate');
      } else {
        unit = normEstimate(ln.estimate);
        if (!unit) throw new Error('no jewelry estimate');
      }
    } catch (err) {
      unpriced.push({ key: ln.key, reason: String((err && err.message) || err) });
      continue;
    }
    const price = [unit[0] * ln.qty, unit[1] * ln.qty];
    sum[0] += price[0];
    sum[1] += price[1];
    units += ln.qty;
    priced.push({ key: ln.key, kind: ln.kind, id: ln.id, qty: ln.qty, unitPrice: unit, price });
  }

  // One-time charges for the whole order (fit block, batch setup): counted
  // once, not per piece. Pass firstGarmentOrder:false for a returning client.
  const apparelLines = (lines || []).filter((ln) => ln.kind === 'apparel' && priced.some((p) => p.key === ln.key))
    .map((ln) => ({ piece: forPricing(lookup(pieces, ln.id)), route: ln.route, qty: ln.qty }));
  const extra = apparelLines.length && env ? orderLevel(apparelLines, env, null, { firstGarmentOrder: opts.firstGarmentOrder !== false }) : [];
  for (const x of extra) {
    x.price = [x.cost[0] * (1 + markup), x.cost[1] * (1 + markup)];
    sum[0] += x.price[0];
    sum[1] += x.price[1];
  }

  const deposit = [sum[0] * depositPct, sum[1] * depositPct];
  return {
    estimate: true,
    lines: priced,
    orderLevel: extra,
    unpriced,
    units,
    markup,
    depositPct,
    price: sum,
    mid: (sum[0] + sum[1]) / 2,
    deposit,
    balance: [sum[0] - deposit[0], sum[1] - deposit[1]],
  };
}

// ---------- stateful cart ----------

/**
 * createCart({storage, storageKey}) -> cart object.
 * storage defaults to localStorage when reachable, else an in-memory store.
 * Methods return the new lines array; onChange(fn) subscribes (returns unsubscribe).
 */
export function createCart({ storage, storageKey = STORAGE_KEY } = {}) {
  let store = storage === undefined ? defaultStorage() : storage;
  if (!store) store = memoryStorage();
  let lines = loadLines(store, storageKey);
  const listeners = new Set();
  let persisted = true;

  function commit(next) {
    lines = next;
    persisted = saveLines(store, lines, storageKey);
    for (const fn of listeners) {
      try { fn(lines.slice()); } catch { /* a bad listener must not break the cart */ }
    }
    return lines.slice();
  }

  return {
    get lines() { return lines.map((l) => ({ ...l, options: { ...l.options } })); },
    get persisted() { return persisted; },
    count: () => countUnits(lines),
    find: (key) => lines.find((l) => l.key === key) || null,
    add: (item) => commit(addLine(lines, item)),
    update: (key, patch) => commit(updateLine(lines, key, patch)),
    remove: (key) => commit(removeLine(lines, key)),
    clear: () => commit([]),
    /** Re-read storage (e.g. after a `storage` event from another tab). */
    reload: () => { lines = loadLines(store, storageKey); return lines.slice(); },
    totals: (opts) => cartTotals(lines, opts),
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
