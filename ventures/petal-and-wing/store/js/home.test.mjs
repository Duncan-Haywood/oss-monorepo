import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalog } from '../lib/catalog.mjs';
import { cost, price, cents } from '../lib/pricing.mjs';
import * as H from './home.js';

const raw = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const cat = loadCatalog(raw);
const env = cat.env;
const html = readFileSync(new URL('../clothing.html', import.meta.url), 'utf8');

test('money formatting', () => {
  assert.equal(H.money(1234.5), '$1,235');
  assert.equal(H.moneyRange([420, 610.4]), '$420–$610');
  assert.equal(H.moneyRange([99.6, 100.2]), '$100');
  assert.equal(H.pct(0.3), '30%');
});

test('featured pieces span categories and are real catalogue pieces', () => {
  const f = H.pickFeatured(cat);
  assert.equal(f.length, Math.min(H.FEATURED_COUNT, cat.apparel.length));
  assert.equal(new Set(f.map((p) => p.id)).size, f.length);
  for (const p of f) assert.ok(cat.get(p.id));
  assert.ok(new Set(f.map((p) => p.category)).size >= Math.min(4, new Set(cat.apparel.map((p) => p.category)).size));
});

test('cost-plus example matches pricing.cost()/price() to the cent', () => {
  const ex = H.costPlusExample(cat, env);
  assert.ok(ex);
  const p = H.forPricing(cat.get(H.EXAMPLE_ID));
  const c = cost(p, H.EXAMPLE_ROUTE, { env, qty: 1 });
  assert.deepEqual(ex.unitCost, [cents(c.low.unit_cost), cents(c.high.unit_cost)]);
  const pr = price(c, env.markup.default, env);
  assert.deepEqual(ex.price, [cents(pr[0]), cents(pr[1])]);
  assert.ok(ex.priceLow[0] < ex.price[0] && ex.price[0] < ex.priceHigh[0]);
  const sumLo = ex.rows.reduce((s, r) => s + r.range[0], 0);
  assert.ok(Math.abs(sumLo - ex.unitCost[0]) < 0.05);
  assert.ok(Math.abs(ex.margin - 1 / 3) < 1e-9);
});

test('example HTML always says estimate and escapes text', () => {
  const ex = H.costPlusExample(cat, env);
  const out = H.exampleHTML({ ...ex, name: '<img src=x onerror=alert(1)>' });
  assert.match(out, /badge--estimate/);
  assert.match(out, /planning estimate/i);
  assert.doesNotMatch(out, /<img src=x/);
});

test('featured card escapes, shows estimate, and labels AI images', () => {
  const p = { ...cat.apparel[0], id: 'X"1', name: '<b>bad</b>' };
  const card = H.featuredCardHTML(p, env, null);
  assert.doesNotMatch(card, /<b>bad/);
  assert.match(card, /badge--estimate/);
  assert.match(card, /Flat sketch/);
  const images = { images: { [cat.apparel[0].id]: { product: { src: 'lookbook/a.png', alt: 'dress' } } } };
  const ai = H.featuredCardHTML(cat.apparel[0], env, images);
  assert.match(ai, /class="ai-badge">AI visualisation/);
});

test('lookbook teaser only uses AI images, each labelled', () => {
  assert.equal(H.lookbookItems(cat, { images: {} }).length, 0);
  const id = cat.apparel[1].id;
  const items = H.lookbookItems(cat, { images: { [id]: { model: { src: 'lookbook/m.png', alt: 'on a model' } } } });
  assert.equal(items.length, 1);
  const out = H.lookbookHTML(items);
  assert.match(out, /ai-badge/);
  assert.match(out, /alt="AI visualisation: on a model"/);
});

test('index.html: offer first, metadata, JSON-LD, no fake proof', () => {
  // Outfits lead (owner, 2026-12-01); the cost-plus offer is the first line under the heading.
  const h1 = html.match(/<h1>([\s\S]*?)<\/h1>/)[1].replace(/<\/?em>/g, '');
  assert.match(h1, /full outfits and jewelry/i);
  assert.match(html.match(/<p class="lede">([^<]+)<\/p>/)[1], /cost-plus/i);
  assert.match(html, /<meta name="description"/);
  assert.match(html, /property="og:title"/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const types = ld['@graph'].map((n) => n['@type']);
  assert.deepEqual(types.sort(), ['Organization', 'WebSite']);
  assert.match(html, /assets\/layout\.js/);
  assert.match(html, /js\/home\.js/);
  assert.doesNotMatch(html, /testimonial|review|as seen in|award|trusted by|\d+\+? (clients|customers)/i);
  assert.match(html, /AI visualisation/);
  for (const href of ['shop.html', 'plan.html', 'measure.html', 'lookbook.html']) assert.ok(html.includes(`href="${href}"`));
  assert.equal((html.match(/class="stepper__item"/g) || []).length, 5);
});
