import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from './engine.mjs';

// Quality audit 2026-11-30 (portfolio/quality/audits/2026-11-30-changepoint-detector.json):
// the figure beside each change is the largest single-point Bayesian change probability
// within 3 points, not the probability summed over that window. An independent unpruned
// BOCPD (Adams & MacKay 2007) gives 0.786 at 1899 on the Nile and 0.925 summed over 25..31.
const nile = () => analyze({ csv: readFileSync(new URL('./data/nile.csv', import.meta.url), 'utf8') });

test('Nile: the window figure is the peak (0.786), not the window sum (0.925)', () => {
  const c = nile().pelt.changepoints[0];
  assert.ok(Math.abs(c.bocpdProbWithin3 - 0.786) < 0.001, String(c.bocpdProbWithin3));
});

test('the summary says the figure is a peak, not the sum', () => {
  const s = nile().summary;
  assert.equal(typeof s, 'string');
  assert.doesNotMatch(s, /% probability on a change within 3 points/);
  assert.match(s, /single most likely point within 3 points/);
});
