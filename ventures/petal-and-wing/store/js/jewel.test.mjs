import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as J from './jewel.js';

const ring = {
  id: 's05-ring-statement', name: 'Sakura Statement Ring', category: 'ring', type: 'ring',
  set: { id: 's05', theme: 'Sakura' }, image: 'img/jewelry/pieces/s05-ring-statement.webp',
  stones: [{ shape: 'pear', sizeMm: '6x4', color: 'pink', setting: 'prong', qty: 3 }],
  variants: [
    { id: 'silver', label: 'Sterling silver 925', metal: 'silver', stones: true, grams925: 3.85, price: 208 },
    { id: 'silver-no-stones', label: 'Sterling silver 925, no stones', metal: 'silver', stones: false, grams925: 3.9, price: 190 },
    { id: 'vermeil_14k', label: '14k gold vermeil', metal: 'vermeil_14k', stones: true, grams925: 3.85, price: 234 },
    { id: 'gold_14k_yellow', label: 'Solid 14k yellow gold', metal: 'gold_14k_yellow', stones: true, grams925: 4.86, price: 925 },
  ],
};

test('metal groups in order and the default variant keeps its stones', () => {
  assert.deepEqual(J.metalGroups(ring).map((g) => g.name), ['Sterling silver', 'Gold vermeil', 'Solid gold']);
  assert.equal(J.pickVariant(ring).id, 'silver');
  assert.equal(J.pickVariant(ring, 'gold_14k_yellow').id, 'gold_14k_yellow');
  assert.equal(J.pickVariant(ring, 'nope').id, 'silver');
  assert.equal(J.pickVariant({ variants: [] }), null);
});

test('hallmarking by metal and weight; vermeil counts as silver', () => {
  assert.equal(J.hallmarkFor(ring.variants[0]).needed, false); // 3.85 g silver
  assert.equal(J.hallmarkFor(ring.variants[3]).needed, true); // 4.86 g gold
  assert.equal(J.hallmarkFor(ring.variants[2]).group, 'silver');
  assert.equal(J.hallmarkFor({ metal: 'silver', grams925: 12 }).needed, true);
});

test('estimate adds the hallmark fee only when one is needed', () => {
  const plain = J.unitEstimate(ring.variants[0], { gbpPerUsd: 0.8 });
  assert.equal(plain.hallmarkUsd, 0);
  assert.equal(plain.unit, 208);
  const gold = J.unitEstimate(ring.variants[3], { gbpPerUsd: 0.8 });
  assert.equal(gold.hallmarkUsd, 7.5); // £6 at 0.8
  assert.equal(gold.unit, 932.5);
  assert.equal(J.unitEstimate(null), null);
});

test('size choices by type', () => {
  const r = J.sizeChoices(ring);
  assert.equal(r.kind, 'ring');
  assert.equal(r.default, 'L½');
  assert.ok(r.options.includes('L½') && r.options.includes('Z'));
  assert.equal(J.sizeChoices({ id: 's01-cuff', category: 'bracelet' }).kind, 'wrist');
  assert.equal(J.sizeChoices({ id: 's01-chain-bracelet', category: 'bracelet' }).kind, 'chain');
  assert.equal(J.sizeChoices({ id: 's01-pendant', category: 'necklace' }).kind, 'chain');
  assert.equal(J.sizeChoices({ id: 's01-studs', category: 'earrings' }).kind, null);
  assert.equal(J.engravable(ring), true);
  assert.equal(J.engravable({ id: 's01-studs', category: 'earrings' }), false);
  assert.equal(J.engravable({ id: 's01-pendant', category: 'necklace' }), true);
});

test('cart line carries metal, size, cleaned engraving, gift note and the estimate', () => {
  const ln = J.cartLine(ring, ring.variants[2], { size: 'N', engraving: '<L> ♥ D', giftNote: 'Happy <b>birthday</b>', gbpPerUsd: 0.8 });
  assert.equal(ln.kind, 'jewelry');
  assert.deepEqual(ln.options, { metal: 'vermeil_14k', size: 'N', engraving: 'L ♥ D', giftNote: 'Happy bbirthday/b' });
  assert.deepEqual(ln.estimate, [234, 234]);
  assert.deepEqual(J.cartLine(ring, ring.variants[0]).options, { metal: 'silver' });
});

test('set mates exclude the piece and lead with rings', () => {
  const list = [ring,
    { id: 's05-tiara', name: 'T', category: 'tiara', set: { id: 's05' } },
    { id: 's05-ring-stacker', name: 'S', category: 'ring', set: { id: 's05' } },
    { id: 's06-ring', name: 'X', category: 'ring', set: { id: 's06' } }];
  assert.deepEqual(J.setMates(list, ring).map((p) => p.id), ['s05-ring-stacker', 's05-tiara']);
  assert.deepEqual(J.setMates(list, { id: 'x' }), []);
});

test('stone lines say cubic zirconia', () => {
  assert.match(J.stoneLines(ring)[0], /3 × pink pear 6x4 mm cubic zirconia, prong/);
});

test('wishlist toggles in storage and survives bad data', () => {
  const store = new Map();
  const st = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(J.toggleWishlist('a', st), true);
  assert.deepEqual(J.readWishlist(st), ['a']);
  assert.equal(J.toggleWishlist('a', st), false);
  store.set(J.WISHLIST_KEY, '{bad');
  assert.deepEqual(J.readWishlist(st), []);
});

test('product structured data names the brand and no price', () => {
  const ld = J.productLd(ring, 'https://shop.test/petal-and-wing/jewel.html?id=x');
  assert.equal(ld['@type'], 'Product');
  assert.equal(ld.brand.name, 'Petal & Wing');
  assert.equal(ld.image, 'https://shop.test/petal-and-wing/img/jewelry/pieces/s05-ring-statement.webp');
  assert.equal(ld.offers, undefined);
});

test('jewel.html: disclaimer, estimate note, CAD labelling, no fake proof', () => {
  const html = readFileSync(new URL('../jewel.html', import.meta.url), 'utf8');
  assert.match(html, /assets\/layout\.js/);
  assert.match(html, /planning estimates until a maker quotes in writing/);
  assert.match(html, /CAD render \(a picture of the model it is cast from, not a photo\)/);
  assert.match(html, /Consumer Rights Act/);
  assert.doesNotMatch(html, /testimonial|★|bestseller|as seen in/i);
});
