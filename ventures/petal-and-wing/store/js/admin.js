// Owner dashboard (local-first). The owner opens several order files (the JSON
// "Request your quote" downloads, updated copies, or a dashboard export) and
// sees: the pipeline by status, estimated revenue, deposits and balances,
// estimated cost against price with the margin per order and in total,
// workroom capacity and lead times by production route, and a CSV export.
//
// Every figure here is a planning estimate: costs come from the assumptions in
// apparel/environments.json (via lib/pricing.mjs, the port of wardrobe.py),
// not from maker quotes, and payment states are inferred from order status,
// not read from a payment provider. The page says so next to each figure.
//
// Orders opened here live only in this browser (localStorage, ADMIN_ORDERS_KEY),
// separate from the customer's tracking list. Nothing is uploaded.
//
// Pure helpers are exported for Node tests (js/admin.test.mjs); the DOM part
// runs only in a browser. Order text reaches the DOM only through esc().

import { STATUSES, STATUS_LABELS, statusTimes, ESTIMATE_NOTE } from '../lib/order.mjs';
import { orderTotals, ROUTES, DEFAULT_MARKUP, DEFAULT_DEPOSIT_PCT } from '../lib/pricing.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { esc, setHTML } from '../assets/layout.js';
import { formatRange, formatMoney } from './shop.js';
import { ROUTE_LABELS } from './cart.js';
import { parseOrderFile, lastUpdate, formatDate, ORDERS_KEY as CUSTOMER_ORDERS_KEY, MAX_FILE_BYTES } from './order-status.js';
import * as usage from '../assets/usage.js';

export const ADMIN_ORDERS_KEY = 'pw.admin.orders.v1';
export const CAPACITY_KEY = 'pw.admin.capacity.v1';
export const MAX_ORDERS = 500;
export const JEWELRY_ROUTE = 'jewelry';
/** Statuses where the order is booked and occupies a workroom. */
export const ACTIVE = ['deposit_paid', 'pattern_toile', 'fitting', 'production', 'finishing'];
export const ASSUMPTIONS = [
  'Costs use the planning rates in apparel/environments.json, not maker quotes.',
  'A deposit counts as received once an order reaches "Deposit paid"; the balance counts as received once it is delivered. Check these against your payment provider.',
  'Jewelry lines carry only a price estimate; their cost is implied as price ÷ (1 + markup).',
  'Lead times are the route ranges in environments.json plus the weeks your stated weekly capacity needs to clear the active queue.',
];

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const isRange = (r) => Array.isArray(r) && r.length === 2 && r.every((x) => Number.isFinite(Number(x)));
const rank = (s) => STATUSES.indexOf(s);
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const ZERO = () => [0, 0];
const DAY = 86_400_000;

// store/build.mjs writes camelCase piece fields; pricing.mjs reads snake_case
// like wardrobe.py (same shim as lib/cart.mjs, which does not export it).
function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return { ...p, tailoring_options: p.tailoring_options || p.tailoringOptions || [], labour_minutes: p.labour_minutes || p.labourMinutes };
}

// ---------- importing ----------

/**
 * Parse one imported file. Accepts an order file (or the cart's apparel file
 * with the order under `order`), or a JSON array of those (a dashboard export).
 * Returns {orders, problems}: problems name what was skipped.
 */
export function parseImport(text, name = 'file') {
  if (typeof text === 'string' && text.length > MAX_FILE_BYTES * 5) return { orders: [], problems: [`${name}: too large`] };
  let data = text;
  if (typeof text === 'string') {
    try { data = JSON.parse(text); } catch { return { orders: [], problems: [`${name}: not valid JSON`] }; }
  }
  const items = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.orders) ? data.orders : [data];
  const orders = [];
  const problems = [];
  items.slice(0, MAX_ORDERS).forEach((it, i) => {
    const { order, problems: p } = parseOrderFile(it);
    if (order) orders.push(order);
    else problems.push(`${name}${items.length > 1 ? ` #${i + 1}` : ''}: ${p.slice(0, 2).join('; ')}`);
  });
  if (items.length > MAX_ORDERS) problems.push(`${name}: only the first ${MAX_ORDERS} orders were read`);
  return { orders, problems };
}

/**
 * Merge incoming orders into the list by number. A copy with an older (or
 * equal) last update never replaces a newer one. Returns {list, added, updated, ignored}.
 */
export function mergeOrders(list, incoming) {
  const byNum = new Map((list || []).map((o) => [o.number, o]));
  let added = 0, updated = 0, ignored = 0;
  for (const o of incoming || []) {
    const cur = byNum.get(o.number);
    if (!cur) { byNum.set(o.number, o); added++; }
    else if (lastUpdate(o) > lastUpdate(cur)) { byNum.set(o.number, o); updated++; }
    else ignored++;
  }
  const out = [...byNum.values()].sort((a, b) => (a.number < b.number ? 1 : a.number > b.number ? -1 : 0)).slice(0, MAX_ORDERS);
  return { list: out, added, updated, ignored };
}

export function loadOrders(storage, key = ADMIN_ORDERS_KEY) {
  try {
    const raw = storage && storage.getItem(key);
    if (!raw) return [];
    return mergeOrders([], parseImport(raw, 'saved').orders).list;
  } catch {
    return [];
  }
}

/** Returns false when storage refused. */
export function saveOrders(storage, list) {
  try { storage.setItem(ADMIN_ORDERS_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

// ---------- economics ----------

/** Route a line is made on: its own route, the order's, or 'jewelry'. */
export function lineRoute(line, order) {
  if (line.kind !== 'apparel') return JEWELRY_ROUTE;
  return ROUTES.includes(line.route) ? line.route : ROUTES.includes(order.route) ? order.route : ROUTES[0];
}

/**
 * Estimated price, cost and margin for one order, recomputed from the
 * catalogue at the order's own markup (so a stale totals snapshot can't skew
 * it). Returns ranges as [low, high], unrounded.
 */
export function orderEconomics(order, cat) {
  const env = cat && cat.env;
  const markup = Number.isFinite(Number(order.markup)) ? Number(order.markup) : DEFAULT_MARKUP;
  const depositPct = Number.isFinite(Number(order.depositPct)) ? Number(order.depositPct) : DEFAULT_DEPOSIT_PCT;
  let price = ZERO(), cost = ZERO(), units = 0;
  const unpriced = [];
  const routes = {};
  let implied = false;
  const apparel = []; // priced apparel lines, summed in one orderTotals() call below
  for (const ln of order.lines || []) {
    const qty = Math.max(1, Math.floor(Number(ln.qty) || 1));
    const route = lineRoute(ln, order);
    routes[route] = (routes[route] || 0) + qty;
    try {
      if (ln.kind === 'apparel') {
        const piece = cat && cat.get ? cat.get(ln.id) : null;
        if (!piece || piece.kind !== 'apparel') throw new Error('piece not in catalogue');
        if (!env) throw new Error('no cost rates loaded');
        // Priced alone only to find a bad option; the sums come from the whole
        // order at once, so one-time charges (fit block, batch setup) are
        // counted once per order, as the client's cart total counts them.
        const item = { piece: forPricing(piece), route, qty, options: ln.options || null };
        orderTotals([item], env, markup, depositPct);
        apparel.push(item);
      } else {
        if (!isRange(ln.estimate)) throw new Error('no price estimate');
        const unit = ln.estimate.map(Number);
        price = add(price, [unit[0] * qty, unit[1] * qty]);
        cost = add(cost, [unit[0] * qty / (1 + markup), unit[1] * qty / (1 + markup)]);
        implied = true;
      }
      units += qty;
    } catch (e) {
      unpriced.push({ id: String(ln.id || ''), reason: String((e && e.message) || e) });
    }
  }
  if (apparel.length) {
    const t = orderTotals(apparel, env, markup, depositPct);
    price = add(price, t.price);
    cost = add(cost, t.cost);
  }
  const margin = [price[0] - cost[0], price[1] - cost[1]];
  const midP = (price[0] + price[1]) / 2;
  const midM = (margin[0] + margin[1]) / 2;
  const deposit = [price[0] * depositPct, price[1] * depositPct];
  const r = rank(order.status);
  const booked = r >= rank('deposit_paid');
  const delivered = order.status === 'delivered';
  return {
    number: order.number, status: order.status, client: String((order.client && order.client.name) || ''),
    createdAt: order.createdAt, markup, depositPct, units, routes, unpriced, implied,
    price, cost, margin, marginPct: midP > 0 ? midM / midP : null,
    deposit, balance: [price[0] - deposit[0], price[1] - deposit[1]],
    booked, delivered,
    received: !booked ? ZERO() : delivered ? price : deposit,
    toCollect: booked && !delivered ? [price[0] - deposit[0], price[1] - deposit[1]] : ZERO(),
  };
}

/** Pipeline by status: {status: {label, orders, units, price}} in lifecycle order. */
export function pipeline(econs) {
  const out = {};
  for (const s of STATUSES) out[s] = { status: s, label: STATUS_LABELS[s], orders: 0, units: 0, price: ZERO() };
  for (const e of econs) {
    const b = out[e.status];
    if (!b) continue;
    b.orders++; b.units += e.units; b.price = add(b.price, e.price);
  }
  return STATUSES.map((s) => out[s]);
}

/** Portfolio totals. Quotes not yet paid are pipeline, not revenue. */
export function summarize(econs) {
  const s = {
    orders: econs.length, bookedOrders: 0, quoteOrders: 0, unpricedLines: 0,
    quoted: ZERO(), booked: ZERO(), received: ZERO(), toCollect: ZERO(),
    bookedCost: ZERO(), bookedMargin: ZERO(), marginPct: null,
    allPrice: ZERO(), allCost: ZERO(), allMargin: ZERO(), allMarginPct: null,
  };
  for (const e of econs) {
    s.unpricedLines += e.unpriced.length;
    s.allPrice = add(s.allPrice, e.price); s.allCost = add(s.allCost, e.cost); s.allMargin = add(s.allMargin, e.margin);
    if (e.booked) {
      s.bookedOrders++;
      s.booked = add(s.booked, e.price); s.bookedCost = add(s.bookedCost, e.cost); s.bookedMargin = add(s.bookedMargin, e.margin);
      s.received = add(s.received, e.received); s.toCollect = add(s.toCollect, e.toCollect);
    } else {
      s.quoteOrders++;
      s.quoted = add(s.quoted, e.price);
    }
  }
  const pct = (m, p) => { const mp = (p[0] + p[1]) / 2; return mp > 0 ? ((m[0] + m[1]) / 2) / mp : null; };
  s.marginPct = pct(s.bookedMargin, s.booked);
  s.allMarginPct = pct(s.allMargin, s.allPrice);
  return s;
}

// ---------- capacity and lead time ----------

/** Weekly capacity per route (units/week), owner-entered. Unset routes are omitted. */
export function loadCapacity(storage) {
  try {
    const d = JSON.parse((storage && storage.getItem(CAPACITY_KEY)) || '{}');
    const out = {};
    for (const r of [...ROUTES, JEWELRY_ROUTE]) {
      const v = Number(d[r]);
      if (Number.isFinite(v) && v > 0 && v <= 10000) out[r] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCapacity(storage, cap) {
  try { storage.setItem(CAPACITY_KEY, JSON.stringify(cap)); return true; } catch { return false; }
}

/** [lo, hi] lead weeks for a route from environments.json, or null. */
export function routeLead(env, route) {
  const e = env && env.environments && env.environments[route];
  return e && isRange(e.lead_time_weeks) ? e.lead_time_weeks.map(Number) : null;
}

/**
 * Per route: units in the active queue and waiting as quotes, the base lead
 * time, weeks to clear the active queue at the stated capacity, and the lead
 * time a new order would face. All estimates.
 */
export function capacityByRoute(econs, env, cap = {}) {
  return [...ROUTES, JEWELRY_ROUTE].map((route) => {
    let active = 0, quoted = 0, orders = 0;
    for (const e of econs) {
      const u = e.routes[route] || 0;
      if (!u) continue;
      if (ACTIVE.includes(e.status)) { active += u; orders++; } else if (e.status === 'quote_requested') quoted += u;
    }
    const base = route === JEWELRY_ROUTE ? null : routeLead(env, route);
    const perWeek = cap[route] || null;
    const backlogWeeks = perWeek ? active / perWeek : null;
    const ifAllQuotesBook = perWeek ? (active + quoted) / perWeek : null;
    const lead = base && backlogWeeks != null ? [base[0] + backlogWeeks, base[1] + backlogWeeks] : null;
    return {
      route, label: route === JEWELRY_ROUTE ? 'Jewelry (CAD and casting)' : ROUTE_LABELS[route] || route,
      orders, active, quoted, perWeek, base, backlogWeeks, ifAllQuotesBook, lead,
    };
  });
}

/**
 * Estimated ready window for an order: from the deposit date (or the quote
 * date while unpaid) plus the slowest route's base lead time. Returns
 * {from, to (ISO), late} or null when no route has a lead time.
 */
export function readyWindow(order, env, now = Date.now()) {
  const leads = [...new Set((order.lines || []).map((l) => lineRoute(l, order)))].map((r) => routeLead(env, r)).filter(Boolean);
  if (!leads.length) return null;
  const lo = Math.max(...leads.map((l) => l[0]));
  const hi = Math.max(...leads.map((l) => l[1]));
  const start = new Date(statusTimes(order).deposit_paid || order.createdAt).getTime();
  if (!Number.isFinite(start)) return null;
  const to = start + hi * 7 * DAY;
  const done = rank(order.status) >= rank('shipped');
  return {
    from: new Date(start + lo * 7 * DAY).toISOString(), to: new Date(to).toISOString(),
    late: !done && rank(order.status) >= rank('deposit_paid') && Number(now) > to,
  };
}

// ---------- CSV ----------

/** One CSV cell: quoted, with formula-leading text neutralised (=, +, -, @, tab, CR). */
export function csvCell(v) {
  let s = v == null ? '' : typeof v === 'number' ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '') : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_HEADERS = [
  'order', 'created', 'status', 'client', 'units', 'routes', 'markup',
  'price_low_est', 'price_high_est', 'cost_low_est', 'cost_high_est', 'margin_low_est', 'margin_high_est', 'margin_pct_mid_est',
  'deposit_low_est', 'deposit_high_est', 'balance_low_est', 'balance_high_est',
  'received_low_est', 'received_high_est', 'to_collect_low_est', 'to_collect_high_est',
  'ready_from_est', 'ready_to_est', 'unpriced_lines', 'note',
];

export function toCSV(orders, cat, now = Date.now()) {
  const env = cat && cat.env;
  const rows = [CSV_HEADERS.map(csvCell).join(',')];
  for (const o of orders) {
    const e = orderEconomics(o, cat);
    const rw = readyWindow(o, env, now);
    rows.push([
      e.number, (e.createdAt || '').slice(0, 10), STATUS_LABELS[e.status] || e.status, e.client, e.units,
      Object.entries(e.routes).map(([r, u]) => `${r}:${u}`).join(' '), e.markup,
      e.price[0], e.price[1], e.cost[0], e.cost[1], e.margin[0], e.margin[1],
      e.marginPct == null ? '' : Math.round(e.marginPct * 1000) / 10,
      e.deposit[0], e.deposit[1], e.balance[0], e.balance[1],
      e.received[0], e.received[1], e.toCollect[0], e.toCollect[1],
      rw ? rw.from.slice(0, 10) : '', rw ? rw.to.slice(0, 10) : '', e.unpriced.length,
      'Estimates from planning rates; not maker quotes or payment records',
    ].map(csvCell).join(','));
  }
  return `${rows.join('\r\n')}\r\n`;
}

// ---------- rendering (strings; every dynamic value through esc()) ----------

const pct = (x) => (x == null ? '–' : `${Math.round(x * 100)}%`);
const weeks = (x) => (x == null ? '–' : `${Math.round(x * 10) / 10} wk`);
const range = (r) => (r[0] === 0 && r[1] === 0 ? '$0' : formatRange(r));
const EST = '<span class="badge badge--estimate">Estimate</span>';

export function kpiHTML(s) {
  const tile = (label, value, note) => `<div class="card card--panel adm-kpi">
  <p class="adm-kpi__label">${esc(label)}</p>
  <p class="adm-kpi__value">${esc(value)}</p>
  <p class="adm-kpi__note">${esc(note)}</p>
</div>`;
  return `<div class="adm-kpis">
${tile('Booked revenue (est.)', range(s.booked), `${s.bookedOrders} order${s.bookedOrders === 1 ? '' : 's'} past deposit`)}
${tile('Received (est.)', range(s.received), 'Deposits, plus balances on delivered orders')}
${tile('Balance to collect (est.)', range(s.toCollect), 'Booked orders not yet delivered')}
${tile('Margin on booked (est.)', `${range(s.bookedMargin)} · ${pct(s.marginPct)}`, `Cost ${range(s.bookedCost)} at planning rates`)}
${tile('Open quotes (est.)', range(s.quoted), `${s.quoteOrders} awaiting deposit; not revenue`)}
</div>`;
}

export function pipelineHTML(stages, active = '') {
  return `<ol class="adm-pipe">${stages.map((b) => `<li>
  <button type="button" class="adm-pipe__stage${b.status === active ? ' is-active' : ''}${b.orders ? '' : ' is-empty'}" data-status="${esc(b.status)}" aria-pressed="${b.status === active}">
    <span class="adm-pipe__label">${esc(b.label)}</span>
    <span class="adm-pipe__count">${b.orders}</span>
    <span class="adm-pipe__meta">${b.units} unit${b.units === 1 ? '' : 's'} · ${esc(range(b.price))}</span>
  </button>
</li>`).join('')}</ol>`;
}

export function ordersHTML(orders, cat, { status = '', now = Date.now() } = {}) {
  const env = cat && cat.env;
  const list = status ? orders.filter((o) => o.status === status) : orders;
  if (!list.length) {
    return `<p class="empty">${orders.length ? 'No orders at this stage.' : 'No orders yet. Open one or more order files above.'}</p>`;
  }
  let tp = ZERO(), tc = ZERO(), tm = ZERO();
  const rows = list.map((o) => {
    const e = orderEconomics(o, cat);
    tp = add(tp, e.price); tc = add(tc, e.cost); tm = add(tm, e.margin);
    const rw = readyWindow(o, env, now);
    const routes = Object.entries(e.routes).map(([r, u]) => `${r === JEWELRY_ROUTE ? 'Jewelry' : ROUTE_LABELS[r] || r} ×${u}`).join(', ');
    const flags = [
      e.unpriced.length ? `<span class="badge badge--danger" title="${esc(e.unpriced.map((u) => `${u.id}: ${u.reason}`).join('; '))}">${e.unpriced.length} unpriced</span>` : '',
      e.implied ? '<span class="badge" title="Jewelry cost implied from the price estimate">implied cost</span>' : '',
      rw && rw.late ? '<span class="badge badge--danger">past est. window</span>' : '',
    ].join(' ');
    return `<tr>
  <td data-label="Order"><strong>${esc(e.number)}</strong><br><span class="muted">${esc(e.client)}</span></td>
  <td data-label="Status">${esc(STATUS_LABELS[e.status] || e.status)}<br><span class="muted">${esc(formatDate(lastUpdate(o)))}</span></td>
  <td data-label="Pieces">${e.units} · <span class="muted">${esc(routes)}</span> ${flags}</td>
  <td data-label="Price (est.)" class="num">${esc(range(e.price))}</td>
  <td data-label="Cost (est.)" class="num">${esc(range(e.cost))}</td>
  <td data-label="Margin (est.)" class="num">${esc(range(e.margin))}<br><span class="muted">${esc(pct(e.marginPct))} · markup ${esc(pct(e.markup))}</span></td>
  <td data-label="Deposit / balance (est.)" class="num">${esc(range(e.deposit))}<br><span class="muted">${esc(range(e.balance))}</span></td>
  <td data-label="Ready (est.)">${rw ? `${esc(formatDate(rw.from))} – ${esc(formatDate(rw.to))}` : '<span class="muted">Maker to confirm</span>'}</td>
  <td data-label=""><button type="button" class="btn btn--ghost btn--sm" data-remove="${esc(e.number)}" aria-label="Remove ${esc(e.number)} from this dashboard">Remove</button></td>
</tr>`;
  }).join('\n');
  const mp = (tp[0] + tp[1]) / 2;
  return `<div class="table-wrap"><table class="table table--stack adm-table">
<caption class="visually-hidden">Orders with estimated price, cost and margin</caption>
<thead><tr><th>Order</th><th>Status</th><th>Pieces</th><th class="num">Price ${EST}</th><th class="num">Cost ${EST}</th><th class="num">Margin ${EST}</th><th class="num">Deposit / balance</th><th>Ready ${EST}</th><th><span class="visually-hidden">Actions</span></th></tr></thead>
<tbody>
${rows}
</tbody>
<tfoot><tr>
  <td data-label="Total">${list.length} order${list.length === 1 ? '' : 's'}</td><td></td><td></td>
  <td data-label="Price (est.)" class="num">${esc(range(tp))}</td>
  <td data-label="Cost (est.)" class="num">${esc(range(tc))}</td>
  <td data-label="Margin (est.)" class="num">${esc(range(tm))}<br><span class="muted">${esc(pct(mp > 0 ? ((tm[0] + tm[1]) / 2) / mp : null))}</span></td>
  <td></td><td></td><td></td>
</tr></tfoot>
</table></div>`;
}

export function capacityHTML(rows) {
  return `<div class="table-wrap"><table class="table table--stack">
<caption class="visually-hidden">Capacity and lead time by production route (estimates)</caption>
<thead><tr><th>Route</th><th class="num">Active units</th><th class="num">Quoted units</th><th>Capacity / week</th><th class="num">Base lead</th><th class="num">Queue to clear ${EST}</th><th class="num">Lead for a new order ${EST}</th></tr></thead>
<tbody>
${rows.map((r) => `<tr>
  <td data-label="Route">${esc(r.label)}</td>
  <td data-label="Active units" class="num">${r.active}<span class="muted"> (${r.orders} orders)</span></td>
  <td data-label="Quoted units" class="num">${r.quoted}</td>
  <td data-label="Capacity / week"><label class="visually-hidden" for="cap-${esc(r.route)}">Units per week, ${esc(r.label)}</label>
    <input class="input adm-cap" id="cap-${esc(r.route)}" type="number" inputmode="decimal" min="0" max="10000" step="0.5" data-cap="${esc(r.route)}" value="${r.perWeek == null ? '' : esc(r.perWeek)}" placeholder="set"></td>
  <td data-label="Base lead" class="num">${r.base ? `${r.base[0]}–${r.base[1]} wk` : '<span class="muted">maker</span>'}</td>
  <td data-label="Queue to clear" class="num">${esc(weeks(r.backlogWeeks))}${r.ifAllQuotesBook != null && r.quoted ? `<br><span class="muted">${esc(weeks(r.ifAllQuotesBook))} if all quotes book</span>` : ''}</td>
  <td data-label="Lead for a new order" class="num">${r.lead ? esc(`${Math.round(r.lead[0] * 10) / 10}–${Math.round(r.lead[1] * 10) / 10} wk`) : '<span class="muted">set capacity</span>'}</td>
</tr>`).join('\n')}
</tbody></table></div>`;
}

export function dashboardHTML(orders, cat, { status = '', cap = {}, now = Date.now() } = {}) {
  const econs = orders.map((o) => orderEconomics(o, cat));
  const s = summarize(econs);
  return {
    kpis: kpiHTML(s),
    pipeline: pipelineHTML(pipeline(econs), status),
    orders: ordersHTML(orders, cat, { status, now }),
    capacity: capacityHTML(capacityByRoute(econs, cat && cat.env, cap)),
    summary: s,
  };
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

function storageOrNull() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const store = storageOrNull();
  const raw = await getJSON('data/catalog.json', null);
  const cat = loadCatalog(raw || {});
  let orders = loadOrders(store);
  let cap = loadCapacity(store);
  let status = '';
  const msg = $('#adm-status');
  const errBox = $('#adm-errors');

  function render() {
    const d = dashboardHTML(orders, cat, { status, cap });
    setHTML($('#adm-kpis'), d.kpis);
    setHTML($('#adm-pipe'), d.pipeline);
    setHTML($('#adm-orders'), d.orders);
    setHTML($('#adm-capacity'), d.capacity);
    $('#adm-filter').textContent = status ? `Showing ${STATUS_LABELS[status]} only. Select the stage again to show all.` : '';
    $('#adm-export').disabled = !orders.length;
    $('#adm-clear').disabled = !orders.length;
    if (d.summary.unpricedLines) {
      $('#adm-unpriced').hidden = false;
      $('#adm-unpriced').textContent = `${d.summary.unpricedLines} line${d.summary.unpricedLines === 1 ? ' has' : 's have'} no estimate (piece not in the catalogue, or jewelry without a price estimate) and ${d.summary.unpricedLines === 1 ? 'is' : 'are'} left out of the totals.`;
    } else $('#adm-unpriced').hidden = true;
  }

  function commit(incoming, problems) {
    const res = mergeOrders(orders, incoming);
    orders = res.list;
    const saved = saveOrders(store, orders);
    const parts = [`${res.added} added`, `${res.updated} updated`];
    if (res.ignored) parts.push(`${res.ignored} already up to date`);
    msg.textContent = `${parts.join(', ')}. ${orders.length} order${orders.length === 1 ? '' : 's'} on this dashboard.${saved ? '' : ' This browser would not save them, so they will be gone after a refresh.'}`;
    errBox.hidden = !problems.length;
    errBox.textContent = problems.length ? `Skipped: ${problems.slice(0, 6).join(' · ')}${problems.length > 6 ? ` (and ${problems.length - 6} more)` : ''}` : '';
    render();
  }

  async function openFiles(files) {
    const incoming = [];
    const problems = [];
    for (const f of [...(files || [])].slice(0, 200)) {
      if (f.size > MAX_FILE_BYTES * 5) { problems.push(`${f.name}: too large`); continue; }
      let text = '';
      try { text = await f.text(); } catch { problems.push(`${f.name}: could not be read`); continue; }
      const r = parseImport(text, f.name);
      incoming.push(...r.orders);
      problems.push(...r.problems);
    }
    usage.count('admin:import');
    commit(incoming, problems);
  }

  $('#adm-file').addEventListener('change', (e) => { openFiles(e.target.files); e.target.value = ''; });
  const drop = $('#adm-drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-over'); openFiles(e.dataTransfer && e.dataTransfer.files); });

  $('#adm-local').addEventListener('click', () => {
    let list = [];
    try { list = JSON.parse((store && store.getItem(CUSTOMER_ORDERS_KEY)) || '[]'); } catch { list = []; }
    const r = parseImport(Array.isArray(list) ? list : [], 'tracking list');
    if (!r.orders.length && !r.problems.length) { msg.textContent = 'No orders are saved on this browser’s tracking page.'; return; }
    commit(r.orders, r.problems);
  });

  $('#adm-pipe').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    status = status === b.dataset.status ? '' : b.dataset.status;
    render();
  });

  $('#adm-orders').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    const n = b.dataset.remove;
    if (globalThis.confirm && !globalThis.confirm(`Remove ${n} from this dashboard? The order file is not affected.`)) return;
    orders = orders.filter((o) => o.number !== n);
    saveOrders(store, orders);
    msg.textContent = `${n} removed from this dashboard.`;
    render();
  });

  $('#adm-capacity').addEventListener('change', (e) => {
    const inp = e.target.closest('[data-cap]');
    if (!inp) return;
    const v = Number(inp.value);
    const next = { ...cap };
    if (Number.isFinite(v) && v > 0 && v <= 10000) next[inp.dataset.cap] = v;
    else delete next[inp.dataset.cap];
    cap = next;
    saveCapacity(store, cap);
    const focusId = inp.id;
    render();
    doc.getElementById(focusId)?.focus();
  });

  $('#adm-export').addEventListener('click', () => {
    const csv = toCSV(status ? orders.filter((o) => o.status === status) : orders, cat);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `petal-and-wing-orders-estimates-${new Date().toISOString().slice(0, 10)}.csv`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    usage.count('admin:export_csv');
  });

  $('#adm-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(orders, null, 2)], { type: 'application/json' });
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `petal-and-wing-orders-${new Date().toISOString().slice(0, 10)}.json`;
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  $('#adm-clear').addEventListener('click', () => {
    if (globalThis.confirm && !globalThis.confirm('Remove every order from this dashboard? Your order files are not affected.')) return;
    orders = [];
    saveOrders(store, orders);
    status = '';
    msg.textContent = 'Dashboard cleared.';
    render();
  });

  setHTML($('#adm-assumptions'), ASSUMPTIONS.map((a) => `<li>${esc(a)}</li>`).join(''));
  $('#adm-note').textContent = ESTIMATE_NOTE;
  render();
  msg.textContent = orders.length
    ? `${orders.length} order${orders.length === 1 ? '' : 's'} on this dashboard.`
    : 'Open order files to build the dashboard.';
  if (!raw) msg.textContent += ' The catalogue could not be loaded, so apparel costs cannot be estimated.';
}

if (typeof document !== 'undefined' && document.getElementById('adm-orders')) {
  init().catch(() => {
    const s = document.getElementById('adm-status');
    if (s) s.textContent = 'Something went wrong loading this page. Please refresh.';
  });
}
