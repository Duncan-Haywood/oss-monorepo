// Tests for the account page's pure helpers. Run: node --test store/js/account.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { memoryStorage } from '../lib/cart.mjs';
import { buildOrder, toWardrobeOrder } from '../lib/order.mjs';
import { createProfile, setMeasurement, saveProfile, loadProfile } from '../lib/measurements.mjs';
import {
  ORDERS_KEY, PLANS_KEY, EXPORT_KIND, extractOrder, loadOrders, recordOrder, removeOrder, orderView,
  loadSavedPlans, savePlanCopy, removeSavedPlan, openSavedPlan, measureSummary, storeKeys,
  exportAll, parseImport, applyImport, deleteAll, measureHTML, savedPlansHTML, ordersHTML, LOCAL_NOTE,
} from './account.js';
import { STORAGE_KEY as PLAN_KEY } from './plan.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';

/** Storage with length/key(), like localStorage. */
function fakeLocal(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    dump: () => Object.fromEntries(m),
  };
}

function sampleOrder(counter = 1, date = '2026-12-01T10:00:00Z', name = 'Ada') {
  const id = raw ? raw.apparel[0].id : 'x';
  return buildOrder({
    cart: [{ kind: 'apparel', id, qty: 2, colour: '', options: {}, route: 'atelier_one_off' }],
    profile: { measurements: { waist: 70 } },
    client: { name, email: 'ada@example.com' },
    date, counter, config: { markup: 0.5, depositPct: 0.3 },
    totals: { price: [100, 200] },
  });
}

test('the local-first note says data stays in this browser', () => {
  assert.match(LOCAL_NOTE, /this browser only/);
  assert.match(LOCAL_NOTE, /no account on a server/);
});

test('extractOrder takes an order or a wardrobe file, rejects others', { skip }, () => {
  const o = sampleOrder();
  assert.equal(extractOrder(o).number, o.number);
  const wf = { ...toWardrobeOrder(o), order: o };
  assert.equal(extractOrder(wf).number, o.number);
  assert.equal(extractOrder({ hello: 1 }), null);
  assert.equal(extractOrder(null), null);
  assert.equal(extractOrder({ ...o, estimate: false }), null);
});

test('record, list (newest first), replace and remove orders', { skip }, () => {
  const s = memoryStorage();
  const a = sampleOrder(1, '2026-11-01T10:00:00Z');
  const b = sampleOrder(2, '2026-12-01T10:00:00Z');
  assert.equal(recordOrder(s, a).ok, true);
  assert.equal(recordOrder(s, { ...toWardrobeOrder(b), order: b }).ok, true);
  assert.equal(recordOrder(s, { nope: true }).ok, false);
  let list = loadOrders(s);
  assert.deepEqual(list.map((r) => r.number), [b.number, a.number]);
  recordOrder(s, a); // same number replaces
  assert.equal(loadOrders(s).length, 2);
  assert.equal(removeOrder(s, a.number), true);
  list = loadOrders(s);
  assert.deepEqual(list.map((r) => r.number), [b.number]);
  s.setItem(ORDERS_KEY, '{broken');
  assert.deepEqual(loadOrders(s), []);
});

test('orderView summarises an order with piece names and an estimate', { skip }, () => {
  const o = sampleOrder();
  const v = orderView({ number: o.number, file: o }, cat);
  assert.equal(v.number, o.number);
  assert.equal(v.units, 2);
  assert.equal(v.date, '2026-12-01');
  assert.equal(v.status, 'Quote requested');
  assert.match(v.price, /\$100/);
  assert.match(v.names[0], /× 2/);
  const html = ordersHTML([v]);
  assert.match(html, /as of the file/);
  assert.match(html, /estimate/);
});

test('ordersHTML escapes stored text', () => {
  const html = ordersHTML([{ number: '<b>', date: 'x', status: '<i>', units: 1, names: ['<script>alert(1)</script>'], price: '', filename: 'f' }]);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /<b>/);
});

test('saved plan copies: save, list, open into the planner, remove', () => {
  const s = memoryStorage();
  assert.equal(savePlanCopy(s, { answers: {}, items: [] }), null);
  const plan = { answers: { size: 20 }, items: [{ id: 'a', colour: 'Navy', category: 'x' }, { id: 'b' }] };
  const c1 = savePlanCopy(s, plan, 'Work', new Date('2026-12-01T00:00:00Z'));
  const c2 = savePlanCopy(s, plan, '', new Date('2026-12-02T00:00:00Z'));
  assert.ok(c1 && c2);
  assert.match(c2.name, /2 pieces/);
  const list = loadSavedPlans(s);
  assert.deepEqual(list.map((p) => p.name), [c2.name, 'Work']);
  assert.deepEqual(list[1].items, [{ id: 'a', colour: 'Navy' }, { id: 'b', colour: '' }]);
  assert.equal(openSavedPlan(s, c1.id), true);
  const working = JSON.parse(s.getItem(PLAN_KEY));
  assert.equal(working.v, 1);
  assert.deepEqual(working.items, [{ id: 'a', colour: 'Navy' }, { id: 'b', colour: '' }]);
  assert.equal(openSavedPlan(s, 'missing'), false);
  removeSavedPlan(s, c1.id);
  assert.equal(loadSavedPlans(s).length, 1);
  s.setItem(PLANS_KEY, '"bad"');
  assert.deepEqual(loadSavedPlans(s), []);
  assert.doesNotMatch(savedPlansHTML([{ id: 'x', name: '<img src=x onerror=1>', savedAt: '2026-12-01', items: [] }]), /<img/);
});

test('measureSummary and the figure', { skip }, () => {
  let p = createProfile({ units: 'cm' });
  const empty = measureSummary(p, raw.measure);
  assert.equal(empty.hasAny, false);
  assert.match(measureHTML(empty), /Start measuring/);
  p = setMeasurement(p, 'waist', 70);
  p = setMeasurement(p, 'hip', 98);
  const sum = measureSummary(p, raw.measure);
  assert.equal(sum.filled, 2);
  assert.equal(sum.needed, raw.measure.items.length);
  assert.deepEqual(sum.personal.sort(), ['hip', 'waist']);
  const html = measureHTML(sum);
  assert.match(html, /<svg class="fig"/);
  assert.match(html, /Your figure/);
  assert.match(html, /measure\.html\?all=1/);
  assert.match(html, /70 cm/);
});

test('export, import (replace and merge) round-trips every pw. key', () => {
  const s = fakeLocal({ 'pw.cart.v1': '[]', 'pw.usage.off': '1', 'other.app': 'x' });
  saveProfile(s, setMeasurement(createProfile(), 'waist', 72));
  const exp = exportAll(s, new Date('2026-12-01T00:00:00Z'));
  assert.equal(exp.kind, EXPORT_KIND);
  assert.ok(!('other.app' in exp.data));
  assert.deepEqual(exp.rawKeys, []);
  const text = JSON.stringify(exp);

  const t = fakeLocal({ 'pw.plan.v1': '{"v":1,"items":[]}', 'other.app': 'y' });
  const parsed = parseImport(text);
  assert.equal(parsed.ok, true);
  assert.equal(applyImport(t, parsed).ok, true);
  assert.equal(t.getItem('pw.plan.v1'), null, 'replace removes keys not in the file');
  assert.equal(t.getItem('other.app'), 'y', 'other sites’ keys are untouched');
  assert.equal(t.getItem('pw.usage.off'), '1');
  assert.equal(loadProfile(t).values.waist, 72);

  const u = fakeLocal({ 'pw.plan.v1': '{"v":1,"items":[]}' });
  applyImport(u, parsed, { mode: 'merge' });
  assert.notEqual(u.getItem('pw.plan.v1'), null);
  assert.equal(loadProfile(u).values.waist, 72);
});

test('non-JSON stored values round-trip as raw text', () => {
  const s = fakeLocal({ 'pw.odd': 'not json' });
  const t = fakeLocal();
  applyImport(t, parseImport(JSON.stringify(exportAll(s))));
  assert.equal(t.getItem('pw.odd'), 'not json');
});

test('parseImport rejects bad files and odd keys', { skip }, () => {
  assert.equal(parseImport('{nope').ok, false);
  assert.equal(parseImport('{"a":1}').ok, false);
  assert.match(parseImport(JSON.stringify(sampleOrder())).error, /order file/);
  assert.equal(parseImport({ kind: EXPORT_KIND, version: 99, data: { 'pw.x': 1 } }).ok, false);
  assert.equal(parseImport({ kind: EXPORT_KIND, version: 1, data: {} }).ok, false);
  const p = parseImport({ kind: EXPORT_KIND, version: 1, data: { 'pw.cart.v1': [], __proto__x: 1, 'evil.key': 1, 'pw.BAD KEY': 1 } });
  assert.equal(p.ok, true);
  assert.deepEqual(p.entries.map(([k]) => k), ['pw.cart.v1']);
  assert.equal(p.skipped.length, 3);
});

test('applyImport restores the previous data when storage refuses', () => {
  const s = fakeLocal({ 'pw.cart.v1': '[1]' });
  let calls = 0;
  const setItem = s.setItem;
  s.setItem = (k, v) => { calls += 1; if (k === 'pw.measure.v1') throw new Error('quota'); setItem(k, v); };
  const res = applyImport(s, parseImport({ kind: EXPORT_KIND, version: 1, data: { 'pw.cart.v1': [], 'pw.measure.v1': {} } }));
  assert.equal(res.ok, false);
  assert.equal(s.getItem('pw.cart.v1'), '[1]');
  assert.ok(calls > 0);
  assert.equal(applyImport(null, { ok: true, entries: [] }).ok, false);
});

test('deleteAll removes pw. data but keeps the usage opt-out and other sites’ keys', () => {
  const s = fakeLocal({ 'pw.cart.v1': '[]', 'pw.measure.v1': '{}', 'pw.orders.v1': '[]', 'pw.usage.off': '1', 'other': 'z' });
  const removed = deleteAll(s);
  assert.deepEqual(removed.sort(), ['pw.cart.v1', 'pw.measure.v1', 'pw.orders.v1']);
  assert.deepEqual(storeKeys(s), ['pw.usage.off']);
  assert.equal(s.getItem('other'), 'z');
  // storage without key()/length still finds the known keys
  const m = memoryStorage({ 'pw.cart.v1': '[]' });
  assert.deepEqual(deleteAll(m), ['pw.cart.v1']);
});
