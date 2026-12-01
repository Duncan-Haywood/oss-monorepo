// Orders: schema, builder, status lifecycle and the bridge to the maker tools.
// Pure logic, no I/O, no DOM, no clock and no randomness of its own: the date
// and the counter behind an order number, and every "now", are injected, so
// tests are deterministic and the API (store/api/) decides where counters live.
//
// An order (schemaVersion 1):
// {
//   schemaVersion: 1,
//   number: 'PW-20261201-0001',
//   createdAt: ISO string,
//   status: one of STATUSES,
//   history: [{status, at: ISO, note?}],   // append-only; first entry is quote_requested
//   client: {name, email, phone, notes, size, unit: 'cm', measurements: {id|label: number}},
//   lines: [{kind, id, qty, colour, route, options, estimate?}],  // cart lines without `key`
//   markup, depositPct, route,               // route: the order-level default for apparel
//   totals: {...} | null,                    // a cartTotals() snapshot when the page has one
//   estimate: true,                          // prices are estimates until a maker quotes
// }
//
// Prices stay estimates: `estimate: true` is always set and ESTIMATE_NOTE is
// the wording pages should show next to any figure from an order.

import { normalizeLine, mergeIdentical, DEFAULT_ROUTE } from './cart.mjs';
import { ROUTES, DEFAULT_MARKUP, DEFAULT_DEPOSIT_PCT } from './pricing.mjs';

export const SCHEMA_VERSION = 1;
export const ESTIMATE_NOTE = 'Prices are planning estimates until a maker quotes in writing.';
export const MARKUP_RANGE = [0.4, 0.6];
export const MAX_COUNTER = 9999;

// ---------- status lifecycle ----------

export const STATUSES = [
  'quote_requested', 'deposit_paid', 'pattern_toile', 'fitting',
  'production', 'finishing', 'shipped', 'delivered',
];

export const STATUS_LABELS = {
  quote_requested: 'Quote requested',
  deposit_paid: 'Deposit paid',
  pattern_toile: 'Fit block and patterns',
  fitting: 'Fitting',
  production: 'Production',
  finishing: 'Finishing',
  shipped: 'Shipped',
  delivered: 'Delivered',
};

/**
 * Allowed moves. The main path is one step forward. Two exceptions:
 * - fitting -> pattern_toile: the fitting showed the toile needs another round.
 * - deposit_paid -> production: only for orders with no apparel lines
 *   (jewelry has no pattern, toile or fitting); see canTransition().
 */
export const TRANSITIONS = {
  quote_requested: ['deposit_paid'],
  deposit_paid: ['pattern_toile', 'production'],
  pattern_toile: ['fitting'],
  fitting: ['production', 'pattern_toile'],
  production: ['finishing'],
  finishing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
};

const hasApparel = (order) => Array.isArray(order && order.lines) && order.lines.some((l) => l && l.kind === 'apparel');

/** Statuses `order` may move to next. */
export function nextStatuses(order) {
  const from = order && order.status;
  const list = TRANSITIONS[from] || [];
  return list.filter((to) => !(from === 'deposit_paid' && to === 'production' && hasApparel(order)));
}

export function canTransition(order, to) {
  return nextStatuses(order).includes(to);
}

function toIso(now) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) throw new OrderError(['a valid date/time is required']);
  return d.toISOString();
}

/**
 * Pure: a copy of `order` moved to `to`, with a timestamped history entry.
 * `now` is required (Date, ISO string or epoch ms). Throws OrderError on a
 * move TRANSITIONS does not allow, or on a timestamp earlier than the last one.
 */
export function transition(order, to, { now, note } = {}) {
  if (!STATUSES.includes(to)) throw new OrderError([`unknown status ${JSON.stringify(to)}`]);
  if (!canTransition(order, to)) {
    throw new OrderError([`cannot move from ${order && order.status} to ${to}`]);
  }
  if (now == null) throw new OrderError(['transition needs `now`']);
  const at = toIso(now);
  const hist = Array.isArray(order.history) ? order.history : [];
  const last = hist.length ? hist[hist.length - 1].at : order.createdAt;
  if (last && at < last) throw new OrderError([`timestamp ${at} is before the previous one (${last})`]);
  const entry = { status: to, at };
  const n = str(note);
  if (n) entry.note = n.slice(0, 500);
  return { ...order, status: to, history: [...hist, entry] };
}

/** {status: ISO of the latest time the order entered it}. */
export function statusTimes(order) {
  const out = {};
  for (const h of (order && order.history) || []) out[h.status] = h.at;
  return out;
}

/**
 * Tracking view for the order page: every main-path status with done/current
 * flags and its time. Jewelry-only orders skip pattern_toile and fitting.
 */
export function timeline(order) {
  const times = statusTimes(order);
  const steps = hasApparel(order) ? STATUSES : STATUSES.filter((s) => s !== 'pattern_toile' && s !== 'fitting');
  const cur = steps.indexOf(order && order.status);
  return steps.map((s, i) => ({
    status: s, label: STATUS_LABELS[s], at: times[s] || null, done: i < cur, current: i === cur,
  }));
}

// ---------- order numbers ----------

/** PW-YYYYMMDD-XXXX from an injected date (UTC calendar day) and a per-day counter (1..9999). */
export function orderNumber(date, counter) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) throw new OrderError(['orderNumber needs a valid date']);
  const n = Number(counter);
  if (!Number.isInteger(n) || n < 1 || n > MAX_COUNTER) {
    throw new OrderError([`order counter must be an integer 1..${MAX_COUNTER}`]);
  }
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `PW-${ymd}-${String(n).padStart(4, '0')}`;
}

const NUMBER_RE = /^PW-(\d{4})(\d{2})(\d{2})-(\d{4})$/;

/** {date: 'YYYY-MM-DD', counter} or null when `s` is not a valid order number. */
export function parseOrderNumber(s) {
  const m = NUMBER_RE.exec(String(s || ''));
  if (!m) return null;
  const [, y, mo, da, c] = m;
  const d = new Date(Date.UTC(+y, +mo - 1, +da));
  if (d.getUTCFullYear() !== +y || d.getUTCMonth() !== +mo - 1 || d.getUTCDate() !== +da) return null;
  const counter = +c;
  if (counter < 1) return null;
  return { date: `${y}-${mo}-${da}`, counter };
}

// ---------- builder ----------

export class OrderError extends Error {
  constructor(problems) {
    super(`order: ${problems.join('; ')}`);
    this.name = 'OrderError';
    this.problems = problems;
  }
}

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const clip = (v, n) => str(v).slice(0, n);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Measurements as {key: number}; accepts {key: n} or {key: {value: n}}; drops non-positive/non-numeric. */
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']); // never copied into a dictionary

export function normMeasurements(m) {
  const out = {};
  if (!isObj(m)) return out;
  for (const k of Object.keys(m)) {
    const raw = isObj(m[k]) ? m[k].value : m[k];
    if (raw == null || raw === '') continue;
    const v = Number(raw);
    const key = clip(k, 80);
    if (key && !BAD_KEYS.has(key) && Number.isFinite(v) && v > 0) out[key] = v;
  }
  return out;
}

function cartLines(cart) {
  if (Array.isArray(cart)) return cart;
  if (cart && Array.isArray(cart.lines)) return cart.lines; // createCart() object
  return [];
}

function clampMarkup(m) {
  const n = Number(m);
  if (!Number.isFinite(n)) return DEFAULT_MARKUP;
  return Math.min(Math.max(n, MARKUP_RANGE[0]), MARKUP_RANGE[1]);
}

/**
 * Build an order from the cart, the saved profile and the checkout form.
 *
 * input: {
 *   cart: lines array or a createCart() object,
 *   profile: {name?, size?, unit?, measurements: {id: n}} (the saved measurement profile),
 *   client: {name, email?, phone?, notes?, size?}  (checkout form; wins over profile),
 *   date: Date|ISO|ms (required; also createdAt), counter: 1..9999 (required),
 *   config: store/config.json ({markup, depositPct}),
 *   totals: optional cartTotals() snapshot,
 *   route: optional order-level default route for apparel,
 * }
 * Throws OrderError listing every problem; returns a validated order.
 */
export function buildOrder(input = {}) {
  const { cart, profile = {}, client = {}, date, counter, config = {}, totals = null } = input;
  const problems = [];
  let number = '';
  let createdAt = '';
  try { number = orderNumber(date, counter); createdAt = toIso(date); } catch (e) { problems.push(...(e.problems || [String(e.message)])); }

  const lines = mergeIdentical(cartLines(cart)).map(({ key, ...rest }) => rest);
  const prof = isObj(profile) ? profile : {};
  const cl = isObj(client) ? client : {};
  const c = {
    name: clip(cl.name || prof.name, 120),
    email: clip(cl.email, 200),
    phone: clip(cl.phone, 40),
    notes: clip(cl.notes, 2000),
    size: clip(cl.size || prof.size, 8),
    unit: str(prof.unit) === 'in' ? 'in' : 'cm',
    measurements: normMeasurements(prof.measurements),
  };
  const route = ROUTES.includes(str(input.route)) ? str(input.route) : DEFAULT_ROUTE;
  const order = {
    schemaVersion: SCHEMA_VERSION,
    number,
    createdAt,
    status: 'quote_requested',
    history: createdAt ? [{ status: 'quote_requested', at: createdAt }] : [],
    client: c,
    lines,
    route,
    markup: clampMarkup(config.markup == null ? DEFAULT_MARKUP : config.markup),
    depositPct: Number.isFinite(Number(config.depositPct)) && config.depositPct != null
      ? Math.min(Math.max(Number(config.depositPct), 0), 1) : DEFAULT_DEPOSIT_PCT,
    totals: isObj(totals) ? totals : null,
    estimate: true,
  };
  problems.push(...validateOrder(order));
  if (problems.length) throw new OrderError([...new Set(problems)]);
  return order;
}

/** Problems with an order, as strings; [] when it is valid. */
export function validateOrder(o) {
  const p = [];
  if (!isObj(o)) return ['order must be an object'];
  if (o.schemaVersion !== SCHEMA_VERSION) p.push(`schemaVersion must be ${SCHEMA_VERSION}`);
  if (!parseOrderNumber(o.number)) p.push('number must look like PW-YYYYMMDD-XXXX');
  if (!STATUSES.includes(o.status)) p.push('unknown status');
  if (!Array.isArray(o.history) || !o.history.length) p.push('history must start with quote_requested');
  else {
    if (o.history[0].status !== 'quote_requested') p.push('history must start with quote_requested');
    if (o.history[o.history.length - 1].status !== o.status) p.push('status must match the last history entry');
    for (let i = 1; i < o.history.length; i++) {
      if (o.history[i].at < o.history[i - 1].at) { p.push('history timestamps must not go backwards'); break; }
    }
  }
  const c = o.client;
  if (!isObj(c)) p.push('client is required');
  else {
    if (!str(c.name)) p.push('client name is required');
    if (c.email && !EMAIL_RE.test(c.email)) p.push('client email looks wrong');
  }
  if (!Array.isArray(o.lines) || o.lines.length === 0) p.push('the order has no lines');
  else {
    o.lines.forEach((ln, i) => {
      if (!normalizeLine(ln)) p.push(`line ${i + 1} is not a valid apparel or jewelry line`);
      else if (ln.kind === 'apparel' && !ROUTES.includes(ln.route)) p.push(`line ${i + 1} has an unknown route`);
    });
  }
  if (!ROUTES.includes(o.route)) p.push('unknown order route');
  if (!(o.markup >= MARKUP_RANGE[0] && o.markup <= MARKUP_RANGE[1])) p.push('markup out of range');
  if (!(o.depositPct >= 0 && o.depositPct <= 1)) p.push('depositPct out of range');
  if (o.estimate !== true) p.push('estimate must be true');
  return p;
}

/** File name for the "Request your quote" download. */
export function orderFileName(order) {
  return `petal-and-wing-${order.number}.json`;
}

// ---------- bridge to apparel/tools/wardrobe.py ----------

/**
 * The JSON `python3 apparel/tools/wardrobe.py order <file>` reads
 * (shape of apparel/examples/sample-order.json):
 *   {client: {name, size?, measurements?}, route, markup,
 *    lines: [{piece, colour?, qty, options?, route?}]}
 * Only apparel lines go in; jewelry goes to the CAD pipeline.
 *
 * opts.measurementItems: apparel/measurements.json `items`; measurement ids
 *   are written as their labels (wardrobe.py prints the keys as headings).
 *   Keys with no matching id pass through unchanged.
 * opts.includeNumber (default true): client name becomes "Name PW-...", so
 *   wardrobe.py's per-client output folder is per order and repeat orders
 *   from one client do not overwrite each other.
 * Throws OrderError when the order has no apparel lines.
 */
export function toWardrobeOrder(order, opts = {}) {
  const { measurementItems = null, includeNumber = true } = opts;
  const apparel = ((order && order.lines) || []).filter((l) => l && l.kind === 'apparel');
  if (!apparel.length) throw new OrderError(['no apparel lines to send to wardrobe.py']);
  const labels = new Map();
  for (const it of Array.isArray(measurementItems) ? measurementItems : []) {
    if (it && it.id && it.label) labels.set(it.id, it.label);
  }
  const c = order.client || {};
  const client = { name: includeNumber && order.number ? `${str(c.name)} ${order.number}`.trim() : str(c.name) };
  if (str(c.size)) client.size = str(c.size);
  const ms = normMeasurements(c.measurements);
  if (Object.keys(ms).length) {
    const conv = c.unit === 'in' ? 2.54 : 1; // wardrobe.py works in cm
    client.measurements = {};
    for (const [k, v] of Object.entries(ms)) {
      client.measurements[labels.get(k) || k] = conv === 1 ? v : Math.round(v * conv * 10) / 10;
    }
  }
  const route = ROUTES.includes(order.route) ? order.route : DEFAULT_ROUTE;
  const lines = apparel.map((l) => {
    const out = { piece: l.id };
    if (str(l.colour)) out.colour = str(l.colour);
    out.qty = l.qty || 1;
    if (isObj(l.options) && Object.keys(l.options).length) out.options = { ...l.options };
    if (l.route && l.route !== route) out.route = l.route;
    return out;
  });
  return { client, route, markup: order.markup, lines };
}
