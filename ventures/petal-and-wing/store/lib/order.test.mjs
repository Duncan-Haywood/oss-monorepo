import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  buildOrder, validateOrder, toWardrobeOrder, orderNumber, parseOrderNumber, transition,
  canTransition, nextStatuses, statusTimes, timeline, orderFileName, normMeasurements,
  STATUSES, TRANSITIONS, OrderError,
} from './order.mjs';
import { createCart, memoryStorage } from './cart.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const VENTURE = join(HERE, '..', '..');
const sample = JSON.parse(readFileSync(join(VENTURE, 'apparel', 'examples', 'sample-order.json'), 'utf8'));
const mItems = JSON.parse(readFileSync(join(VENTURE, 'apparel', 'measurements.json'), 'utf8')).items;
const config = JSON.parse(readFileSync(join(VENTURE, 'store', 'config.json'), 'utf8'));

const DAY = new Date('2026-12-01T10:00:00Z');
const dress = { kind: 'apparel', id: 'DR-001', colour: 'Black', qty: 1, route: 'atelier_one_off', options: { length: 'maxi', back: 'low', lining: 'silk_habotai' } };
const dress2 = { kind: 'apparel', id: 'DR-001', colour: 'Champagne', qty: 2, route: 'mtm_factory', options: { length: 'knee' } };
const ring = { kind: 'jewelry', id: 'RG-001', qty: 1, options: { metal: 'gold_18k' }, estimate: [400, 600] };

function base(extra = {}) {
  return buildOrder({
    cart: [dress, dress2],
    profile: { size: 'M', measurements: sample.client.measurements },
    client: { name: 'Sample Client', email: 'client@example.com' },
    date: DAY, counter: 1, config, ...extra,
  });
}

test('order numbers are PW-YYYYMMDD-XXXX from the injected date and counter', () => {
  assert.equal(orderNumber(DAY, 1), 'PW-20261201-0001');
  assert.equal(orderNumber('2027-01-09T23:59:59Z', 42), 'PW-20270109-0042');
  assert.equal(orderNumber(Date.UTC(2026, 11, 31), 9999), 'PW-20261231-9999');
  for (const bad of [0, 10000, 1.5, 'x', null]) assert.throws(() => orderNumber(DAY, bad), OrderError);
  assert.throws(() => orderNumber('not a date', 1), OrderError);
  assert.deepEqual(parseOrderNumber('PW-20261201-0007'), { date: '2026-12-01', counter: 7 });
  assert.equal(parseOrderNumber('PW-20260231-0001'), null);
  assert.equal(parseOrderNumber('PW-20261201-0000'), null);
  assert.equal(parseOrderNumber('pw-20261201-0001'), null);
});

test('buildOrder merges cart, profile and client details', () => {
  const o = base();
  assert.equal(o.number, 'PW-20261201-0001');
  assert.equal(o.createdAt, '2026-12-01T10:00:00.000Z');
  assert.equal(o.status, 'quote_requested');
  assert.deepEqual(o.history, [{ status: 'quote_requested', at: o.createdAt }]);
  assert.equal(o.client.name, 'Sample Client');
  assert.equal(o.client.size, 'M');
  assert.equal(o.client.unit, 'cm');
  assert.deepEqual(o.client.measurements, sample.client.measurements);
  assert.equal(o.lines.length, 2);
  assert.equal(o.lines[0].key, undefined, 'cart keys are not part of the order');
  assert.equal(o.markup, 0.5);
  assert.equal(o.depositPct, 0.3);
  assert.equal(o.estimate, true);
  assert.deepEqual(validateOrder(o), []);
  assert.equal(orderFileName(o), 'petal-and-wing-PW-20261201-0001.json');
  // round-trips through JSON (the download file) and stays valid
  assert.deepEqual(validateOrder(JSON.parse(JSON.stringify(o))), []);
});

test('buildOrder accepts a createCart() object and merges identical lines', () => {
  const cart = createCart({ storage: memoryStorage() });
  cart.add(dress); cart.add(dress); cart.add(ring);
  const o = buildOrder({ cart, client: { name: 'A' }, date: DAY, counter: 3, config });
  assert.equal(o.lines.length, 2);
  assert.equal(o.lines[0].qty, 2);
  assert.deepEqual(o.lines[1].estimate, [400, 600]);
});

test('buildOrder reports every problem at once', () => {
  try {
    buildOrder({ cart: [], client: { email: 'nope' }, date: DAY, counter: 0 });
    assert.fail('should throw');
  } catch (e) {
    assert.ok(e instanceof OrderError);
    const all = e.problems.join('|');
    assert.match(all, /counter/);
    assert.match(all, /name is required/);
    assert.match(all, /email/);
    assert.match(all, /no lines/);
  }
});

test('client form wins over profile; markup is clamped to 40-60%; bad measurements dropped', () => {
  const o = buildOrder({
    cart: [dress], profile: { name: 'Profile Name', size: 'S', measurements: { bust: '90', waist: -1, hip: { value: 98 }, neck: 'x' } },
    client: { name: 'Form Name', size: 'L' }, date: DAY, counter: 2, config: { markup: 2, depositPct: 0.5 },
  });
  assert.equal(o.client.name, 'Form Name');
  assert.equal(o.client.size, 'L');
  assert.equal(o.markup, 0.6);
  assert.equal(o.depositPct, 0.5);
  assert.deepEqual(o.client.measurements, { bust: 90, hip: 98 });
  assert.deepEqual(normMeasurements(null), {});
});

test('toWardrobeOrder reproduces apparel/examples/sample-order.json exactly', () => {
  const w = toWardrobeOrder(base(), { includeNumber: false });
  assert.deepEqual(w, sample);
  assert.deepEqual(Object.keys(w), ['client', 'route', 'markup', 'lines']);
});

test('toWardrobeOrder: number in name, ids to labels, inches to cm, jewelry left out', () => {
  const o = buildOrder({
    cart: [ring, { kind: 'apparel', id: 'DR-002', qty: 1 }],
    profile: { unit: 'in', measurements: { bust: 36, custom_thing: 10 } },
    client: { name: 'Ana' }, date: DAY, counter: 12, config,
  });
  const w = toWardrobeOrder(o, { measurementItems: mItems });
  assert.equal(w.client.name, 'Ana PW-20261201-0012');
  assert.deepEqual(w.client.measurements, { 'Full bust': 91.4, custom_thing: 25.4 });
  assert.equal(w.client.size, undefined);
  assert.deepEqual(w.lines, [{ piece: 'DR-002', qty: 1 }]);
  const jewelOnly = buildOrder({ cart: [ring], client: { name: 'B' }, date: DAY, counter: 1, config });
  assert.throws(() => toWardrobeOrder(jewelOnly), OrderError);
});

test('status lifecycle: forward one step with timestamps', () => {
  let o = base();
  assert.deepEqual(nextStatuses(o), ['deposit_paid']);
  assert.throws(() => transition(o, 'shipped', { now: DAY }), OrderError);
  assert.throws(() => transition(o, 'deposit_paid'), OrderError, 'now is required');
  assert.throws(() => transition(o, 'bogus', { now: DAY }), OrderError);
  let t = DAY.getTime();
  for (const s of STATUSES.slice(1)) {
    t += 86400000;
    o = transition(o, s, { now: t, note: s === 'fitting' ? 'video fitting' : undefined });
    assert.equal(o.status, s);
    assert.deepEqual(validateOrder(o), []);
  }
  assert.deepEqual(nextStatuses(o), []);
  assert.equal(o.history.length, STATUSES.length);
  assert.equal(o.history[3].note, 'video fitting');
  assert.equal(statusTimes(o).delivered, new Date(t).toISOString());
  assert.ok(timeline(o).every((s) => s.at));
});

test('status lifecycle: toile rounds, no time travel, jewelry skips toile and fitting', () => {
  let o = base();
  o = transition(o, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.equal(canTransition(o, 'production'), false, 'apparel cannot skip the toile');
  o = transition(o, 'pattern_toile', { now: '2026-12-03T00:00:00Z' });
  o = transition(o, 'fitting', { now: '2026-12-04T00:00:00Z' });
  o = transition(o, 'pattern_toile', { now: '2026-12-05T00:00:00Z', note: 'second toile' });
  assert.equal(statusTimes(o).pattern_toile, '2026-12-05T00:00:00.000Z');
  assert.throws(() => transition(o, 'fitting', { now: '2026-12-01T00:00:00Z' }), OrderError);
  const tl = timeline(o);
  assert.equal(tl.find((s) => s.current).status, 'pattern_toile');

  let j = buildOrder({ cart: [ring], client: { name: 'C' }, date: DAY, counter: 5, config });
  j = transition(j, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.ok(canTransition(j, 'production'));
  j = transition(j, 'production', { now: '2026-12-03T00:00:00Z' });
  assert.deepEqual(timeline(j).map((s) => s.status), ['quote_requested', 'deposit_paid', 'production', 'finishing', 'shipped', 'delivered']);
  // the transition table covers every status
  assert.deepEqual(Object.keys(TRANSITIONS), STATUSES);
});

test('validateOrder catches tampered orders', () => {
  const o = base();
  assert.ok(validateOrder({ ...o, status: 'shipped' }).length);
  assert.ok(validateOrder({ ...o, markup: 3 }).length);
  assert.ok(validateOrder({ ...o, estimate: false }).length);
  assert.ok(validateOrder({ ...o, number: 'X' }).length);
  assert.deepEqual(validateOrder(null), ['order must be an object']);
});

test('wardrobe.py accepts the generated order (costs each line without writing files)', () => {
  // Needs python3 (present in CI and every dev container this repo supports).
  assert.equal(spawnSync('python3', ['--version']).status, 0, 'python3 is required for this parity test');
  const w = toWardrobeOrder(base());
  // Same calls wardrobe.py order() makes per line, minus the file writes.
  const code = `
import json, sys
sys.path.insert(0, sys.argv[1])
import wardrobe as W
o = json.loads(sys.stdin.read())
ps = {p["id"]: p for p in W.load()}
for ln in o["lines"]:
    r = ln.get("route", o.get("route", "atelier_one_off"))
    c = W.cost(ps[ln["piece"]], r, qty=ln.get("qty", 1), selected=ln.get("options"))
    W.price(c, o.get("markup"))
print("ok", len(o["lines"]))
`;
  const r = spawnSync('python3', ['-I', '-c', code, join(VENTURE, 'apparel', 'tools')], { input: JSON.stringify(w), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ok 2/);
});

test('dictionary copies skip __proto__ and friends', async () => {
  const { normMeasurements } = await import('./order.mjs');
  const { normalizeProfile } = await import('./measurements.mjs');
  const m = normMeasurements(JSON.parse('{"__proto__": 5, "constructor": 3, "bust": 88}'));
  assert.deepEqual(Object.keys(m), ['bust']);
  assert.equal(Object.getPrototypeOf(m), Object.prototype);
  const p = normalizeProfile(JSON.parse('{"values": {"__proto__": 1, "waist": 70}}'));
  assert.deepEqual(Object.keys(p.values), ['waist']);
});
