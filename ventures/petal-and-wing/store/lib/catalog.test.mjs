import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog, byCategory, filter, categories, occasions } from './catalog.mjs';

const raw = {
  generatedFrom: { pieces: 3 },
  env: { markup: { default: 0.5 } },
  measure: { items: [] },
  apparel: [
    { id: 'DR-001', name: 'Bias slip dress', category: 'dress', occasion: ['evening', 'cocktail'],
      description: 'Silk bias dress', designDetails: ['Rouleau straps'], colourways: ['Black', 'Emerald'],
      materials: [{ name: 'Silk charmeuse', composition: '100% silk' }], priceRange: [400, 700] },
    { id: 'TR-001', name: 'Wide trouser', category: 'trouser', occasion: ['work'],
      description: 'High-rise wool trouser', materials: [{ name: 'Wool twill' }], priceRange: [250, 400] },
    { id: 'DR-002', name: 'A-line day dress', category: 'dress', occasion: ['day'],
      description: 'Cotton poplin <b>dress</b>' },
    { name: 'no id, dropped' },
  ],
  jewelry: [{ id: 'RG-01', name: 'Signet ring', occasion: ['everyday'] }],
};

test('loadCatalog normalises and indexes', () => {
  const c = loadCatalog(JSON.stringify(raw));
  assert.equal(c.apparel.length, 3);
  assert.equal(c.jewelry[0].category, 'jewelry');
  assert.equal(c.get('TR-001').name, 'Wide trouser');
  assert.deepEqual(c.get('TR-001').colourways, []);
  assert.equal(c.get('nope'), null);
  assert.equal(c.env.markup.default, 0.5);
  assert.equal(loadCatalog(null).apparel.length, 0);
});

test('categories, occasions and byCategory', () => {
  const c = loadCatalog(raw);
  assert.deepEqual(categories(c), ['dress', 'trouser']);
  assert.deepEqual(categories(c, 'all'), ['dress', 'jewelry', 'trouser']);
  assert.deepEqual(occasions(c), ['cocktail', 'day', 'evening', 'work']);
  const g = byCategory(c);
  assert.deepEqual(Object.keys(g), ['dress', 'trouser']);
  assert.deepEqual(g.dress.map((p) => p.id), ['DR-002', 'DR-001']);
});

test('filter by category, occasion, query', () => {
  const c = loadCatalog(raw);
  assert.deepEqual(filter(c, { category: 'dress' }).map((p) => p.id), ['DR-001', 'DR-002']);
  assert.equal(filter(c, { category: 'all' }).length, 3);
  assert.deepEqual(filter(c, { occasion: 'work' }).map((p) => p.id), ['TR-001']);
  assert.deepEqual(filter(c, { query: 'SILK emerald' }).map((p) => p.id), ['DR-001']);
  assert.deepEqual(filter(c, { query: 'wool' }).map((p) => p.id), ['TR-001']);
  assert.equal(filter(c, { query: 'velvet' }).length, 0);
  assert.deepEqual(filter(c, { kind: 'jewelry', query: 'ring' }).map((p) => p.id), ['RG-01']);
});

test('filter by priceMax: default and injected priceOf; unknown prices kept', () => {
  const c = loadCatalog(raw);
  assert.deepEqual(filter(c, { priceMax: 300 }).map((p) => p.id), ['TR-001', 'DR-002']);
  assert.equal(filter(c, { priceMax: '' }).length, 3);
  const priceOf = (p) => ({ 'DR-001': 100, 'TR-001': 900, 'DR-002': 50 })[p.id];
  assert.deepEqual(filter(c, { priceMax: '200' }, { priceOf }).map((p) => p.id), ['DR-001', 'DR-002']);
});

test('built catalog loads (if store/build.mjs has run)', async () => {
  const { build } = await import('../build.mjs');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const out = join(mkdtempSync(join(tmpdir(), 'pw-cat-')), 'catalog.json');
  const { catalog, problems } = build({ out });
  assert.deepEqual(problems, []);
  const c = loadCatalog(catalog);
  assert.ok(c.apparel.length >= 1);
  for (const p of c.apparel) {
    assert.ok(p.id && p.name && p.category, p.id);
    assert.ok(p.flats.front.startsWith('<svg'), `${p.id} front flat`);
    assert.equal(p.labourMinutes.length, 2, `${p.id} labour`);
  }
  assert.ok(c.env.environments && c.measure.items);
});

test('compact jewelry variants expand with labels from jewelryMetals', async () => {
  const { loadCatalog: load, expandVariant } = await import('./catalog.mjs');
  const cat = load({ jewelryMetals: { silver: 'Sterling silver 925' }, jewelry: [{ id: 'r', name: 'R', variants: [
    { m: 'silver', g: 3.8, c: 139, p: 208 }, { m: 'silver', n: 1, g: 3.9, c: 120, p: 190 }, { m: 'mystery', g: 1, c: 2, p: 3 },
    { id: 'full', label: 'Full', metal: 'x', price: 5 },
  ] }] });
  const [a, b, c, d] = cat.get('r').variants;
  assert.deepEqual(a, { id: 'silver', label: 'Sterling silver 925', metal: 'silver', stones: true, grams925: 3.8, cost: 139, price: 208 });
  assert.equal(b.id, 'silver-no-stones');
  assert.equal(b.label, 'Sterling silver 925, no stones');
  assert.equal(b.stones, false);
  assert.equal(c.label, 'mystery');
  assert.equal(d.label, 'Full');
  assert.equal(expandVariant(null), null);
});
