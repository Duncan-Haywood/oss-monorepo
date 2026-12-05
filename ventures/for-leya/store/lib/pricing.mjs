// Pricing: an exact port of apply_options(), cost() and price() from
// apparel/tools/wardrobe.py, plus line and order totals for the cart.
//
// Pure functions, no I/O: works in the browser and in Node. `env` is the
// parsed apparel/environments.json (also shipped as `env` in the catalogue).
// Every number here is a planning estimate until a maker quotes; the UI must
// say so wherever it shows one.
//
// Parity with the Python is checked to the cent by pricing.test.mjs against
// fixtures/pricing-parity.json (regenerate with
// `python3 store/lib/fixtures/make_pricing_fixture.py`). Keep the order of
// arithmetic the same as the Python so floats match bit for bit.

export const ROUTES = ['mtm_factory', 'atelier_one_off', 'bulk_factory'];
export const DEFAULT_MARKUP = 0.5;
export const DEFAULT_DEPOSIT_PCT = 0.3;

// Python's round(x, nd): round half to even on the exact binary value.
export function pyRound(x, nd = 0) {
  if (!Number.isFinite(x)) return x;
  // toFixed(100) prints the exact binary value; a tie is "5" then only zeros.
  const exact = Math.abs(x).toFixed(100);
  const dot = exact.indexOf('.');
  const rest = exact.slice(dot + 1 + nd);
  if (/^50*$/.test(rest)) {
    const f = 10 ** nd;
    const lo = Math.floor(Math.abs(x) * f); // exact: a tie sits on k + 0.5
    const even = lo % 2 === 0 ? lo : lo + 1;
    return (Math.sign(x) * even) / f;
  }
  // Otherwise toFixed, like Python, rounds the exact binary value.
  return Number(x.toFixed(nd));
}

// Round to cents for display (Python rounds unit costs/prices with round(x, 2)).
export const cents = (x) => pyRound(x, 2);

function envRoute(env, envKey) {
  const e = env && env.environments && env.environments[envKey];
  if (!e) throw new Error(`unknown route ${JSON.stringify(envKey)}`);
  return e;
}

/**
 * apply_options(p, selected). selected: {optionId: choiceId}; missing options
 * take their default. Throws on an unknown choice, as the Python does.
 * Returns {chosen: [[opt, choice], ...], pom: {code: value}, deltas: {material, labourMin, cost: [lo, hi]}}.
 */
export function applyOptions(p, selected) {
  const pom = {};
  for (const m of p.pom || []) pom[m.code] = m.base;
  let dMat = 0, dLab = 0;
  let dCost = [0, 0];
  const chosen = [];
  for (const opt of p.tailoring_options || []) {
    const sel = selected || {};
    const cid = Object.prototype.hasOwnProperty.call(sel, opt.id) ? sel[opt.id] : opt.default;
    const ch = opt.choices.find((c) => c.id === cid);
    if (!ch) throw new Error(`${p.id}: unknown choice ${JSON.stringify(cid)} for option ${JSON.stringify(opt.id)}`);
    chosen.push([opt, ch]);
    for (const [code, dv] of Object.entries(ch.pom_delta || {})) {
      if (code in pom) pom[code] = pyRound(pom[code] + dv, 1);
    }
    dMat += ch.material_delta || 0;
    dLab += ch.labour_delta_minutes || 0;
    const cd = ch.cost_delta || [0, 0];
    dCost = [dCost[0] + cd[0], dCost[1] + cd[1]];
  }
  return { chosen, pom, deltas: { material: dMat, labourMin: dLab, cost: dCost } };
}

/**
 * cost(p, env_key, qty, selected). Returns {low, high}, each with
 * materials, trims, labour, labour_min, overhead, setup_share, unit_cost
 * (same keys as the Python). Bulk runs amortise setup over at least the
 * route's default_run_qty.
 */
export function cost(p, envKey, { env, qty = 1, selected = null } = {}) {
  const e = envRoute(env, envKey);
  const { material: dMat, labourMin: dLab, cost: dCost } = applyOptions(p, selected).deltas;
  const res = {};
  ['low', 'high'].forEach((side, i) => {
    let mat = 0;
    p.materials.forEach((m, k) => {
      const cons = m.consumption + (k === 0 ? dMat : 0);
      mat += Math.max(cons, 0) * m.est_cost_per_unit[i];
    });
    let trimSum = 0;
    for (const t of p.trims || []) trimSum += t.qty * t.est_cost_each[i];
    const trims = trimSum + dCost[i];
    // Options can cut labour, never below a floor share of the spec's minutes.
    const baseMin = p.labour_minutes[i];
    const floorPct = env && env.labour_floor_pct != null ? env.labour_floor_pct : 0;
    const mins = Math.max(baseMin + dLab, baseMin * floorPct) * e.efficiency;
    const lab = mins * e.labour_rate_per_min[i];
    const sub = mat + trims + lab;
    const unit = sub * (1 + e.overhead_pct);
    const run = envKey !== 'bulk_factory' ? qty : Math.max(qty, e.default_run_qty ?? 1);
    const setup = e.setup_per_style[i] / run;
    const freight = (e.freight_per_unit || [0, 0])[i];
    res[side] = {
      materials: mat, trims, labour: lab, labour_min: mins,
      overhead: sub * e.overhead_pct, setup_share: setup, freight,
      unit_cost: unit + setup + freight,
    };
  });
  return res;
}

/** price(c, markup): [low, high] unit price. markup defaults to env.markup.default, then 0.5. */
export function price(c, markup = null, env = null) {
  const m = markup == null ? (env && env.markup && env.markup.default != null ? env.markup.default : DEFAULT_MARKUP) : markup;
  return [c.low.unit_cost * (1 + m), c.high.unit_cost * (1 + m)];
}

function resolvePiece(line, pieces) {
  const ref = line.piece;
  if (ref && typeof ref === 'object') return ref;
  const p = pieces && (pieces instanceof Map ? pieces.get(ref) : pieces[ref]);
  if (!p) throw new Error(`unknown piece ${JSON.stringify(ref)}`);
  return p;
}

function lineQty(line) {
  const q = line.qty == null ? 1 : Math.floor(Number(line.qty));
  if (!Number.isFinite(q) || q < 1) throw new Error(`bad quantity ${JSON.stringify(line.qty)}`);
  return q;
}

/**
 * One cart/order line. line: {piece: <piece object or id>, route, qty, options}.
 * `pieces` (object or Map of id -> piece) resolves a string id.
 * Returns unit and line [low, high] cost and price, unrounded.
 */
export function lineTotal(line, env, markup = null, pieces = null) {
  const p = resolvePiece(line, pieces);
  const route = line.route || (env && env.default_route) || ROUTES[0];
  const qty = lineQty(line);
  const c = cost(p, route, { env, qty, selected: line.options || null });
  const pr = price(c, markup, env);
  return {
    piece: p.id, route, qty,
    unitCost: [c.low.unit_cost, c.high.unit_cost],
    unitPrice: pr,
    cost: [c.low.unit_cost * qty, c.high.unit_cost * qty],
    price: [pr[0] * qty, pr[1] * qty],
    breakdown: c,
  };
}

/**
 * One-time charges for an order, as wardrobe.py's order_level(): the client's
 * fit block (her first garment order only) and one batch setup per factory
 * route used. Returns [{id, label, covers, cost:[low, high]}].
 */
export function orderLevel(lines, env, pieces = null, { firstGarmentOrder = true } = {}) {
  const ol = (env && env.order_level) || {};
  const out = [];
  const defRoute = (env && env.default_route) || ROUTES[0];
  const fb = ol.fit_block;
  if (fb && firstGarmentOrder && (lines || []).some((ln) => {
    try { return fb.applies_to_categories.includes(resolvePiece(ln, pieces).category); } catch { return false; }
  })) out.push({ id: 'fit_block', label: fb.label, covers: fb.covers, cost: [fb.cost[0], fb.cost[1]] });
  const bs = ol.batch_setup;
  if (bs) {
    const used = [...new Set((lines || []).map((ln) => ln.route || defRoute))].filter((r) => bs.applies_to_routes.includes(r)).sort();
    for (const r of used) {
      const label = envRoute(env, r).label;
      out.push({ id: `batch_setup:${r}`, label: `${bs.label}: ${label}`, covers: bs.covers, cost: [bs.cost[0], bs.cost[1]] });
    }
  }
  return out;
}

/**
 * Whole order, summed line by line as wardrobe.py's order() does, plus the
 * order-level charges (fit block, batch setup).
 * Returns {lines, units, cost, price, mid, deposit, balance, markup, depositPct}
 * with [low, high] ranges, unrounded (format with cents()).
 */
export function orderTotals(lines, env, markup = null, depositPct = DEFAULT_DEPOSIT_PCT, pieces = null, { firstGarmentOrder = true } = {}) {
  const m = markup == null ? (env && env.markup && env.markup.default != null ? env.markup.default : DEFAULT_MARKUP) : markup;
  const d = depositPct == null ? DEFAULT_DEPOSIT_PCT : depositPct;
  if (!(d >= 0 && d <= 1)) throw new Error(`depositPct must be between 0 and 1, got ${depositPct}`);
  const tot = [0, 0, 0, 0];
  let units = 0;
  const out = [];
  for (const ln of lines || []) {
    const t = lineTotal(ln, env, m, pieces);
    [t.cost[0], t.cost[1], t.price[0], t.price[1]].forEach((v, i) => { tot[i] += v; });
    units += t.qty;
    out.push(t);
  }
  const extra = out.length ? orderLevel(lines, env, pieces, { firstGarmentOrder }) : [];
  for (const x of extra) {
    x.price = [x.cost[0] * (1 + m), x.cost[1] * (1 + m)];
    [x.cost[0], x.cost[1], x.price[0], x.price[1]].forEach((v, i) => { tot[i] += v; });
  }
  const priceR = [tot[2], tot[3]];
  const deposit = [priceR[0] * d, priceR[1] * d];
  return {
    lines: out, orderLevel: extra, units, markup: m, depositPct: d,
    cost: [tot[0], tot[1]],
    price: priceR,
    mid: (priceR[0] + priceR[1]) / 2,
    deposit,
    balance: [priceR[0] - deposit[0], priceR[1] - deposit[1]],
  };
}
