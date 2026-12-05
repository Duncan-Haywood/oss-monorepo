import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRANT_AUTOPILOT } from './industry-nonprofits.mjs';
import { comparePlans, jsonLdNodes, livePlans } from './grants-price-check.mjs';

// Shaped like the JSON-LD https://marisstella.app/grants/pricing served on 2026-12-01.
const offer = (name, mon, ann) => ({
  '@type': 'Offer',
  name: `Grant Autopilot ${name}`,
  price: mon.toFixed(2),
  priceCurrency: 'USD',
  priceSpecification: [
    { '@type': 'UnitPriceSpecification', price: mon.toFixed(2), priceCurrency: 'USD', unitCode: 'MON', billingDuration: 'P1M' },
    { '@type': 'UnitPriceSpecification', price: ann.toFixed(2), priceCurrency: 'USD', unitCode: 'ANN', billingDuration: 'P1Y' },
  ],
});
const page = (offers) =>
  `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'WebPage', name: 'Pricing' }, { '@type': 'Product', name: 'Grant Autopilot', offers }],
  })}</script><script type="application/ld+json">{not json</script></head></html>`;
const LIVE_2026_12_01 = page([offer('Starter', 10, 108), offer('Standard', 29, 313), offer('Pro', 149, 1609)]);

test('reads the offers out of the @graph and skips a broken JSON-LD block', () => {
  assert.equal(jsonLdNodes(LIVE_2026_12_01).length, 3);
  assert.deepEqual(livePlans(LIVE_2026_12_01), [
    { name: 'Starter', monthlyUsd: 10, yearlyUsd: 108 },
    { name: 'Standard', monthlyUsd: 29, yearlyUsd: 313 },
    { name: 'Pro', monthlyUsd: 149, yearlyUsd: 1609 },
  ]);
});

test('the page as shipped matches the pricing page read on 2026-12-01', () => {
  assert.deepEqual(comparePlans(GRANT_AUTOPILOT.plans, livePlans(LIVE_2026_12_01)), []);
});

test('the old $5/$20/$100 copy is reported as drift, plan by plan', () => {
  const old = [
    { name: 'Starter', monthlyUsd: 5, yearlyUsd: 54 },
    { name: 'Standard', monthlyUsd: 20, yearlyUsd: 216 },
    { name: 'Pro', monthlyUsd: 100, yearlyUsd: 1080 },
  ];
  const diffs = comparePlans(old, livePlans(LIVE_2026_12_01));
  assert.equal(diffs.length, 6);
  assert.ok(diffs.includes('Starter monthly: ours $5, live $10'));
});

test('a plan added or dropped on the pricing page is reported', () => {
  const live = livePlans(page([offer('Starter', 10, 108), offer('Standard', 29, 313), offer('Team', 59, 637)]));
  const diffs = comparePlans(GRANT_AUTOPILOT.plans, live);
  assert.ok(diffs.some((d) => d.startsWith('Pro: on our page')));
  assert.ok(diffs.some((d) => d.startsWith('Team: offered on the pricing page')));
});

test('a page with no offers yields no plans (the CLI exits 2, not "no drift")', () => {
  assert.deepEqual(livePlans('<html><body>maintenance</body></html>'), []);
});
