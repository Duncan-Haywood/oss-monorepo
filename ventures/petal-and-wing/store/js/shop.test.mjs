// Tests for the shop page's pure helpers. Run: node --test store/js/shop.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import { cost, price, cents } from '../lib/pricing.mjs';
import {
  parseState, stateToQuery, piecePrice, makePriceOf, priceCeilings, sortPieces, view,
  cardHTML, formatRange, categoryLabel,
} from './shop.js';

const catPath = fileURLToPath(new URL('../data/catalog.json', import.meta.url));
const raw = existsSync(catPath) ? JSON.parse(readFileSync(catPath, 'utf8')) : null;

test('parseState reads and cleans the query', () => {
  const s = parseState('?cat=dress&occ=evening&q=silk&max=750&sort=price-asc');
  assert.deepEqual(s, { cat: 'dress', occ: 'evening', q: 'silk', max: 750, sort: 'price-asc' });
  const bad = parseState('?max=-3&sort=evil');
  assert.equal(bad.max, null);
  assert.equal(bad.sort, 'featured');
  assert.equal(parseState('?max=abc').max, null);
  assert.equal(parseState(`?q=${'x'.repeat(500)}`).q.length, 100);
});

test('stateToQuery round-trips and drops defaults', () => {
  assert.equal(stateToQuery(parseState('')), '');
  const s = { cat: 'dress', occ: '', q: ' silk  wrap ', max: 1000, sort: 'name' };
  const q = stateToQuery(s);
  assert.deepEqual(parseState(q), { ...s, q: 'silk  wrap' });
});

test('sortPieces handles price sorts with unpriced pieces last', () => {
  const ps = [{ id: 'a', name: 'C' }, { id: 'b', name: 'A' }, { id: 'c', name: 'B' }];
  const pr = { a: [300, 400], b: null, c: [100, 200] };
  const priceOf = (p) => pr[p.id];
  assert.deepEqual(sortPieces(ps, 'price-asc', priceOf).map((p) => p.id), ['c', 'a', 'b']);
  assert.deepEqual(sortPieces(ps, 'price-desc', priceOf).map((p) => p.id), ['a', 'c', 'b']);
  assert.deepEqual(sortPieces(ps, 'name', priceOf).map((p) => p.id), ['b', 'c', 'a']);
  assert.deepEqual(sortPieces(ps, 'featured', priceOf).map((p) => p.id), ['a', 'b', 'c']);
});

test('priceCeilings keeps only ceilings that split the set', () => {
  assert.deepEqual(priceCeilings([450, 900, 1200], [400, 500, 1000, 1500]), [500, 1000]);
  assert.deepEqual(priceCeilings([], [500]), []);
});

test('formatRange and labels', () => {
  assert.equal(formatRange([302.4, 1560.6]), '$302–$1,561');
  assert.equal(formatRange([10, 10]), '$10');
  assert.equal(categoryLabel('dress'), 'Dresses');
  assert.equal(categoryLabel('new_thing'), 'New thing');
});

test('cardHTML escapes catalogue text and always shows the estimate badge', () => {
  const p = {
    id: 'X"><script>', name: '<img src=x onerror=alert(1)>', category: 'dress',
    occasion: ['evening'], flats: { front: '<svg viewBox="0 0 10 10"><script>alert(1)</script><path d="M0 0L1 1" onclick="x()"/></svg>' },
  };
  const html = cardHTML(p, [100, 200]);
  assert.ok(!html.includes('<script'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!/onclick|onerror=alert/.test(html.replace(/&lt;img src=x onerror=alert\(1\)&gt;/g, '')));
  assert.ok(html.includes('product.html?id=X%22%3E%3Cscript%3E'));
  assert.ok(html.includes('badge--estimate'));
});

test('cardHTML labels AI images', () => {
  const p = { id: 'DR-1', name: 'Dress', category: 'dress', occasion: [], flats: {} };
  const html = cardHTML(p, [1, 2], { images: { 'DR-1': { product: { src: 'img/dr-1.webp', alt: 'Dress' } } } });
  assert.ok(html.includes('class="ai-badge">AI visualisation'));
  assert.ok(html.includes('alt="AI visualisation: Dress"'));
});

test('real catalogue: prices match pricing.mjs at default route and options', { skip: !raw && 'run node store/build.mjs' }, () => {
  const cat = loadCatalog(raw);
  const p = cat.apparel[0];
  const raw0 = { ...p, tailoring_options: p.tailoringOptions, labour_minutes: p.labourMinutes };
  const want = price(cost(raw0, 'atelier_one_off', { env: cat.env }), 0.5).map(cents);
  assert.deepEqual(piecePrice(p, cat.env, 0.5), want);
  for (const q of cat.apparel) assert.ok(piecePrice(q, cat.env, 0.5), `${q.id} unpriced`);
});

test('real catalogue: view filters, counts and sorts', { skip: !raw && 'run node store/build.mjs' }, () => {
  const cat = loadCatalog(raw);
  const priceOf = makePriceOf(cat.env, 0.5);
  const all = view(cat, parseState(''), priceOf);
  assert.equal(all.results.length, cat.apparel.length);
  assert.equal(all.counts.all, cat.apparel.length);

  const dress = view(cat, parseState('?cat=dress&sort=price-asc'), priceOf);
  assert.equal(dress.results.length, all.counts.dress);
  assert.ok(dress.results.every((p) => p.category === 'dress'));
  const lows = dress.results.map((p) => priceOf(p)[0]);
  assert.deepEqual(lows, [...lows].sort((a, b) => a - b));

  const capped = view(cat, parseState('?max=1000'), priceOf);
  assert.ok(capped.results.length > 0 && capped.results.length < cat.apparel.length);
  assert.ok(capped.results.every((p) => priceOf(p)[0] <= 1000));

  const none = view(cat, parseState('?q=zzzznotathing'), priceOf);
  assert.equal(none.results.length, 0);
});
