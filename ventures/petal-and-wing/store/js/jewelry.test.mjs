// Tests for the jewelry page's pure helpers. Run: node --test store/js/jewelry.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../lib/catalog.mjs';
import {
  jewelryRange, choices, mediaFor, cardHTML, collectionHTML, renderSrc,
  usToDiameter, sizeRow, sizeChart, parseMM, sizeFrom, resultText, chartRowsHTML,
} from './jewelry.js';

const html = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');

test('empty catalogue renders no products and the page has the atelier note', () => {
  assert.equal(collectionHTML(loadCatalog({ apparel: [], jewelry: [] })), '');
  assert.equal(collectionHTML(loadCatalog(null)), '');
  assert.match(html, /collection is in the atelier/);
  for (const w of ['Size', 'Metal', 'Stones', 'See it in 3D', 'Casting']) assert.ok(html.includes(`<h3>${w}`), w);
  assert.doesNotMatch(html, /\$\d/); // no invented prices in the copy
  assert.match(html, /assets\/layout\.js/);
  assert.match(html, /name="viewport"/);
});

test('jewelryRange reads numeric ranges only', () => {
  assert.deepEqual(jewelryRange({ priceRange: [300, 450] }), [300, 450]);
  assert.deepEqual(jewelryRange({ estimate: ['200', '260'] }), [200, 260]);
  assert.deepEqual(jewelryRange({ price: 120 }), [120, 120]);
  assert.equal(jewelryRange({ priceRange: [450, 300] }), null);
  assert.equal(jewelryRange({ price: 'call us' }), null);
  assert.equal(jewelryRange({}), null);
});

test('choices accepts strings, arrays and objects', () => {
  assert.deepEqual(choices({ metals: ['silver', { name: '14k gold' }], stone: 'none' }),
    { metals: ['silver', '14k gold'], stones: ['none'] });
  assert.deepEqual(choices({ options: { metal: ['platinum'] } }).metals, ['platinum']);
});

test('cards escape text, label estimates and AI images, sanitise CAD SVG', () => {
  const cat = loadCatalog({ jewelry: [
    { id: 'ring-1', name: 'Ring <b>', category: 'ring', priceRange: [300, 450], metals: ['silver'],
      preview: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" onclick="x()"/><script>alert(1)</script></svg>' },
    { id: 'neck-1', name: 'Pendant', category: 'necklace' },
  ] });
  const images = { images: { 'neck-1': { product: { src: 'img/n.png', alt: 'pendant', model: 'pw-custom-v2' } } } };
  const out = collectionHTML(cat, images);
  assert.match(out, /Ring &lt;b&gt;/);
  assert.match(out, /\$300–\$450/);
  assert.match(out, /badge--estimate/);
  assert.match(out, /CAD preview/);
  assert.doesNotMatch(out, /script|onclick/i);
  assert.match(out, /AI visualisation/);
  assert.match(out, /image model pw-custom-v2/);
  assert.match(out, /Quoted per piece/); // pendant has no price
  assert.match(out, /jw-cat">Necklace/);
  assert.equal(mediaFor({ id: 'x' }, null), null);
  assert.match(cardHTML(cat.get('neck-1'), null), /CAD preview coming/);
  assert.doesNotMatch(cardHTML(cat.get('neck-1'), null), /card__media/);
});

test('ring size maths matches the standard chart', () => {
  assert.ok(Math.abs(usToDiameter(7) - 17.32) < 0.01);
  const r7 = sizeRow(7);
  assert.equal(r7.uk, 'N½');
  assert.equal(r7.iso, 54);
  assert.equal(sizeChart().length, 9);
  assert.equal(sizeFrom(54.4).row.us, 7);
  assert.equal(sizeFrom(17.3, 'diameter').row.us, 7);
  assert.equal(sizeFrom(16.9, 'diameter').row.us, 6.5);
  assert.equal(sizeFrom(5).ok, false);
  assert.equal(sizeFrom(NaN).ok, false);
  assert.match(resultText(sizeFrom(54.4)), /US 7, UK N½, ISO 54/);
  assert.match(chartRowsHTML(), /<td data-label="US \/ CA">12<\/td>/);
});

test('parseMM accepts mm and cm', () => {
  assert.equal(parseMM('54'), 54);
  assert.equal(parseMM('54,5 mm'), 54.5);
  assert.equal(parseMM('5.4cm'), 54);
  assert.ok(Number.isNaN(parseMM('abc')));
  assert.ok(Number.isNaN(parseMM('')));
});

test('a catalogue v2 piece shows its CAD render, a from-price, its set and an anchor', () => {
  const piece = {
    id: 's01-ring-trio', name: 'Trio Ring', category: 'ring', image: 'img/jewelry/pieces/s01-ring-trio.webp',
    set: { id: 's01', theme: 'Butterfly Garden' },
    variants: [{ id: 'silver', price: 96 }, { id: 'gold_18k', price: 1200 }], priceRange: [96, 1200],
  };
  const html = cardHTML(piece, null);
  assert.match(html, /<img src="img\/jewelry\/pieces\/s01-ring-trio\.webp" alt="Render of Trio Ring from its CAD model"/);
  assert.match(html, /CAD render/);
  assert.doesNotMatch(html, /AI visualisation|CAD preview coming/);
  assert.match(html, /From \$96/);
  assert.match(html, /Butterfly Garden set/);
  assert.match(html, /id="s01-ring-trio"/);
});

test('renderSrc only accepts same-site jewelry image paths', () => {
  assert.equal(renderSrc({ image: 'img/jewelry/pieces/a-b.webp' }), 'img/jewelry/pieces/a-b.webp');
  for (const bad of ['https://evil.example/x.webp', '//evil.example/x.webp', 'img/jewelry/../../x.webp', 'javascript:alert(1)', 'img/other/x.webp']) {
    assert.equal(renderSrc({ image: bad }), '', bad);
  }
});

test('rings lead the collection', () => {
  const cat = loadCatalog({ apparel: [], jewelry: [
    { id: 'a1', name: 'A', category: 'anklet' }, { id: 'r1', name: 'R', category: 'ring' },
  ] });
  const html = collectionHTML(cat, null);
  assert.ok(html.indexOf('Ring') < html.indexOf('Anklet'));
});

test('filterSort: type filter and sorts', async () => {
  const { filterSort, gridHTML, setsHTML } = await import('./jewelry.js');
  const list = [
    { id: 'a', name: 'Anklet', category: 'anklet', variants: [{ price: 50 }], set: { id: 's01' } },
    { id: 'r', name: 'Ring', category: 'ring', variants: [{ price: 90 }, { price: 900 }], set: { id: 's02' } },
    { id: 't', name: 'Tiara', category: 'tiara', variants: [{ price: 300 }], set: { id: 's01' } },
  ];
  assert.deepEqual(filterSort(list).map((p) => p.id), ['r', 'a', 't']);
  assert.deepEqual(filterSort(list, { type: 'tiara' }).map((p) => p.id), ['t']);
  assert.deepEqual(filterSort(list, { sort: 'price-asc' }).map((p) => p.id), ['a', 'r', 't']);
  assert.deepEqual(filterSort(list, { sort: 'price-desc' }).map((p) => p.id), ['t', 'r', 'a']);
  assert.deepEqual(filterSort(list, { sort: 'set' }).map((p) => p.id), ['a', 't', 'r']);
  assert.match(gridHTML([]), /Nothing here yet/);
  const tiles = setsHTML({ sets: [
    { id: 's00', title: 'Sweetheart <Garden>', image: 'img/jewelry/sets/s00-flatlay.webp', piece_count: 15 },
    { id: 'x', title: 'bad', image: 'https://evil.example/x.webp' },
  ] });
  assert.match(tiles, /Sweetheart &lt;Garden&gt;/);
  assert.doesNotMatch(tiles, /evil/);
});

test('cards link to the piece page and flag 3D and try-on', () => {
  const html = cardHTML({ id: 's01-ring-trio', name: 'Trio Ring', category: 'ring', model: 'web3d/s01-ring-trio.glb', tryOn: 'ring', variants: [{ id: 'silver', price: 96 }] }, null);
  assert.match(html, /href="jewel\.html\?id=s01-ring-trio"/);
  assert.match(html, /Turn in 3D · Try on/);
});
