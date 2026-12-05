import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  convert, cmToIn, inToCm, parseNumber, roundFor, formatValue,
  createProfile, normalizeProfile, setMeasurement, getMeasurement, setUnits,
  loadProfile, saveProfile, clearProfile, STORAGE_KEY,
  neededGroups, neededItems, pieceExtras,
  compileRule, evalRule, ruleVars, validate, brokenChecks,
  completeness, orderMeasurements,
} from './measurements.mjs';

const M = JSON.parse(readFileSync(fileURLToPath(new URL('../../apparel/measurements.json', import.meta.url)), 'utf8'));

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

// A plausible, consistent body (cm) covering every item.
const GOOD = {
  height: 168, heel_height: 5, neck: 34, shoulder: 39, bust: 92, underbust: 76, bust_point: 26,
  bust_span: 18, front_waist: 44, back_waist: 40, waist: 72, high_hip: 88, hip: 98, arm_length: 58,
  bicep: 28, wrist: 15.5, waist_to_knee: 58, waist_to_floor: 104, rise: 26, inseam: 78, thigh: 56,
  calf: 36, foot_length: 24.5, foot_width: 9.2, ball_girth: 23, instep: 24, hand: 19,
};

test('unit conversion round-trips and parses tape input', () => {
  assert.equal(cmToIn(2.54), 1);
  assert.equal(inToCm(10), 25.4);
  assert.equal(convert(100, 'cm', 'cm'), 100);
  assert.ok(Math.abs(convert(convert(87.3, 'cm', 'in'), 'in', 'cm') - 87.3) < 1e-9);
  assert.equal(convert('33 1/4', 'in', 'cm'), 33.25 * 2.54);
  assert.ok(Number.isNaN(convert('abc', 'cm', 'in')));
  assert.throws(() => convert(1, 'cm', 'mm'));
  assert.equal(parseNumber('84,5'), 84.5);
  assert.equal(parseNumber('3/4'), 0.75);
  assert.ok(Number.isNaN(parseNumber('1e3')));
  assert.ok(Number.isNaN(parseNumber('')));
  assert.equal(roundFor(84.3, 'cm'), 84.5);
  assert.equal(roundFor(33.2, 'in'), 33.25);
  assert.equal(formatValue(84.3, 'cm'), '84.5 cm');
  assert.equal(formatValue(2.54 * 33.25, 'in'), '33.25 in');
  assert.equal(formatValue(null), '');
});

test('profile stores cm whatever unit is entered and does not mutate input', () => {
  const p0 = createProfile({ units: 'in' });
  const p1 = setMeasurement(p0, 'waist', 30); // inches, from profile units
  assert.deepEqual(p0.values, {});
  assert.equal(p1.values.waist, 76.2);
  assert.ok(p1.updatedAt);
  assert.ok(Math.abs(getMeasurement(p1, 'waist') - 30) < 1e-9);
  assert.equal(getMeasurement(p1, 'waist', 'cm'), 76.2);
  const p2 = setMeasurement(p1, 'hip', '98', 'cm');
  assert.equal(p2.values.hip, 98);
  assert.equal(setMeasurement(p2, 'hip', '').values.hip, undefined);
  assert.equal(setMeasurement(p2, 'hip', 'nonsense').values.hip, undefined);
  assert.equal(getMeasurement(p2, 'neck'), null);
  assert.equal(setUnits(p2, 'cm').units, 'cm');
  assert.equal(setUnits(p2, 'furlong').units, 'in');
});

test('normalizeProfile drops junk', () => {
  const p = normalizeProfile({ units: 'x', values: { waist: '72', hip: -3, bad: 'x', neck: null, '': 5 }, name: 7 });
  assert.deepEqual(p.values, { waist: 72 });
  assert.equal(p.units, 'cm');
  assert.equal(p.name, '7');
  assert.deepEqual(normalizeProfile(null).values, {});
});

test('save/load/clear with storage, and failing storage', () => {
  const s = memStorage();
  const p = setMeasurement(createProfile({ name: 'Me' }), 'height', 170, 'cm');
  assert.equal(saveProfile(s, p), true);
  assert.ok(s.m.has(STORAGE_KEY));
  assert.deepEqual(loadProfile(s).values, { height: 170 });
  assert.equal(clearProfile(s), true);
  assert.deepEqual(loadProfile(s).values, {});
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
  assert.deepEqual(loadProfile(broken).values, {});
  assert.equal(saveProfile(broken, p), false);
  assert.equal(clearProfile(broken), false);
  s.setItem(STORAGE_KEY, '{not json');
  assert.deepEqual(loadProfile(s).values, {});
});

test('neededItems follows the groups in measurements.json', () => {
  const ids = (pieces) => neededItems(pieces, M).map((i) => i.id);
  assert.deepEqual(ids([]), ['height']);
  assert.deepEqual(ids([{ kind: 'jewelry', category: 'ring' }]), ['height']);
  const shoe = ids([{ category: 'shoe' }]);
  assert.deepEqual(shoe, ['height', 'calf', 'foot_length', 'foot_width', 'ball_girth', 'instep']);
  const top = ids([{ category: 'top' }]);
  assert.ok(top.includes('bust') && top.includes('waist') && !top.includes('hip') && !top.includes('inseam'));
  const trouser = ids(['trouser']);
  assert.ok(trouser.includes('inseam') && trouser.includes('waist') && trouser.includes('heel_height') && !trouser.includes('bust'));
  const dress = ids([{ category: 'dress' }]);
  assert.ok(dress.includes('bust') && dress.includes('hip'));
  // order follows the file
  const gloves = { category: 'accessory', mtmMeasurements: ['Hand circumference around the knuckles', 'Wrist circumference'] };
  const hat = { category: 'accessory', mtmMeasurements: ['Head circumference where the hat sits'] };
  const all = ids([{ category: 'suit' }, { category: 'shoe' }, gloves, hat]);
  assert.deepEqual(all, M.items.map((i) => i.id));
  // accessories ask only for what their own spec names
  const belt = ids([{ category: 'accessory', mtmMeasurements: ['Waist over the trousers', 'Low hip over clothes'] }]);
  assert.deepEqual(belt, ['height', 'waist', 'high_hip', 'hip']);
  assert.deepEqual(ids([{ category: 'accessory', mtmMeasurements: ['How the client will wear it (neck, head, bag)'] }]), ['height']);
  assert.deepEqual(ids([gloves]), ['height', 'wrist', 'hand']);
  // catalog.json shape (measure nested) also works
  assert.deepEqual(neededItems([{ category: 'shoe' }], { measure: M }).map((i) => i.id), shoe);
  assert.ok(neededGroups(['skirt'], M).has('both'));
});

test('pieceExtras de-duplicates free-text maker requests', () => {
  const ex = pieceExtras([
    { id: 'A', mtmMeasurements: ['Full bust', 'Preferred V depth'] },
    { id: 'B', mtm_measurements: ['full bust', ''] },
    null,
  ]);
  assert.deepEqual(ex, [{ label: 'Full bust', pieces: ['A', 'B'] }, { label: 'Preferred V depth', pieces: ['A'] }]);
});

test('safe evaluator: grammar, precedence, no code execution', () => {
  const v = { a: 2, b: 3 };
  assert.equal(evalRule('a + b * 2 == 8', v), true);
  assert.equal(evalRule('(a + b) * 2 == 10', v), true);
  assert.equal(evalRule('a < b && !(a > b) || 0', v), true);
  assert.equal(evalRule('-a + 5 >= b', v), true);
  assert.equal(evalRule('b / a != 1.5', v), false);
  assert.equal(evalRule('.5 * 4 <= a', v), true);
  assert.deepEqual([...ruleVars(compileRule('x > y * 0.5 && x < z'))].sort(), ['x', 'y', 'z']);
  assert.throws(() => evalRule('a > c', v), ReferenceError);
  for (const bad of ['a > ', 'a >> b', '(a > b', 'a > b)', 'process.exit(1)', 'a; b', 'a = b', "a > 'x'", 'constructor.constructor("x")()']) {
    assert.throws(() => compileRule(bad), SyntaxError, bad);
  }
  // prototype keys are not readable as measurements
  assert.throws(() => evalRule('constructor > 0', {}), ReferenceError);
  // the implementation does not use eval or Function
  const src = readFileSync(fileURLToPath(new URL('./measurements.mjs', import.meta.url)), 'utf8');
  assert.ok(!/\beval\s*\(|new Function|\bFunction\s*\(/.test(src));
});

test('every check in measurements.json compiles and reads only listed ids', () => {
  assert.deepEqual(brokenChecks(M), []);
  const known = new Set(M.items.map((i) => i.id));
  for (const c of M.checks) {
    const vars = ruleVars(compileRule(c.rule));
    for (const id of vars) {
      assert.ok(known.has(id), `${c.rule}: ${id}`);
      assert.ok(c.if.includes(id), `${c.rule}: ${id} not in if`);
    }
  }
});

test('validate: a consistent body passes', () => {
  const r = validate(createProfile({ values: GOOD }), M);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.ok, true);
});

test('validate: range warnings, in the profile units', () => {
  const r = validate(createProfile({ units: 'cm', values: { ...GOOD, neck: 60, wrist: 10 } }), M);
  const ranges = r.warnings.filter((w) => w.type === 'range');
  assert.deepEqual(ranges.map((w) => w.id), ['neck', 'wrist']);
  assert.match(ranges[0].msg, /60 cm is outside the usual 25 cm to 50 cm/);
  const inch = validate(createProfile({ units: 'in', values: { neck: 60 } }), M);
  assert.match(inch.warnings[0].msg, / in /);
  // limited to given items
  const limited = validate(createProfile({ values: { neck: 60 } }), M, { items: neededItems(['shoe'], M) });
  assert.equal(limited.ok, true);
  // boundaries are inclusive
  assert.equal(validate(createProfile({ values: { neck: 25, hand: 24 } }), M).ok, true);
});

test('validate: each cross-check from measurements.json fires', () => {
  const cases = [
    [{ bust: 80, underbust: 80 }, 'Full bust should be larger'],
    [{ hip: 70, waist: 80 }, 'Full hip is usually larger'],
    [{ high_hip: 101, hip: 98 }, 'High hip is usually smaller'],
    [{ waist_to_floor: 80, waist_to_knee: 60 }, 'Waist to floor should be well over'],
    [{ height: 168, waist_to_floor: 125 }, 'out of proportion to height'],
    [{ height: 190, waist_to_floor: 90 }, 'out of proportion to height'],
    [{ inseam: 104, waist_to_floor: 104 }, 'Inside leg must be shorter'],
  ];
  for (const [over, re] of cases) {
    const r = validate(createProfile({ values: { ...GOOD, ...over } }), M);
    const checks = r.warnings.filter((w) => w.type === 'check');
    assert.ok(checks.some((w) => w.msg.includes(re)), `${JSON.stringify(over)} -> ${JSON.stringify(checks)}`);
    assert.equal(r.ok, false);
  }
  // high_hip <= hip + 2 boundary passes
  assert.equal(validate(createProfile({ values: { high_hip: 100, hip: 98 } }), M).ok, true);
});

test('validate: checks skip when a measurement is missing', () => {
  const r = validate(createProfile({ values: { bust: 80 } }), M);
  assert.equal(r.ok, true);
});

test('completeness and orderMeasurements', () => {
  const items = neededItems([{ category: 'shoe' }], M);
  const empty = completeness(createProfile(), items);
  assert.deepEqual(empty, { needed: 6, filled: 0, missing: items.map((i) => i.id), pct: 0, complete: false });
  const some = completeness(createProfile({ values: { height: 170, calf: 35, hip: 99 } }), items);
  assert.equal(some.filled, 2);
  assert.equal(some.pct, 33);
  const full = completeness(createProfile({ values: GOOD }), items);
  assert.equal(full.complete, true);
  assert.equal(full.pct, 100);
  assert.deepEqual(completeness(createProfile(), []), { needed: 0, filled: 0, missing: [], pct: 100, complete: true });
  assert.deepEqual(orderMeasurements(createProfile({ values: { height: 170, hip: 99 } }), items), { height: 170 });
});
