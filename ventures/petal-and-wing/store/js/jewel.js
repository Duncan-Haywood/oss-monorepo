// Jewelry product page (jewel.html?id=<piece id>): a 3D rotate preview, the
// CAD render, metal and size choices, a UK price estimate, engraving and a
// gift note, camera try-on, the rest of the set, and the UK delivery,
// returns and hallmarking facts.
//
// Ground rules kept here (GOALS.md):
// - Every price is a planning estimate until a maker quotes in writing.
// - Images and the 3D model are of the CAD model the piece is cast from,
//   labelled as such: never called photos.
// - Stones are cubic zirconia, and the page says so.
// - Catalogue text reaches the DOM only through esc() or textContent.
//
// Pure helpers are exported for js/jewel.test.mjs; the DOM part runs only in
// a browser.

import { loadCatalog } from '../lib/catalog.mjs';
import { createCart } from '../lib/cart.mjs';
import { setDisplay, money, moneyHint, displayCurrency } from '../lib/money.mjs';
import {
  ukSizes, ukToUs, needsHallmark, cancellation, cleanEngraving, ENGRAVING_MAX,
} from '../lib/uk.mjs';
import { esc, setHTML, refreshCartCount } from '../assets/layout.js';
import * as usage from '../assets/usage.js';
import { mountViewer, metalLook, webglAvailable } from './viewer3d.js';
import { trackerFor, PRIVACY_NOTE } from './tryon.js';

export const ESTIMATE_NOTE = 'A planning estimate until a maker quotes in writing.';
export const DEFAULT_RING_SIZE = 'L½'; // about US 6, the size every ring is modelled in
export const HALLMARK_FEE_GBP = 6; // UK Assay Office hallmark through the caster (vendors.yaml, Cooksongold, prices_seen)
export const WISHLIST_KEY = 'fl.wishlist.v1';

const TYPE_LABEL = {
  ring: 'Ring', earrings: 'Earrings', necklace: 'Necklace', bracelet: 'Bracelet', anklet: 'Anklet', tiara: 'Tiara',
};

// ---------- choices ----------

/** Metal groups in display order, each with its variants. */
export function metalGroups(piece) {
  const vs = (piece && Array.isArray(piece.variants) ? piece.variants : []).filter((v) => v && v.id && Number.isFinite(v.price));
  const group = (v) => {
    const k = String(v.metal || v.id);
    if (k === 'silver' || k.startsWith('silver')) return 'Sterling silver';
    if (k.includes('plated')) return 'Gold plated';
    if (k.includes('vermeil')) return 'Gold vermeil';
    if (k.includes('platinum')) return 'Platinum';
    return 'Solid gold';
  };
  const order = ['Sterling silver', 'Gold plated', 'Gold vermeil', 'Solid gold', 'Platinum'];
  const by = new Map();
  for (const v of vs) {
    const g = group(v);
    if (!by.has(g)) by.set(g, []);
    by.get(g).push(v);
  }
  return order.filter((g) => by.has(g)).map((g) => ({ name: g, variants: by.get(g) }));
}

/** The variant for an id, else the cheapest with its stones (the piece as designed), else the cheapest. */
export function pickVariant(piece, id) {
  const vs = ((piece && piece.variants) || []).filter((v) => v && Number.isFinite(v.price));
  const hit = vs.find((v) => v.id === id);
  if (hit) return hit;
  const byPrice = (a, b) => a.price - b.price;
  return vs.filter((v) => v.stones !== false).sort(byPrice)[0] || vs.sort(byPrice)[0] || null;
}

/** Whether a variant is plated or vermeil over sterling (hallmarked as silver). */
export const isOverSilver = (v) => /plated|vermeil/.test(String((v && (v.metal || v.id)) || ''));

/** Hallmark facts for a variant: {needed, group, exemptBelowG, grams}. */
export function hallmarkFor(variant) {
  const grams = Number(variant && variant.grams925);
  const key = isOverSilver(variant) ? 'silver' : String((variant && (variant.metal || variant.id)) || '');
  return { ...needsHallmark(key, grams), grams: Number.isFinite(grams) ? grams : null };
}

/** Size control for a piece type: {kind: 'ring'|'wrist'|'chain'|null, options, default}. */
export function sizeChoices(piece) {
  const cat = piece && piece.category;
  const type = piece && piece.type;
  if (cat === 'ring' || type === 'ring') {
    return { kind: 'ring', options: ukSizes('F', 'Z'), default: DEFAULT_RING_SIZE };
  }
  if (cat === 'bracelet' && /cuff|bangle/.test(String(piece.id))) {
    return { kind: 'wrist', options: ['14 cm', '15 cm', '16 cm', '17 cm', '18 cm', '19 cm'], default: '16 cm' };
  }
  if (cat === 'necklace') return { kind: 'chain', options: ['16 in (41 cm)', '18 in (46 cm)'], default: '18 in (46 cm)' };
  if (cat === 'anklet') return { kind: 'chain', options: ['9 in (23 cm)', '10 in (25 cm)'], default: '9 in (23 cm)' };
  if (cat === 'bracelet') return { kind: 'chain', options: ['6.5 in (17 cm)', '7 in (18 cm)', '7.5 in (19 cm)'], default: '7 in (18 cm)' };
  return { kind: null, options: [], default: '' };
}

/** Engraving is offered inside rings, bangles and cuffs, and on a pendant's back. */
export function engravable(piece) {
  const cat = piece && piece.category;
  return cat === 'ring' || (cat === 'bracelet' && /cuff|bangle/.test(String(piece.id))) || /pendant/.test(String(piece && piece.id));
}

/** Per-unit estimate in USD for a variant, adding the hallmark at cost when one is needed. */
export function unitEstimate(variant, { gbpPerUsd = 0.79 } = {}) {
  if (!variant || !Number.isFinite(variant.price)) return null;
  const hm = hallmarkFor(variant);
  const hallmarkUsd = hm.needed ? Math.ceil((HALLMARK_FEE_GBP / gbpPerUsd) * 100) / 100 : 0;
  const unit = Math.round((variant.price + hallmarkUsd) * 100) / 100;
  return { unit, hallmarkUsd, estimate: [unit, unit] };
}

/** Other pieces of the same set, rings first, at most n. */
export function setMates(jewelry, piece, n = 8) {
  const sid = piece && piece.set && piece.set.id;
  if (!sid) return [];
  const rank = (p) => ['ring', 'earrings', 'necklace', 'bracelet', 'anklet', 'tiara'].indexOf(p.category);
  return (jewelry || []).filter((p) => p && p.set && p.set.id === sid && p.id !== piece.id)
    .sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

/** Stones in plain words: "5 pink and blush pear stones, 3 round" -> list of strings. */
export function stoneLines(piece) {
  return ((piece && piece.stones) || []).map((s) => {
    const q = Number(s.qty) || 1;
    return `${q} × ${s.color || ''} ${s.shape || ''} ${s.sizeMm ? `${s.sizeMm} mm` : ''} cubic zirconia, ${s.setting || 'set'}`.replace(/\s+/g, ' ').trim();
  });
}

/** The cart line for a configuration. */
export function cartLine(piece, variant, { size = '', engraving = '', giftNote = '', gbpPerUsd } = {}) {
  const e = unitEstimate(variant, { gbpPerUsd });
  const options = { metal: variant.id };
  if (size) options.size = size;
  const eng = cleanEngraving(engraving).trim();
  if (eng) options.engraving = eng;
  const note = String(giftNote || '').replace(/[<>]/g, '').trim().slice(0, 200);
  if (note) options.giftNote = note;
  return { kind: 'jewelry', id: piece.id, options, qty: 1, ...(e ? { estimate: e.estimate } : {}) };
}

// ---------- wishlist ----------

/** Saved piece ids. `storage` defaults to localStorage, read inside the try (it can throw when blocked). */
export function readWishlist(storage) {
  try {
    const st = storage || globalThis.localStorage;
    const v = JSON.parse(st.getItem(WISHLIST_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 500) : [];
  } catch { return []; }
}

export function toggleWishlist(id, storage) {
  const list = readWishlist(storage);
  const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  try { (storage || globalThis.localStorage).setItem(WISHLIST_KEY, JSON.stringify(next)); } catch { /* private mode: keep in memory only */ }
  return next.includes(id);
}

// ---------- structured data ----------

export function productLd(piece, base = '') {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: piece.name,
    description: piece.description,
    brand: { '@type': 'Brand', name: 'Petal & Wing' },
    category: (Object.hasOwn(TYPE_LABEL, piece.category) ? TYPE_LABEL[piece.category] : '') || 'Jewelry',
    sku: piece.id,
  };
  if (piece.image) ld.image = base ? new URL(piece.image, base).href : piece.image;
  return ld;
}

// ---------- page ----------

async function getJSON(url, fallback) {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    return r.ok ? await r.json() : fallback;
  } catch { return fallback; }
}

function cardMini(p) {
  const img = p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy" decoding="async" width="600" height="600">` : '';
  const from = pickVariant(p);
  return `<li><a class="jp-mate" href="jewel.html?id=${encodeURIComponent(p.id)}">${img}<span>${esc(p.name)}</span>${from ? `<small>From ${esc(money(from.price))}</small>` : ''}</a></li>`;
}

async function main(doc) {
  const $ = (s) => doc.querySelector(s);
  const status = $('#jp-status');
  const id = new URLSearchParams(globalThis.location.search).get('id') || '';
  const [raw, config] = await Promise.all([getJSON('data/catalog.json', null), getJSON('config.json', {})]);
  setDisplay(config);
  const cat = raw ? loadCatalog(raw) : null;
  const piece = cat && cat.jewelry.find((p) => p.id === id);
  if (!piece) {
    status.innerHTML = 'We couldn’t find that piece. <a href="index.html">See all the jewelry</a>.';
    return;
  }
  usage.count('jewel.view');
  status.hidden = true;
  $('#jp-main').hidden = false;
  doc.title = `${piece.name} | Petal & Wing`;
  const ld = doc.getElementById('jp-ld') || doc.head.appendChild(doc.createElement('script'));
  ld.type = 'application/ld+json';
  ld.textContent = JSON.stringify(productLd(piece, globalThis.location.href)).replace(/</g, '\\u003c');

  $('#jp-name').textContent = piece.name;
  $('#jp-eyebrow').textContent = [(Object.hasOwn(TYPE_LABEL, piece.category) ? TYPE_LABEL[piece.category] : '') || 'Jewelry', piece.set && `${piece.set.theme} set`].filter(Boolean).join(' · ');
  $('#jp-desc').textContent = piece.description || '';
  setHTML($('#jp-stones'), stoneLines(piece).map((s) => `<li>${esc(s)}</li>`).join('') || '<li>No stones: all metal.</li>');
  const crumbs = $('#jp-crumb');
  if (crumbs) crumbs.textContent = piece.name;

  // --- media: 3D first, render as the fallback and second view ---
  const stage = $('#jp-stage');
  const still = $('#jp-still');
  if (piece.image) { still.src = piece.image; still.alt = `Render of ${piece.name} from its CAD model`; } else still.remove();
  let viewer = null;
  let variant = pickVariant(piece, new URLSearchParams(globalThis.location.search).get('metal'));
  const btn3d = $('#jp-3d');
  if (piece.model && webglAvailable()) {
    btn3d.hidden = false;
    const start = async () => {
      btn3d.disabled = true;
      btn3d.textContent = 'Loading 3D…';
      try {
        viewer = await mountViewer(stage, { model: piece.model, metal: variant ? variant.metal : 'silver', stones: !variant || variant.stones !== false });
        stage.classList.add('is-3d');
        btn3d.hidden = true;
        $('#jp-media-label').textContent = '3D model: drag to turn';
        usage.count('jewel.3d');
      } catch {
        btn3d.textContent = '3D preview unavailable';
      }
    };
    btn3d.addEventListener('click', start);
    // Start straight away on wide screens with a good connection; phones tap.
    const conn = globalThis.navigator && globalThis.navigator.connection;
    if (globalThis.matchMedia('(min-width: 900px)').matches && !(conn && conn.saveData)) start();
  }

  // --- metal ---
  const groups = metalGroups(piece);
  const metalBox = $('#jp-metals');
  setHTML(metalBox, groups.map((g) => `<fieldset class="jp-metal-group"><legend>${esc(g.name)}</legend>${g.variants.map((v) => `
    <label class="option"><input type="radio" name="metal" value="${esc(v.id)}"${variant && v.id === variant.id ? ' checked' : ''}>
      <span class="option__box"><span class="jp-swatch jp-swatch--${esc(metalLook(v.metal || v.id))}" aria-hidden="true"></span>${esc(v.label)}<small>${esc(money(v.price))}</small></span></label>`).join('')}</fieldset>`).join(''));

  // --- size ---
  const sz = sizeChoices(piece);
  const sizeField = $('#jp-size-field');
  const sizeSel = $('#jp-size');
  if (sz.kind) {
    sizeField.hidden = false;
    $('#jp-size-label').textContent = sz.kind === 'ring' ? 'Ring size (UK)' : sz.kind === 'wrist' ? 'Wrist size' : 'Chain length';
    setHTML(sizeSel, sz.options.map((o) => `<option value="${esc(o)}"${o === sz.default ? ' selected' : ''}>${esc(o)}${sz.kind === 'ring' ? ` (about US ${ukToUs(o)})` : ''}</option>`).join(''));
    $('#jp-size-help').hidden = sz.kind !== 'ring';
  }

  // --- engraving ---
  const engField = $('#jp-eng-field');
  const eng = $('#jp-eng');
  if (engravable(piece)) {
    engField.hidden = false;
    eng.maxLength = ENGRAVING_MAX;
    eng.addEventListener('input', () => { const c = cleanEngraving(eng.value); if (c !== eng.value) eng.value = c; render(); });
  }

  // --- try-on ---
  const tryType = piece.tryOn || '';
  const tryBtn = $('#jp-try');
  const tryPanel = $('#jp-try-panel');
  let tryView = null;
  if (piece.model && trackerFor(tryType) && webglAvailable()) {
    tryBtn.hidden = false;
    $('#jp-try-note').textContent = PRIVACY_NOTE;
    tryBtn.addEventListener('click', () => { tryPanel.hidden = false; tryPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
    $('#jp-try-start').addEventListener('click', async () => {
      const host = $('#jp-try-host');
      const msg = $('#jp-try-msg');
      msg.textContent = 'Starting the camera…';
      try {
        const { openTryOn } = await import('./tryon.js');
        tryView = await openTryOn(host, { model: piece.model, metal: variant ? variant.metal : 'silver', stones: !variant || variant.stones !== false, type: tryType });
        msg.textContent = tryType === 'ring' || tryType === 'wrapped'
          ? 'Hold your hand up, back towards the camera, fingers apart. Shown at its real size.'
          : 'Look at the camera. Shown at its real size; placement is approximate.';
        $('#jp-try-start').hidden = true;
        $('#jp-try-stop').hidden = false;
        $('#jp-try-flip').hidden = !(tryType === 'ring' || tryType === 'wrapped');
        usage.count('jewel.tryon');
      } catch (e) {
        msg.textContent = (e && e.name === 'NotAllowedError') ? 'Camera permission was not given, so try-on cannot start.' : `Try-on could not start: ${e && e.message ? e.message : 'unknown problem'}`;
      }
    });
    $('#jp-try-stop').addEventListener('click', () => {
      if (tryView) tryView.close();
      tryView = null;
      $('#jp-try-start').hidden = false;
      $('#jp-try-stop').hidden = true;
      $('#jp-try-flip').hidden = true;
      $('#jp-try-msg').textContent = '';
    });
    $('#jp-try-flip').addEventListener('click', () => { if (tryView) tryView.flip(); });
  }

  // --- wishlist ---
  const heart = $('#jp-save');
  const paintHeart = (on) => { heart.setAttribute('aria-pressed', String(on)); heart.textContent = on ? '♥ Saved' : '♡ Save'; };
  paintHeart(readWishlist().includes(piece.id));
  heart.addEventListener('click', () => { paintHeart(toggleWishlist(piece.id)); usage.count('jewel.save'); });

  // --- set mates ---
  const mates = setMates(cat.jewelry, piece);
  if (mates.length) {
    $('#jp-set').hidden = false;
    $('#jp-set-title').textContent = `Complete the ${piece.set.theme} set`;
    setHTML($('#jp-set-list'), mates.map(cardMini).join(''));
  }

  // --- price, hallmark, returns ---
  function render() {
    const e = unitEstimate(variant, config);
    $('#jp-price').textContent = e ? money(e.unit) : 'Quoted per piece';
    $('#jp-price-hint').textContent = e ? moneyHint(e.unit) : '';
    const hm = hallmarkFor(variant);
    $('#jp-hallmark').textContent = hm.needed
      ? `Over ${hm.exemptBelowG} g of ${hm.group}, so it is hallmarked by a UK Assay Office before it ships (about ${hm.grams} g; the hallmark fee is in the estimate).`
      : hm.needed === false
        ? `Under the ${hm.exemptBelowG} g hallmarking threshold for ${hm.group} (about ${hm.grams} g), so UK law does not require a hallmark.`
        : '';
    const line = cartLine(piece, variant, { engraving: eng.value });
    $('#jp-cancel').textContent = cancellation(line).text;
    $('#jp-currency-note').textContent = displayCurrency() === 'GBP'
      ? `Prices in pounds at a planning rate of $1 = £${config.gbpPerUsd} (set ${config.gbpPerUsdSet || 'recently'}); the written quote is in pounds.`
      : '';
  }
  metalBox.addEventListener('change', (ev) => {
    if (ev.target && ev.target.name === 'metal') {
      variant = pickVariant(piece, ev.target.value);
      if (viewer) { viewer.setMetal(variant.metal || variant.id); viewer.setStones(variant.stones !== false); }
      if (tryView) { tryView.setMetal(variant.metal || variant.id); tryView.setStones(variant.stones !== false); }
      render();
    }
  });
  render();

  // --- add to bag ---
  const cart = createCart();
  $('#jp-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!variant) return;
    cart.add(cartLine(piece, variant, {
      size: sz.kind ? sizeSel.value : '', engraving: eng.value, giftNote: $('#jp-gift').value, gbpPerUsd: config.gbpPerUsd,
    }));
    refreshCartCount(doc);
    usage.count('jewel.add');
    const done = $('#jp-added');
    done.hidden = false;
    done.focus();
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => main(document));
  else main(document);
}
