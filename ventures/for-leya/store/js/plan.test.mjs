// Tests for the wardrobe planner. Run: node --test store/js/plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { memoryStorage } from '../lib/cart.mjs';
import { makePriceOf } from './shop.js';
import {
  normalizeAnswers, mixShares, mixPercents, allocate, categoryTargets, buildPlan, summarize,
  colourFamilies, colourOrder, warmth, coverage, removeItem, replaceItem, addItem, alternativesFor,
  trimToBudget, planLines, loadPlan, savePlan, itemHTML, candidateHTML, colourChoices, STORAGE_KEY,
} from './plan.js';

const raw = JSON.parse(readFileSync(fileURLToPath(new URL('../data/catalog.json', import.meta.url)), 'utf8'));
const cat = loadCatalog(raw);
const priceOf = makePriceOf(cat.env);

test('answers are cleaned and mix percents sum to 100', () => {
  const a = normalizeAnswers({ mix: { work: '40', evening: -5, day: 300 }, climate: 'mars', budget: 'x', colours: ['blue', 'nope', 'blue'], size: 500 });
  assert.deepEqual(a.mix, { work: 40, evening: 0, day: 100, travel: 0, resort: 0 });
  assert.equal(a.climate, 'temperate');
  assert.equal(a.budget, null);
  assert.deepEqual(a.colours, ['blue']);
  assert.equal(a.size, 100);
  assert.equal(normalizeAnswers({ size: 2 }).size, 10);
  const p = mixPercents({ work: 1, evening: 1, day: 1, travel: 0, resort: 0 });
  assert.equal(Object.values(p).reduce((x, y) => x + y, 0), 100);
  const even = mixShares({});
  assert.ok(Math.abs(even.work - 0.2) < 1e-12);
});

test('allocate respects totals and caps', () => {
  const out = allocate([['a', 1], ['b', 1], ['c', 1]], 10);
  assert.equal(out.a + out.b + out.c, 10);
  const capped = allocate([['a', 10], ['b', 1]], 10, { a: 3 });
  assert.deepEqual(capped, { a: 3, b: 7 });
});

test('features: colours, warmth, coverage', () => {
  assert.deepEqual(colourFamilies('Ink navy'), ['blue']);
  assert.ok(colourFamilies('Blush with gold').includes('pink'));
  const dr1 = cat.get('DR-001');
  assert.equal(colourOrder(dr1, ['green'])[0], 'Emerald');
  assert.equal(warmth(cat.get('KN-001')), 1);
  assert.equal(warmth(cat.get('DR-011')), -1);
  assert.ok(coverage(dr1).evening === 1);
});

test('category targets sum to size and follow the mix and climate', () => {
  const work = categoryTargets(cat, { mix: { work: 100 }, size: 100 });
  const eve = categoryTargets(cat, { mix: { evening: 100 }, size: 100 });
  const sum = (t) => Object.values(t).reduce((x, y) => x + y, 0);
  assert.equal(sum(work), 100);
  assert.equal(sum(eve), 100);
  assert.ok(eve.dress > work.dress);
  assert.ok(work.trouser > eve.trouser);
  const cold = categoryTargets(cat, { climate: 'cold' });
  const hot = categoryTargets(cat, { climate: 'hot' });
  assert.ok(cold.knit > hot.knit);
});

test('buildPlan is deterministic, balanced and has no duplicate slots', () => {
  const ans = { mix: { work: 30, evening: 20, day: 30, travel: 10, resort: 10 }, colours: ['blue', 'black'], size: 100 };
  const a = buildPlan(cat, ans, { priceOf });
  const b = buildPlan(cat, ans, { priceOf });
  assert.deepEqual(a, b);
  assert.equal(a.items.length, 100);
  const keys = new Set(a.items.map((it) => `${it.id}|${it.colour}`));
  assert.equal(keys.size, 100);
  const per = {};
  for (const it of a.items) per[it.id] = (per[it.id] || 0) + 1;
  assert.ok(Math.max(...Object.values(per)) <= 3);
  for (const [c, n] of Object.entries(a.targets)) assert.equal(a.items.filter((it) => it.category === c).length, n);
  const s = summarize(cat, a);
  for (const o of s.occasions) assert.ok(o.wanted === 0 || o.pieces > 0, `${o.id} covered`);
  assert.ok(s.totals.price[0] > 0 && s.totals.price[1] >= s.totals.price[0]);
  assert.equal(s.totals.estimate, true);
});

test('budget ceiling lowers the plan cost, and trim fits it', () => {
  const free = buildPlan(cat, { size: 30 }, { priceOf });
  const freeHi = summarize(cat, free).totals.price[1];
  const budget = Math.round(freeHi * 0.7);
  const tight = buildPlan(cat, { size: 30, budget }, { priceOf });
  assert.equal(tight.items.length, 30);
  assert.ok(summarize(cat, tight).totals.price[1] < freeHi);
  // $2,000 is under 30 pieces' low estimate but above the one-time charges.
  const tiny = buildPlan(cat, { size: 30, budget: 2000 }, { priceOf });
  assert.equal(summarize(cat, tiny).fits, 'over');
  const trimmed = trimToBudget(cat, tiny, { priceOf });
  assert.ok(trimmed.items.length > 0, 'the trim keeps some pieces');
  assert.ok(summarize(cat, trimmed).totals.price[1] <= 2000, 'pieces plus one-time charges fit');
});

test('edits: swap, remove, add, colour choices', () => {
  const p = buildPlan(cat, { size: 20 }, { priceOf });
  const alts = alternativesFor(cat, p, 0, { priceOf });
  assert.ok(alts.length > 0);
  assert.ok(alts.every((c) => cat.get(c.id).category === p.items[0].category && c.id !== p.items[0].id));
  const swapped = replaceItem(p, 0, { id: alts[0].id, colour: alts[0].colour });
  assert.equal(swapped.items[0].id, alts[0].id);
  assert.equal(p.items[0].id !== alts[0].id, true);
  assert.equal(removeItem(p, 0).items.length, 19);
  assert.equal(addItem(p, { id: 'TP-001', colour: 'Ivory', category: 'top' }).items.length, 21);
  assert.ok(colourChoices(cat, p, 0).includes(p.items[0].colour));
});

test('cart lines and persistence', () => {
  const p = buildPlan(cat, { size: 12 }, { priceOf });
  const lines = planLines(p);
  assert.equal(lines.length, 12);
  assert.ok(lines.every((l) => l.kind === 'apparel' && l.qty === 1));
  const st = memoryStorage();
  assert.ok(savePlan(st, p));
  const back = loadPlan(st, cat);
  assert.deepEqual(back.items, p.items);
  assert.deepEqual(back.answers, p.answers);
  st.setItem(STORAGE_KEY, '{bad');
  assert.equal(loadPlan(st, cat), null);
  st.setItem(STORAGE_KEY, JSON.stringify({ v: 1, answers: {}, items: [{ id: 'NOPE', colour: 'x' }] }));
  assert.equal(loadPlan(st, cat).items.length, 0);
});

test('rendering escapes catalogue text', () => {
  const evil = loadCatalog({
    env: raw.env,
    apparel: [{ ...raw.apparel[0], id: 'X<1>', name: '<img src=x onerror=alert(1)>', colourways: ['"><script>'] }],
  });
  const plan = { answers: normalizeAnswers({}), targets: {}, items: [{ id: 'X<1>', colour: '"><script>', qty: 1, category: 'dress' }] };
  const html = itemHTML(evil, plan, 0, null);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  const c = candidateHTML(evil, { id: 'X<1>', colour: '"><script>' }, null);
  assert.ok(!c.includes('<script>'));
});
