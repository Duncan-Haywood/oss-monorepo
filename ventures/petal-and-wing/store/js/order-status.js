// Order status page: open an order file (the JSON "Request your quote"
// downloads, or a copy the maker sent back with an updated history) and show
// where the order is: the lifecycle timeline from lib/order.mjs, the pieces
// with their options, the deposit and balance, and what happens next.
//
// Local-first: orders opened here are kept in this browser (localStorage,
// ORDERS_KEY) so the visitor can come back to them; nothing is uploaded.
//
// Pure helpers are exported for Node tests (js/order-status.test.mjs); the DOM
// part runs only in a browser. Order and catalogue text reaches the DOM only
// through esc() or textContent.

import {
  validateOrder, timeline, nextStatuses, parseOrderNumber, STATUSES, STATUS_LABELS, ESTIMATE_NOTE,
} from '../lib/order.mjs';
import { lineKey } from '../lib/cart.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { esc, setHTML } from '../assets/layout.js';
import { formatRange } from './shop.js';
import { ROUTE_LABELS, optionSummary, loadClient, checkoutHref } from './cart.js';
import * as usage from '../assets/usage.js';
import { setDisplay } from '../lib/money.mjs';

export const ORDERS_KEY = 'pw.orders.v1';
export const MAX_SAVED = 20;
export const MAX_FILE_BYTES = 1_000_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

// ---------- reading an order file ----------

/**
 * Parse an order file. Accepts the order itself, or the cart's apparel file
 * ({client, route, markup, lines, order}), where the full order sits under
 * `order`. Returns {order, problems}: order is null when it cannot be used.
 */
export function parseOrderFile(input) {
  let data = input;
  if (typeof input === 'string') {
    if (input.length > MAX_FILE_BYTES) return { order: null, problems: ['the file is too large to be an order file'] };
    try { data = JSON.parse(input); } catch { return { order: null, problems: ['the file is not valid JSON'] }; }
  }
  if (!isObj(data)) return { order: null, problems: ['the file does not hold an order'] };
  const order = isObj(data.order) && !Array.isArray(data.history) ? data.order : data;
  const problems = validateOrder(order);
  return problems.length ? { order: null, problems } : { order, problems: [] };
}

/** ISO time of the order's latest history entry ('' when none). */
export function lastUpdate(order) {
  const h = (order && Array.isArray(order.history) && order.history) || [];
  return h.length ? str(h[h.length - 1].at) : str(order && order.createdAt);
}

// ---------- orders kept in this browser ----------

/** Saved orders, newest update first. Never throws; drops anything invalid. */
export function loadSavedOrders(storage) {
  try {
    const raw = storage && storage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((o) => validateOrder(o).length === 0)
      .sort((a, b) => (lastUpdate(b) > lastUpdate(a) ? 1 : lastUpdate(b) < lastUpdate(a) ? -1 : 0))
      .slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

/**
 * Add or refresh an order in the saved list. A copy with an older (or equal)
 * last update does not replace a newer one, so re-opening the original quote
 * file never rolls back a status the maker sent later.
 * Returns {list, saved, kept}: kept is 'new' | 'updated' | 'older' (ignored).
 */
export function saveOrder(storage, order) {
  const list = loadSavedOrders(storage);
  const i = list.findIndex((o) => o.number === order.number);
  let kept = 'new';
  let next = list;
  if (i >= 0) {
    if (lastUpdate(order) < lastUpdate(list[i]) || (lastUpdate(order) === lastUpdate(list[i]) && order.history.length <= list[i].history.length)) {
      kept = 'older';
    } else {
      kept = 'updated';
      next = list.map((o, j) => (j === i ? order : o));
    }
  } else {
    next = [order, ...list];
  }
  next = next.sort((a, b) => (lastUpdate(b) > lastUpdate(a) ? 1 : lastUpdate(b) < lastUpdate(a) ? -1 : 0)).slice(0, MAX_SAVED);
  let saved = true;
  try {
    if (!storage) saved = false;
    else storage.setItem(ORDERS_KEY, JSON.stringify(next));
  } catch {
    saved = false;
  }
  return { list: next, saved, kept };
}

/** Remove one saved order by number. Returns the new list. */
export function removeSavedOrder(storage, number) {
  const next = loadSavedOrders(storage).filter((o) => o.number !== number);
  try { if (storage) storage.setItem(ORDERS_KEY, JSON.stringify(next)); } catch { /* storage refused */ }
  return next;
}

// ---------- view models ----------

/** "1 Dec 2026" (UTC, so it matches the order's own timestamps). '' for bad input. */
export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const isRange = (r) => Array.isArray(r) && r.length === 2 && r.every((x) => Number.isFinite(Number(x)));

/** One line of the order, with the price range from the order's totals snapshot when it has one. */
export function lineView(line, cat, totals) {
  const piece = cat && cat.get ? cat.get(line.id) : null;
  const key = lineKey(line);
  const t = totals && Array.isArray(totals.lines) ? totals.lines.find((l) => l && l.key === key) : null;
  return {
    kind: line.kind,
    id: line.id,
    name: piece && piece.name ? piece.name : line.id,
    known: Boolean(piece),
    qty: line.qty || 1,
    colour: str(line.colour),
    routeLabel: line.kind === 'apparel' ? ROUTE_LABELS[line.route] || str(line.route) : '',
    options: optionSummary(piece, line),
    price: t && isRange(t.price) ? t.price : null,
    unitPrice: t && isRange(t.unitPrice) ? t.unitPrice : null,
  };
}

const rank = (s) => STATUSES.indexOf(s);

/**
 * Deposit and balance: {price, deposit, balance, depositPct, depositPaid,
 * balanceDue, shippedOrLater, hasTotals}. Ranges come from the order's totals
 * snapshot (null when the file has none). Paid flags come from the status.
 */
export function moneyView(order) {
  const t = isObj(order && order.totals) ? order.totals : null;
  const depositPct = Number.isFinite(Number(order && order.depositPct)) ? Number(order.depositPct) : 0.3;
  const price = t && isRange(t.price) ? t.price.map(Number) : null;
  const deposit = t && isRange(t.deposit) ? t.deposit.map(Number) : price ? price.map((x) => x * depositPct) : null;
  const balance = t && isRange(t.balance) ? t.balance.map(Number) : price && deposit ? [price[0] - deposit[0], price[1] - deposit[1]] : null;
  const r = rank(order && order.status);
  return {
    hasTotals: Boolean(price),
    price, deposit, balance, depositPct,
    unpriced: t && Array.isArray(t.unpriced) ? t.unpriced.length : 0,
    depositPaid: r >= rank('deposit_paid'),
    balanceDue: r >= rank('finishing') && r < rank('shipped'),
    shippedOrLater: r >= rank('shipped'),
  };
}

/**
 * What happens next, in plain words: {title, text, who, action?: {label, href}}.
 * `who` is 'you' when the client has something to do, 'maker' otherwise.
 */
export function nextAction(order, { checkoutUrl = null, contactEmail = null } = {}) {
  const number = str(order && order.number);
  const contact = contactEmail && EMAIL_RE.test(contactEmail) ? contactEmail : null;
  const reach = contact ? `email ${contact} with ${number} in the subject line` : 'reply to Petal & Wing quoting your order number';
  const apparel = Array.isArray(order && order.lines) && order.lines.some((l) => l && l.kind === 'apparel');
  const pay = checkoutHref(checkoutUrl, number);
  // Atelier pieces get their own in-person fitting; factory pieces are cut from the fit block.
  const atelier = apparel && order.lines.some((l) => l && l.kind === 'apparel' && (l.route || order.route) === 'atelier_one_off');
  // Only stages this order's own timeline has (jewelry skips the fit block and fitting).
  const path = timeline(order).map((t) => t.status);
  const nexts = nextStatuses(order).filter((s) => path.includes(s)).map((s) => STATUS_LABELS[s]);
  const then = nexts.length ? ` Next stage: ${nexts.join(' or ')}.` : '';
  switch (order && order.status) {
    case 'quote_requested':
      return {
        who: 'you',
        title: 'Waiting for your written quote',
        text: `Send the order file to Petal & Wing if you have not yet (${reach}). A maker reviews it and replies with a written quote and lead time. When you accept it, you pay the deposit and work starts.`,
        // The deposit is paid only after the client accepts the written quote.
        action: pay ? { label: `Accepted your quote? Pay the deposit (quote ${number} at checkout)`, href: pay } : null,
      };
    case 'deposit_paid':
      return apparel
        ? { who: 'you', title: 'Check your measurements', text: `The deposit is in and the maker is starting from your measurements (your fit block, if you have one). If any measurements are missing, add them now: the pattern is not cut until they are in.${then}`, action: { label: 'Review measurements', href: 'measure.html' } }
        : { who: 'maker', title: 'Your piece is going into production', text: `The deposit is in. Jewelry needs no fit block or fitting, so the maker moves straight to making it.${then}` };
    case 'pattern_toile':
      return { who: 'maker', title: 'Your fit block and patterns are being made', text: `If this is your first garment order, the maker is making your fit block: a bodice, skirt and trouser toile (test garments in plain cloth) cut to your measurements, so your fit is checked once before any fabric is cut. Each piece's pattern is then generated from your corrected block; there is no toile per piece.${atelier ? ' Atelier pieces also get a fitting of their own.' : ''} The maker will be in touch to arrange a fitting if one is needed.${then}` };
    case 'fitting':
      return { who: 'you', title: 'Your fitting', text: `Try on the fit block toile${atelier ? ' (or, for an atelier piece, the piece itself)' : ''} and tell the maker what feels wrong: tight, loose, long, short. The corrections are saved to your fit block and used for every later piece. If it needs another round, the order goes back a stage; that is normal and included.${then}` };
    case 'production':
      return { who: 'maker', title: 'Your pieces are being made', text: `Nothing is needed from you right now. The balance is due before the order ships.${then}` };
    case 'finishing':
      return { who: 'you', title: 'Balance due before shipping', text: `Pressing, final checks and packing. The balance is due before the order ships; the maker confirms the exact amount in writing (${reach} with any questions).${then}` };
    case 'shipped':
      return { who: 'maker', title: 'On its way', text: `Your order has shipped. Alterations for fit are included: if something is not right when it arrives, ${reach}.${then}` };
    case 'delivered':
      return { who: 'you', title: 'Delivered', text: `Wear it a little before you decide. Alterations for fit are included; made-to-order pieces cannot be returned for change of mind. To ask for an alteration, ${reach}.` };
    default:
      return { who: 'maker', title: 'Status unknown', text: 'This order has a status this page does not know. Please contact Petal & Wing.' };
  }
}

/** History entries, newest first, with labels and dates (notes included, e.g. a second fit block round). */
export function historyView(order) {
  const h = (order && Array.isArray(order.history) && order.history) || [];
  return h.map((e) => ({
    status: e.status, label: STATUS_LABELS[e.status] || str(e.status), at: str(e.at), date: formatDate(e.at), note: str(e.note),
  })).reverse();
}

// ---------- HTML (every value escaped) ----------

export function timelineHTML(order) {
  const steps = timeline(order);
  const items = steps.map((s) => {
    const cls = s.done ? ' is-done' : s.current ? ' is-current' : '';
    const cur = s.current ? ' aria-current="step"' : '';
    const state = s.done ? 'done' : s.current ? 'current stage' : 'to come';
    const when = s.at ? formatDate(s.at) : s.done || s.current ? '' : 'Not yet';
    return `<li class="stepper__item${cls}"${cur}><span class="stepper__text"><span>${esc(s.label)}<span class="visually-hidden"> (${esc(state)})</span></span>${when ? `<small>${esc(when)}</small>` : ''}</span></li>`;
  }).join('');
  return `<ol class="stepper stepper--vertical os-timeline" aria-label="Order progress">${items}</ol>`;
}

export function linesHTML(order, cat) {
  const lines = (order.lines || []).map((l) => lineView(l, cat, order.totals));
  const rows = lines.map((v) => {
    const meta = [v.kind === 'jewelry' ? 'Jewelry' : '', v.colour, v.routeLabel].filter(Boolean).join(' · ');
    const price = v.price
      ? `<span class="price__amount">${esc(formatRange(v.price))}</span> <span class="badge badge--estimate">Estimate</span>${v.qty > 1 && v.unitPrice ? `<br><span class="muted">${esc(formatRange(v.unitPrice))} each</span>` : ''}`
      : '<span class="muted">Price in your written quote</span>';
    return `<li class="os-line">
  <div class="os-line__main">
    <h3 class="os-line__title">${v.known && v.kind === 'apparel' ? `<a href="product.html?id=${esc(encodeURIComponent(v.id))}">${esc(v.name)}</a>` : esc(v.name)}</h3>
    ${meta ? `<p class="os-line__meta">${esc(meta)}</p>` : ''}
    ${v.options ? `<p class="os-line__meta">${esc(v.options)}</p>` : ''}
  </div>
  <div class="os-line__side"><span class="os-line__qty">Qty ${esc(v.qty)}</span><span>${price}</span></div>
</li>`;
  }).join('');
  return `<ul class="os-lines">${rows}</ul>`;
}

export function moneyHTML(order) {
  const m = moneyView(order);
  const pct = Math.round(m.depositPct * 100);
  const depState = m.depositPaid ? '<span class="badge badge--success">Paid</span>' : '<span class="badge">Not yet paid</span>';
  const balState = m.shippedOrLater ? '<span class="badge badge--success">Settled before shipping</span>'
    : m.balanceDue ? '<span class="badge badge--accent">Due before shipping</span>' : '<span class="badge">Due before shipping</span>';
  if (!m.hasTotals) {
    return `<dl class="summary">
  <dt>Deposit (${pct}%)</dt><dd>${depState}</dd>
  <dt>Balance</dt><dd>${balState}</dd>
</dl>
<p class="price__note">This order file has no price estimate. The amounts are in your written quote.</p>`;
  }
  const unpriced = m.unpriced ? `<p class="notice">${m.unpriced} line${m.unpriced === 1 ? ' was' : 's were'} priced on request and are not in these figures.</p>` : '';
  return `<dl class="summary">
  <dt>Total (estimate)</dt><dd>${esc(formatRange(m.price))}</dd>
  <dt>Deposit (${pct}%)</dt><dd>${esc(formatRange(m.deposit))} ${depState}</dd>
  <dt>Balance</dt><dd>${esc(formatRange(m.balance))} ${balState}</dd>
</dl>
${unpriced}
<p class="price__note">${esc(ESTIMATE_NOTE)} The amounts you pay are the ones in your written quote, which may differ from these estimates.</p>`;
}

export function nextHTML(next) {
  const action = next.action && next.action.href
    ? `<p><a class="btn btn--primary btn--block" href="${esc(next.action.href)}"${/^https:/.test(next.action.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(next.action.label)}</a></p>`
    : '';
  const who = next.who === 'you' ? '<span class="badge badge--accent">Your turn</span>' : '<span class="badge">With the maker</span>';
  return `<p>${who}</p><h3 class="os-next__title">${esc(next.title)}</h3><p>${esc(next.text)}</p>${action}`;
}

export function historyHTML(order) {
  const rows = historyView(order).map((e) => `<li><strong>${esc(e.label)}</strong> <span class="muted">${esc(e.date)}</span>${e.note ? `<br><span>${esc(e.note)}</span>` : ''}</li>`).join('');
  return `<ol class="os-history" reversed>${rows}</ol>`;
}

export function savedHTML(list, currentNumber = '') {
  if (!list.length) return '<p class="muted">No orders opened in this browser yet.</p>';
  return `<ul class="os-saved">${list.map((o) => {
    const cur = o.number === currentNumber;
    return `<li class="os-saved__item${cur ? ' is-current' : ''}">
  <button type="button" class="btn btn--ghost btn--sm os-saved__open" data-open="${esc(o.number)}"${cur ? ' aria-current="true"' : ''}>
    <span class="os-saved__num">${esc(o.number)}</span>
    <span class="muted">${esc(STATUS_LABELS[o.status] || o.status)} · ${esc(formatDate(lastUpdate(o)))}</span>
  </button>
  <button type="button" class="btn btn--ghost btn--sm" data-forget="${esc(o.number)}" aria-label="Forget order ${esc(o.number)} in this browser">Forget</button>
</li>`;
  }).join('')}</ul>`;
}

/** The whole order view (header, next action, timeline, lines, money, history). */
export function orderHTML(order, cat, opts = {}) {
  const c = order.client || {};
  const created = formatDate(order.createdAt);
  return `<div class="os-head">
  <p class="eyebrow">Order</p>
  <h2 class="os-number">${esc(order.number)}</h2>
  <p class="muted">For ${esc(c.name)}${created ? ` · requested ${esc(created)}` : ''} · now at <strong>${esc(STATUS_LABELS[order.status] || order.status)}</strong></p>
</div>
<div class="split os-grid">
  <div class="stack">
    <section class="card card--panel card--tint os-next" aria-labelledby="os-next-title">
      <h2 id="os-next-title" class="visually-hidden">Next step</h2>
      ${nextHTML(nextAction(order, opts))}
    </section>
    <section class="card card--panel" aria-labelledby="os-lines-title">
      <h2 id="os-lines-title">Pieces</h2>
      ${linesHTML(order, cat)}
    </section>
    <section class="card card--panel" aria-labelledby="os-money-title">
      <h2 id="os-money-title">Deposit and balance</h2>
      ${moneyHTML(order)}
    </section>
  </div>
  <div class="stack">
    <section class="card card--panel" aria-labelledby="os-tl-title">
      <h2 id="os-tl-title">Progress</h2>
      ${timelineHTML(order)}
    </section>
    <section class="card card--panel" aria-labelledby="os-hist-title">
      <h2 id="os-hist-title">History</h2>
      ${historyHTML(order)}
    </section>
  </div>
</div>`;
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

export async function init(doc = document) {
  const $ = (sel) => doc.querySelector(sel);
  const store = storageOrNull();
  const [raw, config] = await Promise.all([getJSON('data/catalog.json', null), getJSON('config.json', {})]);
  setDisplay(config);
  const cat = loadCatalog(raw || {});
  const opts = {
    checkoutUrl: typeof config.checkoutUrl === 'string' ? config.checkoutUrl : null,
    contactEmail: typeof config.contactEmail === 'string' ? config.contactEmail : null,
  };
  const status = $('#os-status');
  const view = $('#os-view');
  const savedBox = $('#os-saved');
  const input = $('#os-file');
  const drop = $('#os-drop');
  const errBox = $('#os-error');
  let current = null;

  function showError(msg) {
    errBox.textContent = msg;
    errBox.hidden = !msg;
  }

  function renderSaved() {
    setHTML(savedBox, savedHTML(loadSavedOrders(store), current ? current.number : ''));
    const hint = $('#os-last');
    const last = loadClient(store).number;
    const known = loadSavedOrders(store).some((o) => o.number === last);
    if (hint) {
      hint.hidden = !last || known;
      hint.textContent = last && !known
        ? `Your most recent quote request from this browser was ${last}. Open its downloaded file (petal-and-wing-${last}.json) to track it here.`
        : '';
    }
  }

  function show(order, { scroll = true } = {}) {
    current = order;
    setHTML(view, orderHTML(order, cat, opts));
    view.hidden = false;
    status.textContent = `Showing order ${order.number}: ${STATUS_LABELS[order.status]}.`;
    renderSaved();
    try {
      const u = new URL(globalThis.location.href);
      u.searchParams.delete('order');
      u.hash = `order=${encodeURIComponent(order.number)}`;
      globalThis.history?.replaceState(null, '', u);
    } catch { /* file:// or no history */ }
    if (scroll) view.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  async function openFile(file) {
    if (!file) return;
    showError('');
    if (file.size > MAX_FILE_BYTES) { showError('That file is too large to be an order file.'); return; }
    let text = '';
    try { text = await file.text(); } catch { showError('That file could not be read.'); return; }
    const { order, problems } = parseOrderFile(text);
    if (!order) {
      showError(`That file is not a Petal & Wing order file: ${problems.slice(0, 3).join('; ')}.`);
      usage.count('order_status:bad_file');
      return;
    }
    const res = saveOrder(store, order);
    usage.count('order_status:open_file');
    if (res.kept === 'older') {
      const newer = loadSavedOrders(store).find((o) => o.number === order.number);
      show(newer);
      status.textContent = `This browser already has a newer copy of ${order.number}, so that is shown instead.`;
      return;
    }
    show(order);
    if (!res.saved) status.textContent += ' This browser is not saving orders, so it will be gone when you close the tab.';
  }

  input.addEventListener('change', () => { openFile(input.files && input.files[0]); input.value = ''; });
  if (drop) {
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
      openFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
  }

  savedBox.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    const forget = e.target.closest('[data-forget]');
    if (open) {
      const o = loadSavedOrders(store).find((x) => x.number === open.dataset.open);
      if (o) show(o);
    } else if (forget) {
      const n = forget.dataset.forget;
      if (globalThis.confirm && !globalThis.confirm(`Forget order ${n} in this browser? Your downloaded file is not affected.`)) return;
      removeSavedOrder(store, n);
      if (current && current.number === n) { current = null; view.hidden = true; setHTML(view, ''); status.textContent = `Order ${n} removed from this browser.`; }
      renderSaved();
    }
  });

  globalThis.addEventListener('storage', (e) => { if (!e.key || e.key === ORDERS_KEY) renderSaved(); });

  const saved = loadSavedOrders(store);
  const wanted = (() => {
    try {
      const u = new URL(globalThis.location.href);
      return new URLSearchParams(u.hash.slice(1)).get('order') || u.searchParams.get('order');
    } catch { return null; }
  })();
  const pick = (parseOrderNumber(wanted) && saved.find((o) => o.number === wanted)) || saved[0];
  renderSaved();
  if (pick) show(pick, { scroll: false });
  else status.textContent = 'Open your order file to see where your order is.';
  if (!raw) status.textContent += ' The catalogue could not be loaded, so piece names may show as codes.';
}

if (typeof document !== 'undefined' && document.getElementById('os-view')) {
  init().catch(() => {
    const s = document.getElementById('os-status');
    if (s) s.textContent = 'Something went wrong loading this page. Please refresh.';
  });
}
