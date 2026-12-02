// Lookbook: a gallery of the AI images in data/images.json, filterable by category.
//
// Every AI image carries the "AI visualisation" badge (ground rule) and a
// caption naming the image model that made it when images.json records one,
// so a custom or fine-tuned model is credited by its id, never passed off as
// a photograph. Images go through imageFor() in lib/images.mjs, which drops
// any src that is not a plain image URL and prefixes alt text with the label.
//
// Only the "model" (on a model) and "product" kinds are shown. "tryon" images
// are made from a client's own photo, so they never appear on a public page.
//
// When images.json has no usable images, the page shows the flat sketches
// instead (sanitised by imageFor()) with a note that photos are generated
// per collection. Pure helpers are exported for js/lookbook.test.mjs.

import { loadCatalog, categories } from '../lib/catalog.mjs';
import { imageFor, AI_LABEL } from '../lib/images.mjs';
import { esc, setHTML } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { categoryLabel, occasionLabel } from './shop.js';

/** Public lookbook kinds, in display order. */
export const KINDS = [
  { id: 'model', label: 'On a model' },
  { id: 'product', label: 'Product' },
];

export const EMPTY_NOTE =
  'Lookbook photos are generated per collection. Until this collection’s images are made, '
  + 'here are the flat sketches every piece is cut from.';

/**
 * Gallery entries for a catalogue. With AI images: one entry per piece and
 * public kind that has a safe image. Without any: one flat-sketch entry per
 * piece. Returns { mode: 'ai' | 'flats', entries }.
 */
export function entries(cat, imagesJson) {
  const pieces = cat && Array.isArray(cat.apparel) ? cat.apparel : [];
  const ai = [];
  for (const p of pieces) {
    for (const k of KINDS) {
      const img = imageFor(p, k.id, imagesJson);
      if (img.ai) ai.push({ piece: p, kind: k.id, img });
    }
  }
  if (ai.length) return { mode: 'ai', entries: ai };
  return {
    mode: 'flats',
    entries: pieces.map((p) => ({ piece: p, kind: 'flat', img: imageFor(p, 'front', null) }))
      .filter((e) => e.img.svg),
  };
}

/** Clean a ?cat= value against the categories that exist. */
/** The category state: the fragment (#cat=) first, then an old ?cat= link. */
function catSource() {
  const h = new URLSearchParams(String(globalThis.location.hash || '').slice(1));
  return h.has('cat') ? h : globalThis.location.search;
}

export function parseCat(search, cats) {
  const sp = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  const c = (sp.get('cat') || '').slice(0, 40);
  return cats.includes(c) ? c : '';
}

/** Entries in a category ('' = all), with counts for every category chip. */
export function view(list, cat = '') {
  const counts = { all: list.length };
  for (const e of list) counts[e.piece.category] = (counts[e.piece.category] || 0) + 1;
  return { shown: cat ? list.filter((e) => e.piece.category === cat) : list, counts };
}

function caption(e) {
  const kind = KINDS.find((k) => k.id === e.kind);
  const bits = [categoryLabel(e.piece.category)];
  if (kind) bits.push(kind.label);
  return bits.join(' · ');
}

/** One gallery figure. AI images always carry the badge; flats the flat label. */
export function figureHTML(e) {
  const href = `product.html?id=${encodeURIComponent(e.piece.id)}`;
  const name = esc(e.piece.name);
  if (e.img.ai) {
    const by = e.img.model ? ` Made with image model ${esc(e.img.model)}.` : '';
    return `<li><figure class="card lb-item" data-id="${esc(e.piece.id)}" data-kind="${esc(e.kind)}">
  <a class="card__media" href="${esc(href)}">
    <img src="${esc(e.img.src)}" alt="${esc(e.img.alt)}" loading="lazy" decoding="async">
    <span class="ai-badge">${esc(AI_LABEL)}</span>
  </a>
  <figcaption class="card__body">
    <a class="card__title" href="${esc(href)}">${name}</a>
    <span class="card__meta">${esc(caption(e))}</span>
    <span class="lb-note">${esc(AI_LABEL)}, not a photograph: your made piece will differ.${by}</span>
  </figcaption>
</figure></li>`;
  }
  const occ = (e.piece.occasion || []).map(occasionLabel).join(', ');
  return `<li><figure class="card lb-item" data-id="${esc(e.piece.id)}" data-kind="flat">
  <a class="card__media" href="${esc(href)}">
    <div class="card__flat" role="img" aria-label="${esc(e.img.alt)}">${e.img.svg}</div>
    <span class="flat-label">Flat sketch</span>
  </a>
  <figcaption class="card__body">
    <a class="card__title" href="${esc(href)}">${name}</a>
    <span class="card__meta">${esc([categoryLabel(e.piece.category), occ].filter(Boolean).join(' · '))}</span>
  </figcaption>
</figure></li>`;
}

export function chipHTML(value, label, count, pressed) {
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
  const grid = $('#lb-grid');
  const status = $('#lb-status');
  const [raw, images] = await Promise.all([
    getJSON('data/catalog.json', null),
    getJSON('data/images.json', null),
  ]);
  if (!raw) {
    status.textContent = 'The collection could not be loaded. Please refresh the page.';
    return;
  }
  const cat = loadCatalog(raw);
  const { mode, entries: list } = entries(cat, images);

  const note = $('#lb-empty-note');
  note.hidden = mode !== 'flats';
  note.querySelector('p').textContent = EMPTY_NOTE;
  $('#lb-ai-note').hidden = mode !== 'ai';

  const present = categories(cat).filter((c) => list.some((e) => e.piece.category === c));
  let current = parseCat(catSource(), present);
  const chips = $('#lb-cat');

  function render(push = false) {
    const { shown, counts } = view(list, current);
    setHTML(chips, chipHTML('', 'All', counts.all, !current)
      + present.map((c) => chipHTML(c, categoryLabel(c), counts[c] || 0, current === c)).join(''));
    setHTML(grid, shown.map(figureHTML).join(''));
    const noun = mode === 'ai' ? 'image' : 'flat sketch';
    const plural = mode === 'ai' ? 'images' : 'flat sketches';
    status.textContent = `${shown.length} ${shown.length === 1 ? noun : plural}`
      + (current ? ` in ${categoryLabel(current)}` : '');
    const url = `${globalThis.location.pathname}${current ? `#cat=${encodeURIComponent(current)}` : ''}`;
    if (url !== `${globalThis.location.pathname}${globalThis.location.hash}`) {
      globalThis.history[push ? 'pushState' : 'replaceState'](null, '', url);
    }
  }

  chips.addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-cat]');
    if (!b) return;
    current = b.dataset.cat;
    usage.count(`lookbook:filter:${current || 'all'}`);
    render(true);
  });
  grid.addEventListener('click', (ev) => {
    if (ev.target.closest('a')) usage.count('lookbook:open_piece');
  });
  globalThis.addEventListener('popstate', () => {
    current = parseCat(catSource(), present);
    render();
  });
  render();
}

if (typeof document !== 'undefined' && document.getElementById('lb-grid')) {
  init().catch(() => {
    const s = document.getElementById('lb-status');
    if (s) s.textContent = 'Something went wrong loading the lookbook. Please refresh the page.';
  });
}
