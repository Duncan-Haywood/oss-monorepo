// Shop: the apparel collection grid with filters, search, sort and URL state.
//
// Pure helpers are exported so they can be tested in Node (js/shop.test.mjs);
// the DOM part runs only in a browser. Catalogue text reaches the DOM only
// through esc(); flat sketches only after sanitizeSvg() (via imageFor()).
//
// Prices are the default configuration (every tailoring option at its
// default) on the default route (mtm_factory), priced with pricing.mjs at
// the store's markup. They are planning estimates and always carry the
// estimate badge.

import { loadCatalog, categories, occasions, filter } from '../lib/catalog.mjs';
import { cost, price, cents, DEFAULT_MARKUP } from '../lib/pricing.mjs';
import { DEFAULT_ROUTE } from '../lib/cart.mjs';
import { imageFor, AI_LABEL } from '../lib/images.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { money, setDisplay } from '../lib/money.mjs';

export const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'name', label: 'Name: A to Z' },
];
const SORT_IDS = new Set(SORTS.map((s) => s.id));

// Candidate price ceilings (USD, the currency of apparel/environments.json).
export const CEILING_STEPS = [400, 500, 750, 1000, 1500, 2000, 3000, 5000, 10000];

const CATEGORY_LABELS = {
  dress: 'Dresses', top: 'Tops', knit: 'Knitwear', outerwear: 'Outerwear', suit: 'Suits',
  trouser: 'Trousers', skirt: 'Skirts', lounge: 'Lounge', swim: 'Swim', shoe: 'Shoes',
  accessory: 'Accessories',
};

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const categoryLabel = (c) => CATEGORY_LABELS[c] || cap(String(c || '').replace(/[_-]+/g, ' '));
export const occasionLabel = (o) => cap(String(o || '').replace(/[_-]+/g, ' '));

// ---------- URL state ----------

const clip = (s, n) => String(s ?? '').slice(0, n);

/** Parse ?cat=&occ=&q=&max=&sort= (a URLSearchParams, a string or a plain object). */
export function parseState(input = '') {
  const sp = input instanceof URLSearchParams ? input
    : typeof input === 'string' ? new URLSearchParams(input)
      : new URLSearchParams(Object.entries(input || {}).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]));
  const maxRaw = Number(sp.get('max'));
  const sort = sp.get('sort') || 'featured';
  return {
    cat: clip(sp.get('cat') || '', 40),
    occ: clip(sp.get('occ') || '', 40),
    q: clip(sp.get('q') || '', 100),
    max: Number.isFinite(maxRaw) && maxRaw > 0 ? Math.floor(maxRaw) : null,
    sort: SORT_IDS.has(sort) ? sort : 'featured',
  };
}

/** The query string for a state, defaults left out ('' when everything is default). */
export function stateToQuery(state = {}) {
  const sp = new URLSearchParams();
  if (state.cat && state.cat !== 'all') sp.set('cat', state.cat);
  if (state.occ && state.occ !== 'all') sp.set('occ', state.occ);
  if (state.q && state.q.trim()) sp.set('q', state.q.trim());
  if (state.max) sp.set('max', String(state.max));
  if (state.sort && state.sort !== 'featured') sp.set('sort', state.sort);
  const s = sp.toString();
  return s ? `?${s}` : '';
}

// ---------- prices ----------

// build.mjs writes camelCase; pricing.mjs (like wardrobe.py) reads snake_case.
function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return {
    ...p,
    tailoring_options: p.tailoring_options || p.tailoringOptions || [],
    labour_minutes: p.labour_minutes || p.labourMinutes,
  };
}

/** [low, high] unit price at default options on the default route, or null if it cannot be priced. */
export function piecePrice(piece, env, markup = null, route = DEFAULT_ROUTE) {
  if (!piece || piece.kind === 'jewelry' || !env) return null;
  try {
    const m = markup == null ? (env.markup && env.markup.default != null ? env.markup.default : DEFAULT_MARKUP) : markup;
    const [lo, hi] = price(cost(forPricing(piece), route, { env, qty: 1 }), m);
    return Number.isFinite(lo) && Number.isFinite(hi) ? [cents(lo), cents(hi)] : null;
  } catch {
    return null;
  }
}

/** A memoised price lookup keyed by piece id. */
export function makePriceOf(env, markup = null) {
  const memo = new Map();
  return (p) => {
    if (!memo.has(p.id)) memo.set(p.id, piecePrice(p, env, markup));
    return memo.get(p.id);
  };
}

/** Ceilings worth offering: each must keep at least one piece and drop at least one. */
export function priceCeilings(lows, steps = CEILING_STEPS) {
  const xs = lows.filter((x) => typeof x === 'number' && Number.isFinite(x));
  if (!xs.length) return [];
  return steps.filter((s) => xs.some((x) => x <= s) && xs.some((x) => x > s));
}

export function formatMoney(x) {
  return money(x);
}

export function formatRange(r) {
  if (!r) return '';
  const [a, b] = [formatMoney(r[0]), formatMoney(r[1])];
  return a === b ? a : `${a}–${b}`;
}

// ---------- filtering and sorting ----------

// "Featured" leads with the full get-up: dresses, then the shoes, coat and
// accessories that complete a look, then everything else.
export const FEATURED_ORDER = ['dress', 'shoe', 'outerwear', 'accessory', 'bag', 'top', 'skirt', 'trouser', 'knit', 'suit', 'lounge', 'swim'];
const featuredRank = (p) => { const i = FEATURED_ORDER.indexOf(p && p.category); return i < 0 ? FEATURED_ORDER.length : i; };

/** Sort a copy. Unpriced pieces go last on price sorts; ties fall back to catalogue order. */
export function sortPieces(list, sort = 'featured', priceOf = () => null) {
  const indexed = list.map((p, i) => [p, i]);
  const low = (p) => { const r = priceOf(p); return r ? r[0] : null; };
  const cmp = {
    featured: (a, b) => featuredRank(a) - featuredRank(b),
    'price-asc': (a, b) => nullLast(low(a), low(b), 1),
    'price-desc': (a, b) => nullLast(low(a), low(b), -1),
    name: (a, b) => a.name.localeCompare(b.name),
  }[sort];
  if (cmp) indexed.sort(([a, i], [b, j]) => cmp(a, b) || i - j);
  return indexed.map(([p]) => p);
}

function nullLast(x, y, dir) {
  if (x == null && y == null) return 0;
  if (x == null) return 1;
  if (y == null) return -1;
  return (x - y) * dir;
}

/** Everything the page shows for a state: results, and counts for the category chips. */
export function view(cat, state, priceOf) {
  const crit = { occasion: state.occ, query: state.q, priceMax: state.max };
  const opts = { priceOf: (p) => { const r = priceOf(p); return r ? r[0] : null; } };
  const base = filter(cat, crit, opts); // every category, other filters applied
  const counts = { all: base.length };
  for (const p of base) counts[p.category] = (counts[p.category] || 0) + 1;
  const hits = state.cat ? base.filter((p) => p.category === state.cat) : base;
  return { results: sortPieces(hits, state.sort, priceOf), counts };
}

// ---------- rendering ----------

export function cardHTML(piece, range, images = null) {
  const img = imageFor(piece, 'product', images);
  const href = `product.html?id=${encodeURIComponent(piece.id)}`;
  const media = img.ai
    ? `<img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy" decoding="async"><span class="ai-badge">${esc(AI_LABEL)}</span>`
    : `<div class="card__flat" role="img" aria-label="${esc(img.alt)}">${img.svg}</div><span class="flat-label">Flat sketch</span>`;
  const meta = [categoryLabel(piece.category), piece.occasion.map(occasionLabel).join(', ')].filter(Boolean).join(' · ');
  const priceHTML = range
    ? `<span class="price"><span class="price__from">from</span><span class="price__amount">${esc(formatRange(range))}</span></span>
      <span class="badge badge--estimate" title="A planning estimate until a maker quotes in writing">Estimate</span>`
    : '<span class="price"><span class="price__amount">Price on request</span></span>';
  return `<li><a class="card" href="${esc(href)}" data-id="${esc(piece.id)}">
  <div class="card__media">${media}</div>
  <div class="card__body">
    <h3 class="card__title">${esc(piece.name)}</h3>
    <p class="card__meta">${esc(meta)}</p>
    <div class="card__foot">${priceHTML}</div>
  </div>
</a></li>`;
}

function chipHTML(value, label, count, pressed) {
  return `<button type="button" class="chip" data-cat="${esc(value)}" aria-pressed="${pressed}">${esc(label)} <span class="chip__count">${count}</span></button>`;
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

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const grid = $('#shop-grid');
  const status = $('#shop-status');
  const [raw, images, config] = await Promise.all([
    getJSON('data/catalog.json', null),
    getJSON('data/images.json', null),
    getJSON('config.json', {}),
  ]);
  setDisplay(config);
  if (!raw) {
    setHTML(grid, '');
    status.textContent = 'The catalogue could not be loaded. Please refresh the page.';
    return;
  }
  const cat = loadCatalog(raw);
  const markup = typeof config.markup === 'number' ? config.markup : null;
  const priceOf = makePriceOf(cat.env, markup);
  const pct = Math.round((markup ?? cat.env?.markup?.default ?? DEFAULT_MARKUP) * 100);
  const markupNote = $('#shop-markup');
  if (markupNote) markupNote.textContent = String(pct);

  let state = parseState(globalThis.location.search);
  const cats = categories(cat);
  if (state.cat && !cats.includes(state.cat)) state.cat = '';

  // static controls
  const occSel = $('#f-occ');
  setHTML(occSel, '<option value="">Any occasion</option>'
    + occasions(cat).map((o) => `<option value="${esc(o)}">${esc(occasionLabel(o))}</option>`).join(''));
  if (state.occ && !occasions(cat).includes(state.occ)) state.occ = '';

  const maxSel = $('#f-max');
  const steps = priceCeilings(cat.apparel.map((p) => priceOf(p)?.[0]));
  if (state.max && !steps.includes(state.max)) steps.push(state.max), steps.sort((a, b) => a - b);
  setHTML(maxSel, '<option value="">Any price</option>'
    + steps.map((s) => `<option value="${s}">Starts at ${esc(formatMoney(s))} or less</option>`).join(''));

  const sortSel = $('#f-sort');
  setHTML(sortSel, SORTS.map((s) => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join(''));

  const q = $('#f-q');
  const chips = $('#f-cat');

  function syncControls() {
    q.value = state.q;
    occSel.value = state.occ;
    maxSel.value = state.max ? String(state.max) : '';
    sortSel.value = state.sort;
  }

  function render({ push = false } = {}) {
    const { results, counts } = view(cat, state, priceOf);
    setHTML(chips, chipHTML('', 'All', counts.all, !state.cat)
      + cats.map((c) => chipHTML(c, categoryLabel(c), counts[c] || 0, state.cat === c)).join(''));
    setHTML(grid, results.map((p) => cardHTML(p, priceOf(p), images)).join(''));
    const empty = $('#shop-empty');
    empty.hidden = results.length > 0;
    status.textContent = `${results.length} piece${results.length === 1 ? '' : 's'}`
      + (state.cat ? ` in ${categoryLabel(state.cat)}` : '');
    const url = `${globalThis.location.pathname}${stateToQuery(state)}`;
    if (url !== `${globalThis.location.pathname}${globalThis.location.search}`) {
      globalThis.history[push ? 'pushState' : 'replaceState'](null, '', url);
    }
  }

  function update(patch, opts) {
    state = { ...state, ...patch };
    render(opts);
  }

  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cat]');
    if (!b) return;
    update({ cat: b.dataset.cat }, { push: true });
    usage.count('shop:filter_category');
  });
  occSel.addEventListener('change', () => { update({ occ: occSel.value }, { push: true }); usage.count('shop:filter_occasion'); });
  maxSel.addEventListener('change', () => { update({ max: maxSel.value ? Number(maxSel.value) : null }, { push: true }); usage.count('shop:filter_price'); });
  sortSel.addEventListener('change', () => { update({ sort: sortSel.value }, { push: true }); usage.count('shop:sort'); });

  let t = 0;
  let searched = false;
  q.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      update({ q: q.value.slice(0, 100) });
      if (!searched && q.value.trim()) { searched = true; usage.count('shop:search'); }
    }, 150);
  });
  $('#shop-form').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(t); update({ q: q.value.slice(0, 100) }); });

  const reset = () => {
    state = parseState('');
    syncControls();
    render({ push: true });
  };
  $('#f-reset').addEventListener('click', reset);
  $('#shop-empty-reset').addEventListener('click', reset);

  grid.addEventListener('click', (e) => {
    if (e.target.closest('a.card')) usage.count('shop:open_piece');
  });

  globalThis.addEventListener('popstate', () => {
    state = parseState(globalThis.location.search);
    if (state.cat && !cats.includes(state.cat)) state.cat = '';
    syncControls();
    render();
  });

  syncControls();
  render();
}

if (typeof document !== 'undefined' && document.getElementById('shop-grid')) {
  init().catch(() => {
    const s = document.getElementById('shop-status');
    if (s) s.textContent = 'Something went wrong loading the shop. Please refresh the page.';
  });
}
