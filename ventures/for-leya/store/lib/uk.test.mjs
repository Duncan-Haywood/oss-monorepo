import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as U from './uk.mjs';

test('UK ring sizes and US conversion (approximate, by inside diameter)', () => {
  assert.equal(U.ukIndex('A'), 0);
  assert.equal(U.ukIndex('L½'), 11.5);
  assert.ok(Number.isNaN(U.ukIndex('AA')));
  assert.equal(U.ukDiameter('A'), 12.04);
  assert.equal(U.ukDiameter('Z'), 21.68);
  // Common charts put UK L½ at about US 6 and UK N at about US 6.75-7.
  assert.equal(U.usToUk(6), 'L½');
  assert.ok(Math.abs(U.ukToUs('N') - 6.75) <= 0.25);
  assert.ok(Math.abs(U.ukToUs('P') - 7.75) <= 0.25);
  assert.equal(U.usToUk('x'), '');
  const sizes = U.ukSizes('F', 'H');
  assert.deepEqual(sizes, ['F', 'F½', 'G', 'G½', 'H']);
  assert.equal(U.ukFromCircumference(Math.PI * U.ukDiameter('M')), 'M');
  assert.equal(U.ukFromCircumference(0), '');
});

test('pounds at the planning rate', () => {
  assert.equal(U.toGbp(100, 0.8), 80);
  assert.equal(U.toGbp(100.4, 0.8), 81);
  assert.ok(Number.isNaN(U.toGbp(100, 0)));
  assert.equal(U.formatGbp(1234), '£1,234');
  assert.equal(U.displayMoney(100, { currency: 'GBP', gbpPerUsd: 0.8 }), '£80');
  assert.equal(U.displayMoney(100, { currency: 'USD' }), '$100');
  assert.equal(U.displayMoney(100, { currency: 'GBP' }), '$100');
});

test('hallmarking thresholds (Hallmarking Act 1973)', () => {
  assert.deepEqual(U.needsHallmark('silver', 7.5), { needed: false, group: 'silver', exemptBelowG: 7.78 });
  assert.equal(U.needsHallmark('silver', 7.78).needed, true);
  assert.equal(U.needsHallmark('gold14_yellow', 1.2).needed, true);
  assert.equal(U.needsHallmark('gold14_yellow', 0.9).needed, false);
  assert.equal(U.needsHallmark('vermeil_yellow', 9, { plated: true }).group, 'silver');
  assert.equal(U.needsHallmark('mystery', 9).needed, null);
});

test('cancellation: 14 days unless personalised', () => {
  assert.equal(U.cancellation({ options: {} }).days, 14);
  assert.equal(U.cancellation({ options: { engraving: 'L ♥ D' } }).days, 0);
  assert.equal(U.cancellation({ options: { engraving: '  ' } }).days, 14);
  assert.equal(U.cancellation({ options: { customSize: true } }).rule, 'personalised');
});

test('engraving is cleaned and capped', () => {
  assert.equal(U.cleanEngraving('<b>Leya</b> ♥ 2026!'), 'bLeyab ♥ 2026');
  assert.equal(U.cleanEngraving('x'.repeat(40)).length, U.ENGRAVING_MAX);
});
