// Product page: detail and configurator for one apparel piece (product.html?id=).
//
// Pure helpers are exported for Node tests (js/product.test.mjs); the DOM part
// runs only in a browser. Catalogue text reaches the DOM only through esc() or
// textContent; flat sketches only after sanitizeSvg() (via imageFor()).
//
// Prices come from store/lib/pricing.mjs (an exact port of wardrobe.py) at the
// store's markup. Every price is a planning estimate until a maker quotes in
// writing, and the page says so next to each one.

import { loadCatalog } from '../lib/catalog.mjs';
import { lineTotal, cents, DEFAULT_MARKUP, DEFAULT_DEPOSIT_PCT, ROUTES } from '../lib/pricing.mjs';
import { createCart, DEFAULT_ROUTE, clampQty, MAX_QTY } from '../lib/cart.mjs';
import { imageFor, AI_LABEL } from '../lib/images.mjs';
import { productJsonLd as buildProductJsonLd, jsonLdText } from '../lib/product-ld.mjs';
import { neededItems, pieceExtras, loadProfile, completeness } from '../lib/measurements.mjs';
import { esc, refreshCartCount, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';

export const ESTIMATE_NOTE = 'A planning estimate until a maker confirms in writing.';

// Plain-words explanation of each making route (the env's own `who` text is longer).
export const ROUTE_BLURBS = {
  mtm_factory: 'Made to measure in a factory from your fit block, sewn with the rest of your order in one batch. The default: lowest cost for a one-off.',
  atelier_one_off: 'Atelier finish: a local dressmaker or tailor works from your fit block and fits this piece in person. For hand finishing and statement pieces.',
  bulk_factory: 'A production run of graded sizes. Setup is shared across a minimum run (about 50 units), so it only pays for group or repeat orders.',
};

const CATEGORY_LABELS = {
  dress: 'Dresses', top: 'Tops', knit: 'Knitwear', outerwear: 'Outerwear', suit: 'Suits',
  trouser: 'Trousers', skirt: 'Skirts', lounge: 'Lounge', swim: 'Swim', shoe: 'Shoes',
  accessory: 'Accessories',
};
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
/** A piece's public catalogue link (the same link the shop cards use). */
export const productHref = (id) => 'product.html?id=' + encodeURIComponent(id);

export const categoryLabel = (c) => CATEGORY_LABELS[c] || cap(String(c || '').replace(/[_-]+/g, ' '));

// ---------- URL ----------

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;

/** Parse ?id=&route=&colour=&qty=&o.<option>=<choice>. Unvalidated against the catalogue. */
export function parseQuery(input = '') {
  const sp = input instanceof URLSearchParams ? input : new URLSearchParams(String(input || ''));
  const id = (sp.get('id') || '').trim();
  const options = {};
  for (const [k, v] of sp) {
    if (k.startsWith('o.') && k.length > 2 && k.length <= 64 && v.length <= 64) options[k.slice(2)] = v;
  }
  const qtyRaw = sp.get('qty');
  return {
    id: ID_RE.test(id) ? id : '',
    route: (sp.get('route') || '').slice(0, 40),
    colour: (sp.get('colour') || '').slice(0, 120),
    qty: qtyRaw == null ? 1 : clampQty(qtyRaw),
    options,
  };
}

/** Query string for a configuration; defaults are left out so the plain URL stays ?id=. */
export function configToQuery(piece, cfg) {
  const sp = new URLSearchParams();
  sp.set('id', piece.id);
  if (cfg.route && cfg.route !== DEFAULT_ROUTE) sp.set('route', cfg.route);
  if (cfg.colour && cfg.colour !== (piece.colourways || [])[0]) sp.set('colour', cfg.colour);
  if (cfg.qty && cfg.qty !== 1) sp.set('qty', String(cfg.qty));
  for (const opt of piece.tailoringOptions || []) {
    const v = cfg.options && cfg.options[opt.id];
    if (v != null && v !== opt.default) sp.set(`o.${opt.id}`, v);
  }
  return `?${sp.toString()}`;
}

// ---------- configuration ----------

/** Every option at its default. */
export function defaultOptions(piece) {
  const out = {};
  for (const opt of piece.tailoringOptions || []) out[opt.id] = opt.default;
  return out;
}

/**
 * A complete, valid configuration from a possibly partial or hostile one:
 * unknown options and choices fall back to defaults, the route to the
 * default route, the colour to the first colourway, qty to 1..MAX_QTY.
 */
export function normalizeConfig(piece, raw = {}, env = null) {
  const options = defaultOptions(piece);
  const given = raw.options && typeof raw.options === 'object' ? raw.options : {};
  for (const opt of piece.tailoringOptions || []) {
    const v = Object.prototype.hasOwnProperty.call(given, opt.id) ? given[opt.id] : undefined;
    if (v != null && (opt.choices || []).some((c) => c.id === v)) options[opt.id] = v;
  }
  const routes = routeIds(env);
  const route = routes.includes(raw.route) ? raw.route : DEFAULT_ROUTE;
  const colours = piece.colourways || [];
  const colour = colours.includes(raw.colour) ? raw.colour : (colours[0] || '');
  return { options, route, colour, qty: clampQty(raw.qty ?? 1) };
}

export function routeIds(env) {
  const known = env && env.environments ? Object.keys(env.environments) : [];
  const ordered = ROUTES.filter((r) => known.includes(r));
  return ordered.length ? ordered : [DEFAULT_ROUTE];
}

/** Routes for the route picker: [{id, label, blurb, leadWeeks}]. */
export function routeList(env) {
  return routeIds(env).map((id) => {
    const e = (env && env.environments && env.environments[id]) || {};
    return { id, label: e.label || id, blurb: ROUTE_BLURBS[id] || e.who || '', leadWeeks: e.lead_time_weeks || null, runQty: e.default_run_qty || null };
  });
}

// build.mjs writes camelCase; pricing.mjs (like wardrobe.py) reads snake_case.
export function forPricing(p) {
  if (p.tailoring_options && p.labour_minutes) return p;
  return {
    ...p,
    tailoring_options: p.tailoring_options || p.tailoringOptions || [],
    labour_minutes: p.labour_minutes || p.labourMinutes,
  };
}

export function markupOf(env, configMarkup) {
  if (typeof configMarkup === 'number' && configMarkup >= 0) return configMarkup;
  return env && env.markup && env.markup.default != null ? env.markup.default : DEFAULT_MARKUP;
}

/**
 * The live quote for a configuration. All figures rounded to cents.
 * {unit:[lo,hi], total:[lo,hi], deposit:[lo,hi], qty, route, markup, leadWeeks,
 *  breakdown: {materials, trims, labour, overhead, setup, cost, margin} each [lo,hi] per unit}
 * Returns null when the piece cannot be priced.
 */
export function quote(piece, cfg, env, { markup = null, depositPct = DEFAULT_DEPOSIT_PCT } = {}) {
  if (!piece || !env) return null;
  try {
    const m = markupOf(env, markup);
    const t = lineTotal({ piece: forPricing(piece), route: cfg.route, qty: cfg.qty, options: cfg.options }, env, m);
    const b = t.breakdown;
    const pair = (k) => [cents(b.low[k]), cents(b.high[k])];
    const d = depositPct == null ? DEFAULT_DEPOSIT_PCT : depositPct;
    const e = env.environments[cfg.route] || {};
    return {
      qty: t.qty,
      route: t.route,
      markup: m,
      depositPct: d,
      unit: [cents(t.unitPrice[0]), cents(t.unitPrice[1])],
      total: [cents(t.price[0]), cents(t.price[1])],
      deposit: [cents(t.price[0] * d), cents(t.price[1] * d)],
      leadWeeks: e.lead_time_weeks || null,
      breakdown: {
        materials: pair('materials'),
        trims: pair('trims'),
        labour: pair('labour'),
        overhead: pair('overhead'),
        setup: pair('setup_share'),
        cost: pair('unit_cost'),
        margin: [cents(t.unitPrice[0] - t.unitCost[0]), cents(t.unitPrice[1] - t.unitCost[1])],
      },
    };
  } catch {
    return null;
  }
}

/**
 * Midpoint unit-price change from choosing `choiceId` for `optId`, holding the
 * rest of the configuration. Rounded to whole dollars; 0 means no change.
 */
export function choiceDelta(piece, cfg, env, optId, choiceId, opts = {}) {
  const base = quote(piece, cfg, env, opts);
  const alt = quote(piece, { ...cfg, options: { ...cfg.options, [optId]: choiceId } }, env, opts);
  if (!base || !alt) return null;
  const mid = (r) => (r[0] + r[1]) / 2;
  return Math.round(mid(alt.unit) - mid(base.unit));
}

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

export function formatDelta(d) {
  if (d == null) return '';
  if (d === 0) return 'No price change';
  return `≈ ${d > 0 ? '+' : '−'}$${Math.abs(d).toLocaleString('en-US')}`;
}

export function formatWeeks(w) {
  if (!Array.isArray(w) || w.length !== 2) return '';
  return w[0] === w[1] ? `about ${w[0]} weeks` : `${w[0]}–${w[1]} weeks`;
}

/** The cart line for a configuration (cart.mjs normalises it again). */
export function cartItem(piece, cfg) {
  return { kind: 'apparel', id: piece.id, options: { ...cfg.options }, colour: cfg.colour, qty: cfg.qty, route: cfg.route };
}

// ---------- copy ----------

/**
 * A fixed provenance line for a piece, or '' when there is no piece.
 * The spec's inspiration notes (reference links, trade-dress notes) are for
 * makers only and never reach a public page: build.mjs leaves them out of
 * catalog.json, and this line never reads them.
 */
export function provenanceLine(piece) {
  if (!piece || !piece.id) return '';
  return 'Provenance: our own design, drawn from our own spec and made to your measurements.';
}

/** Measurements to ask for: canonical items and the maker's piece-specific list. */
export function measurementsNeeded(piece, measure) {
  const items = measure ? neededItems([piece], measure) : [];
  const extras = pieceExtras([piece]).map((e) => e.label);
  return { items, extras };
}

// A best-effort swatch colour from a colourway name (first known word wins).
const SWATCHES = {
  black: '#1b1b1b', white: '#f7f7f4', ivory: '#f4efe2', ecru: '#ede4cf', chalk: '#efece4', oyster: '#ddd3c4',
  champagne: '#e8d6b3', blush: '#efc9c3', pink: '#f0b7c3', rose: '#c98a92', fuchsia: '#c2307a', magenta: '#b0307a',
  coral: '#ee8466', scarlet: '#c0262d', red: '#b3242b', claret: '#7a1f2b', bordeaux: '#6d1f2d', burgundy: '#6e1f2e',
  oxblood: '#5b1a1e', garnet: '#73212b', aubergine: '#4a2340', lilac: '#c9b3d9', navy: '#1f2a44', midnight: '#1a2138',
  indigo: '#2f3a63', cobalt: '#1f4aa8', sapphire: '#1d3f8f', blue: '#8fb2d6', sky: '#a7c8e6', emerald: '#1f6b4c',
  green: '#2c5a3c', forest: '#2b4a34', olive: '#6b6b3a', sage: '#a5b29a', mint: '#bfe0cc', pistachio: '#c7d9a3',
  khaki: '#a8996b', camel: '#c19a6b', sand: '#d8c6a4', stone: '#c8bfae', oatmeal: '#d9cdb6', taupe: '#8f7d6c',
  cognac: '#9a5a2c', tobacco: '#6f4a2a', chocolate: '#4b2e22', rust: '#a4492a', terracotta: '#c0623e', bronze: '#8c6a3c',
  butter: '#f2e2a0', yellow: '#f0d873', grey: '#9a9a9a', charcoal: '#3b3b3b', pewter: '#7d8084', silver: '#b8bcc0',
  flax: '#d8c9a6', denim: '#4a6587', gold: '#c9a545',
};
export function swatchFor(name) {
  const words = String(name || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  for (const w of words) if (SWATCHES[w]) return SWATCHES[w];
  return null;
}

/** schema.org Product JSON-LD (built in lib/product-ld.mjs, which makes no requests). */
export const productJsonLd = (piece, q, opts = {}) =>
  buildProductJsonLd(piece, q, { ...opts, category: categoryLabel(piece.category) });
export { jsonLdText };

// ---------- HTML fragments (all text escaped) ----------

export function mediaHTML(piece, images) {
  const out = [];
  for (const kind of ['product', 'model']) { // never 'tryon': client try-ons are private to her order
    const img = imageFor(piece, kind, images);
    if (img.ai) {
      out.push(`<figure class="figure pd-fig">
  <img src="${esc(img.src)}" alt="${esc(img.alt)}" loading="${out.length ? 'lazy' : 'eager'}" decoding="async">
  <span class="ai-badge">${esc(AI_LABEL)}</span>
  <figcaption>${esc(AI_LABEL)}. The made piece will differ.</figcaption>
</figure>`);
    }
  }
  for (const side of ['front', 'back']) {
    const flat = (piece.flats || {})[side];
    if (!flat) continue;
    const img = imageFor(piece, side, null); // flats only: never an AI image here
    if (!img.svg) continue;
    out.push(`<figure class="figure pd-fig">
  <div class="flat" role="img" aria-label="${esc(img.alt)}">${img.svg}</div>
  <figcaption>Flat sketch, ${esc(side)}</figcaption>
</figure>`);
  }
  if (!out.length) out.push('<p class="placeholder">No image yet for this piece.</p>');
  return out.join('\n');
}

export function optionsHTML(piece, cfg, env, opts = {}) {
  return (piece.tailoringOptions || []).map((opt) => {
    const name = `opt-${opt.id}`;
    const choices = (opt.choices || []).map((ch) => {
      const checked = cfg.options[opt.id] === ch.id;
      const d = checked ? null : choiceDelta(piece, cfg, env, opt.id, ch.id, opts);
      const small = checked ? 'Selected' : formatDelta(d);
      const tip = ch.instructions ? ` title="${esc(ch.instructions)}"` : '';
      return `<label class="option"${tip}><input type="radio" name="${esc(name)}" value="${esc(ch.id)}" data-opt="${esc(opt.id)}"${checked ? ' checked' : ''}><span class="option__box">${esc(ch.label || ch.id)}<small>${esc(small)}</small></span></label>`;
    }).join('');
    return `<fieldset class="options"><legend>${esc(opt.label || opt.id)}</legend>${choices}</fieldset>`;
  }).join('\n');
}

export function coloursHTML(piece, cfg) {
  const colours = piece.colourways || [];
  if (!colours.length) return '<p class="muted">Colour agreed with your maker.</p>';
  return `<fieldset class="options pd-colours"><legend>Colour <span class="muted" data-pd-colour-name>${esc(cfg.colour)}</span></legend>${
    colours.map((c, i) => {
      const sw = swatchFor(c);
      const swatch = sw ? `<span class="swatch" style="--swatch:${sw}" aria-hidden="true"></span>` : '';
      return `<label class="option"><input type="radio" name="pd-colour" value="${esc(c)}" data-colour="${i}"${cfg.colour === c ? ' checked' : ''}><span class="option__box">${swatch}${esc(c)}</span></label>`;
    }).join('')}</fieldset>`;
}

export function routesHTML(env, cfg) {
  return `<fieldset class="options pd-routes"><legend>How it is made</legend>${
    routeList(env).map((r) => {
      const lead = formatWeeks(r.leadWeeks);
      const def = r.id === DEFAULT_ROUTE ? ' (recommended)' : '';
      return `<label class="option"><input type="radio" name="pd-route" value="${esc(r.id)}"${cfg.route === r.id ? ' checked' : ''} aria-describedby="pd-route-${esc(r.id)}"><span class="option__box">${esc(r.label)}${esc(def)}<small id="pd-route-${esc(r.id)}">${esc(r.blurb)}${lead ? ` Lead time ${esc(lead)} (estimate).` : ''}</small></span></label>`;
    }).join('')}</fieldset>`;
}

/** Label for the per-piece setup row, by route (no toile per piece: fit is settled once, on the fit block). */
export function setupLabel(q) {
  if (q.qty > 1 || q.route === 'bulk_factory') return 'Pattern and setup (share per piece)';
  if (q.route === 'atelier_one_off') return 'Pattern from your fit block and a fitting for this piece';
  return 'Pattern from your fit block';
}

/**
 * The one-time fit block at the store's markup, as an estimate range, or null
 * when this piece's category does not need one (shoes, bags, accessories) or
 * the planning file has none. Charged once, on a client's first garment order.
 */
export function fitBlockRange(env, piece = null, markup = null) {
  const fb = env && env.order_level && env.order_level.fit_block;
  if (!fb || !Array.isArray(fb.cost)) return null;
  if (piece && Array.isArray(fb.applies_to_categories) && !fb.applies_to_categories.includes(piece.category)) return null;
  const m = markupOf(env, markup);
  return [cents(fb.cost[0] * (1 + m)), cents(fb.cost[1] * (1 + m))];
}

export function fitBlockNoteHTML(env, piece = null, markup = null) {
  const r = fitBlockRange(env, piece, markup);
  if (!r) return '';
  return `<p class="field__hint pd-fitblock"><strong>Fit block, once:</strong> your first garment order also carries a one-time fit block of about ${esc(formatRange(r))} (estimate): a measurement review, a bodice, skirt and trouser toile, one fitting, and your corrected block saved. Every later piece is cut from it, so it is not added to each piece.</p>`;
}

export function breakdownHTML(q) {
  if (!q) return '<p class="muted">Price on request.</p>';
  const b = q.breakdown;
  const row = (label, r) => `<dt>${esc(label)}</dt><dd>${esc(formatRange(r))}</dd>`;
  const pct = Math.round(q.markup * 100);
  return `<dl class="summary">
  ${row('Materials', b.materials)}
  ${row('Trims and hardware', b.trims)}
  ${row('Making (labour)', b.labour)}
  ${row('Workshop overhead', b.overhead)}
  ${row(setupLabel(q), b.setup)}
  ${row('Our cost per piece', b.cost)}
  ${row(`Our margin (cost plus ${pct}%)`, b.margin)}
  <dt class="summary__total">Price per piece (estimate)</dt><dd class="summary__total">${esc(formatRange(q.unit))}</dd>
</dl>`;
}

export function measurementsHTML(need, profile = null) {
  const done = profile ? completeness(profile, need.items) : null;
  const have = done ? new Set(need.items.map((i) => i.id).filter((id) => !done.missing.includes(id))) : new Set();
  const items = need.items.map((i) => `<li><strong>${esc(i.label)}</strong>${have.has(i.id) ? ' <span class="badge badge--success">Saved</span>' : ''}${i.how ? `<br><span class="muted">${esc(i.how)}</span>` : ''}</li>`).join('');
  const extras = need.extras.length
    ? `<p>Your maker may also ask for: ${esc(need.extras.join(', '))}.</p>`
    : '';
  const status = done && need.items.length
    ? `<p>${done.complete ? 'You have saved all of these in this browser.' : `You have saved ${done.filled} of ${done.needed} in this browser.`}</p>`
    : '';
  return `${status}<ul class="pd-measure">${items}</ul>${extras}`;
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

function toast(doc, text, href, linkText) {
  let box = doc.querySelector('.toasts');
  if (!box) {
    box = doc.createElement('div');
    box.className = 'toasts';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    doc.body.appendChild(box);
  }
  const t = doc.createElement('div');
  t.className = 'toast toast--success';
  t.textContent = `${text} `;
  if (href) {
    const a = doc.createElement('a');
    a.className = 'toast__action';
    a.href = href;
    a.textContent = linkText;
    t.appendChild(a);
  }
  box.appendChild(t);
  setTimeout(() => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 200); }, 5000);
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const status = $('#pd-status');
  const q0 = parseQuery(globalThis.location.search);
  const [raw, images, config] = await Promise.all([
    getJSON('data/catalog.json', null),
    getJSON('data/images.json', null),
    getJSON('config.json', {}),
  ]);
  if (!raw) {
    status.textContent = 'The catalogue could not be loaded. Please refresh the page.';
    return;
  }
  const cat = loadCatalog(raw);
  const piece = q0.id ? cat.get(q0.id) : null;
  if (!piece || piece.kind !== 'apparel') {
    status.hidden = true;
    $('#pd-missing').hidden = false;
    doc.title = 'Piece not found | Für Leya';
    return;
  }

  const env = cat.env;
  const priceOpts = {
    markup: typeof config.markup === 'number' ? config.markup : null,
    depositPct: typeof config.depositPct === 'number' ? config.depositPct : DEFAULT_DEPOSIT_PCT,
  };
  let cfg = normalizeConfig(piece, q0, env);

  // static content
  doc.title = `${piece.name} | Für Leya`;
  const metaDesc = $('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', `${piece.name}: made to your measurements, priced at cost plus ${Math.round(markupOf(env, priceOpts.markup) * 100)}%. ${piece.description}`.slice(0, 300));
  $('#pd-eyebrow').textContent = [categoryLabel(piece.category), (piece.occasion || []).map(cap).join(', ')].filter(Boolean).join(' · ');
  $('#pd-name').textContent = piece.name;
  $('#pd-desc').textContent = piece.description;
  setHTML($('#pd-media'), mediaHTML(piece, images));
  const prov = provenanceLine(piece);
  const provEl = $('#pd-provenance');
  provEl.textContent = prov;
  provEl.hidden = !prov;

  setHTML($('#pd-details'), (piece.designDetails || []).map((d) => `<li>${esc(d)}</li>`).join('') || '<li>Details agreed with your maker.</li>');
  setHTML($('#pd-materials'), (piece.materials || []).map((m) => {
    const bits = [m.composition, m.weight].filter(Boolean).join(', ');
    return `<li><strong>${esc(cap(m.role || 'material'))}:</strong> ${esc(m.name || '')}${bits ? ` <span class="muted">(${esc(bits)})</span>` : ''}${m.notes ? `<br><span class="muted">${esc(m.notes)}</span>` : ''}</li>`;
  }).join('') + (piece.trims || []).filter((t) => t.name && !/^(thread|labels?)$/i.test(t.name)).map((t) =>
    `<li><strong>Trim:</strong> ${esc(t.name)}${t.spec ? ` <span class="muted">(${esc(t.spec)})</span>` : ''}</li>`).join(''));
  $('#pd-sizes').textContent = (piece.sizeRange || []).length
    ? `Cut to your measurements. Graded sizes for a bulk run: ${piece.sizeRange.join(', ')}.`
    : 'Cut to your measurements.';

  const need = measurementsNeeded(piece, cat.measure);
  const renderMeasure = () => { setHTML($('#pd-measure'), measurementsHTML(need, loadProfile(storageOrNull()))); };
  renderMeasure();

  // controls
  setHTML($('#pd-routes'), routesHTML(env, cfg));
  setHTML($('#pd-colours'), coloursHTML(piece, cfg));
  const qtyInput = $('#pd-qty');
  qtyInput.max = String(MAX_QTY);

  // JSON-LD uses the default configuration on the default route, as the shop does.
  const ldQuote = quote(piece, normalizeConfig(piece, {}, env), env, priceOpts);
  const firstImg = imageFor(piece, 'product', images);
  const pageUrl = new URL(productHref(piece.id), globalThis.location.href).href;
  $('#pd-ld').textContent = jsonLdText(productJsonLd(piece, ldQuote, {
    url: pageUrl,
    image: firstImg.ai ? new URL(firstImg.src, globalThis.location.href).href : '',
  }));

  function render() {
    setHTML($('#pd-options'), optionsHTML(piece, cfg, env, priceOpts));
    qtyInput.value = String(cfg.qty);
    const q = quote(piece, cfg, env, priceOpts);
    const pct = Math.round(markupOf(env, priceOpts.markup) * 100);
    if (q) {
      $('#pd-price').textContent = formatRange(q.total);
      $('#pd-price-each').textContent = q.qty > 1 ? `${formatRange(q.unit)} each × ${q.qty}` : 'For one piece';
      $('#pd-deposit').textContent = `Deposit to start (${Math.round(q.depositPct * 100)}%): ${formatRange(q.deposit)}.`;
      $('#pd-lead').textContent = q.leadWeeks ? `Lead time: ${formatWeeks(q.leadWeeks)} after your measurements and deposit (estimate).` : '';
      $('#pd-sticky-price').textContent = formatRange(q.total);
    } else {
      $('#pd-price').textContent = 'Price on request';
      $('#pd-price-each').textContent = '';
      $('#pd-deposit').textContent = '';
      $('#pd-lead').textContent = '';
      $('#pd-sticky-price').textContent = 'Price on request';
    }
    $('#pd-price-note').textContent = `Cost plus ${pct}%. ${ESTIMATE_NOTE}`;
    setHTML($('#pd-breakdown'), breakdownHTML(q) + (q ? fitBlockNoteHTML(env, piece, priceOpts.markup) : ''));
    const bulkWarn = $('#pd-bulk-note');
    const runQty = env?.environments?.bulk_factory?.default_run_qty;
    bulkWarn.hidden = !(cfg.route === 'bulk_factory' && runQty && cfg.qty < runQty);
    if (!bulkWarn.hidden) bulkWarn.textContent = `A bulk run has a minimum of about ${runQty} units; setup is spread over ${runQty} even for fewer, so this route rarely suits a single order.`;
    const nameEl = $('[data-pd-colour-name]');
    if (nameEl) nameEl.textContent = cfg.colour;
    const url = `${globalThis.location.pathname}${configToQuery(piece, cfg)}`;
    if (url !== `${globalThis.location.pathname}${globalThis.location.search}`) globalThis.history.replaceState(null, '', url);
  }

  const update = (patch) => { cfg = normalizeConfig(piece, { ...cfg, ...patch }, env); render(); };

  $('#pd-options').addEventListener('change', (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.opt) {
      update({ options: { ...cfg.options, [t.dataset.opt]: t.value } });
      usage.count('product:option');
      const again = $(`#pd-options input[name="${CSS.escape(t.name)}"][value="${CSS.escape(t.value)}"]`);
      if (again) again.focus(); // the fieldset is re-rendered; keep keyboard focus
    }
  });
  $('#pd-colours').addEventListener('change', (e) => {
    if (e.target && e.target.name === 'pd-colour') { update({ colour: e.target.value }); usage.count('product:colour'); }
  });
  $('#pd-routes').addEventListener('change', (e) => {
    if (e.target && e.target.name === 'pd-route') { update({ route: e.target.value }); usage.count('product:route'); }
  });
  qtyInput.addEventListener('change', () => update({ qty: clampQty(qtyInput.value) }));
  $('#pd-qty-minus').addEventListener('click', () => update({ qty: Math.max(1, cfg.qty - 1) }));
  $('#pd-qty-plus').addEventListener('click', () => update({ qty: Math.min(MAX_QTY, cfg.qty + 1) }));

  const cart = createCart();
  const add = () => {
    cart.add(cartItem(piece, cfg));
    refreshCartCount(doc);
    globalThis.dispatchEvent(new Event('pw:cart'));
    usage.count('product:add_to_cart');
    toast(doc, cart.persisted ? 'Added to your cart.' : 'Added to your cart for this visit (this browser is not saving site data).', 'cart.html', 'View cart');
  };
  $('#pd-add').addEventListener('click', add);
  $('#pd-sticky-add').addEventListener('click', add);
  $('#pd-reset').addEventListener('click', () => { cfg = normalizeConfig(piece, {}, env); setHTML($('#pd-routes'), routesHTML(env, cfg)); setHTML($('#pd-colours'), coloursHTML(piece, cfg)); render(); });

  globalThis.addEventListener('storage', (e) => { if (!e.key || e.key.startsWith('pw.measure')) renderMeasure(); });

  status.hidden = true;
  $('#pd-body').hidden = false;
  $('#pd-sticky').hidden = false;
  render();
  usage.count('product:view');
}

if (typeof document !== 'undefined' && document.getElementById('pd-body')) {
  init().catch(() => {
    const s = document.getElementById('pd-status');
    if (s) { s.hidden = false; s.textContent = 'Something went wrong loading this piece. Please refresh the page.'; }
  });
}
