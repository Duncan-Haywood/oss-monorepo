// Tests for the owner dashboard's pure helpers. Run: node --test store/js/admin.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { memoryStorage, addLine, cartTotals } from '../lib/cart.mjs';
import { buildOrder, transition } from '../lib/order.mjs';
import { orderTotals } from '../lib/pricing.mjs';
import {
  parseImport, mergeOrders, loadOrders, saveOrders, orderEconomics, pipeline, summarize,
  capacityByRoute, loadCapacity, saveCapacity, readyWindow, csvCell, toCSV, CSV_HEADERS,
  dashboardHTML, ordersHTML, ADMIN_ORDERS_KEY, JEWELRY_ROUTE,
} from './admin.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';
const CFG = { markup: 0.5, depositPct: 0.3 };

function jewelryOrder(extra = {}) {
  return buildOrder({
    cart: [{ kind: 'jewelry', id: 'ring-x', qty: 2, options: {}, estimate: [150, 300] }],
    client: { name: 'Ada', email: 'ada@example.com' },
    date: '2026-12-01T10:00:00Z', counter: 7, config: CFG, ...extra,
  });
}

function apparelOrder({ counter = 12, qty = 2, route = 'atelier_one_off', name = 'Bo <b>' } = {}) {
  const p = cat.apparel[0];
  const lines = addLine([], { kind: 'apparel', id: p.id, qty, colour: p.colourways[0] || '', route, options: {} });
  return { order: buildOrder({ cart: lines, client: { name }, date: '2026-12-01T09:00:00Z', counter, config: CFG }), piece: p };
}

const to = (o, ...steps) => steps.reduce((acc, [s, at]) => transition(acc, s, { now: at }), o);

test('parseImport reads one order, an array export, the cart wrapper, and reports junk', () => {
  const a = jewelryOrder();
  const b = jewelryOrder({ counter: 8 });
  assert.equal(parseImport(JSON.stringify(a)).orders.length, 1);
  assert.equal(parseImport(JSON.stringify([a, b])).orders.length, 2);
  assert.equal(parseImport(JSON.stringify({ client: {}, lines: [], order: a })).orders[0].number, a.number);
  const bad = parseImport(JSON.stringify([a, { nope: 1 }]), 'x.json');
  assert.equal(bad.orders.length, 1);
  assert.match(bad.problems[0], /^x\.json #2/);
  assert.match(parseImport('{nope', 'y.json').problems[0], /not valid JSON/);
});

test('mergeOrders keeps the newest copy and sorts newest number first', () => {
  const a = jewelryOrder();
  const moved = to(a, ['deposit_paid', '2026-12-02T10:00:00Z']);
  const b = jewelryOrder({ counter: 9 });
  let r = mergeOrders([], [a, b]);
  assert.equal(r.added, 2);
  assert.deepEqual(r.list.map((o) => o.number), [b.number, a.number]);
  r = mergeOrders(r.list, [moved]);
  assert.equal(r.updated, 1);
  r = mergeOrders(r.list, [a]);
  assert.equal(r.ignored, 1);
  assert.equal(r.list.find((o) => o.number === a.number).status, 'deposit_paid');
});

test('saved orders round-trip; bad storage is safe', () => {
  const s = memoryStorage();
  saveOrders(s, [jewelryOrder()]);
  assert.equal(loadOrders(s).length, 1);
  s.setItem(ADMIN_ORDERS_KEY, '{bad');
  assert.deepEqual(loadOrders(s), []);
  assert.deepEqual(loadOrders(null), []);
  assert.equal(saveOrders({ setItem() { throw new Error('quota'); } }, []), false);
});

test('jewelry economics: price from the estimate, implied cost at the order markup', () => {
  const e = orderEconomics(jewelryOrder(), cat);
  assert.deepEqual(e.price, [300, 600]);
  assert.deepEqual(e.cost, [200, 400]);
  assert.deepEqual(e.margin, [100, 200]);
  assert.ok(Math.abs(e.marginPct - 1 / 3) < 1e-9);
  assert.equal(e.implied, true);
  assert.deepEqual(e.routes, { [JEWELRY_ROUTE]: 2 });
  assert.equal(e.booked, false);
  assert.deepEqual(e.received, [0, 0]);
});

test('apparel economics match pricing.mjs orderTotals', { skip }, () => {
  const { order, piece } = apparelOrder();
  const e = orderEconomics(order, cat);
  const p = { ...piece, tailoring_options: piece.tailoringOptions, labour_minutes: piece.labourMinutes };
  const t = orderTotals([{ piece: p, route: 'atelier_one_off', qty: 2, options: {} }], cat.env, 0.5, 0.3);
  assert.deepEqual(e.price, t.price);
  assert.deepEqual(e.cost, t.cost);
  assert.ok(e.margin[0] > 0 && e.marginPct > 0.3 && e.marginPct < 0.34); // 50% markup = 33% margin
  assert.equal(e.unpriced.length, 0);
});

test('a multi-garment order is charged its one-time charges once, as the client was quoted', { skip }, () => {
  // Red-team 2026-12-05: orderEconomics priced each line with its own
  // orderTotals() call, so every apparel line carried its own batch setup
  // (and fit block), overstating the order against the client's cart total.
  const [a, b] = cat.apparel.slice(0, 2);
  let lines = addLine([], { kind: 'apparel', id: a.id, route: 'mtm_factory' });
  lines = addLine(lines, { kind: 'apparel', id: b.id, route: 'mtm_factory' });
  lines = addLine(lines, { kind: 'apparel', id: 'no-such-piece', route: 'mtm_factory' });
  const order = buildOrder({ cart: lines, client: { name: 'Cy' }, date: '2026-12-01T09:00:00Z', counter: 21, config: CFG });
  const e = orderEconomics(order, cat);
  const quoted = cartTotals(lines, { env: cat.env, pieces: cat, ...CFG });
  assert.ok(quoted.orderLevel.length > 0);
  for (const i of [0, 1]) {
    assert.ok(Math.abs(e.price[i] - quoted.price[i]) < 1e-9, `price[${i}] ${e.price[i]} vs quoted ${quoted.price[i]}`);
    assert.ok(Math.abs(e.deposit[i] - quoted.deposit[i]) < 1e-9);
  }
  assert.equal(e.units, 2);
  assert.equal(e.unpriced.length, 1);
});

test('unknown pieces are listed as unpriced, not counted', () => {
  const o = { ...jewelryOrder(), lines: [{ kind: 'apparel', id: 'no-such-piece', qty: 1, route: 'atelier_one_off', options: {} }] };
  const e = orderEconomics(o, cat || loadCatalog({}));
  assert.equal(e.unpriced.length, 1);
  assert.deepEqual(e.price, [0, 0]);
  assert.equal(e.units, 0);
});

test('summary: quotes are pipeline; deposits received after deposit_paid; balance received on delivery', () => {
  const quote = jewelryOrder({ counter: 1 });
  const paid = to(jewelryOrder({ counter: 2 }), ['deposit_paid', '2026-12-02T00:00:00Z']);
  const done = to(jewelryOrder({ counter: 3 }),
    ['deposit_paid', '2026-12-02T00:00:00Z'], ['production', '2026-12-03T00:00:00Z'], ['finishing', '2026-12-04T00:00:00Z'],
    ['shipped', '2026-12-05T00:00:00Z'], ['delivered', '2026-12-06T00:00:00Z']);
  const econs = [quote, paid, done].map((o) => orderEconomics(o, cat));
  const s = summarize(econs);
  assert.deepEqual(s.quoted, [300, 600]);
  assert.deepEqual(s.booked, [600, 1200]);
  assert.deepEqual(s.received, [90 + 300, 180 + 600]);
  assert.deepEqual(s.toCollect, [210, 420]);
  assert.equal(s.bookedOrders, 2);
  assert.equal(s.quoteOrders, 1);
  const pipe = pipeline(econs);
  assert.equal(pipe.length, 8);
  assert.equal(pipe.find((b) => b.status === 'quote_requested').orders, 1);
  assert.equal(pipe.find((b) => b.status === 'delivered').units, 2);
});

test('capacity by route: active vs quoted units, backlog weeks and lead', { skip }, () => {
  const a = to(apparelOrder({ counter: 1, qty: 4 }).order, ['deposit_paid', '2026-12-02T00:00:00Z']);
  const q = apparelOrder({ counter: 2, qty: 2 }).order;
  const econs = [a, q].map((o) => orderEconomics(o, cat));
  const rows = capacityByRoute(econs, cat.env, { atelier_one_off: 2 });
  const at = rows.find((r) => r.route === 'atelier_one_off');
  assert.equal(at.active, 4);
  assert.equal(at.quoted, 2);
  assert.equal(at.backlogWeeks, 2);
  assert.equal(at.ifAllQuotesBook, 3);
  assert.deepEqual(at.lead, [at.base[0] + 2, at.base[1] + 2]);
  const mtm = rows.find((r) => r.route === 'mtm_factory');
  assert.equal(mtm.lead, null);
  assert.ok(rows.some((r) => r.route === JEWELRY_ROUTE));
});

test('capacity settings: only positive numbers survive', () => {
  const s = memoryStorage();
  saveCapacity(s, { atelier_one_off: 3, mtm_factory: -1, bogus: 5 });
  assert.deepEqual(loadCapacity(s), { atelier_one_off: 3 });
  s.setItem('pw.admin.capacity.v1', 'nope');
  assert.deepEqual(loadCapacity(s), {});
});

test('readyWindow runs from the deposit date and flags late orders', { skip }, () => {
  const o = to(apparelOrder().order, ['deposit_paid', '2026-12-02T00:00:00Z']);
  const [lo, hi] = cat.env.environments.atelier_one_off.lead_time_weeks;
  const rw = readyWindow(o, cat.env, Date.parse('2026-12-03T00:00:00Z'));
  assert.equal(rw.from, new Date(Date.parse('2026-12-02T00:00:00Z') + lo * 7 * 86400000).toISOString());
  assert.equal(rw.to, new Date(Date.parse('2026-12-02T00:00:00Z') + hi * 7 * 86400000).toISOString());
  assert.equal(rw.late, false);
  assert.equal(readyWindow(o, cat.env, Date.parse('2027-12-01T00:00:00Z')).late, true);
  assert.equal(readyWindow(jewelryOrder(), cat.env), null);
});

test('csvCell quotes and neutralises formulas', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(csvCell(-12.346), '-12.35');
  assert.equal(csvCell(null), '');
});

test('toCSV: header plus one row per order, estimates labelled', () => {
  const o = { ...jewelryOrder(), client: { name: '=cmd|calc', email: '' } };
  const csv = toCSV([o, jewelryOrder({ counter: 9 })], cat || loadCatalog({}));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].split(',').length, CSV_HEADERS.length);
  assert.ok(lines[0].includes('price_low_est'));
  assert.ok(lines[1].includes("'=cmd|calc"));
  assert.ok(lines[1].includes('300,600'));
  assert.ok(lines[1].includes('not maker quotes'));
});

test('HTML escapes order text and carries estimate labels', () => {
  const o = { ...jewelryOrder(), client: { name: '<img src=x onerror=alert(1)>', email: '' } };
  const d = dashboardHTML([o], cat || loadCatalog({}));
  assert.ok(!d.orders.includes('<img'));
  assert.ok(d.orders.includes('&lt;img'));
  assert.match(d.orders, /Estimate/);
  assert.match(d.kpis, /\(est\.\)/);
  assert.match(d.capacity, /Estimate/);
  assert.match(ordersHTML([], cat), /No orders yet/);
  assert.match(ordersHTML([o], cat, { status: 'shipped' }), /No orders at this stage/);
});
