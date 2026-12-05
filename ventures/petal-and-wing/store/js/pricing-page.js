// Pricing page: a transparent cost-plus explainer (pricing.html).
//
// Pick any catalogue piece, a making route and a quantity, and see what goes
// into its cost (materials, trims, labour, overhead, setup share), the cost
// range, our markup at 40, 50 and 60% and the resulting price. Every figure
// comes from store/lib/pricing.mjs (an exact port of wardrobe.py) with the
// piece's default tailoring options, and every price is labelled a planning
// estimate until a maker quotes in writing.
//
// Pure helpers are exported for Node tests (js/pricing-page.test.mjs); the DOM
// part runs only in a browser. Catalogue text reaches the DOM only via esc().

import { loadCatalog } from '../lib/catalog.mjs';
import { cost, price, cents, ROUTES, DEFAULT_MARKUP } from '../lib/pricing.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { setDisplay } from '../lib/money.mjs';

export const ESTIMATE_NOTE = 'Planning estimates until a maker quotes in writing.';
export const DEFAULT_MARKUPS = [0.4, 0.5, 0.6];
export const MAX_QTY = 500;

const CATEGORY_LABELS = {
  dress: 'Dresses', top: 'Tops', knit: 'Knitwear', outerwear: 'Outerwear', suit: 'Suits',
  trouser: 'Trousers', skirt: 'Skirts', lounge: 'Lounge', swim: 'Swim', shoe: 'Shoes',
  accessory: 'Accessories',
};
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const categoryLabel = (c) => CATEGORY_LABELS[c] || cap(String(c || '').replace(/[_-]+/g, ' ')) || 'Other';

export const ROUTE_BLURBS = {
  mtm_factory: 'Made to measure in a factory from your fit block, sewn with the rest of your order in one batch. The default: lowest cost for a one-off.',
  atelier_one_off: 'Atelier finish: a local dressmaker or tailor works from your fit block and fits this piece in person. For hand finishing and statement pieces.',
  bulk_factory: 'A production run of graded sizes. Setup is shared across a minimum run (about 50 units), so it only pays for group or repeat orders.',
};

// ---------- maths in plain words ----------

/** Gross margin (share of the price that is not cost) for a cost-plus markup. */
export function marginOf(markup) {
  const m = Number(markup);
  if (!Number.isFinite(m) || m <= -1) return NaN;
  return m / (1 + m);
}

/** Price as a multiple of cost. */
export const multipleOf = (markup) => 1 + Number(markup);

/** The markups offered: config.markupRange [lo, hi] -> [lo, mid, hi], else env low/default/high, else 40/50/60. */
export function markupChoices(config = {}, env = null) {
  const r = config && config.markupRange;
  const ok = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 3;
  if (Array.isArray(r) && r.length === 2 && ok(r[0]) && ok(r[1]) && r[0] < r[1]) {
    const mid = ok(config.markup) && config.markup > r[0] && config.markup < r[1] ? config.markup : (r[0] + r[1]) / 2;
    return [r[0], mid, r[1]].map((x) => Math.round(x * 1000) / 1000);
  }
  const m = env && env.markup;
  if (m && ok(m.low) && ok(m.default) && ok(m.high) && m.low < m.default && m.default < m.high) return [m.low, m.default, m.high];
  return DEFAULT_MARKUPS.slice();
}

export const pct = (x) => `${Math.round(x * 1000) / 10}%`.replace('.0%', '%');

export function formatMoney(x) {
  const n = Math.round(Number(x) || 0);
  return `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US')}`;
}

export function formatRange(r) {
  if (!r) return '';
  const a = formatMoney(r[0]);
  const b = formatMoney(r[1]);
  return a === b ? a : `${a}–${b}`;
}

// ---------- URL state ----------

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

export function clampQty(v) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_QTY);
}

/** Parse ?id=&route=&qty=&m= (m in percent, e.g. 50). Values are checked later against the catalogue. */
export function parseQuery(input = '') {
  const sp = input instanceof URLSearchParams ? input : new URLSearchParams(String(input || ''));
  const id = (sp.get('id') || '').trim();
  const route = (sp.get('route') || '').trim();
  const m = Number(sp.get('m'));
  return {
    id: ID_RE.test(id) ? id : '',
    route: ROUTES.includes(route) ? route : '',
    qty: sp.has('qty') ? clampQty(sp.get('qty')) : 1,
    markup: Number.isFinite(m) && sp.get('m') !== null && sp.get('m') !== '' ? m / 100 : null,
  };
}

/** The query string for a state ('' for nothing set). */
export function stateToQuery(s = {}) {
  const sp = new URLSearchParams();
  if (s.id) sp.set('id', s.id);
  if (s.route && s.route !== ROUTES[0]) sp.set('route', s.route);
  if (s.qty && s.qty > 1) sp.set('qty', String(s.qty));
  if (typeof s.markup === 'number') sp.set('m', String(Math.round(s.markup * 100)));
  const q = sp.toString();
  return q ? `?${q}` : '';
}

/** Routes the env knows, in the store's order. */
export function routeIds(env) {
  const known = env && env.environments ? Object.keys(env.environments) : [];
  const ordered = ROUTES.filter((r) => known.includes(r));
  return ordered.length ? ordered : [ROUTES[0]];
}

/** Fill a parsed query in against the catalogue: unknown piece -> first piece, unknown markup -> nearest choice. */
export function normalizeState(q, cat, markups) {
  const pieces = (cat && cat.apparel) || [];
  const piece = (q.id && pieces.find((p) => p.id === q.id)) || pieces[0] || null;
  const routes = routeIds(cat && cat.env);
  const route = routes.includes(q.route) ? q.route : routes[0];
  let markup = markups[Math.floor(markups.length / 2)];
  if (typeof q.markup === 'number') {
    markup = markups.reduce((best, m) => (Math.abs(m - q.markup) < Math.abs(best - q.markup) ? m : best), markups[0]);
  }
  return { id: piece ? piece.id : '', route, qty: clampQty(q.qty), markup };
}

// ---------- the explainer's numbers ----------

// build.mjs writes camelCase; pricing.mjs (like wardrobe.py) reads snake_case.
export function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return {
    ...p,
    tailoring_options: p.tailoring_options || p.tailoringOptions || [],
    labour_minutes: p.labour_minutes || p.labourMinutes,
  };
}

/**
 * The full cost-plus breakdown for one piece, route and quantity, with the
 * default tailoring options. Per piece, every figure a [low, high] pair in
 * dollars rounded to cents. Returns null when the piece can't be priced.
 * {route, qty, labourMin, materials, trims, labour, overhead, setup, cost,
 *  prices: [{markup, margin, multiple, price, added}], env: {...route assumptions}}
 */
export function explain(piece, routeId, qty, env, markups = DEFAULT_MARKUPS) {
  if (!piece || !env || !env.environments || !env.environments[routeId]) return null;
  let c;
  try {
    c = cost(forPricing(piece), routeId, { env, qty: clampQty(qty) });
  } catch {
    return null;
  }
  const pair = (k) => [cents(c.low[k]), cents(c.high[k])];
  const e = env.environments[routeId];
  const unit = pair('unit_cost');
  return {
    route: routeId,
    qty: clampQty(qty),
    labourMin: [Math.round(c.low.labour_min), Math.round(c.high.labour_min)],
    materials: pair('materials'),
    trims: pair('trims'),
    labour: pair('labour'),
    overhead: pair('overhead'),
    setup: pair('setup_share'),
    freight: pair('freight'),
    cost: unit,
    prices: markups.map((m) => {
      const pr = price(c, m);
      const p2 = [cents(pr[0]), cents(pr[1])];
      return { markup: m, margin: marginOf(m), multiple: multipleOf(m), price: p2, added: [cents(pr[0] - c.low.unit_cost), cents(pr[1] - c.high.unit_cost)] };
    }),
    env: {
      label: e.label || routeId,
      rate: e.labour_rate_per_min || null,
      efficiency: e.efficiency,
      overheadPct: e.overhead_pct,
      setupPerStyle: e.setup_per_style || null,
      setupCovers: e.setup_covers || '',
      freightPerUnit: e.freight_per_unit || null,
      freightCovers: e.freight_covers || '',
      leadWeeks: e.lead_time_weeks || null,
      runQty: e.default_run_qty || null,
    },
  };
}

/** Midpoint shares of the unit cost, for the bar: [{key,label,value,share}] summing to ~1. */
export function costShares(x) {
  if (!x) return [];
  const mid = (r) => (r[0] + r[1]) / 2;
  const parts = [
    ['materials', 'Materials', mid(x.materials)],
    ['trims', 'Trims', mid(x.trims)],
    ['labour', 'Labour', mid(x.labour)],
    ['overhead', 'Overhead', mid(x.overhead)],
    ['setup', 'Setup share', mid(x.setup)],
  ];
  const total = parts.reduce((s, p) => s + Math.max(p[2], 0), 0);
  return parts.map(([key, label, value]) => ({ key, label, value, share: total > 0 ? Math.max(value, 0) / total : 0 }));
}

/** A worked example on a round cost, for the markup-vs-margin section. */
export function workedExample(costAmount = 100, markups = DEFAULT_MARKUPS) {
  return markups.map((m) => {
    const p = costAmount * (1 + m);
    return { markup: m, price: p, added: p - costAmount, margin: marginOf(m) };
  });
}

// ---------- HTML ----------

/** <option>s for the piece picker, grouped by category. */
export function pieceOptionsHTML(cat, selectedId = '') {
  const groups = new Map();
  for (const p of (cat && cat.apparel) || []) {
    const k = p.category || '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  return [...groups.keys()].sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b))).map((k) => {
    const items = groups.get(k).slice().sort((a, b) => a.name.localeCompare(b.name));
    return `<optgroup label="${esc(categoryLabel(k))}">${items.map((p) =>
      `<option value="${esc(p.id)}"${p.id === selectedId ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`;
  }).join('');
}

export function routesHTML(env, selected) {
  return `<fieldset class="options pp-routes"><legend>Making route</legend>${routeIds(env).map((id) => {
    const e = env.environments[id] || {};
    return `<label class="option"><input type="radio" name="pp-route" value="${esc(id)}"${id === selected ? ' checked' : ''}><span class="option__box">${esc(e.label || id)}<small>${esc(ROUTE_BLURBS[id] || e.who || '')}</small></span></label>`;
  }).join('')}</fieldset>`;
}

export function markupsHTML(markups, selected) {
  return `<fieldset class="options pp-markups"><legend>Our markup</legend>${markups.map((m) =>
    `<label class="option"><input type="radio" name="pp-markup" value="${esc(String(m))}"${m === selected ? ' checked' : ''}><span class="option__box">Cost + ${esc(pct(m))}<small>${esc(pct(marginOf(m)))} margin</small></span></label>`).join('')}</fieldset>`;
}

/** The itemised table for one explanation and the chosen markup. */
export function breakdownHTML(x, markup) {
  if (!x) return '<p class="notice">This piece can\'t be priced on this route yet. Ask us for a quote.</p>';
  const chosen = x.prices.find((p) => p.markup === markup) || x.prices[Math.floor(x.prices.length / 2)];
  const e = x.env;
  const setupLabel = x.route === 'bulk_factory'
    ? `Setup share (÷ ${Math.max(x.qty, e.runQty || 1)} pieces in the run)`
    : x.qty > 1 ? `Pattern share (÷ ${x.qty} pieces)` : 'Pattern from your fit block';
  const rows = [
    ['Materials', 'Cloth and linings: consumption × estimated cost per metre.', x.materials],
    ['Trims and hardware', 'Buttons, zips, thread, labels and the like.', x.trims],
    ['Labour', `About ${x.labourMin[0]}–${x.labourMin[1]} minutes of making at this route's rate.`, x.labour],
    ['Workshop overhead', `${pct(e.overheadPct || 0)} on materials, trims and labour: space, machines, power.`, x.overhead],
    [setupLabel, e.setupCovers, x.setup],
    ...(x.freight && (x.freight[0] || x.freight[1]) ? [['Freight', e.freightCovers || 'Shipping this piece to you.', x.freight]] : []),
  ];
  const tr = ([label, note, r]) => `<tr><td data-label="Item"><strong>${esc(label)}</strong><br><span class="muted">${esc(note)}</span></td><td class="num" data-label="Estimate">${esc(formatRange(r))}</td></tr>`;
  return `<div class="table-wrap"><table class="table table--stack pp-table">
<caption class="visually-hidden">Cost and price per piece, low to high estimate</caption>
<thead><tr><th scope="col">What it pays for</th><th scope="col" class="num">Per piece</th></tr></thead>
<tbody>${rows.map(tr).join('')}
<tr class="pp-subtotal"><td data-label="Item"><strong>Our cost to make it</strong></td><td class="num" data-label="Estimate"><strong>${esc(formatRange(x.cost))}</strong></td></tr>
<tr><td data-label="Item"><strong>Our markup: cost + ${esc(pct(chosen.markup))}</strong><br><span class="muted">${esc(pct(chosen.margin))} of the price you pay.</span></td><td class="num" data-label="Estimate">${esc(formatRange(chosen.added))}</td></tr>
</tbody>
<tfoot><tr><td data-label="Item">Your price (estimate)</td><td class="num" data-label="Estimate">${esc(formatRange(chosen.price))}</td></tr></tfoot>
</table></div>`;
}

/**
 * One-time charges that sit on the order, not on each piece: the client's fit
 * block (first garment order only) and one batch setup per factory order, at
 * the chosen markup. Empty when the planning file has none or the piece is
 * not a garment (shoes, bags and accessories need no fit block).
 */
export function orderChargesHTML(env, piece, routeId, markup) {
  const ol = env && env.order_level;
  if (!ol) return '';
  const m = typeof markup === 'number' && markup >= 0 ? markup : DEFAULT_MARKUP;
  const at = (c) => formatRange([cents(c[0] * (1 + m)), cents(c[1] * (1 + m))]);
  const items = [];
  const fb = ol.fit_block;
  if (fb && Array.isArray(fb.cost) && piece && (fb.applies_to_categories || []).includes(piece.category)) {
    items.push(`<li><strong>Fit block, once per client: about ${esc(at(fb.cost))}.</strong> ${esc(fb.covers || '')} Added to your first garment order only; every later piece is cut from your corrected block, so there is no toile or fitting per piece.</li>`);
  }
  const bs = ol.batch_setup;
  if (bs && Array.isArray(bs.cost) && (bs.applies_to_routes || []).includes(routeId)) {
    items.push(`<li><strong>Batch setup, once per factory order: about ${esc(at(bs.cost))}.</strong> ${esc(bs.covers || '')}</li>`);
  }
  if (!items.length) return '';
  return `<div class="pp-order-charges"><p><strong>Added once to the order, not to this piece</strong> (estimates, at cost + ${esc(pct(m))}):</p><ul>${items.join('')}</ul></div>`;
}

export function barHTML(x) {
  const shares = costShares(x);
  if (!shares.length) return '';
  const segs = shares.filter((s) => s.share > 0).map((s) =>
    `<span class="pp-bar__seg pp-bar__seg--${esc(s.key)}" style="flex-grow:${(s.share * 1000).toFixed(0)}" title="${esc(s.label)} ${esc(pct(s.share))}"></span>`).join('');
  const legend = shares.map((s) =>
    `<li><span class="pp-key pp-bar__seg--${esc(s.key)}" aria-hidden="true"></span>${esc(s.label)} <span class="muted">${esc(pct(s.share))}</span></li>`).join('');
  return `<div class="pp-bar" aria-hidden="true">${segs}</div><ul class="pp-legend" aria-label="Share of our cost, midpoint estimate">${legend}</ul>`;
}

export function compareHTML(x, selected) {
  if (!x) return '';
  return `<div class="table-wrap"><table class="table table--stack">
<caption class="visually-hidden">The same piece at each markup we use</caption>
<thead><tr><th scope="col">Markup</th><th scope="col" class="num">Margin</th><th scope="col" class="num">Price ÷ cost</th><th scope="col" class="num">Price (estimate)</th></tr></thead>
<tbody>${x.prices.map((p) => `<tr${p.markup === selected ? ' class="pp-current" aria-current="true"' : ''}><td data-label="Markup">Cost + ${esc(pct(p.markup))}${p.markup === selected ? ' <span class="badge badge--accent">shown</span>' : ''}</td><td class="num" data-label="Margin">${esc(pct(p.margin))}</td><td class="num" data-label="Price ÷ cost">${esc(p.multiple.toFixed(1))}×</td><td class="num" data-label="Price">${esc(formatRange(p.price))}</td></tr>`).join('')}</tbody>
</table></div>`;
}

export function workedExampleHTML(markups) {
  return `<div class="table-wrap"><table class="table table--stack">
<caption class="visually-hidden">Markup and margin on a $100 cost</caption>
<thead><tr><th scope="col">If it costs us $100 to make</th><th scope="col" class="num">We add</th><th scope="col" class="num">You pay</th><th scope="col" class="num">Margin</th></tr></thead>
<tbody>${workedExample(100, markups).map((r) => `<tr><td data-label="Markup">Cost + ${esc(pct(r.markup))}</td><td class="num" data-label="We add">${esc(formatMoney(r.added))}</td><td class="num" data-label="You pay">${esc(formatMoney(r.price))}</td><td class="num" data-label="Margin">${esc(pct(r.margin))}</td></tr>`).join('')}</tbody>
</table></div>`;
}

export function routeAssumptionsHTML(env) {
  const rows = routeIds(env).map((id) => {
    const e = env.environments[id] || {};
    const rate = Array.isArray(e.labour_rate_per_min) ? `${formatRange(e.labour_rate_per_min.map((v) => v * 60))}/hour` : '';
    const setup = Array.isArray(e.setup_per_style) ? formatRange(e.setup_per_style) : '';
    const lead = Array.isArray(e.lead_time_weeks) ? `${e.lead_time_weeks[0]}–${e.lead_time_weeks[1]} weeks` : '';
    return `<tr><td data-label="Route"><strong>${esc(e.label || id)}</strong></td><td class="num" data-label="Labour rate">${esc(rate)}</td><td class="num" data-label="Time factor">×${esc(String(e.efficiency ?? ''))}</td><td class="num" data-label="Overhead">${esc(pct(e.overhead_pct || 0))}</td><td class="num" data-label="Setup per style">${esc(setup)}${e.default_run_qty ? `<br><span class="muted">shared over ${esc(String(e.default_run_qty))}+</span>` : ''}</td><td class="num" data-label="Lead time">${esc(lead)}</td></tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="table table--stack">
<caption class="visually-hidden">Planning assumptions for each making route</caption>
<thead><tr><th scope="col">Route</th><th scope="col" class="num">Labour rate</th><th scope="col" class="num">Time factor</th><th scope="col" class="num">Overhead</th><th scope="col" class="num">Setup per style</th><th scope="col" class="num">Lead time</th></tr></thead>
<tbody>${rows}</tbody></table></div>`;
}

export function productLink(s) {
  const sp = new URLSearchParams();
  sp.set('id', s.id);
  if (s.route && s.route !== ROUTES[0]) sp.set('route', s.route);
  if (s.qty > 1) sp.set('qty', String(s.qty));
  return `product.html?${sp}`;
}

// ---------- browser ----------

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) return fallback;
    return await r.json();
  } catch {
    return fallback;
  }
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const status = $('#pp-status');
  const [raw, config] = await Promise.all([getJSON('data/catalog.json', null), getJSON('config.json', {})]);
  setDisplay(config);
  const cat = raw ? loadCatalog(raw) : null;
  const env = cat && cat.env;
  const markups = markupChoices(config || {}, env);

  // The markup-vs-margin example needs no catalogue.
  setHTML($('#pp-example'), workedExampleHTML(markups));
  $('#pp-default-markup').textContent = pct(typeof config.markup === 'number' ? config.markup : (env && env.markup && env.markup.default) || DEFAULT_MARKUP);

  if (!cat || !env || !cat.apparel.length) {
    status.textContent = 'The catalogue could not be loaded, so the piece-by-piece explorer is unavailable. Please refresh the page.';
    return;
  }
  setHTML($('#pp-assumptions'), routeAssumptionsHTML(env));

  let state = normalizeState(parseQuery(globalThis.location.search), cat, markups);
  const select = $('#pp-piece');
  setHTML(select, pieceOptionsHTML(cat, state.id));
  setHTML($('#pp-routes'), routesHTML(env, state.route));
  setHTML($('#pp-markups'), markupsHTML(markups, state.markup));
  $('#pp-qty').value = String(state.qty);

  const render = () => {
    const piece = cat.get(state.id);
    const x = explain(piece, state.route, state.qty, env, markups);
    const chosen = x && (x.prices.find((p) => p.markup === state.markup) || x.prices[0]);
    $('#pp-price').textContent = chosen ? formatRange(chosen.price) : 'Price on request';
    $('#pp-cost').textContent = x ? `Our cost to make it: ${formatRange(x.cost)} per piece` : '';
    setHTML($('#pp-breakdown'), breakdownHTML(x, state.markup) + (x ? orderChargesHTML(env, piece, state.route, state.markup) : ''));
    setHTML($('#pp-bar'), barHTML(x));
    setHTML($('#pp-compare'), compareHTML(x, state.markup));
    const link = $('#pp-configure');
    link.href = productLink(state);
    link.textContent = `Configure the ${piece ? piece.name : 'piece'}`;
    const bulk = $('#pp-bulk-note');
    if (x && state.route === 'bulk_factory' && state.qty < (x.env.runQty || 1)) {
      bulk.hidden = false;
      bulk.textContent = `A bulk run is priced as if at least ${x.env.runQty} pieces are made, so setup is shared ${x.env.runQty} ways. Ordering fewer than that on this route is only possible as part of a group or repeat order.`;
    } else bulk.hidden = true;
    try {
      const q = stateToQuery(state);
      globalThis.history?.replaceState(null, '', q || globalThis.location.pathname);
    } catch { /* ignore */ }
  };

  select.addEventListener('change', () => { state = { ...state, id: select.value }; render(); usage.count('pricing:piece'); });
  $('#pp-routes').addEventListener('change', (e) => {
    if (e.target && e.target.name === 'pp-route') { state = { ...state, route: e.target.value }; render(); usage.count('pricing:route'); }
  });
  $('#pp-markups').addEventListener('change', (e) => {
    if (e.target && e.target.name === 'pp-markup') { state = { ...state, markup: Number(e.target.value) }; render(); usage.count('pricing:markup'); }
  });
  const qty = $('#pp-qty');
  const setQty = (v) => { state = { ...state, qty: clampQty(v) }; qty.value = String(state.qty); render(); };
  qty.addEventListener('change', () => setQty(qty.value));
  $('#pp-qty-minus').addEventListener('click', () => setQty(state.qty - 1));
  $('#pp-qty-plus').addEventListener('click', () => setQty(state.qty + 1));

  status.hidden = true;
  $('#pp-explorer').hidden = false;
  render();
  usage.count('pricing:view');
}

if (typeof document !== 'undefined' && document.getElementById('pp-explorer')) {
  init().catch(() => {
    const s = document.getElementById('pp-status');
    if (s) { s.hidden = false; s.textContent = 'Something went wrong loading the price explorer. Please refresh the page.'; }
  });
}
