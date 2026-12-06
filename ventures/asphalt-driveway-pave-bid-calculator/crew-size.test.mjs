// Quality audit 2026-11-12, defect 0: the page had no crew size, so its
// default wage priced every driveway as one person's work, and the pricing
// article's dollar figures were typed from that. These read the page's own
// <input> defaults and recompute the article's headline figures from calc.mjs,
// so a later change to a default cannot leave the article quietly wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateBid, compareMethods, suggestedMethodKit, JOB_PRESETS } from './calc.mjs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const article = readFileSync(new URL('./how-much-to-charge-to-pave-a-driveway.html', import.meta.url), 'utf8');

function inputDefault(id) {
  const tag = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`));
  assert.ok(tag, `no <input id="${id}">`);
  const value = tag[0].match(/value="([^"]*)"/);
  assert.ok(value, `<input id="${id}"> has no default value`);
  return Number(value[1]);
}

const PAGE_RATES = Object.fromEntries(
  ['hourlyWage', 'crewSize', 'burdenRate', 'travelAndEquipment', 'overheadRate', 'targetMargin', 'hoursTrip', 'siteHours', 'permitFee']
    .map((id) => [id, inputDefault(id)]),
);

const dollars = (value) => `$${Math.round(value).toLocaleString('en-US')}`;

test('the page has a crew-size field, carried in bid links, defaulting to a real crew', () => {
  assert.ok(PAGE_RATES.crewSize >= 3, `a default crew of ${PAGE_RATES.crewSize} prices a paving job as one or two people's work`);
  assert.match(html, /'hourlyWage','crewSize'/, 'crewSize is not in FIELD_IDS, so it is not read, saved or carried in a link');
  assert.match(html, /Hourly wage per hand/);
  assert.match(html, /!\('crewSize' in restored\.values\)\) restored\.values\.crewSize = 1/,
    'a bid saved before the crew field must reopen at a crew of one, not jump by the new default');
});

test('the pricing article quotes what the calculator returns at the page defaults', () => {
  const priced = JOB_PRESETS.map((job) => calculateBid({ ...job, ...PAGE_RATES, ...suggestedMethodKit(job.method) }));
  for (const [index, bid] of priced.entries()) {
    assert.ok(article.includes(dollars(bid.price)), `article is missing "${JOB_PRESETS[index].label}" at ${dollars(bid.price)}`);
  }
  assert.ok(article.includes(`$${priced[0].pricePerSqFt.toFixed(2)}`), 'article is missing the overlay price per square foot');
  assert.ok(article.includes(`walk-away ${dollars(priced[0].breakEvenPrice)}`), 'article is missing the overlay walk-away price');
  for (const index of [0, 2]) {
    for (const row of compareMethods({ ...JOB_PRESETS[index], ...PAGE_RATES })) {
      assert.ok(article.includes(dollars(row.price)), `article is missing the ${row.method} price ${dollars(row.price)} for "${JOB_PRESETS[index].label}"`);
    }
  }
});
