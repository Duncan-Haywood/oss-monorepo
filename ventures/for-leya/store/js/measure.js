// Measure page: a guided, phone-first wizard that takes one measurement at a
// time, with the how-to text, a body diagram that highlights where the tape
// goes, a cm/in toggle, range and cross-check warnings, progress, and a saved
// profile (localStorage, via lib/measurements.mjs).
//
// By default it asks only what the pieces in the cart need
// (neededItems over the cart's apparel pieces); "Measure everything" asks for
// all of apparel/measurements.json. ?all=1 opens in that mode.
//
// The diagram is "your figure": a plain dress-form silhouette drawn here,
// whose shoulder, bust, waist and hip widths follow the client's own
// measurements as they go in (so it becomes a custom model of them). It is a
// guide to where the tape goes, not a fitting; the fit-block fitting confirms fit.
//
// Pure helpers are exported for Node tests (js/measure.test.mjs); the DOM part
// runs only in a browser. Catalogue and visitor text reaches the DOM only
// through esc() or textContent.

import { createCart } from '../lib/cart.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import {
  loadProfile, saveProfile, clearProfile, normalizeProfile, setMeasurement, setUnits,
  neededItems, completeness, validate, pieceExtras, parseNumber, convert, roundFor,
  formatValue, UNITS,
} from '../lib/measurements.mjs';
import { esc, setHTML } from '../assets/layout.js';
import { apparelPieces } from './cart.js';
import * as usage from '../assets/usage.js';

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const TOILE_NOTE =
  'These numbers start your fit block. On your first garment order, a bodice, skirt and trouser toile (test garments in plain cloth) is made from them and fitted on you once; that fitting confirms the fit, and small errors here are caught and corrected there. Your corrected block is saved, and every piece you order is cut from it, with no toile or fitting per piece (atelier pieces add a fitting of their own).';

export const FRIEND_TIPS = [
  'Ask a friend to hold the tape: you cannot keep it level across your own back, and twisting to read it changes the number.',
  'Stand relaxed, feet together, looking straight ahead. Breathe out normally; do not hold your breath or pull in.',
  'Wear light, close-fitting underwear (and the bra you will wear with the pieces).',
  'The tape should be snug, not tight: it should lie flat without pressing into the skin. One finger should slide under it.',
  'Keep the tape level all the way round. Your friend can check it in a mirror or from the side.',
  'Tie a thin ribbon round your natural waist first. Several lengths start from it.',
  'Your friend reads the tape at the front, at eye level with it, and says the number out loud before writing it down.',
  'If a number seems odd, measure it again. Two readings within half a centimetre (a quarter inch) are good.',
];

/** Measurements that are hard or impossible to take on your own. */
export const HELPER_IDS = new Set([
  'height', 'shoulder', 'back_waist', 'front_waist', 'bust_point', 'arm_length', 'rise', 'inseam', 'waist_to_floor', 'waist_to_knee',
]);

/** What to have ready before starting. */
export const KIT = [
  'A soft tailor’s tape measure (a metal DIY tape will not wrap round)',
  'A thin ribbon or string for the waist',
  'A hard book and a wall, for height',
  'A sheet of paper and a pen, for feet',
  'A friend, if you can (see the tips)',
];

// ---------------------------------------------------------------- plan

/** 'all' when the query asks for every measurement (?all=1 or ?scope=all), else 'cart'. */
export function parseScope(search = '') {
  let q;
  try { q = new URLSearchParams(String(search || '')); } catch { return 'cart'; }
  const all = str(q.get('all')).toLowerCase();
  if (['1', 'true', 'yes'].includes(all)) return 'all';
  return str(q.get('scope')).toLowerCase() === 'all' ? 'all' : 'cart';
}

/**
 * Which items to ask for.
 * Returns {scope, items, pieces, extras, cartCount, allCount, cartItems}.
 * With no apparel in the cart, 'cart' scope still asks for the items needed
 * by nothing but 'always' (height), so the page offers "everything" first.
 */
export function planSteps({ lines = [], cat = null, scope = 'cart' } = {}) {
  const measure = cat && cat.measure ? cat.measure : {};
  const all = Array.isArray(measure.items) ? measure.items.filter((i) => i && i.id) : [];
  const pieces = cat ? apparelPieces(lines, cat) : [];
  const cartItems = pieces.length ? neededItems(pieces, measure) : [];
  const useAll = scope === 'all' || !pieces.length;
  return {
    scope: useAll ? 'all' : 'cart',
    items: useAll ? all : cartItems,
    pieces,
    extras: pieceExtras(pieces),
    cartCount: cartItems.length,
    allCount: all.length,
    cartItems,
  };
}

/** The step to resume at: the first item without a value, else 0. */
export function firstMissing(profile, items) {
  const c = completeness(profile, items);
  if (!c.missing.length) return 0;
  const i = items.findIndex((it) => it.id === c.missing[0]);
  return i < 0 ? 0 : i;
}

/** "Measurement 3 of 12" plus a 0..100 percentage of the way through. */
export function progress(index, total) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  const i = clamp(Math.floor(Number(index) || 0), 0, Math.max(0, n - 1));
  return { text: n ? `Measurement ${i + 1} of ${n}` : 'No measurements to take', pct: n ? Math.round(((i + 1) / n) * 100) : 100 };
}

// ---------------------------------------------------------------- values

/** A stored measurement as input text in the profile's units, rounded to tape marks. '' if missing. */
export function inputValue(profile, id) {
  const p = normalizeProfile(profile);
  const cm = p.values[id];
  if (cm == null) return '';
  const v = roundFor(convert(cm, 'cm', p.units), p.units);
  return String(Number(v.toFixed(2)));
}

/** Range in display units, e.g. "130 to 210 cm". '' when the item has no range. */
export function rangeText(item, unit = 'cm') {
  const lo = Number(item && item.min);
  const hi = Number(item && item.max);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return '';
  const a = formatValue(lo, unit).replace(` ${unit}`, '');
  return `${a} to ${formatValue(hi, unit)}`;
}

/**
 * Read one input. Returns {ok, empty, error}. Empty input is allowed (it
 * clears the value). Negative or unreadable numbers are errors, and so is
 * zero unless `allowZero` (items whose min is 0, such as heel height).
 */
export function readInput(text, { allowZero = false } = {}) {
  const s = str(text);
  if (!s) return { ok: true, empty: true, error: '' };
  const n = parseNumber(s);
  if (!Number.isFinite(n)) return { ok: false, empty: false, error: 'Please enter a number, such as 84.5 or 33 1/4.' };
  if (n < 0 || (n === 0 && !allowZero)) return { ok: false, empty: false, error: allowZero ? 'Please enter zero or more.' : 'Please enter a number above zero.' };
  return { ok: true, empty: false, error: '', value: n };
}

/**
 * The warnings that concern one measurement: its own range warning and any
 * cross-check that reads it (once all of that check's measurements are in).
 */
export function warningsFor(profile, measure, id, items) {
  const { warnings } = validate(profile, measure, items ? { items } : {});
  return warnings.filter((w) => (w.type === 'range' ? w.id === id : (w.ids || []).includes(id)));
}

// ---------------------------------------------------------------- figure

const DEFAULTS = { shoulder: 40, bust: 92, waist: 74, hip: 100 };
const BASE = { sw: 33, bw: 30, ww: 23, hw: 32 };

/**
 * Half-widths of the figure (viewBox 0 0 200 400, centre x = 100) from the
 * client's own measurements. Each scales with its measurement against an
 * average, clamped to keep the drawing tidy. Missing values use the average.
 */
export function figureGeometry(values = {}) {
  const v = values || {};
  const scale = (id) => {
    const n = Number(v[id]);
    return Number.isFinite(n) && n > 0 ? clamp(n / DEFAULTS[id], 0.78, 1.32) : 1;
  };
  const sw = BASE.sw * scale('shoulder');
  const bw = BASE.bw * scale('bust');
  const ww = Math.min(BASE.ww * scale('waist'), Math.max(bw, BASE.hw * scale('hip')) - 1);
  const hw = BASE.hw * scale('hip');
  const personal = ['shoulder', 'bust', 'waist', 'hip'].filter((id) => Number(v[id]) > 0);
  return { sw, bw, ww, hw, personal };
}

const f = (n) => Number(n.toFixed(1));

/** Smooth path through points (Catmull-Rom as cubic Béziers). */
function smooth(pts) {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

// Fixed heights in the drawing.
export const Y = {
  top: 14, head: 34, chin: 52, neck: 60, shoulder: 74, bust: 106, underbust: 121, waist: 146,
  highHip: 164, hip: 186, crotch: 212, thigh: 226, knee: 290, calf: 318, ankle: 368, floor: 386,
};

function shapes(g) {
  const c = 100;
  const elbowX = Math.max(g.hw, g.bw) + 10;
  const wristX = g.hw + 15;
  const right = [
    [c + 8, Y.neck + 2], [c + g.sw * 0.55, Y.shoulder - 6], [c + g.sw, Y.shoulder], [c + g.bw - 2, Y.bust - 16],
    [c + g.bw, Y.bust], [c + (g.bw + g.ww) / 2, Y.underbust + 4], [c + g.ww, Y.waist], [c + (g.ww + g.hw) / 2 + 3, Y.highHip],
    [c + g.hw, Y.hip], [c + g.hw - 3, Y.crotch - 8],
  ];
  const left = right.map(([x, y]) => [2 * c - x, y]).reverse();
  const torso = `${smooth(right)} L${c + 4} ${Y.crotch} L${c - 4} ${Y.crotch} L${f(left[0][0])} ${f(left[0][1])} ${smooth(left).slice(1).replace(/^[^C]*/, '')} Z`;
  const leg = (s) => {
    const o = (x) => c + s * x;
    const outer = [[o(g.hw - 3), Y.crotch - 8], [o(g.hw * 0.78), Y.thigh + 20], [o(16), Y.knee], [o(15), Y.calf], [o(10), Y.ankle]];
    const inner = [[o(5), Y.ankle], [o(6), Y.calf], [o(5), Y.knee], [o(3), Y.thigh], [o(2), Y.crotch]];
    return `${smooth(outer)} L${f(inner[0][0])} ${f(inner[0][1])} ${smooth(inner).slice(1).replace(/^[^C]*/, '')} Z`;
  };
  const arm = (s) => {
    const o = (x) => c + s * x;
    return { d: smooth([[o(g.sw - 3), Y.shoulder + 3], [o(elbowX), Y.waist - 4], [o(wristX), Y.crotch - 8]]), wrist: [o(wristX), Y.crotch - 8], elbow: [o(elbowX), Y.waist - 4], top: [o(g.sw - 3), Y.shoulder + 3] };
  };
  return { torso, legL: leg(-1), legR: leg(1), armL: arm(-1), armR: arm(1), c };
}

function girth(cx, cy, rx, ry = 4) {
  return `<ellipse class="fig-hl fig-hl--back" cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${ry}"/>`
    + `<path class="fig-hl" d="M${f(cx - rx)} ${f(cy)} A${f(rx)} ${ry} 0 0 0 ${f(cx + rx)} ${f(cy)}"/>`;
}
function span(x1, y1, x2, y2) {
  return `<line class="fig-hl fig-hl--span" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" marker-start="url(#fig-end)" marker-end="url(#fig-end)"/>`;
}
function trace(pts) {
  return `<polyline class="fig-hl fig-hl--span" points="${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}" marker-start="url(#fig-end)" marker-end="url(#fig-end)"/>`;
}
function spot(cx, cy, r) {
  return `<circle class="fig-hl fig-hl--spot" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}"/>`;
}

/** The highlight markup for one measurement id ('' for unknown ids). */
export function highlightFor(id, g) {
  const s = shapes(g);
  const c = s.c;
  const ar = s.armR;
  const lerp = (a, b, t) => a + (b - a) * t;
  const legX = (y) => c + lerp(g.hw * 0.78, 16, (y - Y.thigh) / (Y.knee - Y.thigh)) / 2 + 2;
  switch (id) {
    case 'height': return span(178, Y.top, 178, Y.floor) + `<line class="fig-guide" x1="${c}" y1="${Y.top}" x2="182" y2="${Y.top}"/><line class="fig-guide" x1="150" y1="${Y.floor}" x2="186" y2="${Y.floor}"/>`;
    case 'heel_height': return spot(c + 10, Y.floor - 6, 11) + span(c + 30, Y.floor - 12, c + 30, Y.floor);
    case 'neck': return girth(c, Y.neck + 2, 10, 3);
    case 'shoulder': return span(c - g.sw, Y.shoulder - 3, c + g.sw, Y.shoulder - 3);
    case 'bust': return girth(c, Y.bust, g.bw + 1);
    case 'underbust': return girth(c, Y.underbust, (g.bw + g.ww) / 2 + 1);
    case 'bust_point': return trace([[c + 8, Y.neck + 4], [c + g.bw * 0.5, Y.bust]]);
    case 'bust_span': return span(c - g.bw * 0.5, Y.bust, c + g.bw * 0.5, Y.bust);
    case 'front_waist': return trace([[c + 8, Y.neck + 4], [c + g.bw * 0.5, Y.bust], [c + g.ww * 0.5, Y.waist]]);
    case 'back_waist': return span(c, Y.neck - 2, c, Y.waist) + `<text class="fig-note" x="${c + 6}" y="${Y.bust - 22}">back</text>`;
    case 'waist': return girth(c, Y.waist, g.ww + 1);
    case 'high_hip': return girth(c, Y.highHip, (g.ww + g.hw) / 2 + 4);
    case 'hip': return girth(c, Y.hip, g.hw + 1);
    case 'arm_length': return trace([ar.top, ar.elbow, ar.wrist]);
    case 'bicep': return girth(lerp(ar.top[0], ar.elbow[0], 0.45), lerp(ar.top[1], ar.elbow[1], 0.45), 8, 3);
    case 'wrist': return girth(ar.wrist[0], ar.wrist[1] - 2, 6, 2.5);
    case 'waist_to_knee': return span(c + g.hw + 8, Y.waist, c + g.hw + 8, Y.knee);
    case 'waist_to_floor': return span(c + g.hw + 8, Y.waist, c + g.hw + 8, Y.floor);
    case 'rise': return span(c + g.hw + 8, Y.waist, c + g.hw + 8, Y.crotch) + `<line class="fig-guide" x1="${c}" y1="${Y.crotch}" x2="${f(c + g.hw + 12)}" y2="${Y.crotch}"/>`;
    case 'inseam': return span(c + 6, Y.crotch + 4, c + 6, Y.floor);
    case 'thigh': return girth(legX(Y.thigh + 4), Y.thigh + 4, g.hw * 0.42 + 2, 3.5);
    case 'calf': return girth(c + 10.5, Y.calf, 7, 3);
    case 'foot_length': return spot(c + 9, Y.floor - 6, 12) + span(c + 2, Y.floor + 7, c + 22, Y.floor + 7);
    case 'foot_width':
    case 'ball_girth':
    case 'instep': return spot(c + 9, Y.floor - 6, 12);
    case 'hand': return spot(ar.wrist[0], ar.wrist[1] + 10, 11);
    case 'head': return girth(c, Y.head - 6, 15, 4);
    default: return '';
  }
}

/**
 * The full figure as an SVG string. `id` is the measurement to highlight;
 * `values` are the client's measurements in cm (they shape the figure).
 */
export function figureSVG(id, values = {}, { label = '' } = {}) {
  const g = figureGeometry(values);
  const s = shapes(g);
  const c = s.c;
  const title = label ? `Where to measure: ${label}` : 'Body diagram';
  const foot = (x) => `<ellipse class="fig-body" cx="${f(x)}" cy="${Y.floor - 6}" rx="9" ry="6"/>`;
  const arm = (a) => `<path class="fig-limb-edge" d="${a.d}"/><path class="fig-limb" d="${a.d}"/><circle class="fig-body" cx="${f(a.wrist[0])}" cy="${f(a.wrist[1] + 10)}" r="7"/>`;
  return `<svg class="fig" viewBox="0 0 200 400" role="img" aria-labelledby="fig-title" xmlns="http://www.w3.org/2000/svg">
<title id="fig-title">${esc(title)}</title>
<defs><marker id="fig-end" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path class="fig-cap" d="M5 0 L5 10" /></marker></defs>
<line class="fig-guide" x1="20" y1="${Y.floor}" x2="180" y2="${Y.floor}"/>
<path class="fig-body" d="${s.legL}"/><path class="fig-body" d="${s.legR}"/>
${foot(c - 9)}${foot(c + 9)}
${arm(s.armL)}${arm(s.armR)}
<path class="fig-body" d="${s.torso}"/>
<path class="fig-body" d="M${c - 6} ${Y.chin - 2} L${c - 7} ${Y.neck + 4} L${c + 7} ${Y.neck + 4} L${c + 6} ${Y.chin - 2} Z"/>
<ellipse class="fig-body" cx="${c}" cy="${Y.head}" rx="15" ry="19"/>
<g class="fig-mark">${highlightFor(id, g)}</g>
</svg>`;
}

// ---------------------------------------------------------------- HTML pieces

/** Range and cross-check warnings as HTML. */
export function warningsHTML(warnings) {
  if (!warnings || !warnings.length) return '';
  const items = warnings.map((w) => `<li>${esc(w.msg)}</li>`).join('');
  return `<div class="notice notice--warning ms-warn" role="alert"><div><strong>Worth a second look.</strong>
<ul>${items}</ul><p>Bodies vary, so this is a prompt to re-measure, not an error. If you measured twice and got the same number, keep it.</p></div></div>`;
}

export function tipsHTML(open = false) {
  return `<details class="ms-tips"${open ? ' open' : ''}><summary>Measuring with a friend: tips</summary>
<ul>${FRIEND_TIPS.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>`;
}

export function toileHTML() {
  return `<p class="notice ms-toile"><span><strong>One fit-block fitting confirms the fit.</strong> ${esc(TOILE_NOTE)}</span></p>`;
}

export function unitsHTML(units) {
  return `<div class="chips ms-units" role="group" aria-label="Units">${UNITS.map((u) => `<button type="button" class="chip" data-units="${u}" aria-pressed="${u === units}">${u === 'cm' ? 'Centimetres' : 'Inches'}</button>`).join('')}</div>`;
}

/** The review list: each item with its value (or "not yet") and an edit button. */
export function reviewListHTML(profile, items) {
  const p = normalizeProfile(profile);
  return `<ol class="ms-review">${items.map((it, i) => {
    const v = p.values[it.id];
    const val = v == null ? '<span class="muted">Not yet</span>' : esc(formatValue(v, p.units));
    return `<li><span class="ms-review__label">${esc(it.label || it.id)}</span><span class="ms-review__val">${val}</span><button type="button" class="btn btn--ghost btn--sm" data-goto="${i}" aria-label="Edit ${esc(it.label || it.id)}">Edit</button></li>`;
  }).join('')}</ol>`;
}

// ---------------------------------------------------------------- browser

function storageOrNull() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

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
  const app = doc.getElementById('measure-app');
  const live = doc.getElementById('measure-live');
  const store = storageOrNull();
  const raw = await getJSON('data/catalog.json', null);
  if (!raw || !raw.measure) {
    setHTML(app, '<div class="empty"><h2>The measurement guide could not load</h2><p>Please refresh the page.</p></div>');
    return;
  }
  const cat = loadCatalog(raw);
  const measure = cat.measure;
  let lines = [];
  try { lines = createCart().lines; } catch { lines = []; }

  let profile = loadProfile(store);
  let scope = parseScope(globalThis.location ? globalThis.location.search : '');
  let plan = planSteps({ lines, cat, scope });
  let step = -1; // -1 intro, 0..n-1 measuring, n review
  let confirmKey = '';
  let saved = true;

  const say = (t) => { if (live) live.textContent = t; };
  const persist = () => { saved = store ? saveProfile(store, profile) : false; };
  const savedNote = () => (saved
    ? 'Saved in this browser only. Nothing is sent until you send an order.'
    : 'This browser is not saving (private window or blocked storage), so these will be lost when you close the tab. Write them down as you go.');

  function setScope(next) {
    scope = next;
    plan = planSteps({ lines, cat, scope });
    if (plan.scope === 'all') usage.count('measure:scope_all');
  }

  function focusHeading() {
    const h = app.querySelector('[data-focus]');
    if (h) h.focus();
  }

  function introHTML() {
    const c = completeness(profile, plan.items);
    const hasCart = plan.pieces.length > 0;
    const scopeChoice = hasCart
      ? `<fieldset class="ms-scope"><legend class="field__label">What to measure</legend>
<label class="check"><input type="radio" name="ms-scope" value="cart"${plan.scope === 'cart' ? ' checked' : ''}> Only what my cart needs (${plan.cartCount} measurement${plan.cartCount === 1 ? '' : 's'} for ${plan.pieces.length} piece${plan.pieces.length === 1 ? '' : 's'})</label>
<label class="check"><input type="radio" name="ms-scope" value="all"${plan.scope === 'all' ? ' checked' : ''}> Everything (${plan.allCount}), so future orders are ready too</label></fieldset>`
      : `<p class="notice"><span>Your cart has no made-to-measure apparel yet, so this guide covers all ${plan.allCount} measurements. Add pieces first if you would rather measure only what they need. <a href="shop.html">Browse the collection</a>.</span></p>`;
    const startLabel = c.filled && !c.complete ? `Continue (${c.filled} of ${c.needed} done)` : c.complete ? 'Review and update' : 'Start measuring';
    return `<section class="card card--panel ms-card" aria-labelledby="ms-h">
<h2 id="ms-h" tabindex="-1" data-focus>Before you start</h2>
<p>About ${Math.max(5, Math.round(plan.items.length * 1.2))} minutes. One measurement at a time; you can stop and come back, and everything is kept in this browser.</p>
<h3 class="ms-sub">You will need</h3>
<ul>${KIT.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>
${scopeChoice}
<div class="field"><span class="field__label" id="ms-units-l">Units</span>${unitsHTML(profile.units)}</div>
<div class="btn-row"><button type="button" class="btn btn--primary btn--lg" data-act="start">${esc(startLabel)}</button>
${c.filled ? '<button type="button" class="btn btn--ghost" data-act="review">See all my measurements</button>' : ''}</div>
</section>
${tipsHTML(true)}
${toileHTML()}`;
  }

  function stepHTML() {
    const it = plan.items[step];
    const pr = progress(step, plan.items.length);
    const val = inputValue(profile, it.id);
    const helper = HELPER_IDS.has(it.id) ? '<span class="badge badge--accent">Best with a friend</span>' : '';
    const range = rangeText(it, profile.units);
    return `<div class="ms-progress"><div class="ms-progress__text"><span>${esc(pr.text)}</span><span>${pr.pct}%</span></div>
<div class="ms-meter" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pr.pct}"><span style="width:${pr.pct}%"></span></div></div>
<div class="ms-step">
<figure class="ms-figure">${figureSVG(it.id, profile.values, { label: it.label || it.id })}
<figcaption>Your figure: its shoulders, bust, waist and hips follow the numbers you enter. A guide to where the tape goes, not a fitting.</figcaption></figure>
<form class="ms-form" novalidate data-form>
<h2 id="ms-h" tabindex="-1" data-focus>${esc(it.label || it.id)}</h2>
<p class="cluster">${helper}</p>
<p class="ms-how">${esc(it.how || '')}</p>
<div class="field"><label class="field__label" for="ms-input">${esc(it.label || it.id)} in ${profile.units === 'cm' ? 'centimetres' : 'inches'}</label>
<div class="input-unit"><input class="input" id="ms-input" name="v" inputmode="decimal" autocomplete="off" value="${esc(val)}" aria-describedby="ms-hint ms-err"><span class="input-unit__suffix">${profile.units}</span></div>
<span class="field__hint" id="ms-hint">${range ? `Usual range ${esc(range)}. ` : ''}${profile.units === 'in' ? 'Fractions like 33 1/4 are fine.' : 'To the nearest half centimetre.'}</span>
<span class="field__error" id="ms-err" hidden></span></div>
${unitsHTML(profile.units)}
<div data-warn></div>
<div class="btn-row ms-nav">
<button type="submit" class="btn btn--primary" data-next>${step === plan.items.length - 1 ? 'Save and review' : 'Save and next'}</button>
<button type="button" class="btn" data-act="back">Back</button>
<button type="button" class="btn btn--ghost" data-act="skip">Skip for now</button></div>
<p class="field__hint">${esc(savedNote())}</p>
</form></div>
${tipsHTML(false)}`;
  }

  function reviewHTML() {
    const c = completeness(profile, plan.items);
    const { warnings } = validate(profile, measure, { items: plan.items });
    const extras = plan.scope === 'cart' || plan.pieces.length ? plan.extras : [];
    const more = plan.pieces.length && plan.scope === 'cart' && plan.allCount > plan.cartCount
      ? `<button type="button" class="btn btn--ghost" data-act="all">Measure everything (${plan.allCount})</button>` : '';
    const head = c.complete
      ? `<p><span class="badge badge--success">Complete</span> All ${c.needed} measurements ${plan.scope === 'cart' ? 'your cart needs ' : ''}are saved in this browser.</p>`
      : `<p><strong>${c.filled} of ${c.needed}</strong> saved. You can send an order now and add the rest later; nothing is cut until they are in.</p>`;
    return `<section class="card card--panel ms-card" aria-labelledby="ms-h">
<h2 id="ms-h" tabindex="-1" data-focus>Your measurements</h2>
${head}
<div class="ms-meter" role="progressbar" aria-label="Measurements complete" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.pct}"><span style="width:${c.pct}%"></span></div>
${unitsHTML(profile.units)}
${warningsHTML(warnings)}
${reviewListHTML(profile, plan.items)}
${extras.length ? `<h3 class="ms-sub">Your maker may also ask for</h3><ul>${extras.map((e) => `<li>${esc(e.label)}</li>`).join('')}</ul><p class="field__hint">Piece-specific details; the maker confirms these with you at your fit-block fitting, or in writing if your block is already on file.</p>` : ''}
<div class="field"><label class="field__label" for="ms-notes">Notes for the maker <span class="muted">(optional)</span></label>
<textarea class="textarea" id="ms-notes" rows="3" maxlength="2000" placeholder="For example: left shoulder slightly lower; prefer trousers to break on the shoe.">${esc(profile.notes)}</textarea></div>
<div class="btn-row">${!c.complete ? '<button type="button" class="btn btn--primary" data-act="resume">Fill in the rest</button>' : ''}
<a class="btn ${c.complete ? 'btn--primary' : ''}" href="cart.html">Back to your cart</a>${more}</div>
<p class="field__hint">${esc(savedNote())}</p>
<p><button type="button" class="btn btn--ghost btn--sm" data-act="clear">Delete my measurements from this browser</button></p>
</section>
${toileHTML()}`;
  }

  function render(focus = true) {
    if (!plan.items.length) step = -1;
    if (step >= plan.items.length) step = plan.items.length;
    setHTML(app, step < 0 ? introHTML() : step < plan.items.length ? stepHTML() : reviewHTML());
    if (step >= 0 && step < plan.items.length) say(`${progress(step, plan.items.length).text}: ${plan.items[step].label}`);
    else if (step >= plan.items.length) say('Review your measurements.');
    if (focus) focusHeading();
  }

  function go(next) {
    confirmKey = '';
    step = next;
    render();
    if (app.getBoundingClientRect && app.getBoundingClientRect().top < 0) app.scrollIntoView?.({ block: 'start' });
  }

  function showWarn(html) {
    const w = app.querySelector('[data-warn]');
    if (w) setHTML(w, html);
  }

  function submitStep() {
    const it = plan.items[step];
    const input = app.querySelector('#ms-input');
    const err = app.querySelector('#ms-err');
    const r = readInput(input.value, { allowZero: Number(it.min) === 0 });
    if (!r.ok) {
      err.textContent = r.error;
      err.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    err.hidden = true;
    input.removeAttribute('aria-invalid');
    if (r.empty) { go(step + 1); return; }
    profile = setMeasurement(profile, it.id, r.value, profile.units);
    persist();
    const warns = warningsFor(profile, measure, it.id, plan.items);
    const key = `${it.id}:${profile.values[it.id]}`;
    if (warns.length && confirmKey !== key) {
      confirmKey = key;
      showWarn(warningsHTML(warns));
      const next = app.querySelector('[data-next]');
      if (next) next.textContent = 'Keep this and continue';
      usage.count('measure:warning');
      say('Saved, with a note to re-check. Change the number, or press Keep this and continue.');
      return;
    }
    usage.count('measure:value');
    if (step === plan.items.length - 1) usage.count('measure:done');
    go(step + 1);
  }

  app.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-form]')) return;
    e.preventDefault();
    submitStep();
  });

  app.addEventListener('input', (e) => {
    if (e.target.id === 'ms-notes') {
      profile = { ...profile, notes: str(e.target.value).slice(0, 2000), updatedAt: new Date().toISOString() };
      persist();
    } else if (e.target.id === 'ms-input' && confirmKey) {
      confirmKey = '';
      showWarn('');
      const next = app.querySelector('[data-next]');
      if (next) next.textContent = step === plan.items.length - 1 ? 'Save and review' : 'Save and next';
    }
  });

  app.addEventListener('change', (e) => {
    if (e.target.name === 'ms-scope') { setScope(e.target.value); render(false); app.querySelector(`input[value="${e.target.value}"]`)?.focus(); }
  });

  app.addEventListener('click', (e) => {
    const u = e.target.closest('[data-units]');
    if (u) {
      // keep a typed but unsaved value: convert it to the new unit
      const input = app.querySelector('#ms-input');
      const typed = input ? readInput(input.value) : null;
      const from = profile.units;
      profile = setUnits(profile, u.dataset.units);
      persist();
      render(false);
      const again = app.querySelector('#ms-input');
      if (again && typed && typed.ok && !typed.empty && from !== profile.units) {
        again.value = String(Number(roundFor(convert(typed.value, from, profile.units), profile.units).toFixed(2)));
      }
      app.querySelector(`[data-units="${profile.units}"]`)?.focus();
      say(`Showing ${profile.units === 'cm' ? 'centimetres' : 'inches'}.`);
      return;
    }
    const g = e.target.closest('[data-goto]');
    if (g) { go(Number(g.dataset.goto)); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'start') { usage.count('measure:start'); go(firstMissing(profile, plan.items)); }
    else if (act === 'review') go(plan.items.length);
    else if (act === 'resume') go(firstMissing(profile, plan.items));
    else if (act === 'back') go(step - 1);
    else if (act === 'skip') go(step + 1);
    else if (act === 'all') { setScope('all'); go(firstMissing(profile, plan.items)); }
    else if (act === 'clear') {
      if (!globalThis.confirm || globalThis.confirm('Delete all your saved measurements from this browser?')) {
        if (store) clearProfile(store);
        profile = normalizeProfile({ units: profile.units });
        go(-1);
        say('Your measurements were deleted from this browser.');
      }
    }
  });

  globalThis.addEventListener?.('storage', (e) => {
    if (e.key && e.key !== 'pw.measure.v1') return;
    profile = loadProfile(store);
    if (step < 0 || step >= plan.items.length) render(false);
  });

  render(false);
}

if (typeof document !== 'undefined' && document.getElementById('measure-app')) {
  init().catch(() => {
    const a = document.getElementById('measure-app');
    if (a) a.textContent = 'Something went wrong loading the measuring guide. Please refresh the page.';
  });
}
