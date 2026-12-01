// Checks makers.example.json against the rules in README.md that matter for
// a public repository: placeholders only, no prices or contacts, and keys
// that line up with environments.json, the piece library and the checklist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(readFileSync(join(here, p), 'utf8'));
const schema = read('makers.schema.json');
const reg = read('makers.example.json');
const envs = read('../environments.json').environments;
const readme = readFileSync(join(here, 'README.md'), 'utf8');
const CRITERIA = schema.properties.scorecard_weights.required;

/** Weighted score out of 100, rescaled over the criteria that were scored. */
export function weightedScore(scores, weights) {
  let got = 0, used = 0, total = 0;
  for (const k of CRITERIA) {
    total += weights[k];
    if (scores[k] == null) continue;
    got += (scores[k] / 5) * weights[k];
    used += weights[k];
  }
  return { score: used ? Math.round((got / used) * 100) : null, coverage: used / total };
}

test('scorecard weights cover every criterion and sum to 100', () => {
  assert.deepEqual(Object.keys(reg.scorecard_weights).sort(), [...CRITERIA].sort());
  assert.equal(Object.values(reg.scorecard_weights).reduce((a, b) => a + b, 0), 100);
});

test('every example maker is a placeholder with no price or contact', () => {
  const ids = new Set();
  for (const m of reg.makers) {
    assert.match(m.id, /^MK-\d{3}$/);
    assert.ok(!ids.has(m.id), `duplicate ${m.id}`); ids.add(m.id);
    assert.equal(m.placeholder, true, m.id);
    assert.match(m.name, /^Example /, m.id);
    assert.notEqual(m.status, 'approved', m.id);
    assert.equal(m.contact ?? '', '', `${m.id} must not carry a contact`);
    for (const k of ['moq_per_style', 'sample_cost', 'setup_per_style', 'labour_rate_per_min', 'lead_time_weeks']) {
      assert.equal(m.terms[k] ?? null, null, `${m.id}.terms.${k} must stay null in the example`);
    }
    assert.equal((m.terms.cmt_unit_quotes ?? []).length, 0, m.id);
    for (const s of m.samples) assert.equal(s.cost, null, `${m.id} sample cost`);
    assert.doesNotMatch(JSON.stringify(m), /[$€£]\s?\d|@[a-z0-9-]+\.[a-z]|https?:\/\//i, `${m.id} looks like it holds a price, email or URL`);
  }
});

test('routes, categories and sample pieces exist', () => {
  const cats = schema.$defs.category.enum;
  for (const m of reg.makers) {
    for (const r of m.routes) assert.ok(envs[r], `${m.id}: unknown route ${r}`);
    for (const c of m.categories) assert.ok(cats.includes(c), `${m.id}: ${c}`);
    for (const s of m.samples) assert.ok(existsSync(join(here, '../pieces', `${s.piece_id}.json`)), `${m.id}: no piece ${s.piece_id}`);
  }
});

test('vetting keys are V1..V14 and each is documented in the README', () => {
  for (let i = 1; i <= 14; i++) assert.match(readme, new RegExp(`^\\| V${i} \\|`, 'm'), `README lacks V${i}`);
  for (const m of reg.makers) {
    for (const k of Object.keys(m.vetting)) assert.match(k, /^V([1-9]|1[0-4])$/, `${m.id}: ${k}`);
  }
});

test('scores are null or integers 0..5, and the weighted score rescales', () => {
  for (const m of reg.makers) {
    assert.deepEqual(Object.keys(m.scores).sort(), [...CRITERIA].sort(), m.id);
    for (const v of Object.values(m.scores)) assert.ok(v === null || (Number.isInteger(v) && v >= 0 && v <= 5));
  }
  const all5 = Object.fromEntries(CRITERIA.map((k) => [k, 5]));
  assert.deepEqual(weightedScore(all5, reg.scorecard_weights), { score: 100, coverage: 1 });
  const none = Object.fromEntries(CRITERIA.map((k) => [k, null]));
  assert.equal(weightedScore(none, reg.scorecard_weights).score, null);
  const a = weightedScore(reg.makers[0].scores, reg.scorecard_weights);
  assert.ok(a.score > 0 && a.score <= 100 && a.coverage < 1);
});
