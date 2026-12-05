import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  createCart, memoryStorage, normalizeLine, lineKey, addLine, updateLine, removeLine,
  mergeIdentical, loadLines, saveLines, cartTotals, clampQty, STORAGE_KEY, MAX_QTY,
} from './cart.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VENTURE = join(HERE, '..', '..');
const env = JSON.parse(readFileSync(join(VENTURE, 'apparel', 'environments.json'), 'utf8'));
const dr001 = JSON.parse(readFileSync(join(VENTURE, 'apparel', 'pieces', 'DR-001.json'), 'utf8'));
const pieces = new Map([['DR-001', dr001]]);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

const dress = { kind: 'apparel', id: 'DR-001', options: { length: 'maxi' }, colour: 'Ink', qty: 1, route: 'atelier_one_off' };

test('normalizeLine fills defaults, validates and builds a stable key', () => {
  const ln = normalizeLine({ id: 'DR-001', options: { b: 'x', a: 'y', c: '' } });
  assert.equal(ln.kind, 'apparel');
  assert.equal(ln.route, 'mtm_factory');
  assert.equal(ln.qty, 1);
  assert.deepEqual(Object.keys(ln.options), ['a', 'b']);
  assert.equal(ln.key, lineKey({ kind: 'apparel', id: 'DR-001', options: { a: 'y', b: 'x' }, colour: '', route: 'mtm_factory' }));
  assert.equal(normalizeLine({ kind: 'shoes', id: 'X' }), null);
  assert.equal(normalizeLine({ kind: 'apparel' }), null);
  assert.equal(normalizeLine(null), null);
  assert.equal(normalizeLine({ id: 'A', color: 'Red' }).colour, 'Red');
});

test('keys do not collide on separator characters', () => {
  const a = lineKey({ kind: 'apparel', id: 'A|B', options: {}, colour: '', route: 'r' });
  const b = lineKey({ kind: 'apparel', id: 'A', options: {}, colour: 'B', route: 'r' });
  assert.notEqual(a, b);
});

test('clampQty', () => {
  assert.equal(clampQty('3'), 3);
  assert.equal(clampQty(2.7), 2);
  assert.equal(clampQty(-1), 1);
  assert.equal(clampQty('abc'), 1);
  assert.equal(clampQty(1e6), MAX_QTY);
});

test('add merges identical configurations and keeps different ones apart', () => {
  let lines = addLine([], dress);
  lines = addLine(lines, { ...dress, qty: 2, options: { length: 'maxi' } });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].qty, 3);
  lines = addLine(lines, { ...dress, colour: 'Moss' });
  lines = addLine(lines, { ...dress, options: { length: 'knee' } });
  lines = addLine(lines, { ...dress, route: 'mtm_factory' });
  assert.equal(lines.length, 4);
  assert.throws(() => addLine(lines, { kind: 'apparel' }));
});

test('update changes fields, removes at qty 0, and merges on collision', () => {
  let lines = addLine(addLine([], dress), { ...dress, colour: 'Moss', qty: 2 });
  const [a, b] = lines;
  lines = updateLine(lines, a.key, { qty: 5 });
  assert.equal(lines.find((l) => l.key === a.key).qty, 5);
  lines = updateLine(lines, b.key, { colour: 'Ink' }); // now identical to a
  assert.equal(lines.length, 1);
  assert.equal(lines[0].qty, 7);
  lines = updateLine(lines, lines[0].key, { id: 'OTHER', kind: 'jewelry' }); // ignored
  assert.equal(lines[0].id, 'DR-001');
  assert.equal(lines[0].kind, 'apparel');
  lines = updateLine(lines, lines[0].key, { qty: 0 });
  assert.equal(lines.length, 0);
  assert.deepEqual(updateLine([], 'nope', { qty: 2 }), []);
});

test('remove and mergeIdentical', () => {
  const lines = addLine(addLine([], dress), { kind: 'jewelry', id: 'RING-1', options: { size: 'N' }, route: 'cad' });
  assert.equal(removeLine(lines, lines[0].key).length, 1);
  const merged = mergeIdentical([dress, dress, { bogus: true }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].qty, 2);
});

test('persistence round trip and corrupt data', () => {
  const s = memoryStorage();
  const lines = addLine([], dress);
  assert.equal(saveLines(s, lines), true);
  assert.deepEqual(loadLines(s), lines);
  saveLines(s, []);
  assert.equal(s.getItem(STORAGE_KEY), null);
  assert.deepEqual(loadLines(memoryStorage({ [STORAGE_KEY]: '{not json' })), []);
  assert.deepEqual(loadLines(memoryStorage({ [STORAGE_KEY]: '{"v":1,"lines":[{"id":"","kind":"apparel"},{"id":"X"}]}' })).map((l) => l.id), ['X']);
  assert.deepEqual(loadLines(null), []);
});

test('createCart persists, notifies, and survives a throwing storage', () => {
  const s = memoryStorage();
  const cart = createCart({ storage: s });
  const seen = [];
  const off = cart.onChange((l) => seen.push(l.length));
  cart.add(dress);
  cart.add(dress);
  assert.equal(cart.count(), 2);
  assert.equal(cart.persisted, true);
  const again = createCart({ storage: s });
  assert.equal(again.lines.length, 1);
  assert.equal(again.lines[0].qty, 2);
  off();
  cart.clear();
  assert.deepEqual(seen, [1, 1]);
  // mutating the returned copy does not touch the cart
  again.lines[0].qty = 50;
  assert.equal(again.lines[0].qty, 2);

  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
  const c2 = createCart({ storage: broken });
  c2.add(dress);
  assert.equal(c2.count(), 1);
  assert.equal(c2.persisted, false);
});

test('createCart without localStorage falls back to memory', () => {
  const cart = createCart();
  cart.add(dress);
  assert.equal(cart.count(), 1);
});

test('apparel totals match pricing parity values from wardrobe.py', () => {
  const fx = JSON.parse(readFileSync(join(HERE, 'fixtures', 'pricing-parity.json'), 'utf8'));
  const cases = fx.cases.filter((c) => c.piece === 'DR-001' && Object.keys(c.options).length === 0);
  assert.ok(cases.length > 0);
  for (const c of cases) {
    const lines = addLine([], { kind: 'apparel', id: 'DR-001', route: c.route, qty: c.qty });
    const t = cartTotals(lines, { env, pieces });
    close(t.lines[0].unitPrice[0], c.price.default[0]);
    close(t.lines[0].unitPrice[1], c.price.default[1]);
    // Pieces plus the order's one-time charges (fit block, batch setup), each once.
    const once = (i) => t.orderLevel.reduce((s, x) => s + x.price[i], 0);
    assert.equal(t.orderLevel.filter((x) => x.id === 'fit_block').length, 1);
    close(t.price[0], c.price.default[0] * c.qty + once(0));
    close(t.deposit[1], (c.price.default[1] * c.qty + once(1)) * 0.3);
    assert.equal(t.estimate, true);
  }
});

test('totals combine apparel and jewelry, report unpriced lines', () => {
  let lines = addLine([], { kind: 'apparel', id: 'DR-001', qty: 2 });
  lines = addLine(lines, { kind: 'jewelry', id: 'RING-1', qty: 1, estimate: [100, 200] });
  lines = addLine(lines, { kind: 'jewelry', id: 'RING-2' }); // no estimate
  lines = addLine(lines, { kind: 'apparel', id: 'NOPE-1' }); // not in catalogue
  lines = addLine(lines, { kind: 'apparel', id: 'DR-001', options: { length: 'bogus' } }); // bad option
  const t = cartTotals(lines, { env, pieces, depositPct: 0.5, markup: 0.4 });
  assert.equal(t.lines.length, 2);
  assert.equal(t.unpriced.length, 3);
  assert.equal(t.units, 3);
  const app = t.lines.find((l) => l.kind === 'apparel');
  const once = (i) => t.orderLevel.reduce((s, x) => s + x.price[i], 0);
  close(t.price[0], app.price[0] + 100 + once(0));
  close(t.price[1], app.price[1] + 200 + once(1));
  close(t.deposit[0], t.price[0] * 0.5);
  close(t.balance[1], t.price[1] * 0.5);
  assert.equal(t.markup, 0.4);

  const t2 = cartTotals(lines, { env, pieces, jewelryPrice: (ln) => (ln.id === 'RING-2' ? [10, 20] : null) });
  assert.equal(t2.lines.filter((l) => l.kind === 'jewelry').length, 1);
  assert.equal(t2.markup, env.markup.default);
});

test('order-level charges carry the markup, and balance is price less deposit at both ends', () => {
  const lines = addLine([], { kind: 'apparel', id: 'DR-001', qty: 1 });
  const t = cartTotals(lines, { env, pieces, depositPct: 0.3, markup: 0.4 });
  assert.ok(t.orderLevel.length > 0);
  for (const x of t.orderLevel) {
    close(x.price[0], x.cost[0] * 1.4);
    close(x.price[1], x.cost[1] * 1.4);
  }
  for (const i of [0, 1]) {
    close(t.deposit[i], t.price[i] * 0.3);
    close(t.balance[i], t.price[i] * 0.7);
    close(t.deposit[i] + t.balance[i], t.price[i]);
  }
});

test('a returning client is not charged a second fit block', () => {
  const lines = addLine([], { kind: 'apparel', id: 'DR-001', qty: 1 });
  const first = cartTotals(lines, { env, pieces });
  const again = cartTotals(lines, { env, pieces, firstGarmentOrder: false });
  assert.ok(first.orderLevel.some((x) => x.id === 'fit_block'));
  assert.ok(!again.orderLevel.some((x) => x.id === 'fit_block'));
  assert.ok(again.price[0] < first.price[0]);
});

test('catalogue objects with get() work as the pieces source', () => {
  const cat = { get: (id) => (id === 'DR-001' ? dr001 : null) };
  const t = createCart({ storage: memoryStorage() });
  t.add(dress);
  const tot = t.totals({ env, pieces: cat });
  assert.equal(tot.unpriced.length, 0);
  assert.ok(tot.price[0] > 0 && tot.price[1] >= tot.price[0]);
});

test('catalogue-shaped (camelCase) pieces price the same as raw pieces', async () => {
  const { toStorePiece } = await import('../build.mjs');
  const storePiece = toStorePiece(dr001);
  const line = addLine([], { ...dress, options: { length: 'maxi', lining: 'silk_habotai' } });
  const raw = cartTotals(line, { env, pieces });
  const cat = cartTotals(line, { env, pieces: { 'DR-001': storePiece } });
  assert.equal(cat.unpriced.length, 0);
  assert.deepEqual(cat.price, raw.price);
});
