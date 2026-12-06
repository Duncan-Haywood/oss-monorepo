// Wardrobe planner: a short questionnaire turns into a balanced plan of up to
// 100 made-to-measure pieces drawn from the catalogue.
//
// The planning model is our own, written out below so anyone can read why a
// piece was chosen. It is deterministic: the same answers and catalogue always
// give the same plan (no randomness, no clock). In order:
//
//   1. Category quotas. Each category has a base share of a wardrobe (BASE),
//      reweighted by the lifestyle mix (OCCASION_AFFINITY) and the climate
//      (CLIMATE_CATEGORY). Only categories the catalogue has are used, each is
//      capped by how many distinct (piece, colourway) slots it can offer, and
//      counts are allocated by largest remainder.
//   2. Filling. Slots are filled one at a time, always in the category that is
//      furthest behind its quota. Within a category every candidate (a piece in
//      its next unused colourway) is scored on occasion coverage (occasions the
//      plan is still short of count more), climate fit (from fibre content),
//      preferred colours, price against the per-piece budget, and a penalty for
//      repeating a design. Ties break on piece id, then colourway order.
//   3. Budget. If the plan's high estimate is over the ceiling, the dearest
//      pieces are swapped for the cheapest similar piece in the same category
//      that shares an occasion, until it fits or nothing cheaper is left.
//
// Pure helpers are exported for Node tests (js/plan.test.mjs). Catalogue text
// reaches the DOM only through esc(); flats only after sanitizeSvg() (imageFor).
// Every price is a planning estimate until a maker quotes, and says so.

import { loadCatalog, categories } from '../lib/catalog.mjs';
import { createCart, cartTotals, DEFAULT_ROUTE } from '../lib/cart.mjs';
import { DEFAULT_DEPOSIT_PCT, DEFAULT_MARKUP } from '../lib/pricing.mjs';
import { imageFor, AI_LABEL } from '../lib/images.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { makePriceOf, categoryLabel, occasionLabel, formatRange, formatMoney } from './shop.js';
import { setDisplay } from '../lib/money.mjs';

export const STORAGE_KEY = 'pw.plan.v1';
export const OCCASIONS = ['work', 'evening', 'day', 'travel', 'resort'];
export const MIN_SIZE = 10;
export const MAX_SIZE = 100;
export const MAX_PER_DESIGN = 3; // the same design in at most three colourways

export const CLIMATES = [
  { id: 'cold', label: 'Cold', hint: 'Long winters, cool summers', warmth: 1 },
  { id: 'temperate', label: 'Temperate', hint: 'Four seasons', warmth: 0.1 },
  { id: 'warm', label: 'Warm', hint: 'Mild winters, hot summers', warmth: -0.5 },
  { id: 'hot', label: 'Hot', hint: 'Tropical or desert heat', warmth: -1 },
];
const CLIMATE_IDS = CLIMATES.map((c) => c.id);

export const COLOUR_FAMILIES = [
  { id: 'black', label: 'Black and charcoal', swatch: '#1d1b1f', words: ['black', 'jet', 'charcoal', 'gunmetal', 'pewter'] },
  { id: 'light', label: 'Ivory and white', swatch: '#f4efe4', words: ['ivory', 'white', 'ecru', 'oyster', 'optic', 'pearl', 'bridal', 'natural', 'undyed'] },
  { id: 'earth', label: 'Camel and earth', swatch: '#b0875a', words: ['camel', 'sand', 'stone', 'oatmeal', 'khaki', 'chocolate', 'cognac', 'bronze', 'flax', 'terracotta', 'champagne', 'gold', 'brass'] },
  { id: 'grey', label: 'Greys', swatch: '#8c8a90', words: ['grey', 'gray', 'silver', 'melange', 'heather', 'flannel'] },
  { id: 'blue', label: 'Navy and blues', swatch: '#24365e', words: ['navy', 'blue', 'cobalt', 'indigo', 'midnight', 'denim', 'rinse', 'wash', 'sky'] },
  { id: 'red', label: 'Reds and wine', swatch: '#7a1f2b', words: ['red', 'garnet', 'oxblood', 'burgundy', 'bordeaux', 'claret', 'scarlet', 'coral'] },
  { id: 'pink', label: 'Pinks and lilac', swatch: '#e3a9b8', words: ['pink', 'blush', 'rose', 'fuchsia', 'magenta', 'lilac', 'violet', 'orchid', 'nude'] },
  { id: 'green', label: 'Greens', swatch: '#3f6b4f', words: ['green', 'emerald', 'sage', 'olive', 'forest', 'mint', 'pistachio'] },
];
const FAMILY_IDS = COLOUR_FAMILIES.map((f) => f.id);
const NEUTRALS = new Set(['black', 'light', 'earth', 'grey', 'blue']);

// Share of a typical wardrobe per category, before the mix and climate.
export const BASE = {
  top: 0.22, dress: 0.2, trouser: 0.13, knit: 0.11, skirt: 0.07, outerwear: 0.07,
  suit: 0.06, lounge: 0.05, swim: 0.04, shoe: 0.03, accessory: 0.02,
};
const BASE_OTHER = 0.03;

// How much each occasion leans on a category (1 = neutral, missing = 1).
export const OCCASION_AFFINITY = {
  work: { top: 1.6, trouser: 1.6, suit: 2, knit: 1.2, skirt: 1.2, dress: 0.8, outerwear: 1.2, lounge: 0.2, swim: 0 },
  evening: { dress: 2.4, top: 1, skirt: 1.2, trouser: 0.7, suit: 0.8, knit: 0.5, outerwear: 0.8, lounge: 0.3, swim: 0 },
  day: { top: 1.4, trouser: 1.3, skirt: 1.2, knit: 1.2, dress: 1, lounge: 0.8, swim: 0.3 },
  travel: { knit: 1.5, trouser: 1.4, top: 1.3, lounge: 1.4, dress: 0.8, outerwear: 1.2, skirt: 0.6, swim: 0.5 },
  resort: { dress: 1.5, top: 1.2, swim: 2.5, lounge: 1.3, trouser: 0.9, knit: 0.5, outerwear: 0.3, suit: 0.2 },
};

// Climate multipliers per category (missing = 1).
export const CLIMATE_CATEGORY = {
  cold: { knit: 1.6, outerwear: 1.6, suit: 1.1, swim: 0.3 },
  temperate: {},
  warm: { knit: 0.6, outerwear: 0.5, swim: 1.5, dress: 1.1 },
  hot: { knit: 0.35, outerwear: 0.25, swim: 2, dress: 1.15 },
};

// Catalogue occasions that are not questionnaire answers count toward these.
const OCCASION_ALIASES = { cocktail: { evening: 0.7 }, lounge: { travel: 0.4, resort: 0.4 } };

// Fibre warmth: +1 warm (wool), -1 cool (linen). First match wins, in order.
const FIBRES = [
  [/cashmere|alpaca|mohair|merino|wool|flannel|tweed/i, 1],
  [/leather|lambskin|suede|shearling/i, 0.8],
  [/linen|flax/i, -1],
  [/cotton|denim|seersucker|chambray/i, -0.4],
  [/silk|viscose|cupro|modal|acetate/i, -0.2],
];

export const DEFAULT_ANSWERS = Object.freeze({
  mix: Object.freeze({ work: 30, evening: 15, day: 30, travel: 15, resort: 10 }),
  climate: 'temperate',
  budget: null,
  colours: Object.freeze([]),
  size: MAX_SIZE,
});

// ---------- answers ----------

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/** Clean questionnaire answers: unknown keys dropped, numbers clamped, defaults filled. */
export function normalizeAnswers(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const mix = {};
  const rm = r.mix && typeof r.mix === 'object' ? r.mix : DEFAULT_ANSWERS.mix;
  for (const o of OCCASIONS) {
    const v = num(rm[o]);
    mix[o] = Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 0;
  }
  const climate = CLIMATE_IDS.includes(r.climate) ? r.climate : DEFAULT_ANSWERS.climate;
  const b = num(r.budget);
  const budget = Number.isFinite(b) && b > 0 ? Math.min(Math.round(b), 10_000_000) : null;
  const colours = [...new Set((Array.isArray(r.colours) ? r.colours : []).filter((c) => FAMILY_IDS.includes(c)))];
  const s = num(r.size);
  const size = Number.isFinite(s) ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(s))) : DEFAULT_ANSWERS.size;
  return { mix, climate, budget, colours, size };
}

/** The mix as fractions that sum to 1 (an all-zero mix is spread evenly). */
export function mixShares(mix) {
  const vals = OCCASIONS.map((o) => Math.max(0, num(mix && mix[o]) || 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const out = {};
  OCCASIONS.forEach((o, i) => { out[o] = total > 0 ? vals[i] / total : 1 / OCCASIONS.length; });
  return out;
}

/** Whole-number percentages that sum to exactly 100 (largest remainder). */
export function mixPercents(mix) {
  const sh = mixShares(mix);
  return allocate(OCCASIONS.map((o) => [o, sh[o]]), 100);
}

// ---------- piece features ----------

/** Colour family ids a colourway name belongs to. */
export function colourFamilies(name) {
  const s = String(name || '').toLowerCase();
  return COLOUR_FAMILIES.filter((f) => f.words.some((w) => new RegExp(`\\b${w}`).test(s))).map((f) => f.id);
}

/** Position of the visitor's highest-ranked preference that `fams` contains, or -1. */
export function preferenceRank(preferred, fams) {
  for (let i = 0; i < preferred.length; i++) if (fams.includes(preferred[i])) return i;
  return -1;
}

/** Colourways in planning order: preferred families first (in the visitor's order), then neutrals, then the rest. */
export function colourOrder(piece, preferred = []) {
  const cws = (piece.colourways || []).filter(Boolean);
  const rank = (cw) => {
    const fams = colourFamilies(cw);
    const i = preferenceRank(preferred, fams);
    if (i >= 0) return i;
    if (fams.some((f) => NEUTRALS.has(f))) return preferred.length;
    return preferred.length + 1;
  };
  return cws.map((cw, i) => [cw, rank(cw), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([cw]) => cw);
}

/** Warmth of a piece from its shell fibre: +1 warm (wool) to -1 cool (linen); 0 when unknown. */
export function warmth(piece) {
  const mats = piece.materials || [];
  const shell = mats.find((m) => /shell|main|body/i.test(String(m && m.role))) || mats[0];
  if (!shell) return 0;
  const text = `${shell.composition || ''} ${shell.name || ''}`;
  for (const [re, w] of FIBRES) if (re.test(text)) return w;
  return 0;
}

/** {occasion: weight} the piece covers, with cocktail/lounge mapped onto questionnaire occasions. */
export function coverage(piece) {
  const out = {};
  for (const o of piece.occasion || []) {
    if (OCCASIONS.includes(o)) out[o] = Math.max(out[o] || 0, 1);
    for (const [to, w] of Object.entries(OCCASION_ALIASES[o] || {})) out[to] = Math.max(out[to] || 0, w);
  }
  return out;
}

// ---------- allocation ----------

/** Largest-remainder allocation of `total` across [key, weight] pairs; optional caps {key: max}. */
export function allocate(pairs, total, caps = null) {
  const out = {};
  for (const [k] of pairs) out[k] = 0;
  let left = Math.max(0, Math.floor(total));
  let open = pairs.filter(([k, w]) => w > 0 && (!caps || (caps[k] ?? Infinity) > 0));
  while (left > 0 && open.length) {
    const sum = open.reduce((a, [, w]) => a + w, 0);
    const exact = open.map(([k, w]) => [k, (w / sum) * left]);
    let given = 0;
    const rema = [];
    for (const [k, x] of exact) {
      const room = caps ? (caps[k] ?? Infinity) - out[k] : Infinity;
      const f = Math.min(Math.floor(x), room);
      out[k] += f;
      given += f;
      if (out[k] < (caps ? (caps[k] ?? Infinity) : Infinity)) rema.push([k, x - Math.floor(x)]);
    }
    left -= given;
    rema.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    for (const [k] of rema) {
      if (left <= 0) break;
      out[k] += 1;
      left -= 1;
    }
    open = open.filter(([k]) => out[k] < (caps ? (caps[k] ?? Infinity) : Infinity));
    if (given === 0 && rema.length === 0) break;
  }
  return out;
}

/** Slots a piece can fill (distinct colourways, at most MAX_PER_DESIGN; a piece with none offers one). */
const slotsOf = (p) => Math.min(MAX_PER_DESIGN, Math.max(1, (p.colourways || []).filter(Boolean).length));

/** {category: count} for a plan of answers.size pieces from catalogue `cat`. */
export function categoryTargets(cat, answers) {
  const a = normalizeAnswers(answers);
  const sh = mixShares(a.mix);
  const cats = categories(cat);
  const caps = {};
  for (const c of cats) caps[c] = cat.apparel.filter((p) => p.category === c).reduce((n, p) => n + slotsOf(p), 0);
  const pairs = cats.map((c) => {
    const base = BASE[c] ?? BASE_OTHER;
    const occ = OCCASIONS.reduce((s, o) => s + sh[o] * (OCCASION_AFFINITY[o][c] ?? 1), 0);
    const clim = (Object.hasOwn(CLIMATE_CATEGORY, a.climate) ? CLIMATE_CATEGORY[a.climate][c] : undefined) ?? 1;
    return [c, base * occ * clim];
  });
  const capacity = Object.values(caps).reduce((x, y) => x + y, 0);
  return allocate(pairs, Math.min(a.size, capacity), caps);
}

// ---------- scoring ----------

function occasionScore(piece, sh, covered, size) {
  let s = 0;
  for (const [o, w] of Object.entries(coverage(piece))) {
    const target = sh[o] * size;
    if (target <= 0) continue;
    s += w * sh[o] * (target / (target + (covered[o] || 0)));
  }
  return s;
}

/** Score one candidate. ctx: {answers, shares, covered, uses, priceOf, size}. Higher is better. */
export function scoreCandidate(piece, colour, ctx) {
  const { answers, shares, covered = {}, uses = 0, priceOf, size } = ctx;
  let s = 4 * occasionScore(piece, shares, covered, size);
  const want = CLIMATES.find((c) => c.id === answers.climate).warmth;
  s -= 0.6 * Math.abs(warmth(piece) - want);
  if (answers.colours.length) {
    const fams = colourFamilies(colour);
    const i = preferenceRank(answers.colours, fams);
    if (i >= 0) s += 0.6 - 0.05 * i;
    else if (fams.some((f) => NEUTRALS.has(f))) s += 0.15;
  }
  if (answers.budget && priceOf) {
    const r = priceOf(piece);
    if (r) {
      const per = answers.budget / size;
      const ratio = r[1] / per;
      s -= 0.15 * ratio + (ratio > 1 ? 0.8 * (ratio - 1) : 0);
    }
  }
  s -= 0.9 * uses;
  return s;
}

const cmpId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function usesById(items) {
  const m = new Map();
  for (const it of items) m.set(it.id, (m.get(it.id) || 0) + 1);
  return m;
}

function coveredBy(cat, items) {
  const cov = {};
  for (const it of items) {
    const p = cat.get(it.id);
    if (!p) continue;
    for (const [o, w] of Object.entries(coverage(p))) cov[o] = (cov[o] || 0) + w;
  }
  return cov;
}

const slotKey = (id, colour) => `${id}\u0000${colour}`;

/**
 * Ranked candidates for one category given the items already planned:
 * [{id, colour, score}], best first. Each piece offers its next unused colourway.
 */
export function candidates(cat, category, items, answers, { priceOf = null, size = null, exclude = null } = {}) {
  const a = normalizeAnswers(answers);
  const shares = mixShares(a.mix);
  const n = size || a.size;
  const taken = new Set(items.map((it) => slotKey(it.id, it.colour)));
  const uses = usesById(items);
  const covered = coveredBy(cat, items);
  const out = [];
  for (const p of cat.apparel) {
    if (category && p.category !== category) continue;
    if (exclude && exclude.has(p.id)) continue;
    const u = uses.get(p.id) || 0;
    if (u >= slotsOf(p)) continue;
    const cws = colourOrder(p, a.colours);
    const colour = cws.length ? cws.find((cw) => !taken.has(slotKey(p.id, cw))) : '';
    if (colour === undefined) continue;
    out.push({ id: p.id, colour, score: scoreCandidate(p, colour, { answers: a, shares, covered, uses: u, priceOf, size: n }) });
  }
  return out.sort((x, y) => y.score - x.score || cmpId(x.id, y.id));
}

// ---------- plan ----------

function lowHigh(priceOf, cat, items) {
  const sum = [0, 0];
  for (const it of items) {
    const p = cat.get(it.id);
    const r = p && priceOf ? priceOf(p) : null;
    if (r) { sum[0] += r[0] * (it.qty || 1); sum[1] += r[1] * (it.qty || 1); }
  }
  return sum;
}

/**
 * Build a plan. Returns {answers, targets, items: [{id, colour, qty: 1, category}]}.
 * opts.priceOf(piece) -> [low, high] per unit (shop.js makePriceOf); needed for the budget.
 */
export function buildPlan(cat, answers, { priceOf = null } = {}) {
  const a = normalizeAnswers(answers);
  const targets = categoryTargets(cat, a);
  const size = Object.values(targets).reduce((x, y) => x + y, 0);
  const items = [];
  const filled = {};
  for (const c of Object.keys(targets)) filled[c] = 0;
  const order = Object.keys(targets).sort();
  for (let t = 0; t < size; t++) {
    let best = null;
    for (const c of order) {
      if (filled[c] >= targets[c]) continue;
      const behind = (targets[c] - filled[c]) / targets[c];
      if (!best || behind > best.behind) best = { c, behind };
    }
    if (!best) break;
    const [pick] = candidates(cat, best.c, items, a, { priceOf, size });
    if (!pick) { targets[best.c] = filled[best.c]; t--; continue; }
    items.push({ id: pick.id, colour: pick.colour, qty: 1, category: best.c });
    filled[best.c] += 1;
  }
  const plan = { answers: a, targets, items };
  return a.budget && priceOf ? fitBudget(cat, plan, { priceOf }) : plan;
}

/**
 * Swap the dearest pieces for cheaper ones in the same category that share an
 * occasion, until the high estimate fits answers.budget. Never adds or drops pieces.
 */
export function fitBudget(cat, plan, { priceOf }) {
  const a = plan.answers;
  if (!a.budget || !priceOf) return plan;
  let items = plan.items.map((it) => ({ ...it }));
  const hi = (it) => (priceOf(cat.get(it.id)) || [0, 0])[1];
  for (let guard = 0; guard < items.length * 2; guard++) {
    if (lowHigh(priceOf, cat, items)[1] + fixedHigh(cat, items) <= a.budget) break;
    const order = items.map((it, i) => [i, hi(it)]).sort((x, y) => y[1] - x[1] || x[0] - y[0]);
    let swapped = false;
    for (const [i, h] of order) {
      const cur = cat.get(items[i].id);
      const occ = new Set(Object.keys(coverage(cur)));
      const rest = items.filter((_, j) => j !== i);
      const alts = candidates(cat, cur.category, rest, a, { priceOf, size: items.length })
        .map((c) => ({ ...c, hi: (priceOf(cat.get(c.id)) || [Infinity, Infinity])[1] }))
        .filter((c) => c.hi < h && Object.keys(coverage(cat.get(c.id))).some((o) => occ.has(o)))
        .sort((x, y) => x.hi - y.hi || y.score - x.score || cmpId(x.id, y.id));
      if (alts.length) {
        items[i] = { ...items[i], id: alts[0].id, colour: alts[0].colour };
        swapped = true;
        break;
      }
    }
    if (!swapped) break;
  }
  return { ...plan, items };
}

/** High estimate of the plan's one-time charges (fit block, batch setup), which count against a budget. */
function fixedHigh(cat, items) {
  if (!items.length) return 0;
  const t = cartTotals(items.map((it) => ({ kind: 'apparel', id: it.id, colour: it.colour, options: {}, qty: 1, route: DEFAULT_ROUTE, key: `${it.id}|${it.colour}` })),
    { env: cat.env, pieces: cat });
  return (t.orderLevel || []).reduce((sum, x) => sum + x.price[1], 0);
}

/** Remove the dearest pieces until the high estimate fits the budget. */
export function trimToBudget(cat, plan, { priceOf }) {
  const b = plan.answers.budget;
  if (!b || !priceOf) return plan;
  let items = plan.items.slice();
  while (items.length && lowHigh(priceOf, cat, items)[1] + fixedHigh(cat, items) > b) {
    let worst = 0, wh = -1;
    items.forEach((it, i) => { const h = (priceOf(cat.get(it.id)) || [0, 0])[1]; if (h > wh) { wh = h; worst = i; } });
    items = items.filter((_, i) => i !== worst);
  }
  return { ...plan, items };
}

// ---------- edits (pure) ----------

export function removeItem(plan, index) {
  return { ...plan, items: plan.items.filter((_, i) => i !== index) };
}

export function replaceItem(plan, index, next) {
  if (index < 0 || index >= plan.items.length) return plan;
  const items = plan.items.slice();
  items[index] = { ...items[index], ...next, qty: 1 };
  return { ...plan, items };
}

export function addItem(plan, item) {
  if (plan.items.length >= MAX_SIZE) return plan;
  return { ...plan, items: [...plan.items, { id: item.id, colour: item.colour || '', qty: 1, category: item.category }] };
}

/** Alternatives for the item at `index`: same category, best first, excluding slots already planned. */
export function alternativesFor(cat, plan, index, { priceOf = null, limit = 8 } = {}) {
  const it = plan.items[index];
  const p = it && cat.get(it.id);
  if (!p) return [];
  const rest = plan.items.filter((_, i) => i !== index);
  const exclude = new Set([it.id]);
  return candidates(cat, p.category, rest, plan.answers, { priceOf, size: Math.max(plan.items.length, MIN_SIZE), exclude }).slice(0, limit);
}

/** Every colourway of the item's piece that the plan does not already use (plus its own). */
export function colourChoices(cat, plan, index) {
  const it = plan.items[index];
  const p = it && cat.get(it.id);
  if (!p) return [];
  const taken = new Set(plan.items.filter((_, i) => i !== index && plan.items[i].id === it.id).map((x) => x.colour));
  return colourOrder(p, plan.answers.colours).filter((cw) => !taken.has(cw));
}

// ---------- summary ----------

/** Cart lines for the plan (default tailoring options, default route). */
export function planLines(plan) {
  return plan.items.map((it) => ({ kind: 'apparel', id: it.id, colour: it.colour, options: {}, qty: 1, route: DEFAULT_ROUTE }));
}

/**
 * Counts, estimate and coverage for the page.
 * opts: {env, markup, depositPct}. Totals come from cart.mjs cartTotals, so they match the cart.
 */
export function summarize(cat, plan, opts = {}) {
  const counts = {};
  for (const c of Object.keys(plan.targets || {})) counts[c] = 0;
  for (const it of plan.items) counts[it.category] = (counts[it.category] || 0) + 1;
  const totals = cartTotals(planLines(plan), {
    env: opts.env ?? cat.env, pieces: cat, markup: opts.markup ?? null,
    depositPct: opts.depositPct ?? DEFAULT_DEPOSIT_PCT,
  });
  const cov = coveredBy(cat, plan.items);
  const pct = mixPercents(plan.answers.mix);
  const n = plan.items.length || 1;
  const occasions = OCCASIONS.map((o) => {
    const pieces = plan.items.filter((it) => { const p = cat.get(it.id); return p && (coverage(p)[o] || 0) > 0; }).length;
    return { id: o, wanted: pct[o], pieces, share: Math.round(((cov[o] || 0) / n) * 100) };
  });
  const budget = plan.answers.budget;
  const fits = budget == null ? null : totals.price[1] <= budget ? 'fits' : totals.price[0] <= budget ? 'maybe' : 'over';
  return { counts, totals, occasions, budget, fits, size: plan.items.length };
}

// ---------- persistence ----------

/** Load a saved plan, dropping items whose piece left the catalogue. Null when none or unreadable. */
export function loadPlan(storage, cat) {
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || o.v !== 1 || !Array.isArray(o.items)) return null;
    const answers = normalizeAnswers(o.answers);
    const items = o.items.slice(0, MAX_SIZE)
      .map((it) => ({ id: String(it && it.id || ''), colour: String(it && it.colour || '').slice(0, 120) }))
      .filter((it) => cat.get(it.id) && cat.get(it.id).kind === 'apparel')
      .map((it) => ({ ...it, qty: 1, category: cat.get(it.id).category }));
    const targets = categoryTargets(cat, answers);
    return { answers, targets, items };
  } catch {
    return null;
  }
}

export function savePlan(storage, plan) {
  try {
    if (!storage) return false;
    const items = plan.items.map(({ id, colour }) => ({ id, colour }));
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, answers: plan.answers, items }));
    return true;
  } catch {
    return false;
  }
}

export function saveAnswers(storage, answers) {
  try {
    if (!storage) return false;
    const prev = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
    const items = prev && prev.v === 1 && Array.isArray(prev.items) ? prev.items : [];
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, answers: normalizeAnswers(answers), items }));
    return true;
  } catch {
    return false;
  }
}

// ---------- rendering (strings; every catalogue value escaped) ----------

function thumbHTML(piece, images) {
  const img = imageFor(piece, 'product', images);
  return img.ai
    ? `<span class="plan-thumb"><img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy" decoding="async"><span class="ai-badge">${esc(AI_LABEL)}</span></span>`
    : `<span class="plan-thumb plan-thumb--flat" role="img" aria-label="${esc(img.alt)}">${img.svg}</span>`;
}

export function itemHTML(cat, plan, index, priceOf, images = null) {
  const it = plan.items[index];
  const p = cat.get(it.id);
  if (!p) return '';
  const r = priceOf ? priceOf(p) : null;
  const colours = colourChoices(cat, plan, index);
  const colourCtl = colours.length > 1
    ? `<label class="visually-hidden" for="pl-colour-${index}">Colour for ${esc(p.name)}</label>
       <select class="select plan-colour" id="pl-colour-${index}" data-act="colour" data-i="${index}">${colours.map((cw) => `<option value="${esc(cw)}"${cw === it.colour ? ' selected' : ''}>${esc(cw)}</option>`).join('')}</select>`
    : `<span class="plan-item__colour">${esc(it.colour || 'Colour on request')}</span>`;
  const occ = p.occasion.map(occasionLabel).join(', ');
  return `<li class="plan-item" data-i="${index}">
  ${thumbHTML(p, images)}
  <div class="plan-item__body">
    <a class="plan-item__name" href="product.html?id=${esc(encodeURIComponent(p.id))}">${esc(p.name)}</a>
    <span class="plan-item__meta">${esc(occ)}</span>
    ${colourCtl}
  </div>
  <div class="plan-item__side">
    <span class="plan-item__price">${r ? esc(formatRange(r)) : 'Price on request'}</span>
    <div class="btn-row">
      <button type="button" class="btn btn--sm" data-act="swap" data-i="${index}">Swap</button>
      <button type="button" class="btn btn--sm btn--ghost" data-act="remove" data-i="${index}" aria-label="Remove ${esc(p.name)} (${esc(it.colour)})">Remove</button>
    </div>
  </div>
</li>`;
}

export function groupsHTML(cat, plan, priceOf, images = null) {
  const by = {};
  plan.items.forEach((it, i) => { (by[it.category] = by[it.category] || []).push(i); });
  const cats = Object.keys(by).sort((a, b) => by[b].length - by[a].length || cmpId(a, b));
  return cats.map((c) => `<section class="plan-group" aria-labelledby="pl-g-${esc(c)}">
  <h3 id="pl-g-${esc(c)}">${esc(categoryLabel(c))} <span class="chip__count">${by[c].length}</span></h3>
  <ul class="plan-list">${by[c].map((i) => itemHTML(cat, plan, i, priceOf, images)).join('')}</ul>
</section>`).join('');
}

export function candidateHTML(cat, c, priceOf) {
  const p = cat.get(c.id);
  if (!p) return '';
  const r = priceOf ? priceOf(p) : null;
  return `<li class="plan-alt">
  <div class="plan-item__body">
    <span class="plan-item__name">${esc(p.name)}</span>
    <span class="plan-item__meta">${esc(c.colour || 'Colour on request')} · ${esc(p.occasion.map(occasionLabel).join(', '))}</span>
  </div>
  <div class="plan-item__side">
    <span class="plan-item__price">${r ? esc(formatRange(r)) : 'Price on request'}</span>
    <button type="button" class="btn btn--sm btn--primary" data-pick="${esc(c.id)}" data-colour="${esc(c.colour)}" aria-label="Choose ${esc(p.name)} (${esc(c.colour || 'colour on request')})">Choose</button>
  </div>
</li>`;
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

function readForm(doc) {
  const $ = (s) => doc.querySelector(s);
  const mix = {};
  for (const o of OCCASIONS) mix[o] = Number($(`#pl-mix-${o}`).value);
  const climate = (doc.querySelector('input[name="pl-climate"]:checked') || {}).value;
  const colours = [...doc.querySelectorAll('#pl-colours [aria-pressed="true"]')].map((b) => b.dataset.family);
  return normalizeAnswers({ mix, climate, budget: $('#pl-budget').value, colours, size: $('#pl-size').value });
}

function writeForm(doc, a) {
  const $ = (s) => doc.querySelector(s);
  for (const o of OCCASIONS) $(`#pl-mix-${o}`).value = String(a.mix[o]);
  const r = doc.querySelector(`input[name="pl-climate"][value="${a.climate}"]`);
  if (r) r.checked = true;
  $('#pl-budget').value = a.budget ? String(a.budget) : '';
  $('#pl-size').value = String(a.size);
  for (const b of doc.querySelectorAll('#pl-colours [data-family]')) {
    b.setAttribute('aria-pressed', a.colours.includes(b.dataset.family) ? 'true' : 'false');
  }
}

export async function init(doc = document) {
  const $ = (s) => doc.querySelector(s);
  const status = $('#pl-status');
  const [raw, images, config] = await Promise.all([
    getJSON('data/catalog.json', null),
    getJSON('data/images.json', null),
    getJSON('config.json', {}),
  ]);
  setDisplay(config);
  if (!raw) {
    status.textContent = 'The catalogue could not be loaded. Please refresh the page.';
    return;
  }
  const cat = loadCatalog(raw);
  const markup = typeof config.markup === 'number' ? config.markup : null;
  const depositPct = typeof config.depositPct === 'number' ? config.depositPct : DEFAULT_DEPOSIT_PCT;
  const priceOf = makePriceOf(cat.env, markup);
  const pct = Math.round((markup ?? cat.env?.markup?.default ?? DEFAULT_MARKUP) * 100);
  const storage = storageOrNull();

  // questionnaire controls
  setHTML($('#pl-mix'), OCCASIONS.map((o) => `<div class="field plan-mix__row">
    <label class="field__label" for="pl-mix-${o}">${esc(occasionLabel(o))} <output class="plan-mix__pct" id="pl-mix-${o}-out" for="pl-mix-${o}"></output></label>
    <input type="range" id="pl-mix-${o}" min="0" max="100" step="5" value="0">
  </div>`).join(''));
  setHTML($('#pl-climate'), `<legend>Climate where you live</legend>${CLIMATES.map((c) => `<label class="option">
    <input type="radio" name="pl-climate" value="${esc(c.id)}"><span class="option__box">${esc(c.label)}<small>${esc(c.hint)}</small></span></label>`).join('')}`);
  setHTML($('#pl-colours'), COLOUR_FAMILIES.map((f) => `<button type="button" class="chip" data-family="${esc(f.id)}" aria-pressed="false"><span class="swatch" style="--swatch:${esc(f.swatch)}"></span>${esc(f.label)}</button>`).join(''));

  const saved = loadPlan(storage, cat);
  let plan = saved && saved.items.length ? saved : null;
  writeForm(doc, saved ? saved.answers : normalizeAnswers(DEFAULT_ANSWERS));

  function showMix() {
    const pcts = mixPercents(readForm(doc).mix);
    for (const o of OCCASIONS) $(`#pl-mix-${o}-out`).textContent = `${pcts[o]}%`;
  }

  const result = $('#pl-result');
  const dialog = $('#pl-dialog');

  function render() {
    if (!plan) { result.hidden = true; return; }
    result.hidden = false;
    const s = summarize(cat, plan, { markup, depositPct });
    const t = s.totals;
    $('#pl-count').textContent = `${s.size} piece${s.size === 1 ? '' : 's'}`;
    $('#pl-total').textContent = formatRange(t.price);
    $('#pl-deposit').textContent = `Deposit at ${Math.round(depositPct * 100)}%: ${formatRange(t.deposit)}. Cost plus ${pct}%, default options, one-off atelier make.`;
    const b = $('#pl-budget-status');
    const trim = $('#pl-trim');
    trim.hidden = s.fits !== 'over' && s.fits !== 'maybe';
    if (s.budget == null) {
      b.hidden = true;
    } else {
      b.hidden = false;
      b.className = `badge ${s.fits === 'fits' ? 'badge--success' : s.fits === 'maybe' ? 'badge--estimate' : 'badge--danger'}`;
      b.textContent = s.fits === 'fits' ? `Within ${formatMoney(s.budget)}`
        : s.fits === 'maybe' ? `May exceed ${formatMoney(s.budget)}` : `Over ${formatMoney(s.budget)}`;
    }
    setHTML($('#pl-cats'), Object.keys(s.counts).filter((c) => s.counts[c] > 0)
      .sort((x, y) => s.counts[y] - s.counts[x] || cmpId(x, y))
      .map((c) => `<span class="chip chip--static">${esc(categoryLabel(c))} <span class="chip__count">${s.counts[c]}</span></span>`).join(''));
    setHTML($('#pl-occ'), s.occasions.map((o) => `<tr>
      <td data-label="Occasion">${esc(occasionLabel(o.id))}</td>
      <td class="num" data-label="Your mix">${o.wanted}%</td>
      <td class="num" data-label="Pieces that suit it">${o.pieces}</td>
    </tr>`).join(''));
    setHTML($('#pl-groups'), groupsHTML(cat, plan, priceOf, images));
    $('#pl-unpriced').hidden = !t.unpriced.length;
    $('#pl-add').disabled = plan.items.length >= MAX_SIZE;
    status.textContent = `Your plan has ${s.size} pieces.`;
  }

  function commit(next) {
    plan = next;
    savePlan(storage, plan);
    render();
  }

  function openDialog(title, listHTML, onPick, extraHTML = '') {
    $('#pl-dialog-title').textContent = title;
    setHTML($('#pl-dialog-extra'), extraHTML);
    setHTML($('#pl-dialog-list'), listHTML || '<li class="plan-alt">Nothing else in this category is left to choose.</li>');
    dialog._onPick = onPick;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }
  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  }

  function addList(category) {
    const rest = candidates(cat, category, plan.items, plan.answers, { priceOf, size: Math.max(plan.items.length + 1, MIN_SIZE) });
    return rest.slice(0, 12).map((c) => candidateHTML(cat, c, priceOf)).join('');
  }

  function openAdd() {
    const cats = categories(cat);
    const first = cats[0] || '';
    const sel = `<div class="field"><label class="field__label" for="pl-add-cat">Category</label>
      <select class="select" id="pl-add-cat">${cats.map((c) => `<option value="${esc(c)}">${esc(categoryLabel(c))}</option>`).join('')}</select></div>`;
    openDialog('Add a piece', addList(first), (id, colour) => {
      commit(addItem(plan, { id, colour, category: cat.get(id).category }));
      usage.count('plan:add');
    }, sel);
    $('#pl-add-cat').addEventListener('change', (e) => { setHTML($('#pl-dialog-list'), addList(e.target.value)); });
  }

  // events
  $('#pl-mix').addEventListener('input', showMix);
  $('#pl-colours').addEventListener('click', (e) => {
    const b = e.target.closest('[data-family]');
    if (!b) return;
    b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  });
  $('#pl-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const a = readForm(doc);
    const err = $('#pl-mix-error');
    const total = OCCASIONS.reduce((x, o) => x + a.mix[o], 0);
    err.hidden = total > 0;
    if (!total) { status.textContent = 'Set at least one part of your week above zero.'; return; }
    commit(buildPlan(cat, a, { priceOf }));
    usage.count('plan:build');
    result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#pl-form').addEventListener('change', () => saveAnswers(storage, readForm(doc)));

  $('#pl-groups').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.act === 'remove') {
      commit(removeItem(plan, i));
      usage.count('plan:remove');
    } else if (b.dataset.act === 'swap') {
      const p = cat.get(plan.items[i].id);
      const alts = alternativesFor(cat, plan, i, { priceOf });
      openDialog(`Swap ${p.name}`, alts.map((c) => candidateHTML(cat, c, priceOf)).join(''), (id, colour) => {
        commit(replaceItem(plan, i, { id, colour, category: cat.get(id).category }));
        usage.count('plan:swap');
      });
    }
  });
  $('#pl-groups').addEventListener('change', (e) => {
    const s = e.target.closest('select[data-act="colour"]');
    if (!s) return;
    commit(replaceItem(plan, Number(s.dataset.i), { colour: s.value }));
    usage.count('plan:colour');
  });
  $('#pl-dialog-list').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pick]');
    if (!b || !cat.get(b.dataset.pick)) return;
    const fn = dialog._onPick;
    closeDialog();
    if (fn) fn(b.dataset.pick, b.dataset.colour);
  });
  $('#pl-dialog-close').addEventListener('click', closeDialog);
  $('#pl-add').addEventListener('click', openAdd);
  $('#pl-trim').addEventListener('click', () => { commit(trimToBudget(cat, plan, { priceOf })); usage.count('plan:trim'); });
  $('#pl-reset').addEventListener('click', () => {
    plan = null;
    try { storage && storage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    writeForm(doc, normalizeAnswers(DEFAULT_ANSWERS));
    showMix();
    render();
    status.textContent = 'Plan cleared.';
  });
  $('#pl-to-cart').addEventListener('click', () => {
    if (!plan || !plan.items.length) return;
    const cart = createCart();
    for (const ln of planLines(plan)) cart.add(ln);
    globalThis.dispatchEvent(new Event('pw:cart'));
    usage.count('plan:to_cart');
    $('#pl-cart-note').hidden = false;
    $('#pl-cart-note-text').textContent = cart.persisted
      ? `${plan.items.length} pieces added to your cart.`
      : `${plan.items.length} pieces added to your cart for this visit (this browser is not saving site data).`;
  });

  showMix();
  render();
  if (!plan) status.textContent = 'Answer a few questions and we will propose a plan.';
  usage.count('plan:view');
}

if (typeof document !== 'undefined' && document.getElementById('pl-form')) {
  init().catch(() => {
    const s = document.getElementById('pl-status');
    if (s) s.textContent = 'Something went wrong loading the planner. Please refresh the page.';
  });
}
