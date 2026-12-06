import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStorage, STORAGE_KEY } from '../lib/cart.mjs';
import * as L from './layout.js';

test('nav has the agreed items in order', () => {
  assert.deepEqual(L.NAV.map((n) => n.label),
    ['Jewelry', 'Clothing', 'Plan a wardrobe', 'Measure', 'How it works', 'Pricing', 'Lookbook', 'Cart']);
});

test('currentKey from path and data-page', () => {
  assert.equal(L.currentKey('/store/'), 'jewelry');
  assert.equal(L.currentKey('/store/index.html'), 'jewelry');
  assert.equal(L.currentKey('/jewelry.html?x=1'), 'jewelry');
  assert.equal(L.currentKey('/how-it-works'), 'how');
  assert.equal(L.currentKey('/faq.html'), '');
  assert.equal(L.currentKey('/faq.html', 'pricing'), 'pricing');
  assert.equal(L.currentKey('/cart.html', 'bogus'), 'cart');
});

test('header marks exactly the current page and shows the cart count', () => {
  const h = L.headerHTML('measure', 3);
  assert.equal((h.match(/aria-current="page"/g) || []).length, 1);
  assert.match(h, /href="measure.html" aria-current="page"/);
  assert.match(h, /Petal &amp; Wing/);
  assert.match(h, /data-pw-cart-count[^>]*>3</);
});

test('cartCount reads stored lines and survives bad data', () => {
  const s = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ v: 1, lines: [{ kind: 'apparel', id: 'a', qty: 2 }, { kind: 'jewelry', id: 'r', qty: 1 }] }) });
  assert.equal(L.cartCount(s), 3);
  assert.equal(L.cartCount(memoryStorage({ [STORAGE_KEY]: '{bad' })), 0);
  assert.equal(L.cartCount(null), 0);
});

test('footer carries disclaimer, privacy line and links', () => {
  const f = L.footerHTML(true, false);
  assert.ok(f.includes('Not professional tailoring, legal or financial advice. Prices and lead times are planning estimates until confirmed in writing.'));
  assert.match(f, /local-first/);
  for (const href of ['faq.html', 'terms.html', 'privacy.html', 'privacy.html#usage']) assert.ok(f.includes(`href="${href}"`), href);
  assert.match(f, /Turn off/);
  assert.match(L.footerHTML(false, false), /Turn on/);
  assert.doesNotMatch(L.footerHTML(false, true), /data-pw-usage>/);
});
