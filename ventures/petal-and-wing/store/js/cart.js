// Cart page: lines with edit/remove, estimated totals and deposit, measurement
// completeness, the client's name and email (kept in this browser), and
// checkout.
//
// Checkout is quote first, deposit second (terms.html, sections 1-2): the
// button is always "Request your quote", which downloads the order file and
// shows the next steps. Nothing is charged here. The deposit is a stated
// amount on the written quote, paid by the link that comes with it (the
// order-status page uses config.checkoutUrl for that, with ?order=PW-...). The file is the JSON `apparel/tools/wardrobe.py
// order` reads (order.mjs toWardrobeOrder), with the full order alongside
// under `order` (wardrobe.py ignores keys it does not use). A jewelry-only
// order has no wardrobe.py part, so the file is the order itself.
//
// Pure helpers are exported for Node tests (js/cart.test.mjs); the DOM part
// runs only in a browser. Catalogue and visitor text reaches the DOM only
// through esc() or textContent.

import { createCart, cartTotals, MAX_QTY } from '../lib/cart.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { ROUTES, DEFAULT_DEPOSIT_PCT } from '../lib/pricing.mjs';
import {
  loadProfile, neededItems, completeness, orderMeasurements, pieceExtras,
} from '../lib/measurements.mjs';
import {
  buildOrder, toWardrobeOrder, orderFileName, parseOrderNumber, orderNumber,
  ESTIMATE_NOTE, OrderError, MAX_COUNTER,
} from '../lib/order.mjs';
import { esc, setHTML } from '../assets/layout.js';
import { formatRange } from './shop.js';
import * as usage from '../assets/usage.js';
import { setDisplay } from '../lib/money.mjs';

export const CLIENT_KEY = 'pw.checkout.v1';
export const ROUTE_LABELS = {
  mtm_factory: 'Made-to-measure factory',
  atelier_one_off: 'Atelier finish',
  bulk_factory: 'Bulk factory run',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

// ---------- client details (local only) ----------

/** Saved checkout details: {name, email, phone, notes, number, numberDay}. Never throws. */
export function loadClient(storage) {
  try {
    const raw = storage && storage.getItem(CLIENT_KEY);
    const d = raw ? JSON.parse(raw) : {};
    return {
      name: str(d.name).slice(0, 120),
      email: str(d.email).slice(0, 200),
      phone: str(d.phone).slice(0, 40),
      notes: str(d.notes).slice(0, 2000),
      number: parseOrderNumber(d.number) ? d.number : '',
    };
  } catch {
    return { name: '', email: '', phone: '', notes: '', number: '' };
  }
}

/** Returns false when storage refused (private window, blocked site data). */
export function saveClient(storage, client) {
  try {
    if (!storage) return false;
    storage.setItem(CLIENT_KEY, JSON.stringify({
      name: str(client.name).slice(0, 120),
      email: str(client.email).slice(0, 200),
      phone: str(client.phone).slice(0, 40),
      notes: str(client.notes).slice(0, 2000),
      number: parseOrderNumber(client.number) ? client.number : '',
    }));
    return true;
  } catch {
    return false;
  }
}

/** {field: message} for the checkout form; {} when it is fine. */
export function clientErrors(client, { termsAccepted = true } = {}) {
  const e = {};
  if (!str(client && client.name)) e.name = 'Please give the name the order should be made for.';
  const email = str(client && client.email);
  if (!email) e.email = 'Please give an email address so the maker can send your quote.';
  else if (!EMAIL_RE.test(email)) e.email = 'That email address looks incomplete.';
  if (!termsAccepted) e.terms = 'Please read and accept the terms to continue.';
  return e;
}

/**
 * The order number to use: the saved one if it was made today (UTC),
 * otherwise a fresh PW-YYYYMMDD-XXXX with a random counter. There is no
 * server counter on a static site, so the counter is random; the maker
 * confirms or reissues the number with the quote.
 */
export function pickOrderNumber(saved, now = new Date(), rand = Math.random) {
  const p = parseOrderNumber(saved);
  const today = now.toISOString().slice(0, 10);
  if (p && p.date === today) return saved;
  const counter = 1 + Math.floor(rand() * MAX_COUNTER);
  return orderNumber(now, Math.min(Math.max(counter, 1), MAX_COUNTER));
}

// ---------- checkout link ----------

/** The checkout URL with ?order=<number> added, or null if the URL is missing or not https. */
export function checkoutHref(url, number) {
  if (!url || typeof url !== 'string') return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  // The order number is not added to the provider's URL: a query string is
  // logged by every server it passes and leaks in Referer. The customer quotes
  // it at checkout instead (see order-status.js nextAction).
  void number;
  return u.toString();
}

// ---------- lines ----------

/** Human text for a line's options, e.g. "Length: Floor length · Lining: Silk habotai bias lining". */
const JEWELRY_OPTION_LABELS = { metal: 'Metal', size: 'Size', engraving: 'Engraving', giftNote: 'Gift note' };

export function optionSummary(piece, line) {
  const opts = (line && line.options) || {};
  const defs = (piece && (piece.tailoringOptions || piece.tailoring_options)) || [];
  const parts = [];
  if (line && line.kind === 'jewelry') {
    for (const [k, v] of Object.entries(opts)) {
      const variant = k === 'metal' && piece && Array.isArray(piece.variants) ? piece.variants.find((x) => x && x.id === v) : null;
      const label = Object.hasOwn(JEWELRY_OPTION_LABELS, k) ? JEWELRY_OPTION_LABELS[k] : k;
      parts.push(`${label}: ${variant ? variant.label : k === 'engraving' || k === 'giftNote' ? `“${v}”` : v}`);
    }
    return parts.join(' · ');
  }
  for (const [k, v] of Object.entries(opts)) {
    const def = defs.find((d) => d && d.id === k);
    const choice = def && (def.choices || []).find((c) => c && c.id === v);
    parts.push(`${def ? def.label || k : k}: ${choice ? choice.label || v : v}`);
  }
  return parts.join(' · ');
}

/** View model for one line: names, options text, price range or null. */
export function lineView(line, cat, totals) {
  const piece = cat && cat.get ? cat.get(line.id) : null;
  const t = totals && totals.lines.find((l) => l.key === line.key);
  return {
    key: line.key,
    kind: line.kind,
    id: line.id,
    name: piece ? piece.name : line.id,
    known: Boolean(piece),
    qty: line.qty,
    colour: line.colour || '',
    route: line.kind === 'apparel' ? line.route : '',
    routeLabel: line.kind === 'apparel' ? (Object.hasOwn(ROUTE_LABELS, line.route) ? ROUTE_LABELS[line.route] : line.route) : '',
    options: optionSummary(piece, line),
    unitPrice: t ? t.unitPrice : null,
    price: t ? t.price : null,
  };
}

/** Apparel pieces in the cart (catalogue objects), for measurement groups. */
export function apparelPieces(lines, cat) {
  const out = [];
  for (const l of lines || []) {
    if (l.kind !== 'apparel') continue;
    const p = cat && cat.get ? cat.get(l.id) : null;
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Measurement completeness for the cart: {items, needed, filled, missing, pct, complete, extras}. */
export function measureStatus(lines, cat, profile) {
  const pieces = apparelPieces(lines, cat);
  if (!pieces.length) return { items: [], needed: 0, filled: 0, missing: [], pct: 100, complete: true, extras: [], apparel: false };
  const items = neededItems(pieces, cat.measure);
  return { items, ...completeness(profile, items), extras: pieceExtras(pieces), apparel: true };
}

// ---------- the order file ----------

/**
 * Build the order and the downloadable file.
 * input: {lines, cat, profile (measurements.mjs profile), client, config, totals, date, number}
 * Returns {order, file, filename}. Throws OrderError with every problem.
 */
export function buildQuote({ lines, cat, profile, client, config = {}, totals = null, date = new Date(), number }) {
  const parsed = parseOrderNumber(number);
  if (!parsed) throw new OrderError(['a valid order number is required']);
  const st = measureStatus(lines, cat, profile);
  const order = buildOrder({
    cart: lines,
    profile: {
      name: profile && profile.name,
      unit: 'cm', // measurements.mjs always stores cm
      measurements: orderMeasurements(profile, st.items),
    },
    client,
    date,
    counter: parsed.counter,
    config,
    totals,
  });
  // buildOrder numbers from `date`; keep the number the client already saw.
  order.number = number;
  let file = order;
  if (order.lines.some((l) => l.kind === 'apparel')) {
    const items = cat && cat.measure && Array.isArray(cat.measure.items) ? cat.measure.items : null;
    file = { ...toWardrobeOrder(order, { measurementItems: items }), order };
  }
  return { order, file, filename: orderFileName(order) };
}

/** Plain-words next steps after a quote request. */
export function nextSteps({ contactEmail = null, number = '', measuresComplete = true } = {}) {
  const send = contactEmail
    ? `Email the file to ${contactEmail} with your order number ${number} in the subject line.`
    : 'Send the file to Petal & Wing with your order number in the subject line. (The contact address is being set up; it will appear here.)';
  const steps = [
    `Keep the downloaded file: it holds your pieces, options and measurements for order ${number}.`,
    send,
  ];
  if (!measuresComplete) steps.push('Finish your measurements before the pattern is cut; the maker can wait for them.');
  steps.push('A maker reviews the order and replies with a written quote and lead time. Prices on this page are estimates until then.');
  steps.push('When you accept the quote, you pay the deposit by the link that comes with it. On your first garment order the maker starts your fit block (one toile and one fitting); every piece is then cut from your corrected block, with no toile per piece.');
  return steps;
}

// ---------- rendering ----------

function money(r) {
  return r ? formatRange(r) : 'Price on request';
}

function selectHTML(id, label, options, value) {
  const opts = options.map((o) => `<option value="${esc(o.value)}"${o.value === value ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  return `<div class="field"><label class="field__label" for="${esc(id)}">${esc(label)}</label><select class="select" id="${esc(id)}" data-edit="${esc(label)}">${opts}</select></div>`;
}

/** The edit form for a line (colour, route and tailoring options for apparel). */
export function editHTML(line, piece, idx) {
  const parts = [];
  if (line.kind === 'apparel' && piece) {
    const colours = piece.colourways || [];
    if (colours.length) {
      const list = colours.map((c) => ({ value: c, label: c }));
      if (line.colour && !colours.includes(line.colour)) list.unshift({ value: line.colour, label: line.colour });
      parts.push(selectHTML(`e${idx}-colour`, 'Colour', list, line.colour || colours[0]).replace('data-edit="Colour"', 'data-field="colour"'));
    }
    parts.push(selectHTML(`e${idx}-route`, 'Made by', ROUTES.map((r) => ({ value: r, label: ROUTE_LABELS[r] || r })), line.route)
      .replace('data-edit="Made by"', 'data-field="route"'));
    for (const def of piece.tailoringOptions || []) {
      if (!def || !def.id || !Array.isArray(def.choices)) continue;
      const cur = (line.options && line.options[def.id]) || def.default;
      const html = selectHTML(`e${idx}-o-${def.id}`, def.label || def.id,
        def.choices.map((c) => ({ value: c.id, label: c.label || c.id })), cur);
      parts.push(html.replace(/data-edit="[^"]*"/, `data-option="${esc(def.id)}"`));
    }
  }
  if (!parts.length) return '';
  return `<details class="cart-edit"><summary>Edit options</summary><div class="cart-edit__grid">${parts.join('')}</div></details>`;
}

export function lineHTML(v, line, piece, idx) {
  const meta = [v.kind === 'jewelry' ? 'Jewelry' : '', v.colour, v.routeLabel].filter(Boolean).join(' · ');
  const unit = v.unitPrice ? `<span class="muted">${esc(formatRange(v.unitPrice))} each</span>` : '';
  const unknown = v.known ? '' : '<p class="field__error">This piece is no longer in the catalogue. Remove it or ask the maker.</p>';
  return `<li class="cart-line" data-key="${esc(v.key)}">
  <div class="cart-line__head">
    <div>
      <h3 class="cart-line__title">${v.known ? `<a href="${v.kind === 'jewelry' ? 'jewel' : 'product'}.html?id=${esc(encodeURIComponent(v.id))}">${esc(v.name)}</a>` : esc(v.name)}</h3>
      ${meta ? `<p class="cart-line__meta">${esc(meta)}</p>` : ''}
      ${v.options ? `<p class="cart-line__meta">${esc(v.options)}</p>` : ''}
      ${unknown}
    </div>
    <div class="cart-line__price">
      <span class="price__amount">${esc(money(v.price))}</span>
      ${v.price ? '<span class="badge badge--estimate">Estimate</span>' : ''}
      ${unit}
    </div>
  </div>
  <div class="cart-line__actions">
    <div class="qty"><button type="button" data-act="dec" aria-label="Fewer of ${esc(v.name)}">−</button><input type="number" inputmode="numeric" min="1" max="${MAX_QTY}" value="${v.qty}" data-act="qty" aria-label="Quantity of ${esc(v.name)}"><button type="button" data-act="inc" aria-label="More of ${esc(v.name)}">+</button></div>
    <button type="button" class="btn btn--ghost btn--sm" data-act="remove">Remove</button>
  </div>
  ${editHTML(line, piece, idx)}
</li>`;
}

export function summaryHTML(totals, depositPct) {
  const pct = Math.round((depositPct ?? DEFAULT_DEPOSIT_PCT) * 100);
  const unpriced = totals.unpriced.length
    ? `<p class="notice">${totals.unpriced.length} line${totals.unpriced.length === 1 ? ' is' : 's are'} priced on request and not included in these totals.</p>`
    : '';
  return `<dl class="summary">
  <dt>Pieces</dt><dd>${totals.units}</dd>
  ${(totals.orderLevel || []).map((x) => `<dt>${esc(x.label)}<br><span class="muted">${esc(x.covers)}</span></dt><dd>${esc(formatRange(x.price))}</dd>`).join('\n  ')}
  <dt>Subtotal (estimate)</dt><dd>${esc(formatRange(totals.price))}</dd>
  <dt>Deposit after you accept the quote (${pct}%)</dt><dd>${esc(formatRange(totals.deposit))}</dd>
  <dt>Balance (when your quote says)</dt><dd>${esc(formatRange(totals.balance))}</dd>
  <dt class="summary__total">Total (estimate)</dt><dd class="summary__total">${esc(formatRange(totals.price))}</dd>
</dl>
${unpriced}
<p class="price__note">Cost plus ${Math.round(totals.markup * 100)}%. ${esc(ESTIMATE_NOTE)} Shipping and any taxes are quoted with the order.</p>`;
}

export function measureHTML(st) {
  if (!st.apparel) return '<p class="muted">Jewelry sizes are taken in the jewelry configurator; no body measurements are needed for this order.</p>';
  const missing = st.items.filter((i) => st.missing.includes(i.id)).map((i) => i.label || i.id);
  const head = st.complete
    ? `<p><span class="badge badge--success">Complete</span> All ${st.needed} measurements these pieces need are saved in this browser.</p>`
    : `<p><strong>${st.filled} of ${st.needed}</strong> measurements saved (${st.pct}%).</p>`;
  const bar = `<div class="cart-meter" role="progressbar" aria-label="Measurements complete" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${st.pct}"><span style="width:${st.pct}%"></span></div>`;
  const list = missing.length
    ? `<details><summary>Still needed (${missing.length})</summary><ul class="cart-missing">${missing.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></details>`
    : '';
  const cta = `<a class="btn ${st.complete ? '' : 'btn--soft'} btn--block" href="measure.html">${st.complete ? 'Review measurements' : 'Add measurements'}</a>`;
  const note = st.complete ? '' : '<p class="field__hint">You can request a quote now and send the rest later; the pattern is not cut until they are in.</p>';
  return `${head}${bar}${list}${note}${cta}`;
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

function download(filename, data, doc) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const store = storageOrNull();
  const cart = createCart();
  const [raw, config] = await Promise.all([getJSON('data/catalog.json', null), getJSON('config.json', {})]);
  setDisplay(config);
  const cat = loadCatalog(raw || {});
  const markup = typeof config.markup === 'number' ? config.markup : null;
  const depositPct = typeof config.depositPct === 'number' ? config.depositPct : DEFAULT_DEPOSIT_PCT;
  const contactEmail = typeof config.contactEmail === 'string' && EMAIL_RE.test(config.contactEmail) ? config.contactEmail : null;

  const list = $('#cart-lines');
  const filled = $('#cart-filled');
  const empty = $('#cart-empty');
  const status = $('#cart-status');
  const form = $('#cart-form');
  const fields = ['name', 'email', 'phone', 'notes'].reduce((o, k) => ({ ...o, [k]: $(`#c-${k}`) }), {});
  const terms = $('#c-terms');
  const submit = $('#cart-submit');
  const done = $('#cart-done');

  let client = loadClient(store);
  for (const k of Object.keys(fields)) fields[k].value = client[k] || '';
  if (!raw) status.textContent = 'The catalogue could not be loaded, so prices are missing. Please refresh the page.';

  submit.textContent = 'Request your quote';
  $('#cart-checkout-note').textContent =
    `Nothing is charged now. Requesting a quote downloads your order file and shows what to do next. Your maker sends a written quote; the ${Math.round(depositPct * 100)}% deposit is paid only after you accept it.`;

  function totals() {
    return cartTotals(cart.lines, { env: cat.env, pieces: cat, markup, depositPct });
  }

  function render() {
    const lines = cart.lines;
    filled.hidden = lines.length === 0;
    empty.hidden = lines.length > 0;
    if (!lines.length) { status.textContent = 'Your cart is empty.'; return; }
    const t = totals();
    setHTML(list, lines.map((l, i) => lineHTML(lineView(l, cat, t), l, cat.get(l.id), i)).join(''));
    setHTML($('#cart-summary'), summaryHTML(t, depositPct));
    const prof = loadProfile(store);
    setHTML($('#cart-measure'), measureHTML(measureStatus(lines, cat, prof)));
    const n = cart.count();
    status.textContent = `${n} piece${n === 1 ? '' : 's'} in your cart.`;
    if (!cart.persisted) status.textContent += ' This browser is not saving the cart, so it will be lost when you close the tab.';
  }

  function changed() {
    globalThis.dispatchEvent?.(new Event('pw:cart'));
    done.hidden = true;
    render();
  }

  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const key = b.closest('[data-key]').dataset.key;
    const line = cart.find(key);
    if (!line) return;
    if (b.dataset.act === 'remove') { cart.remove(key); usage.count('cart:remove'); }
    else if (b.dataset.act === 'inc') cart.update(key, { qty: Math.min(line.qty + 1, MAX_QTY) });
    else if (b.dataset.act === 'dec') {
      if (line.qty <= 1) return;
      cart.update(key, { qty: line.qty - 1 });
    }
    changed();
  });

  list.addEventListener('change', (e) => {
    const el = e.target;
    const li = el.closest('[data-key]');
    if (!li) return;
    const key = li.dataset.key;
    const line = cart.find(key);
    if (!line) return;
    if (el.dataset.act === 'qty') {
      const n = Math.floor(Number(el.value));
      cart.update(key, { qty: Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_QTY) : line.qty });
    } else if (el.dataset.field === 'colour') {
      cart.update(key, { colour: el.value });
    } else if (el.dataset.field === 'route') {
      if (ROUTES.includes(el.value)) cart.update(key, { route: el.value });
    } else if (el.dataset.option) {
      cart.update(key, { options: { ...line.options, [el.dataset.option]: el.value } });
    } else return;
    usage.count('cart:edit');
    changed();
  });

  $('#cart-clear')?.addEventListener('click', () => {
    if (globalThis.confirm && !globalThis.confirm('Remove every piece from your cart?')) return;
    cart.clear();
    changed();
  });

  const remember = () => {
    client = { ...client, ...Object.fromEntries(Object.entries(fields).map(([k, el]) => [k, el.value])) };
    saveClient(store, client);
  };
  form.addEventListener('input', (e) => { if (e.target !== terms) remember(); });

  function showErrors(errs) {
    for (const k of ['name', 'email', 'terms']) {
      const el = k === 'terms' ? terms : fields[k];
      const msg = $(`#c-${k}-error`);
      el.setAttribute('aria-invalid', errs[k] ? 'true' : 'false');
      if (msg) { msg.textContent = errs[k] || ''; msg.hidden = !errs[k]; }
    }
    const first = ['name', 'email', 'terms'].find((k) => errs[k]);
    if (first) (first === 'terms' ? terms : fields[first]).focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    remember();
    const errs = clientErrors(client, { termsAccepted: terms.checked });
    showErrors(errs);
    if (Object.keys(errs).length || !cart.lines.length) return;
    const now = new Date();
    const number = pickOrderNumber(client.number, now);
    client = { ...client, number };
    saveClient(store, client);
    let quote;
    try {
      const prof = loadProfile(store);
      quote = buildQuote({
        lines: cart.lines, cat, profile: prof, client,
        config: { markup: markup ?? undefined, depositPct }, totals: totals(), date: now, number,
      });
    } catch (err) {
      const msg = $('#cart-form-error');
      msg.textContent = `The order could not be prepared: ${(err && err.problems ? err.problems.join('; ') : String(err && err.message))}.`;
      msg.hidden = false;
      return;
    }
    $('#cart-form-error').hidden = true;
    download(quote.filename, quote.file, doc);
    const st = measureStatus(cart.lines, cat, loadProfile(store));
    $('#cart-done-number').textContent = number;
    $('#cart-done-file').textContent = quote.filename;
    const ol = $('#cart-done-steps');
    setHTML(ol, '');
    const steps = nextSteps({ contactEmail, number, measuresComplete: st.complete });
    for (const s of steps) { const li = doc.createElement('li'); li.textContent = s; ol.appendChild(li); }
    done.hidden = false;
    usage.count('cart:request_quote');
    done.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    done.focus?.();
  });

  globalThis.addEventListener('storage', (e) => {
    if (!e.key || e.key === 'pw.cart.v1' || e.key === 'pw.measure.v1') { cart.reload(); render(); }
  });

  render();
}

if (typeof document !== 'undefined' && document.getElementById('cart-lines')) {
  init().catch(() => {
    const s = document.getElementById('cart-status');
    if (s) s.textContent = 'Something went wrong loading your cart. Please refresh the page.';
  });
}
