// Catalogue logic: pure, no DOM, works in the browser and in Node.
// Input is the object written by store/build.mjs (store/data/catalog.json).
// Text stays raw here; pages must escape it (esc() / textContent) on render.

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

function normApparel(p) {
  return {
    ...p,
    kind: 'apparel',
    id: str(p.id),
    name: str(p.name),
    category: str(p.category),
    occasion: arr(p.occasion).map(str),
    description: str(p.description),
    designDetails: arr(p.designDetails).map(str),
    colourways: arr(p.colourways).map(str),
    sizeRange: arr(p.sizeRange).map(str),
    tailoringOptions: arr(p.tailoringOptions),
    materials: arr(p.materials),
    trims: arr(p.trims),
    labourMinutes: arr(p.labourMinutes),
    flats: p.flats && typeof p.flats === 'object' ? p.flats : { front: '', back: '' },
    mtmMeasurements: arr(p.mtmMeasurements).map(str),
    inspirationNote: str(p.inspirationNote),
  };
}

/**
 * Jewelry variants ship compact in data/catalog.json ({m: metal, n: 1 when no
 * stones, g: grams, c: cost, p: price}, labels once in `jewelryMetals`) to keep
 * the file small; this expands them to {id, label, metal, stones, grams925,
 * cost, price}. Full variant objects pass through unchanged.
 */
export function expandVariant(v, metals = {}) {
  if (!v || typeof v !== 'object' || typeof v.m !== 'string') return v;
  const stones = !v.n;
  const name = metals && Object.hasOwn(metals, v.m) ? metals[v.m] : v.m;
  return {
    id: `${v.m}${stones ? '' : '-no-stones'}`,
    label: `${name}${stones ? '' : ', no stones'}`,
    metal: v.m,
    stones,
    grams925: v.g,
    cost: v.c,
    price: v.p,
  };
}

function normJewelry(j, metals) {
  return {
    ...j,
    ...(Array.isArray(j.variants) ? { variants: j.variants.map((v) => expandVariant(v, metals)) } : {}),
    kind: 'jewelry',
    id: str(j.id),
    name: str(j.name ?? j.title ?? j.id),
    category: str(j.category || 'jewelry'),
    occasion: arr(j.occasion).map(str),
    description: str(j.description),
  };
}

/** Accepts the parsed catalog.json (or a JSON string). Returns a catalogue object. */
export function loadCatalog(json) {
  const raw = typeof json === 'string' ? JSON.parse(json) : json || {};
  const apparel = arr(raw.apparel).filter((p) => p && p.id).map(normApparel);
  const metals = raw.jewelryMetals && typeof raw.jewelryMetals === 'object' ? raw.jewelryMetals : {};
  const jewelry = arr(raw.jewelry).filter((j) => j && j.id).map((j) => normJewelry(j, metals));
  const index = new Map();
  for (const p of [...apparel, ...jewelry]) index.set(p.id, p);
  return {
    generatedFrom: raw.generatedFrom || null,
    env: raw.env || null,
    measure: raw.measure || null,
    apparel,
    jewelry,
    get: (id) => index.get(id) || null,
  };
}

function pick(cat, kind) {
  if (kind === 'jewelry') return cat.jewelry;
  if (kind === 'all') return [...cat.apparel, ...cat.jewelry];
  return cat.apparel;
}

/** Sorted unique categories of apparel (or of `kind`: 'jewelry' | 'all'). */
export function categories(cat, kind = 'apparel') {
  return [...new Set(pick(cat, kind).map((p) => p.category).filter(Boolean))].sort();
}

/** Sorted unique occasions. */
export function occasions(cat, kind = 'apparel') {
  return [...new Set(pick(cat, kind).flatMap((p) => p.occasion).filter(Boolean))].sort();
}

/** { category: [pieces sorted by name] }, keys in sorted order. */
export function byCategory(cat, kind = 'apparel') {
  const out = {};
  for (const c of categories(cat, kind)) out[c] = [];
  for (const p of pick(cat, kind)) if (p.category) out[p.category].push(p);
  for (const c of Object.keys(out)) out[c].sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

function haystack(p) {
  return [p.id, p.name, p.category, ...p.occasion, p.description,
    ...(p.designDetails || []), ...(p.colourways || []),
    ...(p.materials || []).map((m) => `${m.name || ''} ${m.composition || ''}`)]
    .join(' ').toLowerCase();
}

function defaultPriceOf(p) {
  const r = p.priceRange || p.price;
  if (Array.isArray(r) && typeof r[0] === 'number') return r[0];
  if (typeof r === 'number') return r;
  return null;
}

/**
 * Filter pieces. All criteria optional:
 *   category  exact match ('' or 'all' = any)
 *   occasion  piece must list it
 *   query     every whitespace-separated word must appear (case-insensitive)
 *   priceMax  keep pieces whose low price estimate is <= priceMax. Price comes
 *             from opts.priceOf(piece) (e.g. pricing.mjs), else piece.priceRange[0].
 *             Pieces with no price estimate are kept (unknown is not "too dear").
 *   kind      'apparel' (default) | 'jewelry' | 'all'
 */
export function filter(cat, criteria = {}, opts = {}) {
  const { category, occasion, query, priceMax, kind = 'apparel' } = criteria;
  const priceOf = opts.priceOf || defaultPriceOf;
  const words = str(query).toLowerCase().split(/\s+/).filter(Boolean);
  const max = priceMax === '' || priceMax == null ? null : Number(priceMax);
  return pick(cat, kind).filter((p) => {
    if (category && category !== 'all' && p.category !== category) return false;
    if (occasion && occasion !== 'all' && !p.occasion.includes(occasion)) return false;
    if (words.length) {
      const h = haystack(p);
      if (!words.every((w) => h.includes(w))) return false;
    }
    if (max != null && Number.isFinite(max)) {
      const pr = priceOf(p);
      if (typeof pr === 'number' && Number.isFinite(pr) && pr > max) return false;
    }
    return true;
  });
}
