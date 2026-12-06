// Tests for the measure page's pure helpers. Run: node --test store/js/measure.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { addLine } from '../lib/cart.mjs';
import { createProfile, setMeasurement, setUnits } from '../lib/measurements.mjs';
import {
  parseScope, planSteps, firstMissing, progress, inputValue, rangeText, readInput, warningsFor,
  figureGeometry, figureSVG, highlightFor, warningsHTML, reviewListHTML, tipsHTML, toileHTML,
  FRIEND_TIPS, TOILE_NOTE,
} from './measure.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';
const measure = raw ? raw.measure : null;
const byCat = (c) => raw.apparel.find((p) => p.category === c);

test('parseScope', () => {
  assert.equal(parseScope(''), 'cart');
  assert.equal(parseScope('?all=1'), 'all');
  assert.equal(parseScope('?scope=all'), 'all');
  assert.equal(parseScope('?all=0'), 'cart');
});

test('planSteps asks only what the cart needs, or everything', { skip }, () => {
  const skirt = byCat('skirt');
  const lines = addLine([], { kind: 'apparel', id: skirt.id, qty: 1 });
  const p = planSteps({ lines, cat });
  assert.equal(p.scope, 'cart');
  const ids = p.items.map((i) => i.id);
  assert.ok(ids.includes('height') && ids.includes('hip') && ids.includes('waist'));
  assert.ok(!ids.includes('bust') && !ids.includes('foot_length'));
  const all = planSteps({ lines, cat, scope: 'all' });
  assert.equal(all.items.length, measure.items.length);
  assert.equal(all.cartCount, p.items.length);
  // an empty cart falls back to everything
  assert.equal(planSteps({ lines: [], cat }).scope, 'all');
});

test('firstMissing and progress', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  let prof = createProfile();
  assert.equal(firstMissing(prof, items), 0);
  prof = setMeasurement(prof, 'a', 10);
  assert.equal(firstMissing(prof, items), 1);
  prof = setMeasurement(setMeasurement(prof, 'b', 1), 'c', 1);
  assert.equal(firstMissing(prof, items), 0);
  assert.deepEqual(progress(0, 4), { text: 'Measurement 1 of 4', pct: 25 });
  assert.equal(progress(9, 4).pct, 100);
  assert.equal(progress(0, 0).pct, 100);
});

test('inputValue and rangeText follow the units', () => {
  let prof = setMeasurement(createProfile(), 'bust', 91.44);
  assert.equal(inputValue(prof, 'bust'), '91.5');
  prof = setUnits(prof, 'in');
  assert.equal(inputValue(prof, 'bust'), '36');
  assert.equal(inputValue(prof, 'hip'), '');
  assert.equal(rangeText({ min: 130, max: 210 }, 'cm'), '130 to 210 cm');
  assert.match(rangeText({ min: 25.4, max: 50.8 }, 'in'), /^10 to 20 in$/);
  assert.equal(rangeText({}, 'cm'), '');
});

test('readInput', () => {
  assert.deepEqual(readInput(''), { ok: true, empty: true, error: '' });
  assert.equal(readInput('33 1/4').value, 33.25);
  assert.equal(readInput('84,5').value, 84.5);
  assert.equal(readInput('abc').ok, false);
  assert.equal(readInput('0').ok, false);
  assert.equal(readInput('0', { allowZero: true }).value, 0);
  assert.equal(readInput('-1', { allowZero: true }).ok, false);
});

test('warningsFor reports range and cross-checks for that measurement', { skip }, () => {
  let prof = setMeasurement(createProfile(), 'height', 300);
  assert.equal(warningsFor(prof, measure, 'height').length, 1);
  assert.equal(warningsFor(prof, measure, 'waist').length, 0);
  prof = setMeasurement(setMeasurement(createProfile(), 'waist', 100), 'hip', 90);
  const w = warningsFor(prof, measure, 'hip');
  assert.ok(w.some((x) => x.type === 'check'));
  assert.match(warningsHTML(w), /re-measure/);
  assert.equal(warningsHTML([]), '');
});

test('figure follows the client measurements and stays clamped', () => {
  const avg = figureGeometry({});
  assert.deepEqual(avg.personal, []);
  const wide = figureGeometry({ hip: 130, waist: 100 });
  assert.ok(wide.hw > avg.hw && wide.ww > avg.ww);
  assert.deepEqual(wide.personal, ['waist', 'hip']);
  const huge = figureGeometry({ hip: 10000 });
  assert.ok(huge.hw <= 33 * 1.33);
  const junk = figureGeometry({ hip: 'x', bust: -4 });
  assert.equal(junk.hw, avg.hw);
});

test('figureSVG highlights every measurement and escapes its label', { skip }, () => {
  const g = figureGeometry({});
  for (const it of measure.items) assert.notEqual(highlightFor(it.id, g), '', `no highlight for ${it.id}`);
  assert.equal(highlightFor('nope', g), '');
  const svg = figureSVG('waist', { waist: 70 }, { label: '<b>Waist</b>' });
  assert.match(svg, /^<svg[^>]+viewBox="0 0 200 400"/);
  assert.ok(svg.includes('&lt;b&gt;Waist'));
  assert.ok(!/NaN|undefined/.test(svg));
  assert.ok(!/<script|\son\w+=/i.test(svg));
  for (const it of measure.items) assert.ok(!/NaN|undefined/.test(figureSVG(it.id, { hip: 120, bust: 80 })), it.id);
});

test('review list, tips and toile copy', () => {
  const prof = setMeasurement(createProfile(), 'waist', 70);
  const html = reviewListHTML(prof, [{ id: 'waist', label: 'Waist' }, { id: 'hip', label: '<i>Hip</i>' }]);
  assert.match(html, /70 cm/);
  assert.match(html, /Not yet/);
  assert.ok(html.includes('&lt;i&gt;Hip'));
  assert.ok(FRIEND_TIPS.length >= 5);
  assert.match(tipsHTML(), /friend/i);
  assert.match(toileHTML(), /toile/);
  assert.match(TOILE_NOTE, /confirms the fit/);
});
