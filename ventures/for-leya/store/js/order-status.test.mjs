// Tests for the order status page's pure helpers. Run: node --test store/js/order-status.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { memoryStorage, cartTotals, addLine } from '../lib/cart.mjs';
import { buildOrder, transition, toWardrobeOrder } from '../lib/order.mjs';
import {
  parseOrderFile, loadSavedOrders, saveOrder, removeSavedOrder, lastUpdate, formatDate,
  lineView, moneyView, nextAction, historyView, timelineHTML, linesHTML, moneyHTML, orderHTML,
  savedHTML, ORDERS_KEY, MAX_SAVED,
} from './order-status.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';

function jewelryOrder(extra = {}) {
  return buildOrder({
    cart: [{ kind: 'jewelry', id: 'ring-x', qty: 1, options: {}, estimate: [100, 200] }],
    client: { name: 'Ada', email: 'ada@example.com' },
    date: '2026-12-01T10:00:00Z', counter: 7, config: { markup: 0.5, depositPct: 0.3 }, ...extra,
  });
}

function apparelOrder() {
  const p = cat.apparel[0];
  let lines = addLine([], { kind: 'apparel', id: p.id, qty: 2, colour: p.colourways[0] || '', route: 'atelier_one_off', options: {} });
  const opt = (p.tailoringOptions || []).find((d) => d && d.choices && d.choices.length > 1);
  if (opt) lines = addLine(lines, { kind: 'apparel', id: p.id, qty: 1, route: 'atelier_one_off', options: { [opt.id]: opt.choices[1].id } });
  const totals = cartTotals(lines, { env: cat.env, pieces: cat, markup: 0.5, depositPct: 0.3 });
  return { order: buildOrder({ cart: lines, client: { name: 'Bo <b>' }, date: '2026-12-01T09:00:00Z', counter: 12, config: { markup: 0.5, depositPct: 0.3 }, totals }), piece: p, opt };
}

test('parseOrderFile accepts a bare order, the cart wrapper, and rejects junk', () => {
  const o = jewelryOrder();
  assert.equal(parseOrderFile(JSON.stringify(o)).order.number, o.number);
  assert.equal(parseOrderFile({ client: { name: 'x' }, lines: [], order: o }).order.number, o.number);
  assert.match(parseOrderFile('{nope').problems[0], /not valid JSON/);
  assert.equal(parseOrderFile('[]').order, null);
  assert.ok(parseOrderFile({ ...o, status: 'teleported' }).problems.length);
  assert.ok(parseOrderFile('x'.repeat(1_000_001)).problems[0].includes('too large'));
});

test('saved orders: newest first, newer copy wins, forget works, bad storage is safe', () => {
  const s = memoryStorage();
  const o = jewelryOrder();
  assert.equal(saveOrder(s, o).kept, 'new');
  const moved = transition(o, 'deposit_paid', { now: '2026-12-03T10:00:00Z' });
  assert.equal(saveOrder(s, moved).kept, 'updated');
  assert.equal(saveOrder(s, o).kept, 'older');
  assert.equal(loadSavedOrders(s)[0].status, 'deposit_paid');
  const other = jewelryOrder({ counter: 8, date: '2026-12-02T10:00:00Z' });
  saveOrder(s, other);
  assert.deepEqual(loadSavedOrders(s).map((x) => x.number), [o.number, other.number]);
  assert.deepEqual(removeSavedOrder(s, o.number).map((x) => x.number), [other.number]);
  s.setItem(ORDERS_KEY, '{bad');
  assert.deepEqual(loadSavedOrders(s), []);
  const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.deepEqual(loadSavedOrders(throwing), []);
  assert.equal(saveOrder(throwing, o).saved, false);
  assert.equal(saveOrder(null, o).saved, false);
});

test('saved list is capped', () => {
  const s = memoryStorage();
  for (let i = 1; i <= MAX_SAVED + 3; i++) saveOrder(s, jewelryOrder({ counter: i }));
  assert.equal(loadSavedOrders(s).length, MAX_SAVED);
});

test('dates and last update', () => {
  assert.equal(formatDate('2026-12-01T23:30:00Z'), '1 Dec 2026');
  assert.equal(formatDate('nope'), '');
  const o = transition(jewelryOrder(), 'deposit_paid', { now: '2026-12-04T00:00:00Z' });
  assert.equal(lastUpdate(o), '2026-12-04T00:00:00.000Z');
});

test('money view follows the status and the totals snapshot', () => {
  const o = jewelryOrder({ totals: { price: [100, 200], deposit: [30, 60], balance: [70, 140], lines: [], unpriced: [] } });
  let m = moneyView(o);
  assert.deepEqual([m.price, m.deposit, m.balance, m.depositPaid], [[100, 200], [30, 60], [70, 140], false]);
  let x = transition(o, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  x = transition(x, 'production', { now: '2026-12-03T00:00:00Z' });
  x = transition(x, 'finishing', { now: '2026-12-04T00:00:00Z' });
  m = moneyView(x);
  assert.equal(m.depositPaid, true);
  assert.equal(m.balanceDue, true);
  assert.match(moneyHTML(x), /Due before shipping/);
  const none = moneyView(jewelryOrder());
  assert.equal(none.hasTotals, false);
  assert.match(moneyHTML(jewelryOrder()), /written quote/);
});

test('next action for every status, with checkout link only when https', () => {
  const o = jewelryOrder();
  const a = nextAction(o, { checkoutUrl: 'https://pay.example.com/c', contactEmail: 'hi@example.com' });
  assert.equal(a.who, 'you');
  assert.doesNotMatch(a.action.href, /PW-20261201-0007/, 'the order number stays out of the provider URL');
  assert.match(a.action.label, /PW-20261201-0007/, 'the customer is told which number to quote');
  assert.match(a.text, /hi@example\.com/);
  assert.equal(nextAction(o, { checkoutUrl: 'http://insecure' }).action, null);
  const j = transition(o, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.match(nextAction(j).title, /production/);
  assert.match(nextAction(j).text, /Next stage: Production/);
  let x = j;
  for (const [s, d] of [['production', 3], ['finishing', 4], ['shipped', 5], ['delivered', 6]]) {
    x = transition(x, s, { now: `2026-12-0${d}T00:00:00Z` });
    const n = nextAction(x);
    assert.ok(n.title && n.text, s);
  }
  assert.match(nextAction(x).text, /Alterations for fit are included/);
  assert.equal(nextAction({ ...x, status: 'odd' }).title, 'Status unknown');
});

test('timeline HTML marks done and current, skips toile for jewelry, escapes', () => {
  const o = transition(jewelryOrder(), 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  const html = timelineHTML(o);
  assert.ok(!html.includes('Pattern and toile'));
  assert.equal((html.match(/is-done/g) || []).length, 1);
  assert.match(html, /is-current" aria-current="step"><span class="stepper__text"><span>Deposit paid/);
  assert.match(html, /2 Dec 2026/);
});

test('history shows notes, newest first', () => {
  const o = transition(jewelryOrder(), 'deposit_paid', { now: '2026-12-02T00:00:00Z', note: 'Paid <by> card' });
  const h = historyView(o);
  assert.equal(h[0].status, 'deposit_paid');
  assert.equal(h[0].note, 'Paid <by> card');
  assert.ok(orderHTML(o, null).includes('Paid &lt;by&gt; card'));
});

test('saved list HTML escapes and marks the current order', () => {
  const o = jewelryOrder();
  const html = savedHTML([o], o.number);
  assert.match(html, /aria-current="true"/);
  assert.match(savedHTML([]), /No orders/);
});

test('apparel lines show names, options and per-line estimates from the snapshot', { skip }, () => {
  const { order, piece, opt } = apparelOrder();
  const views = order.lines.map((l) => lineView(l, cat, order.totals));
  assert.equal(views[0].name, piece.name);
  assert.ok(views[0].price, 'line price found by lineKey');
  if (opt) assert.ok(views.some((v) => v.options.includes(opt.label || opt.id)));
  const html = orderHTML(order, cat);
  assert.ok(html.includes('Bo &lt;b&gt;'));
  assert.ok(!html.includes('<b>'));
  assert.match(linesHTML(order, cat), /Estimate/);
  assert.match(timelineHTML(order), /Fit block and patterns/);
  // The cart's apparel download wraps the order; it still opens.
  const file = { ...toWardrobeOrder(order), order };
  assert.equal(parseOrderFile(JSON.stringify(file)).order.number, order.number);
  const dep = transition(order, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.equal(nextAction(dep).action.href, 'measure.html');
  // pattern_toile and fitting read as the fit block, not a toile per piece.
  const pt = transition(dep, 'pattern_toile', { now: '2026-12-03T00:00:00Z' });
  assert.match(nextAction(pt).title, /fit block/);
  assert.match(nextAction(pt).text, /no toile per piece/);
  const ft = transition(pt, 'fitting', { now: '2026-12-04T00:00:00Z' });
  assert.match(nextAction(ft).text, /fit block/);
});
