import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalog } from '../lib/catalog.mjs';
import { cost, price, cents } from '../lib/pricing.mjs';
import * as pp from './pricing-page.js';

const raw = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const cat = loadCatalog(raw);
const env = cat.env;
const config = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));

const stripTags = (h) => { let prev; do { prev = h; h = h.replace(/<[^>]*>/g, ''); } while (h !== prev); return h; };

test('margin and multiple', () => {
  assert.equal(pp.marginOf(0.5).toFixed(4), '0.3333');
  assert.equal(pp.marginOf(0.4).toFixed(4), '0.2857');
  assert.equal(pp.marginOf(0.6).toFixed(4), '0.3750');
  assert.equal(pp.multipleOf(0.6), 1.6);
  assert.ok(Number.isNaN(pp.marginOf(-1)));
  assert.equal(pp.pct(0.5), '50%');
  assert.equal(pp.pct(1 / 3), '33.3%');
});

test('markup choices from config, env, fallback', () => {
  assert.deepEqual(pp.markupChoices(config, env), [0.4, 0.5, 0.6]);
  assert.deepEqual(pp.markupChoices({}, env), [0.4, 0.5, 0.6]);
  assert.deepEqual(pp.markupChoices({}, null), [0.4, 0.5, 0.6]);
  assert.deepEqual(pp.markupChoices({ markupRange: [0.3, 0.7] }, null), [0.3, 0.5, 0.7]);
  assert.deepEqual(pp.markupChoices({ markupRange: [0.7, 0.3] }, null), [0.4, 0.5, 0.6]);
});

test('query round trip and normalisation', () => {
  const q = pp.parseQuery('?id=DR-001&route=atelier_one_off&qty=3&m=60');
  assert.deepEqual(q, { id: 'DR-001', route: 'atelier_one_off', qty: 3, markup: 0.6 });
  assert.equal(pp.stateToQuery(q), '?id=DR-001&route=atelier_one_off&qty=3&m=60');
  // the default route is left out of the query
  assert.equal(pp.stateToQuery({ ...q, route: 'mtm_factory' }), '?id=DR-001&qty=3&m=60');
  const bad = pp.parseQuery('?id=<script>&route=nope&qty=-4');
  assert.deepEqual(bad, { id: '', route: '', qty: 1, markup: null });
  const s = pp.normalizeState(bad, cat, [0.4, 0.5, 0.6]);
  assert.equal(s.id, cat.apparel[0].id);
  assert.equal(s.route, 'mtm_factory');
  assert.equal(s.markup, 0.5);
  assert.equal(pp.normalizeState({ ...q, markup: 0.58 }, cat, [0.4, 0.5, 0.6]).markup, 0.6);
  assert.equal(pp.clampQty(10_000), pp.MAX_QTY);
});

test('explain matches pricing.mjs for every piece and route', () => {
  for (const p of cat.apparel) {
    for (const r of pp.routeIds(env)) {
      const x = pp.explain(p, r, 1, env, [0.4, 0.5, 0.6]);
      assert.ok(x, `${p.id} ${r}`);
      const c = cost(pp.forPricing(p), r, { env, qty: 1 });
      assert.deepEqual(x.cost, [cents(c.low.unit_cost), cents(c.high.unit_cost)]);
      const pr = price(c, 0.5);
      assert.deepEqual(x.prices[1].price, [cents(pr[0]), cents(pr[1])]);
      // parts add up to the cost (to rounding)
      for (const i of [0, 1]) {
        const sum = x.materials[i] + x.trims[i] + x.labour[i] + x.overhead[i] + x.setup[i] + x.freight[i];
        assert.ok(Math.abs(sum - x.cost[i]) < 0.05, `${p.id} ${r} sum`);
        assert.ok(x.cost[i] > 0);
      }
      assert.ok(x.prices[0].price[0] < x.prices[2].price[0]);
    }
  }
});

test('setup is shared across quantity; bulk uses the minimum run', () => {
  const p = cat.apparel[0];
  const one = pp.explain(p, 'atelier_one_off', 1, env);
  const four = pp.explain(p, 'atelier_one_off', 4, env);
  assert.ok(Math.abs(four.setup[0] - one.setup[0] / 4) < 0.01);
  const b1 = pp.explain(p, 'bulk_factory', 1, env);
  const b10 = pp.explain(p, 'bulk_factory', 10, env);
  assert.deepEqual(b1.setup, b10.setup);
  assert.equal(pp.explain(p, 'nope', 1, env), null);
  assert.equal(pp.explain(null, 'atelier_one_off', 1, env), null);
});

test('cost shares sum to one', () => {
  const sh = pp.costShares(pp.explain(cat.apparel[0], 'mtm_factory', 1, env));
  assert.equal(sh.length, 5);
  assert.ok(Math.abs(sh.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
});

test('worked example', () => {
  const w = pp.workedExample(100, [0.4, 0.5, 0.6]);
  assert.deepEqual(w.map((r) => Math.round(r.price)), [140, 150, 160]);
  assert.ok(pp.workedExampleHTML([0.4, 0.5, 0.6]).includes('$150'));
});

test('HTML escapes catalogue text and labels estimates', () => {
  const evil = { ...cat.apparel[0], id: 'X-1', name: '<img src=x onerror=alert(1)>', category: '<b>' };
  const html = pp.pieceOptionsHTML({ apparel: [evil] }, 'X-1');
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes(' selected'));
  const x = pp.explain(cat.apparel[0], 'atelier_one_off', 1, env);
  const t = pp.breakdownHTML(x, 0.5);
  assert.match(t, /estimate/i);
  assert.match(t, /Our cost to make it/);
  assert.match(t, /cost \+ 50%/);
  assert.match(pp.compareHTML(x, 0.6), /shown/);
  assert.match(pp.breakdownHTML(null, 0.5), /quote/);
  assert.match(pp.routeAssumptionsHTML(env), /\$45–\$75\/hour/);
  assert.match(pp.routesHTML(env, 'mtm_factory'), /value="mtm_factory" checked/);
  assert.match(pp.markupsHTML([0.4, 0.5, 0.6], 0.4), /value="0.4" checked/);
  assert.equal(pp.productLink({ id: 'DR-001', route: 'atelier_one_off', qty: 2 }), 'product.html?id=DR-001&route=atelier_one_off&qty=2');
  assert.equal(pp.productLink({ id: 'DR-001', route: 'mtm_factory', qty: 2 }), 'product.html?id=DR-001&qty=2', 'the default route is left out');
});

test('page carries the estimate wording, no competitor figures, and the ids the script needs', () => {
  const html = readFileSync(new URL('../pricing.html', import.meta.url), 'utf8');
  const src = readFileSync(new URL('./pricing-page.js', import.meta.url), 'utf8');
  for (const id of [...src.matchAll(/\$\('#([a-z0-9-]+)'\)/g)].map((m) => m[1])) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.match(html, /planning estimates/i);
  assert.match(html, /assets\/layout\.js/);
  assert.match(html, /name="viewport"/);
  assert.ok(!/<script[^>]+src="https?:/.test(html), 'no CDN scripts');
  // No numeric claims about other retailers: the comparison section has no digits.
  const retail = html.split('id="pp-retail-h"')[1].split('</section>')[0];
  assert.ok(!/\d/.test(stripTags(retail).replace(/40 to 60%/, '')), 'retail comparison must stay in general words');
});

test('order-level charges: fit block once per client, batch setup per factory order', () => {
  const fb = env.order_level.fit_block;
  const garment = cat.apparel.find((p) => fb.applies_to_categories.includes(p.category));
  const h = pp.orderChargesHTML(env, garment, 'mtm_factory', 0.5);
  assert.match(h, /Fit block, once per client/);
  assert.match(h, /first garment order only/);
  assert.match(h, /Batch setup/);
  assert.match(h, /estimates/);
  assert.ok(h.includes(pp.formatRange([fb.cost[0] * 1.5, fb.cost[1] * 1.5])), 'fit block shown at the store markup');
  assert.doesNotMatch(pp.orderChargesHTML(env, garment, 'atelier_one_off', 0.5), /Batch setup/);
  const shoe = cat.apparel.find((p) => p.category === 'shoe');
  if (shoe) assert.doesNotMatch(pp.orderChargesHTML(env, shoe, 'mtm_factory', 0.5), /Fit block/);
  assert.equal(pp.orderChargesHTML({}, garment, 'mtm_factory', 0.5), '');
});
