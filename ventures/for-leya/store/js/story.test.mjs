import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../lib/reinvest.mjs';
import * as S from './story.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('the committed ledger is valid and holds real entries only', () => {
  const ledger = JSON.parse(read('../data/reinvest.json'));
  assert.deepEqual(R.ledgerProblems(ledger), []);
  assert.ok(ledger.updated);
});

test('summarize: empty ledger', () => {
  const s = R.summarize({ entries: [] });
  assert.equal(s.empty, true);
  assert.equal(s.marginIn, 0);
  assert.equal(s.held, 0);
  assert.match(S.entriesHTML(s), /No sales yet/);
});

test('summarize: totals, counts, newest first, invalid skipped', () => {
  const s = R.summarize({ entries: [
    { date: '2027-01-02', kind: 'sale', amount: 300.5, label: 'Dress' },
    { date: '2027-01-05', kind: 'sale', amount: 200, label: 'Ring' },
    { date: '2027-01-10', kind: 'design', amount: 120, label: 'New coat spec' },
    { date: '2027-01-20', kind: 'wardrobe', amount: 250, label: 'Silk dress for Leya' },
    { date: 'bad', kind: 'sale', amount: 999, label: 'x' },
    { date: '2027-01-21', kind: 'gift', amount: 1, label: 'x' },
  ] });
  assert.equal(s.sales, 2);
  assert.equal(s.marginIn, 500.5);
  assert.equal(s.designsFunded, 1);
  assert.equal(s.wardrobePieces, 1);
  assert.equal(s.held, 130.5);
  assert.equal(s.recent[0].date, '2027-01-20');
  const html = S.entriesHTML(s);
  assert.match(html, /Silk dress for Leya/);
  assert.match(html, /\$130\.50 is held/);
  assert.match(S.totalsHTML(s), /Margin from 2 sales/);
});

test('validation catches bad entries and splits', () => {
  assert.ok(R.entryProblems({ date: '2027-01-01', kind: 'sale', amount: -1, label: 'a' }).length);
  assert.ok(R.ledgerProblems({ entries: 'x' }).length);
  assert.ok(R.ledgerProblems({ entries: [], split: { design: 0.5, wardrobe: 0.6 } }).length);
  assert.deepEqual(R.ledgerProblems({ entries: [], split: { design: 0.6, wardrobe: 0.4 } }), []);
  assert.equal(R.splitSentence(null), null);
  assert.match(R.splitSentence({ design: 0.6, wardrobe: 0.4 }), /60% .* 40%/);
});

test('labels are escaped', () => {
  const s = R.summarize({ entries: [{ date: '2027-01-01', kind: 'sale', amount: 1, label: '<img src=x onerror=alert(1)>' }] });
  assert.doesNotMatch(S.entriesHTML(s), /<img/);
});

test('library sentence', () => {
  assert.equal(S.librarySentence({ apparel: [1, 2], jewelry: [1] }), '2 clothing designs and 1 jewelry design');
  assert.equal(S.librarySentence({ apparel: [], jewelry: [] }), null);
});

test('story page carries the disclaimer, the honest-claims note and no social proof', () => {
  const html = read('../story.html');
  assert.match(html, /planning estimates until/);
  assert.match(html, /We are new/);
  assert.doesNotMatch(html, /testimonial"|★|5 stars|as seen in/i);
  assert.match(html, /js\/story\.js/);
});
