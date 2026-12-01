// The site-wide Refund Policy and Pricing pages (paid-products-legal.mjs):
// what they summarise must be what each product's own refund document says,
// and the links must point at pages the build wrote.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { legalDocuments, LEGAL_OPERATOR } from './legal-pages.mjs';
import {
  PAID_PRODUCTS, paidProductDocuments, PRICING_PATH, REFUND_TERMS, REFUNDS_PATH, refundSourceText, resolvePaidProducts,
} from './paid-products-legal.mjs';

const flat = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every paid product\'s own refund document says what /refunds/ summarises', () => {
  for (const product of PAID_PRODUCTS) {
    const text = flat(refundSourceText(product)).replace(/\*\*/g, '').replace(/–/g, ' to ');
    for (const phrase of REFUND_TERMS[product.kind]) {
      assert.ok(text.includes(phrase), `${product.source} no longer says "${phrase}"; update paid-products-legal.mjs with it`);
    }
    assert.ok(text.includes(LEGAL_OPERATOR.name), `${product.source} does not name ${LEGAL_OPERATOR.name}`);
    assert.ok(text.includes(LEGAL_OPERATOR.email), `${product.source} does not give ${LEGAL_OPERATOR.email}`);
  }
});

test('resolvePaidProducts links only pages the build wrote, in either served spelling', () => {
  const out = mkdtempSync(path.join(tmpdir(), 'paid-legal-'));
  try {
    const page = (rel) => { mkdirSync(path.dirname(path.join(out, rel)), { recursive: true }); writeFileSync(path.join(out, rel), '<!doctype html>'); };
    page('payapps/index.html'); page('payapps/pricing.html'); page('payapps/refunds.html'); page('payapps/terms.html');
    page('cmmc/index.html'); page('cmmc/pricing/index.html');
    page('residential-takeoff/index.html'); page('residential-takeoff/refunds.html');
    const got = Object.fromEntries(resolvePaidProducts(out).map((p) => [p.dir, p]));
    assert.deepEqual(Object.keys(got).sort(), ['cmmc', 'payapps', 'residential-takeoff'], 'a product whose site was not built is left out');
    assert.equal(got.payapps.pricing, 'payapps/pricing');
    assert.equal(got.payapps.refunds, 'payapps/refunds');
    assert.equal(got.cmmc.pricing, 'cmmc/pricing/');
    assert.equal(got.cmmc.refunds, 'https://cmmc.marisstella.app/legal/refunds', 'no page of its own yet: the app\'s policy');
    assert.equal(got.cmmc.terms, null);
    assert.equal(got['residential-takeoff'].pricing, 'residential-takeoff/', 'priced on its app page');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('the pages carry the operator, Paddle, the 30 days and one row per product', () => {
  const products = [
    { ...PAID_PRODUCTS[0], home: 'payapps/', pricing: 'payapps/pricing', refunds: 'payapps/refunds', terms: 'payapps/terms' },
    { ...PAID_PRODUCTS.find((p) => p.kind === 'one-off'), home: 'residential-takeoff/', pricing: null, refunds: 'residential-takeoff/refunds', terms: null },
  ];
  const docs = paidProductDocuments({ toRoot: '../', products });
  assert.equal(docs.refunds.path, REFUNDS_PATH);
  assert.equal(docs.pricing.path, PRICING_PATH);
  const refunds = flat(docs.refunds.body);
  for (const s of [LEGAL_OPERATOR.name, 'Paddle', 'merchant of record', 'full refund within 30 days of your first paid subscription payment', 'full refund within 30 days of purchase', '5 to 10 business days']) {
    assert.ok(refunds.includes(s), `/refunds/ lacks "${s}"`);
  }
  assert.match(docs.refunds.body, /href="\.\.\/payapps\/refunds"/);
  assert.match(docs.pricing.body, /href="\.\.\/payapps\/pricing"/);
  assert.match(docs.pricing.body, /href="\.\.\/refunds\/"/);
  assert.doesNotMatch(docs.pricing.body, /[$€]\s?\d/, 'prices live on each product\'s own page only');
  // A missing page is a dash, never a link to nowhere.
  assert.doesNotMatch(docs.pricing.body, /href="\.\.\/null"/);
  assert.equal((docs.refunds.body.match(/<tr><td>/g) || []).length, 2);
});

test('the site Terms of Use point at the Refund Policy and Pricing', () => {
  const terms = legalDocuments({ toRoot: '../' }).terms.body;
  assert.match(terms, /href="\.\.\/refunds\/"/);
  assert.match(terms, /href="\.\.\/pricing\/"/);
});
