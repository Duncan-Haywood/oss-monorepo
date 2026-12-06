// Petal & Wing landing page (store/index.html).
//
// Pure helpers are exported (and tested in home.test.mjs); the DOM wiring at
// the bottom runs only in a browser. It fills four slots in index.html from
// real data: featured pieces (store/data/catalog.json), the cost-plus worked
// example (computed with lib/pricing.mjs, the port of wardrobe.py), the AI
// lookbook teaser (store/data/images.json, labelled "AI visualisation") and
// the deposit percentage (store/config.json). Without JavaScript the page
// still reads correctly: the slots hold plain fallback copy.
//
// Catalogue text reaches the DOM only through esc(); flat sketches only after
// sanitizeSvg() (inside imageFor()).

import { loadCatalog } from '../lib/catalog.mjs';
import { lineTotal, cents, DEFAULT_MARKUP, DEFAULT_DEPOSIT_PCT } from '../lib/pricing.mjs';
import { imageFor, AI_LABEL } from '../lib/images.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { setDisplay } from '../lib/money.mjs';

export const EXAMPLE_ID = 'DR-001';
export const EXAMPLE_ROUTE = 'mtm_factory';
export const FEATURED_COUNT = 6;
// One piece from each category first, in this order, so the row shows range.
export const CATEGORY_ORDER = ['dress', 'shoe', 'outerwear', 'bag', 'top', 'skirt', 'trouser', 'knit', 'lounge', 'suit'];

const CATEGORY_LABEL = {
  dress: 'Dresses', top: 'Tops', trouser: 'Trousers', knit: 'Knitwear', skirt: 'Skirts',
  lounge: 'Lounge', outerwear: 'Outerwear', suit: 'Suits', shoe: 'Shoes', bag: 'Bags', accessory: 'Accessories',
};

export function categoryLabel(c) {
  const s = String(c || '');
  return CATEGORY_LABEL[s] || (s ? s[0].toUpperCase() + s.slice(1) : '');
}

/** Whole dollars, with thousands separators: 1234.5 -> "$1,235". */
export function money(x) {
  const n = Math.round(Number(x));
  if (!Number.isFinite(n)) return '';
  return `$${n.toLocaleString('en-US')}`;
}

/** "$420–$610", or one figure when both ends round to the same dollar. */
export function moneyRange([lo, hi]) {
  const a = money(lo);
  const b = money(hi);
  return a === b ? a : `${a}–${b}`;
}

export const pct = (x) => `${Math.round(Number(x) * 100)}%`;

// build.mjs writes camelCase; pricing.mjs (like wardrobe.py) reads snake_case.
export function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return { ...p, tailoring_options: p.tailoring_options || p.tailoringOptions || [], labour_minutes: p.labour_minutes || p.labourMinutes };
}

/** Markup range [low, default, high] from env, then config, then 40/50/60. */
export function markups(env, config = null) {
  const m = (env && env.markup) || {};
  const r = (config && Array.isArray(config.markupRange)) ? config.markupRange : [0.4, 0.6];
  const def = config && typeof config.markup === 'number' ? config.markup : m.default ?? DEFAULT_MARKUP;
  return [m.low ?? r[0], def, m.high ?? r[1]];
}

/** Unit price [low, high] for one piece, default options, one-off atelier route. null if it can't be priced. */
export function fromPrice(piece, env, markup = null) {
  try {
    return lineTotal({ piece: forPricing(piece), route: EXAMPLE_ROUTE, qty: 1 }, env, markup).unitPrice;
  } catch {
    return null;
  }
}

/** Up to n pieces: the first (by id) of each category in CATEGORY_ORDER, then the rest by id. */
export function pickFeatured(cat, n = FEATURED_COUNT) {
  const pieces = [...(cat.apparel || [])].sort((a, b) => a.id.localeCompare(b.id));
  const out = [];
  const seen = new Set();
  const cats = [...CATEGORY_ORDER, ...new Set(pieces.map((p) => p.category))];
  for (const c of cats) {
    if (out.length >= n) break;
    if (seen.has(c)) continue;
    seen.add(c);
    const p = pieces.find((x) => x.category === c);
    if (p) out.push(p);
  }
  for (const p of pieces) {
    if (out.length >= n) break;
    if (!out.includes(p)) out.push(p);
  }
  return out;
}

/**
 * The worked cost-plus example for one real piece. Every figure comes from
 * pricing.mjs, so it matches `wardrobe.py` to the cent.
 * Returns null when the piece is missing or can't be priced.
 */
export function costPlusExample(cat, env, { id = EXAMPLE_ID, config = null } = {}) {
  const piece = (cat.get && cat.get(id)) || (cat.apparel || [])[0];
  if (!piece || !env) return null;
  let t;
  try {
    t = lineTotal({ piece: forPricing(piece), route: EXAMPLE_ROUTE, qty: 1 }, env, 0);
  } catch {
    return null;
  }
  const [mLow, mDef, mHigh] = markups(env, config);
  const b = t.breakdown;
  const pair = (k) => [cents(b.low[k]), cents(b.high[k])];
  const unitCost = [cents(b.low.unit_cost), cents(b.high.unit_cost)];
  const at = (m) => [cents(b.low.unit_cost * (1 + m)), cents(b.high.unit_cost * (1 + m))];
  const routeInfo = env.environments[EXAMPLE_ROUTE] || {};
  return {
    id: piece.id,
    name: piece.name,
    route: routeInfo.label || EXAMPLE_ROUTE,
    leadWeeks: routeInfo.lead_time_weeks || null,
    rows: [
      { label: 'Materials', range: pair('materials') },
      { label: 'Trims and findings', range: pair('trims') },
      { label: 'Labour', range: pair('labour') },
      { label: 'Workshop overhead', range: pair('overhead') },
      { label: 'Pattern from your fit block', range: pair('setup_share') },
      { label: 'Freight', range: pair('freight') },
    ],
    unitCost,
    markup: { low: mLow, def: mDef, high: mHigh },
    price: at(mDef),
    priceLow: at(mLow),
    priceHigh: at(mHigh),
    margin: mDef / (1 + mDef), // share of the price that is our margin
  };
}

// ---------- HTML builders (strings; every catalogue value through esc) ----------

function mediaHTML(piece, images) {
  const img = imageFor(piece, 'product', images);
  if (img.ai) {
    return `<div class="card__media"><img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy"><span class="ai-badge">${esc(AI_LABEL)}</span></div>`;
  }
  return `<div class="card__media"><div class="card__flat" role="img" aria-label="${esc(img.alt)}">${img.svg}</div><span class="flat-label">Flat sketch</span></div>`;
}

export function featuredCardHTML(piece, env, images = null, markup = null) {
  const pr = fromPrice(piece, env, markup);
  const occ = (piece.occasion || []).slice(0, 2).join(', ');
  const meta = [categoryLabel(piece.category), occ].filter(Boolean).join(' · ');
  const price = pr
    ? `<span class="price"><span class="price__from">from</span> <span class="price__amount">${esc(moneyRange(pr))}</span></span><span class="badge badge--estimate">Estimate</span>`
    : '<span class="price__note">Priced on request (estimate)</span>';
  return `<a class="card" href="product.html?id=${encodeURIComponent(piece.id)}" data-home-piece="${esc(piece.id)}">
${mediaHTML(piece, images)}
<div class="card__body">
<h3 class="card__title">${esc(piece.name)}</h3>
<p class="card__meta">${esc(meta)}</p>
<div class="card__foot">${price}</div>
</div></a>`;
}

export function exampleHTML(ex) {
  const rows = ex.rows.map((r) =>
    `<tr><td data-label="Cost line">${esc(r.label)}</td><td data-label="Estimate" class="num">${esc(moneyRange(r.range))}</td></tr>`).join('');
  const weeks = ex.leadWeeks ? ` Typical lead time ${esc(ex.leadWeeks[0])}–${esc(ex.leadWeeks[1])} weeks (estimate).` : '';
  return `<h3>Worked example: ${esc(ex.name)}</h3>
<p class="muted">One piece, standard options, made by an ${esc(ex.route.toLowerCase())} route.${weeks}</p>
<div class="table-wrap"><table class="table table--stack">
<thead><tr><th>What it costs to make</th><th class="num">Estimate</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot>
<tr><td>Cost to make</td><td class="num">${esc(moneyRange(ex.unitCost))}</td></tr>
<tr><td>Your price at cost plus ${esc(pct(ex.markup.def))}</td><td class="num"><strong>${esc(moneyRange(ex.price))}</strong></td></tr>
</tfoot></table></div>
<div class="price price--lg">
<span class="price__amount">${esc(moneyRange(ex.price))}</span>
<span class="badge badge--estimate">Estimate</span>
<span class="price__note">Cost plus ${esc(pct(ex.markup.def))}: our margin is ${esc(pct(ex.margin))} of the price. At the ends of our ${esc(pct(ex.markup.low))}–${esc(pct(ex.markup.high))} band the same piece would be ${esc(moneyRange(ex.priceLow))} or ${esc(moneyRange(ex.priceHigh))}. A planning estimate until your maker confirms in writing.</span>
</div>`;
}

/** The lookbook teaser: AI images of models wearing pieces when the lookbook job has published them. */
export function lookbookItems(cat, images, n = 3) {
  const out = [];
  for (const p of cat.apparel || []) {
    for (const kind of ['model', 'product']) {
      const img = imageFor(p, kind, images);
      if (img.ai) { out.push({ piece: p, img, kind }); break; }
    }
    if (out.length >= n) break;
  }
  return out;
}

export function lookbookHTML(items) {
  return items.map(({ piece, img }) => `<figure class="figure">
<img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy">
<span class="ai-badge">${esc(AI_LABEL)}</span>
<figcaption>${esc(AI_LABEL)} of the ${esc(piece.name.toLowerCase())}. The made piece will differ.</figcaption>
</figure>`).join('');
}

// ---------- browser wiring ----------

async function getJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

export async function init(doc = globalThis.document) {
  const $ = (sel) => doc.querySelector(sel);
  const [catRaw, config, images] = await Promise.all([
    getJson('data/catalog.json'),
    getJson('config.json').catch(() => null),
    getJson('data/images.json').catch(() => null),
  ]);
  setDisplay(config || {});
  const cat = loadCatalog(catRaw);
  const env = cat.env;
  const markup = config && typeof config.markup === 'number' ? config.markup : null;

  const dep = config && typeof config.depositPct === 'number' ? config.depositPct : DEFAULT_DEPOSIT_PCT;
  doc.querySelectorAll('[data-home-deposit]').forEach((el) => { el.textContent = pct(dep); });

  const n = cat.apparel.length;
  doc.querySelectorAll('[data-home-count]').forEach((el) => { if (n) el.textContent = String(n); });

  const featured = $('[data-home-featured]');
  if (featured && env) {
    const picks = pickFeatured(cat);
    if (picks.length) setHTML(featured, picks.map((p) => featuredCardHTML(p, env, images, markup)).join(''));
  }

  const example = $('[data-home-example]');
  const ex = env ? costPlusExample(cat, env, { config }) : null;
  if (example && ex) setHTML(example, exampleHTML(ex));

  const look = $('[data-home-lookbook]');
  const items = lookbookItems(cat, images);
  if (look && items.length) {
    setHTML(look, lookbookHTML(items));
    look.hidden = false;
    const empty = $('[data-home-lookbook-empty]');
    if (empty) empty.hidden = true;
  }

  doc.querySelectorAll('[data-home-cta]').forEach((a) => {
    a.addEventListener('click', () => usage.count(`home_cta:${a.dataset.homeCta}`));
  });
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  init().catch((err) => {
    const slot = document.querySelector('[data-home-featured]');
    if (slot) slot.setAttribute('data-error', String(err && err.message || err));
  });
}
