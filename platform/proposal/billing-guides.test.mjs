import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRADES, apply, run, section } from './billing-guides.mjs';

const VENTURES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'ventures');
// PayApps keeps a `from` only in this shape (ventures/payapps/apps/payapps/src/shared/signup-source.ts).
const SOURCE_SHAPE = /^[a-z0-9][a-z0-9._/-]{0,79}$/;

test('every mapped calculator and guide exists', () => {
  for (const [slug, [, page]] of Object.entries(TRADES)) {
    assert.ok(existsSync(join(VENTURES, slug, 'index.html')), slug);
    assert.ok(existsSync(join(VENTURES, 'pay-app-guides', page)), page);
    assert.match(slug, SOURCE_SHAPE);
  }
});

test('every mapped calculator carries its current section', () => {
  const stale = run({ check: true, log: () => {} });
  assert.deepEqual(stale, [], 'run: node platform/proposal/billing-guides.mjs');
});

test('the section sits inside main, after the proposal section, once', () => {
  for (const slug of Object.keys(TRADES)) {
    const html = readFileSync(join(VENTURES, slug, 'index.html'), 'utf8');
    const at = html.indexOf('<section id="subBilling">');
    assert.equal(html.split('<section id="subBilling">').length, 2, slug);
    assert.ok(at > html.indexOf('<section id="proposalSection"'), slug);
    assert.ok(at > html.indexOf('<main'), slug);
    assert.ok(at < html.indexOf('</main>'), `${slug}: outside main, so it would print on the proposal`);
    assert.ok(html.includes(`from=${slug}"`), slug);
  }
});

test('apply inserts after the proposal section, then replaces in place', () => {
  const page = '<main><section id="proposalSection"><p>x</p></section>\n<section id="faq"></section></main>';
  const one = apply(page, section('a-bid-calculator', 'roofing', 'r.html', 'R & co'));
  assert.ok(one.indexOf('subBilling') > one.indexOf('</section>'));
  assert.ok(one.indexOf('subBilling') < one.indexOf('id="faq"'));
  assert.ok(one.includes('R &amp; co'));
  const two = apply(one, section('a-bid-calculator', 'paving', 'p.html', 'P'));
  assert.equal(two.split('billing-guide:begin').length, 2);
  assert.ok(two.includes('Doing paving as') && !two.includes('Doing roofing as'));
  assert.equal(apply(two, section('a-bid-calculator', 'paving', 'p.html', 'P')), two);
});

test('apply refuses a page without a proposal section', () => {
  assert.throws(() => apply('<main></main>', 'x'), /no proposal section/);
});
