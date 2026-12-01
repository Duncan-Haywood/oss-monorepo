import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toStoreJewelry } from './build.mjs';

const item = {
  id: 'r1-test-ring', name: 'Test Ring', type: 'ring', rank: 3, tier: 'recommended', scores: { x: 1 },
  description: 'a small cluster ring', stone_count: 5,
  stones: [{ shape: 'round', size_mm: '3', color: 'pink', setting: 'prong', qty: 5 }],
  variants: [
    { id: 'with-stones', name: 'With stones', grams_925: 4.2, cost_estimate_usd: [60, 120] },
    { id: 'silver-only', name: 'All silver', grams_925: 5.1, cost_estimate_usd: [40, 90] },
  ],
  options: [{ id: 'metal', name: 'Metal', values: ['Sterling silver 925'] }],
  made_to_order: true,
};

test('price is the making cost plus the markup, across all variants', () => {
  const j = toStoreJewelry(item, 0.5);
  assert.deepEqual(j.costRange, [40, 120]);
  assert.deepEqual(j.priceRange, [60, 180]);
  assert.equal(j.markup, 0.5);
});

test('description names the metal and says the stones are cubic zirconia', () => {
  const j = toStoreJewelry(item, 0.5);
  assert.match(j.description, /^A small cluster ring\./);
  assert.match(j.description, /Sterling silver 925, set with cubic zirconia \(CZ\) stones; also available in all silver\. Made to order\./);
  assert.doesNotMatch(j.description, /diamond/i);
});

test('internal ranking fields are not copied to the public catalogue', () => {
  const j = toStoreJewelry(item, 0.5);
  for (const k of ['rank', 'tier', 'scores', 'cost_estimate_usd']) assert.equal(k in j, false, k);
});

test('a piece with no usable cost gets no price rather than a made-up one', () => {
  const j = toStoreJewelry({ id: 'x', name: 'X', variants: [{ id: 'a', cost_estimate_usd: 'tbc' }] }, 0.5);
  assert.equal(j.priceRange, null);
});
