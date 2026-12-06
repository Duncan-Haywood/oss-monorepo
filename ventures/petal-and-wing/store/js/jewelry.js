// Jewelry page: the jewelry collection from data/catalog.json (catalog.jewelry,
// copied from jewelry/catalog.json by build.mjs), the custom-piece process and
// an at-home ring-size guide with a small sizer.
//
// Ground rules kept here:
// - No invented products or prices. When catalog.jewelry is empty the page
//   shows only the process ("in the atelier"), never placeholder pieces.
// - A price is shown only when the catalogue entry carries a numeric range,
//   and always with the "Estimate" badge.
// - Images come through imageFor() in lib/images.mjs. AI images (including
//   ones made with a custom or fine-tuned image model) carry the
//   "AI visualisation" badge and name the model when images.json records it.
//   CAD preview SVGs go through sanitizeSvg() before they reach the DOM.
// - Catalogue text is escaped with esc().
//
// Pure helpers are exported for js/jewelry.test.mjs.

import { loadCatalog, byCategory } from '../lib/catalog.mjs';
import { imageFor, sanitizeSvg, AI_LABEL } from '../lib/images.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { categoryLabel, formatRange } from './shop.js';
import { setDisplay } from '../lib/money.mjs';

// ---------- catalogue ----------

/** [low, high] estimate from a jewelry entry, or null. Accepts priceRange, estimate or price. */
export function jewelryRange(piece) {
  const p = piece || {};
  for (const r of [p.priceRange, p.estimate, p.price]) {
    if (Array.isArray(r) && r.length >= 2) {
      const a = Number(r[0]);
      const b = Number(r[1]);
      if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= a) return [a, b];
    } else if (typeof r === 'number' && Number.isFinite(r) && r > 0) {
      return [r, r];
    }
  }
  return null;
}

const strList = (v) => (Array.isArray(v) ? v : v == null ? [] : [v])
  .map((x) => (x && typeof x === 'object' ? x.name || x.label || x.id || '' : String(x)))
  .map((s) => String(s).trim())
  .filter(Boolean);

/** Metal and stone choices a jewelry entry lists (any of a few likely field names). */
export function choices(piece) {
  const p = piece || {};
  return {
    metals: strList(p.metals ?? p.metal ?? (p.options && p.options.metal)),
    stones: strList(p.stones ?? p.stone ?? (p.options && p.options.stone)),
  };
}

/** A same-site CAD render path from build.mjs (img/jewelry/...webp), or ''. */
export function renderSrc(piece) {
  const src = piece && typeof piece.image === 'string' ? piece.image : '';
  return /^img\/jewelry\/[\w/-]+\.(webp|png|jpe?g)$/.test(src) ? src : '';
}

/** Media for a card: an AI image, else a CAD render, else a sanitised CAD preview SVG, else null. */
export function mediaFor(piece, images) {
  const img = imageFor(piece, 'product', images);
  if (img.ai) return img;
  const p = piece || {};
  const src = renderSrc(p);
  if (src) return { src, alt: `Render of ${p.name || p.id || 'piece'} from its CAD model`, ai: false, render: true };
  const raw = [p.preview, p.previewSvg, p.svg, p.cad && p.cad.preview]
    .find((s) => typeof s === 'string' && s.trim().startsWith('<svg'));
  const svg = raw ? sanitizeSvg(raw) : '';
  if (svg) return { svg, alt: `CAD preview of ${p.name || p.id || 'piece'}`, ai: false, cad: true };
  return null;
}

export function cardHTML(piece, images = null) {
  // No jewelry product page yet (it arrives with the jewelry catalogue v2), so
  // a card is not a link: a link here opened "We couldn't find that piece".
  const m = mediaFor(piece, images);
  let media;
  if (m && m.ai) {
    const by = m.model ? `<span class="jw-model">Made with image model ${esc(m.model)}</span>` : '';
    media = `<img src="${esc(m.src)}" alt="${esc(m.alt)}" loading="lazy" decoding="async"><span class="ai-badge">${esc(AI_LABEL)}</span>${by}`;
  } else if (m && m.render) {
    media = `<img src="${esc(m.src)}" alt="${esc(m.alt)}" loading="lazy" decoding="async" width="600" height="600"><span class="flat-label">CAD render</span>`;
  } else if (m) {
    media = `<div class="card__flat" role="img" aria-label="${esc(m.alt)}">${m.svg}</div><span class="flat-label">CAD preview</span>`;
  } else {
    // No render yet: a compact band instead of a large blank image area.
    media = null;
  }
  const { metals, stones } = choices(piece);
  const meta = [categoryLabel(piece.category)];
  if (metals.length) meta.push(metals.join(', '));
  if (stones.length) meta.push(stones.join(', '));
  if (piece.set && piece.set.theme) meta.push(`${piece.set.theme} set`);
  const range = jewelryRange(piece);
  // Catalogue v2 prices one variant per metal, from silver to solid gold, so
  // a full range reads oddly ("$110–$1,955"): show the starting price.
  const from = Array.isArray(piece.variants) && piece.variants.some((v) => v && Number.isFinite(v.price));
  const priceText = range ? (from ? `From ${formatRange([range[0], range[0]])}` : formatRange(range)) : '';
  const priceHTML = range
    ? `<span class="price"><span class="price__amount">${esc(priceText)}</span></span>
      <span class="badge badge--estimate" title="A planning estimate until a maker quotes in writing">Estimate</span>`
    : '<span class="price"><span class="price__amount">Quoted per piece</span></span>';
  const tags = [piece.model ? 'Turn in 3D' : '', piece.tryOn && TRY_ON_TYPES.has(piece.tryOn) ? 'Try on' : ''].filter(Boolean);
  const title = piece.variants && piece.variants.length
    ? `<a class="card__link" href="jewel.html?id=${encodeURIComponent(piece.id)}">${esc(piece.name)}</a>`
    : esc(piece.name);
  return `<li><article class="card" id="${esc(piece.id)}" data-id="${esc(piece.id)}">
  ${media ? `<div class="card__media">${media}</div>` : '<p class="jw-soon">CAD preview coming</p>'}
  <div class="card__body">
    <h3 class="card__title">${title}</h3>
    ${tags.length ? `<p class="jw-tag">${esc(tags.join(' · '))}</p>` : ''}
    <p class="card__meta">${esc(meta.join(' · '))}</p>
    ${piece.description ? `<p class="jw-desc">${esc(piece.description)}</p>` : ''}
    <div class="card__foot">${priceHTML}</div>
  </div>
</article></li>`;
}

/** Category order on the page: rings lead (most of the collection). */
export const JEWELRY_ORDER = ['ring', 'necklace', 'earrings', 'bracelet', 'anklet', 'tiara'];

/** The whole collection, grouped by category. '' when there are no pieces. */
export function collectionHTML(cat, images = null) {
  const groups = byCategory(cat, 'jewelry');
  const rank = (k) => { const i = JEWELRY_ORDER.indexOf(k); return i < 0 ? JEWELRY_ORDER.length : i; };
  const keys = Object.keys(groups).filter((k) => groups[k].length).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  if (!keys.length) return '';
  const showHeads = keys.length > 1;
  return keys.map((k) => `${showHeads ? `<h3 class="jw-cat">${esc(categoryLabel(k))}</h3>` : ''}
<ul class="grid jw-grid">${groups[k].map((p) => cardHTML(p, images)).join('')}</ul>`).join('');
}

/** Piece types the camera try-on supports (js/tryon.js trackerFor). */
export const TRY_ON_TYPES = new Set(['ring', 'wrapped', 'stud', 'drop', 'tiara', 'pendant']);

const fromPrice = (p) => {
  const vs = (p && Array.isArray(p.variants) ? p.variants : []).map((v) => v && v.price).filter(Number.isFinite);
  return vs.length ? Math.min(...vs) : Infinity;
};

/** Filter by category and sort: 'featured' (rings first, then by set), 'price-asc', 'price-desc', 'set'. */
export function filterSort(list, { type = '', sort = 'featured' } = {}) {
  const rank = (k) => { const i = JEWELRY_ORDER.indexOf(k); return i < 0 ? JEWELRY_ORDER.length : i; };
  const setId = (p) => (p.set && p.set.id) || 'zz';
  const out = (list || []).filter((p) => p && (!type || p.category === type));
  const by = {
    featured: (a, b) => rank(a.category) - rank(b.category) || setId(a).localeCompare(setId(b)) || a.name.localeCompare(b.name),
    'price-asc': (a, b) => fromPrice(a) - fromPrice(b) || a.name.localeCompare(b.name),
    'price-desc': (a, b) => fromPrice(b) - fromPrice(a) || a.name.localeCompare(b.name),
    set: (a, b) => setId(a).localeCompare(setId(b)) || rank(a.category) - rank(b.category),
  }[sort] || (() => 0);
  return out.slice().sort(by);
}

/** Hero pieces: up to n rendered statement pieces (ring, tiara, cuff, pendant), one per set. */
export function heroPicks(list, n = 4) {
  const want = [/-ring-statement$/, /-tiara$/, /-cuff/, /-pendant$/];
  const out = [];
  const usedSets = new Set();
  for (const re of want) {
    const p = (list || []).find((x) => x && x.image && re.test(x.id) && !usedSets.has(x.set && x.set.id));
    if (p) { out.push(p); usedSets.add(p.set && p.set.id); }
  }
  return out.slice(0, n);
}

/** Cards for a flat list. */
export function gridHTML(list, images = null) {
  return list.length ? `<ul class="grid jw-grid">${list.map((p) => cardHTML(p, images)).join('')}</ul>` : '<p class="muted">Nothing here yet.</p>';
}

/** Set tiles from data/jewelry-sets.json: the flat-lay picture, title and piece count. */
export function setsHTML(setsData) {
  const sets = (setsData && Array.isArray(setsData.sets) ? setsData.sets : [])
    .filter((s) => s && /^s\d{2}$/.test(String(s.id)) && /^img\/jewelry\/sets\/[\w-]+\.webp$/.test(String(s.image || '')));
  return sets.map((s) => `<li><a href="#jw-coll-title" data-set="${esc(s.id)}"><img src="${esc(s.image)}" alt="${esc(s.title)} set laid out: renders of its CAD models" loading="lazy" decoding="async" width="800" height="600">
    <strong>${esc(s.title)}</strong><small>${esc(String(s.piece_count || ''))} pieces${s.collection ? ` · ${esc(s.collection)}` : ''}</small></a></li>`).join('');
}

// ---------- ring sizing ----------
//
// US/Canada sizes follow the common rule: inner diameter (mm) = 11.63 +
// 0.8128 x size (each whole size adds 0.032 in). The ISO 8653 size is the
// inner circumference in mm. UK/AU letters are the usual equivalents; charts
// differ by up to half a size between makers, so the maker confirms.

export const US_BASE_MM = 11.63;
export const US_STEP_MM = 0.8128;

const UK = {
  3: 'F', 3.5: 'G', 4: 'H', 4.5: 'I', 5: 'J½', 5.5: 'K½', 6: 'L½', 6.5: 'M½', 7: 'N½', 7.5: 'O½',
  8: 'P½', 8.5: 'Q½', 9: 'R½', 9.5: 'S½', 10: 'T½', 10.5: 'U½', 11: 'V½', 11.5: 'W½', 12: 'Y',
  12.5: 'Z', 13: 'Z+1',
};

export const MIN_US = 3;
export const MAX_US = 13;

const r1 = (x) => Math.round(x * 10) / 10;

/** Inner diameter in mm for a US size. */
export function usToDiameter(us) {
  return US_BASE_MM + US_STEP_MM * us;
}

/** One row of the size chart for a US size. */
export function sizeRow(us) {
  const d = usToDiameter(us);
  const c = Math.PI * d;
  return { us, uk: UK[us] || '', diameter: r1(d), circumference: r1(c), iso: Math.round(c) };
}

/** Chart rows for whole US sizes (default 4 to 12). */
export function sizeChart(from = 4, to = 12) {
  const rows = [];
  for (let s = from; s <= to; s += 1) rows.push(sizeRow(s));
  return rows;
}

/** Parse a measurement in mm ("54", "54.5 mm", "5.4cm"). NaN if unusable. */
export function parseMM(input) {
  const m = String(input ?? '').trim().toLowerCase().replace(',', '.')
    .match(/^(\d+(?:\.\d+)?)\s*(mm|cm)?$/);
  if (!m) return NaN;
  const v = Number(m[1]);
  return m[2] === 'cm' ? v * 10 : v;
}

/**
 * Nearest half US size for a measurement.
 * @param value number in mm
 * @param mode 'circumference' (string or paper strip around the finger) or
 *             'diameter' (inside of a ring that fits)
 * Returns { ok: true, row, exactUs } or { ok: false, error }.
 */
export function sizeFrom(value, mode = 'circumference') {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return { ok: false, error: 'Enter a measurement in millimetres, for example 54.' };
  const d = mode === 'diameter' ? v : v / Math.PI;
  const exactUs = (d - US_BASE_MM) / US_STEP_MM;
  const lo = usToDiameter(MIN_US - 0.5);
  const hi = usToDiameter(MAX_US + 0.5);
  if (d < lo || d > hi) {
    const what = mode === 'diameter' ? 'diameter' : 'circumference';
    const [a, b] = mode === 'diameter' ? [r1(lo), r1(hi)] : [r1(lo * Math.PI), r1(hi * Math.PI)];
    return { ok: false, error: `That ${what} is outside the chart (${a}–${b} mm). Check the measurement is in millimetres, or ask the maker.` };
  }
  const us = Math.min(MAX_US, Math.max(MIN_US, Math.round(exactUs * 2) / 2));
  return { ok: true, row: sizeRow(us), exactUs };
}

export function resultText(res) {
  if (!res.ok) return res.error;
  const { us, uk, iso } = res.row;
  return `About US ${us}${uk ? `, UK ${uk}` : ''}, ISO ${iso}. Charts vary by up to half a size, so the maker confirms before casting.`;
}

export function chartRowsHTML(rows = sizeChart()) {
  return rows.map((r) => `<tr><td data-label="US / CA">${r.us}</td><td data-label="UK / AU">${esc(r.uk)}</td>`
    + `<td data-label="Diameter" class="num">${r.diameter.toFixed(1)} mm</td>`
    + `<td data-label="Circumference" class="num">${r.circumference.toFixed(1)} mm</td>`
    + `<td data-label="ISO / EU" class="num">${r.iso}</td></tr>`).join('');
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

function initSizer(doc) {
  const form = doc.getElementById('jw-sizer');
  if (!form) return;
  const out = doc.getElementById('jw-sizer-out');
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const mode = form.querySelector('input[name="mode"]:checked')?.value === 'diameter' ? 'diameter' : 'circumference';
    const res = sizeFrom(parseMM(form.elements.mm.value), mode);
    out.textContent = resultText(res);
    out.className = res.ok ? 'notice notice--success' : 'notice notice--warning';
    out.hidden = false;
    usage.count(`jewelry:sizer:${res.ok ? 'ok' : 'error'}`);
  });
}

export async function init(doc = document) {
  const tbody = doc.getElementById('jw-chart-body');
  if (tbody) setHTML(tbody, chartRowsHTML());
  initSizer(doc);

  const status = doc.getElementById('jw-status');
  const [raw, images, config, setsData] = await Promise.all([
    getJSON('data/catalog.json', null),
    getJSON('data/images.json', null),
    getJSON('config.json', {}),
    getJSON('data/jewelry-sets.json', null),
  ]);
  setDisplay(config);
  const cat = loadCatalog(raw || {});
  const html = collectionHTML(cat, images);
  const coll = doc.getElementById('jw-collection');
  const atelier = doc.getElementById('jw-atelier-note');
  if (html) {
    const list = doc.getElementById('jw-list');
    const filters = doc.querySelector('[data-jw-filters]');
    const state = { type: '', sort: 'featured', set: '' };
    const paint = () => {
      let pieces = filterSort(cat.jewelry, state);
      if (state.set) pieces = pieces.filter((p) => p.set && p.set.id === state.set);
      setHTML(list, gridHTML(pieces, images));
      status.textContent = `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}${state.set ? ' in this set' : ''}`;
    };
    if (filters) {
      filters.hidden = false;
      filters.addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-type]');
        if (!b) return;
        state.type = b.dataset.type;
        state.set = '';
        for (const c of filters.querySelectorAll('button[data-type]')) c.setAttribute('aria-pressed', String(c === b));
        paint();
        usage.count(`jewelry:filter:${state.type || 'all'}`);
      });
      filters.querySelector('[data-jw-sort]').addEventListener('change', (ev) => { state.sort = ev.target.value; paint(); });
      paint();
    } else {
      setHTML(list, html);
    }
    coll.hidden = false;
    atelier.hidden = true;
    if (!filters) {
      const n = cat.jewelry.length;
      status.textContent = `${n} ${n === 1 ? 'piece' : 'pieces'}`;
    }

    // Sets: flat-lay tiles; choosing one filters the collection to it.
    const setsBox = doc.querySelector('[data-jw-sets]');
    const tiles = setsHTML(setsData);
    if (setsBox && tiles) {
      setHTML(setsBox, tiles);
      doc.getElementById('jw-sets').hidden = false;
      setsBox.addEventListener('click', (ev) => {
        const a = ev.target.closest('a[data-set]');
        if (!a) return;
        state.set = a.dataset.set;
        state.type = '';
        paint();
        usage.count('jewelry:open_set');
      });
      const hero = doc.querySelector('[data-jw-hero]');
      // Hero: four statement pieces from different sets, as single renders.
      const picks = heroPicks(cat.jewelry);
      if (hero) setHTML(hero, picks.map((p) => `<a href="jewel.html?id=${encodeURIComponent(p.id)}" tabindex="-1"><img src="${esc(p.image)}" alt="" width="600" height="600" decoding="async"></a>`).join(''));
    }

    // Saved pieces (the heart on a piece page), kept in this browser.
    const savedBox = doc.querySelector('[data-jw-saved]');
    if (savedBox) {
      let saved = [];
      try { saved = JSON.parse(globalThis.localStorage.getItem('fl.wishlist.v1') || '[]'); } catch { saved = []; }
      const pieces = (Array.isArray(saved) ? saved : []).map((id) => cat.get(id)).filter((p) => p && cat.jewelry.includes(p));
      if (pieces.length) {
        setHTML(savedBox, pieces.map((p) => cardHTML(p, images)).join(''));
        doc.getElementById('jw-saved').hidden = false;
      }
    }
    // Feed and search links point at jewelry.html#<id>; the cards arrive after
    // load, so the browser's own jump to the anchor has already missed.
    const id = decodeURIComponent((doc.defaultView && doc.defaultView.location.hash || '').slice(1));
    const target = id && doc.getElementById(id);
    if (target && target.classList.contains('card')) target.scrollIntoView({ block: 'start' });
    coll.addEventListener('click', (ev) => {
      if (ev.target.closest('a.card')) usage.count('jewelry:open_piece');
    });
  } else {
    coll.hidden = true;
    atelier.hidden = false;
    status.textContent = raw ? '' : 'The collection could not be loaded. Please refresh the page.';
  }
  usage.count(html ? 'jewelry:view:collection' : 'jewelry:view:atelier');
}

if (typeof document !== 'undefined' && document.getElementById('jw-collection')) {
  init().catch(() => {
    const s = document.getElementById('jw-status');
    if (s) s.textContent = 'Something went wrong loading the collection. Please refresh the page.';
  });
}
