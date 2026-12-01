// Tests for the maker portal's pure helpers. Run: node --test store/js/maker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { memoryStorage, lineKey } from '../lib/cart.mjs';
import { buildOrder, transition } from '../lib/order.mjs';
import {
  checklistFor, pieceQc, optionInstructions, createProgress, normalizeProgress, toggleCheck, setNote,
  lineProgress, parseMakerFile, loadSaved, saveEntry, removeSaved, statusChoices, applyStatus,
  exportOrder, exportProgress, exportWardrobe, wardrobeSlug, measurementRows, mtmRows, lineModel,
  orderHTML, savedHTML, loadQc, safePieceId, PROGRESS_KEY, PROGRESS_SCHEMA,
} from './maker.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;
const cat = raw ? loadCatalog(raw) : null;
const skip = raw ? false : 'store/data/catalog.json missing (run node store/build.mjs)';
const pieceFile = (id) => {
  const p = fileURLToPath(new URL(`../../apparel/pieces/${id}.json`, import.meta.url));
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
};

function jewelryOrder() {
  return buildOrder({
    cart: [{ kind: 'jewelry', id: 'ring-x', qty: 1, options: {}, estimate: [100, 200] }],
    client: { name: 'Ada', email: 'ada@example.com' },
    date: '2026-12-01T10:00:00Z', counter: 7, config: { markup: 0.5, depositPct: 0.3 },
  });
}

function apparelOrder(extra = {}) {
  const p = cat.apparel.find((x) => x.tailoringOptions.length) || cat.apparel[0];
  const opt = p.tailoringOptions[0];
  const choice = opt && (opt.choices || []).find((c) => c.instructions);
  return buildOrder({
    cart: [{ kind: 'apparel', id: p.id, qty: 2, colour: p.colourways[0] || '', route: 'atelier_one_off', options: choice ? { [opt.id]: choice.id } : {} }],
    profile: { unit: 'cm', measurements: { bust: 91, waist: 70, hip: 98 } },
    client: { name: 'Zoë <b>Test</b>', email: 'z@example.com', notes: '<script>x</script>' },
    date: '2026-12-01T10:00:00Z', counter: 3, config: { markup: 0.5, depositPct: 0.3 }, ...extra,
  });
}

test('jewelry checklist skips toile and has QC and dispatch', () => {
  const items = checklistFor({ kind: 'jewelry', id: 'r', qty: 1 });
  assert.ok(items.every((i) => i.group !== 'toile'));
  assert.ok(items.some((i) => i.group === 'qc'));
  assert.ok(items.some((i) => i.group === 'done'));
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
});

test('apparel checklist uses piece QC when given, generic otherwise', () => {
  const line = { kind: 'apparel', id: 'X', qty: 3, colour: 'Black', options: {} };
  const withQc = checklistFor(line, null, ['Hem level', 'Straps equal']);
  assert.deepEqual(withQc.filter((i) => i.group === 'qc').map((i) => i.label), ['Hem level', 'Straps equal']);
  // Default route (made-to-measure factory): pattern from the fit block, no per-piece toile or fitting.
  assert.ok(withQc.some((i) => i.id === 'toile:pattern' && /fit block/.test(i.label)));
  assert.ok(!withQc.some((i) => i.id === 'toile:fitting' || i.id === 'toile:sewn'));
  const atelier = checklistFor({ ...line, route: 'atelier_one_off' }, null, []);
  assert.ok(atelier.some((i) => i.id === 'toile:fitting'));
  assert.ok(withQc.some((i) => /all 3 units/.test(i.label)));
  assert.ok(withQc.some((i) => /in Black/.test(i.label)));
  const generic = checklistFor(line, null, []);
  assert.ok(generic.filter((i) => i.group === 'qc').every((i) => /generic/.test(i.label)));
});

test('pieceQc cleans and caps', () => {
  assert.deepEqual(pieceQc({ qc: [' a ', '', null, 'b'] }), ['a', 'b']);
  assert.deepEqual(pieceQc(null), []);
  assert.equal(pieceQc({ qc: Array.from({ length: 100 }, (_, i) => `q${i}`) }).length, 40);
});

test('real piece file QC flows into the checklist', { skip }, () => {
  const p = cat.apparel[0];
  const file = pieceFile(p.id);
  if (!file || !Array.isArray(file.qc)) return;
  const items = checklistFor({ kind: 'apparel', id: p.id, qty: 1, options: {} }, p, pieceQc(file));
  assert.equal(items.filter((i) => i.group === 'qc').length, file.qc.length);
});

test('optionInstructions resolves labels and instructions', () => {
  const piece = { tailoringOptions: [{ id: 'length', label: 'Length', choices: [{ id: 'knee', label: 'Knee', instructions: 'Shorten 20 cm' }] }] };
  assert.deepEqual(optionInstructions(piece, { options: { length: 'knee', odd: 'x' } }), [
    { label: 'Length', choice: 'Knee', instructions: 'Shorten 20 cm' },
    { label: 'odd', choice: 'x', instructions: '' },
  ]);
});

test('progress: toggle, note, counts, normalize', () => {
  let p = createProgress({ number: 'PW-20261201-0001' });
  p = toggleCheck(p, 'k', 'prep:measure', true, '2026-12-02T09:00:00Z');
  p = toggleCheck(p, 'k', 'toile:sewn', true, '2026-12-02T10:00:00Z');
  p = toggleCheck(p, 'k', 'toile:sewn', false, '2026-12-02T11:00:00Z');
  p = setNote(p, 'k', ' take in 1 cm ', '2026-12-02T12:00:00Z');
  assert.deepEqual(Object.keys(p.lines.k.checks), ['prep:measure']);
  assert.equal(p.lines.k.note, 'take in 1 cm');
  assert.equal(p.updatedAt, '2026-12-02T12:00:00.000Z');
  const items = [{ id: 'prep:measure' }, { id: 'toile:sewn' }];
  assert.deepEqual(lineProgress(items, p.lines.k), { done: 1, total: 2, pct: 50 });
  assert.throws(() => toggleCheck(p, 'k', 'x', true, 'nope'));
  const n = normalizeProgress({ lines: { a: { checks: { x: 5, y: '' }, note: 7 }, b: 'bad' } }, 'PW-1');
  assert.deepEqual(n.lines, { a: { checks: { x: true }, note: '7' } });
  assert.equal(normalizeProgress(null).schema, PROGRESS_SCHEMA);
});

test('parseMakerFile reads order files and maker files', () => {
  const o = jewelryOrder();
  const a = parseMakerFile(JSON.stringify(o));
  assert.equal(a.order.number, o.number);
  assert.equal(a.progress, null);
  let prog = toggleCheck(createProgress(o), lineKey(o.lines[0]), 'prep:cad', true, '2026-12-02T00:00:00Z');
  const b = parseMakerFile(exportProgress(o, prog).text);
  assert.equal(b.order.number, o.number);
  assert.ok(b.progress.lines[lineKey(o.lines[0])].checks['prep:cad']);
  assert.equal(parseMakerFile('{').order, null);
  assert.equal(parseMakerFile(JSON.stringify({ schema: PROGRESS_SCHEMA, order: {} })).order, null);
  assert.equal(parseMakerFile('x'.repeat(2_000_000)).order, null);
});

test('saved entries: store, never roll back status, take newer progress, forget', () => {
  const s = memoryStorage();
  const o = jewelryOrder();
  const moved = transition(o, 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  saveEntry(s, moved, createProgress(moved, '2026-12-02T00:00:00Z'));
  const newer = toggleCheck(createProgress(o), 'k', 'a', true, '2026-12-03T00:00:00Z');
  const r = saveEntry(s, o, newer);
  assert.equal(r.kept, 'older');
  assert.equal(r.entry.order.status, 'deposit_paid');
  assert.ok(r.entry.progress.lines.k);
  assert.equal(loadSaved(s).length, 1);
  assert.deepEqual(removeSaved(s, o.number), []);
  s.setItem(PROGRESS_KEY, 'not json');
  assert.deepEqual(loadSaved(s), []);
  assert.equal(saveEntry(null, o, null).saved, false);
});

test('status choices follow the order path; bad moves are refused', () => {
  const j = transition(jewelryOrder(), 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.deepEqual(statusChoices(j).map((c) => c.status), ['production']);
  const ok = applyStatus(j, 'production', { now: '2026-12-03T00:00:00Z', note: 'cast' });
  assert.equal(ok.error, '');
  assert.equal(ok.order.status, 'production');
  assert.equal(ok.order.history.at(-1).note, 'cast');
  const bad = applyStatus(j, 'shipped', { now: '2026-12-03T00:00:00Z' });
  assert.match(bad.error, /cannot move/);
  assert.equal(bad.order, j);
  assert.match(applyStatus(j, 'production', { now: '2026-11-01T00:00:00Z' }).error, /before/);
});

test('apparel orders offer toile after deposit', { skip }, () => {
  const o = transition(apparelOrder(), 'deposit_paid', { now: '2026-12-02T00:00:00Z' });
  assert.deepEqual(statusChoices(o).map((c) => c.status), ['pattern_toile']);
});

test('exports: order file, maker file, wardrobe input', { skip }, () => {
  const o = apparelOrder();
  const eo = exportOrder(o);
  assert.equal(eo.name, `petal-and-wing-${o.number}.json`);
  assert.deepEqual(JSON.parse(eo.text), o);
  const w = exportWardrobe(o, cat.measure.items);
  assert.equal(w.name, `wardrobe-order-${o.number}.json`);
  const body = JSON.parse(w.text);
  assert.equal(body.lines[0].piece, o.lines[0].id);
  assert.equal(body.client.measurements['Full bust'], 91);
  assert.ok(w.commands.some((c) => c.includes(`wardrobe.py order ~/Downloads/${w.name}`)));
  assert.ok(w.commands.some((c) => c.includes(`out/orders/${w.slug}/html`)));
  assert.equal(exportWardrobe(jewelryOrder()), null);
});

test('wardrobeSlug matches wardrobe.py', () => {
  assert.equal(wardrobeSlug('Sample Client PW-20261201-0001'), 'sample-client-pw-20261201-0001');
  assert.equal(wardrobeSlug('  Zoë O\'Neil  '), 'zoë-o-neil');
  assert.equal(wardrobeSlug(''), 'client');
});

test('measurement rows use labels and units', () => {
  const items = [{ id: 'waist', label: 'Natural waist' }, { id: 'bust', label: 'Full bust' }];
  const rows = measurementRows({ unit: 'in', measurements: { bust: 36, waist: 28, odd: 'x' } }, items);
  assert.deepEqual(rows, [
    { id: 'waist', label: 'Natural waist', value: '28 in' },
    { id: 'bust', label: 'Full bust', value: '36 in' },
  ]);
  const mtm = mtmRows({ mtmMeasurements: ['Full bust', 'Across back'] }, { measurements: { bust: 91 } }, items);
  assert.deepEqual(mtm, [{ label: 'Full bust', value: '91 cm' }, { label: 'Across back', value: '' }]);
});

test('safePieceId blocks path tricks', () => {
  assert.ok(safePieceId('DR-001'));
  for (const bad of ['../x', 'a/b', '', '.hidden', 'a..b', 'x?y']) assert.equal(safePieceId(bad), false, bad);
});

test('loadQc prefers the catalogue, falls back to piece files, ignores bad ids', async () => {
  const c = loadCatalog({ apparel: [{ id: 'A', name: 'A', qc: ['from cat'] }, { id: 'B', name: 'B' }] });
  const order = { lines: [{ kind: 'apparel', id: 'A' }, { kind: 'apparel', id: 'B' }, { kind: 'apparel', id: '../C' }, { kind: 'jewelry', id: 'J' }] };
  const asked = [];
  const qc = await loadQc(order, c, async (url) => { asked.push(url); return url.endsWith('B.json') ? { id: 'B', qc: ['from file'] } : null; });
  assert.deepEqual(qc, { A: ['from cat'], B: ['from file'] });
  assert.deepEqual(asked, ['../apparel/pieces/B.json']);
});

test('worksheet HTML escapes order text and carries the estimate note', { skip }, () => {
  const o = apparelOrder();
  const html = orderHTML(o, createProgress(o), cat, {}, cat.measure.items);
  assert.ok(!html.includes('<script>x'));
  assert.ok(!html.includes('<b>Test'));
  assert.ok(html.includes('&lt;b&gt;Test'));
  assert.match(html, /planning estimates/);
  assert.match(html, /data-check="toile:fitting"/);
  assert.match(html, /wardrobe\.py order/);
  assert.match(html, /Full bust/);
  const m = lineModel(o.lines[0], 0, cat, {}, null, cat.measure.items, o.client);
  assert.equal(m.progress.done, 0);
  assert.ok(m.progress.total > 5);
  const s = savedHTML([{ order: o }], o.number);
  assert.match(s, /aria-current="true"/);
  assert.ok(!s.includes('<b>'));
});

test('jewelry worksheet has no wardrobe download', () => {
  const o = jewelryOrder();
  const html = orderHTML(o, createProgress(o), loadCatalog({}), {}, null);
  assert.ok(!html.includes('data-act="wardrobe"'));
  assert.match(html, /CAD pipeline/);
  assert.match(html, /no measurements/);
});

test('normalizeProgress ignores __proto__ line keys', () => {
  const n = normalizeProgress(JSON.parse('{"lines": {"__proto__": {"checks": {"x": true}}, "a": {"checks": {"__proto__": true, "y": true}}}}'), 'PW-1');
  assert.deepEqual(Object.keys(n.lines), ['a']);
  assert.equal(Object.getPrototypeOf(n.lines), Object.prototype);
  assert.deepEqual(Object.keys(n.lines.a.checks), ['y']);
});
