// node --test store/js/product.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalog } from '../lib/catalog.mjs';
import { cost, price, cents } from '../lib/pricing.mjs';
import {
  parseQuery, configToQuery, defaultOptions, normalizeConfig, quote, choiceDelta, routeList,
  productJsonLd, jsonLdText, provenanceLine, measurementsNeeded, mediaHTML, optionsHTML,
  coloursHTML, cartItem, formatRange, swatchFor, forPricing, breakdownHTML,
  fitBlockRange, fitBlockNoteHTML, setupLabel,
} from './product.js';

const raw = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const cat = loadCatalog(raw);
const env = cat.env;
const piece = cat.apparel[0];

test('parseQuery validates id and reads options', () => {
  const q = parseQuery('?id=DR-001&route=mtm_factory&qty=3&o.length=maxi&colour=Black');
  assert.equal(q.id, 'DR-001');
  assert.equal(q.qty, 3);
  assert.deepEqual(q.options, { length: 'maxi' });
  assert.equal(parseQuery('?id=<script>').id, '');
  assert.equal(parseQuery('?id=X&qty=999').qty, 99);
});

test('normalizeConfig drops unknown choices and routes', () => {
  const c = normalizeConfig(piece, { options: { length: 'nope', zzz: 'x' }, route: 'evil', colour: 'Nope', qty: 0 }, env);
  assert.deepEqual(c.options, defaultOptions(piece));
  assert.equal(c.route, 'mtm_factory');
  assert.equal(c.colour, piece.colourways[0]);
  assert.equal(c.qty, 1);
});

test('configToQuery round-trips and omits defaults', () => {
  const def = normalizeConfig(piece, {}, env);
  assert.equal(configToQuery(piece, def), `?id=${piece.id}`);
  const opt = piece.tailoringOptions[0];
  const other = opt.choices.find((c) => c.id !== opt.default).id;
  const cfg = normalizeConfig(piece, { options: { [opt.id]: other }, route: 'mtm_factory', qty: 2, colour: piece.colourways[1] }, env);
  const back = normalizeConfig(piece, parseQuery(configToQuery(piece, cfg)), env);
  assert.deepEqual(back, cfg);
});

test('quote matches pricing.mjs for the default configuration', () => {
  const cfg = normalizeConfig(piece, {}, env);
  const q = quote(piece, cfg, env, { markup: 0.5, depositPct: 0.3 });
  const [lo, hi] = price(cost(forPricing(piece), 'mtm_factory', { env, qty: 1 }), 0.5);
  assert.deepEqual(q.unit, [cents(lo), cents(hi)]);
  assert.deepEqual(q.deposit, [cents(lo * 0.3), cents(hi * 0.3)]);
  assert.deepEqual(q.leadWeeks, env.environments.mtm_factory.lead_time_weeks);
  const b = q.breakdown;
  assert.ok(Math.abs(b.cost[0] + b.margin[0] - q.unit[0]) < 0.02);
});

test('quantity scales the total and shares setup', () => {
  const one = quote(piece, normalizeConfig(piece, { qty: 1 }, env), env);
  const two = quote(piece, normalizeConfig(piece, { qty: 2 }, env), env);
  assert.ok(two.unit[0] < one.unit[0]);
  assert.ok(Math.abs(two.total[0] - two.unit[0] * 2) < 0.02);
});

test('choiceDelta is zero for the selected choice and signed otherwise', () => {
  const cfg = normalizeConfig(piece, {}, env);
  const opt = piece.tailoringOptions.find((o) => o.id === 'lining') || piece.tailoringOptions[0];
  assert.equal(choiceDelta(piece, cfg, env, opt.id, cfg.options[opt.id]), 0);
  if (opt.id === 'lining') assert.ok(choiceDelta(piece, cfg, env, 'lining', 'silk_habotai') > 0);
});

test('every catalogue piece prices on every route', () => {
  for (const p of cat.apparel) {
    for (const r of routeList(env)) {
      const q = quote(p, normalizeConfig(p, { route: r.id }, env), env);
      assert.ok(q && q.unit[0] > 0 && q.unit[1] >= q.unit[0], `${p.id} ${r.id}`);
    }
  }
});

test('JSON-LD is a Product with an estimated AggregateOffer and cannot break out of its tag', () => {
  const q = quote(piece, normalizeConfig(piece, {}, env), env);
  const ld = productJsonLd({ ...piece, name: 'x</script><b>' }, q, { url: 'https://example.test/p' });
  assert.equal(ld['@type'], 'Product');
  assert.equal(ld.offers['@type'], 'AggregateOffer');
  assert.equal(ld.offers.lowPrice, q.unit[0].toFixed(2));
  assert.equal(ld.offers.highPrice, q.unit[1].toFixed(2));
  assert.match(ld.offers.description, /estimate/i);
  assert.match(ld.description, /estimate/i);
  const text = jsonLdText(ld);
  assert.ok(!text.includes('</script'));
  assert.deepEqual(JSON.parse(text), ld);
});

test('provenance and measurements', () => {
  assert.match(provenanceLine(piece), /^Provenance: our own design/);
  assert.equal(provenanceLine({}), '');
  const garment = cat.apparel.find((p) => p.id === 'DR-001');
  const need = measurementsNeeded(garment, cat.measure);
  assert.ok(need.items.some((i) => i.id === 'height'));
  assert.ok(need.items.some((i) => i.id === 'bust'));
  assert.ok(need.extras.length > 0);
});

test('HTML fragments escape catalogue text and sanitise flats', () => {
  const evil = {
    ...piece,
    name: '<img src=x onerror=alert(1)>',
    colourways: ['"><script>alert(1)</script>'],
    tailoringOptions: [{ id: 'a"b', label: '<b>L</b>', default: 'x', choices: [{ id: 'x', label: '<i>X</i>' }] }],
    flats: { front: '<svg onload="alert(1)"><script>alert(1)</script><path d="M0 0"/></svg>', back: '' },
  };
  const media = mediaHTML(evil, null);
  assert.ok(!/onload|<script/i.test(media));
  assert.ok(media.includes('<path'));
  const cfg = normalizeConfig(evil, {}, env);
  const opts = optionsHTML(evil, cfg, env);
  assert.ok(!opts.includes('<b>') && !opts.includes('<i>'));
  assert.ok(!coloursHTML(evil, cfg).includes('<script>'));
});

test('AI images are labelled', () => {
  const images = { images: { [piece.id]: { product: { src: 'img/a.webp', alt: 'Dress' } } } };
  const html = mediaHTML(piece, images);
  assert.match(html, /class="ai-badge">AI visualisation</);
});

test('cart item, formatting, swatches, breakdown', () => {
  const cfg = normalizeConfig(piece, { qty: 2 }, env);
  assert.deepEqual(cartItem(piece, cfg), { kind: 'apparel', id: piece.id, options: cfg.options, colour: cfg.colour, qty: 2, route: 'mtm_factory' });
  assert.equal(formatRange([1000.4, 1000.2]), '$1,000');
  assert.equal(formatRange([10, 20]), '$10–$20');
  assert.equal(swatchFor('Ink navy'), '#1f2a44');
  assert.equal(swatchFor('Client-supplied print'), null);
  assert.match(breakdownHTML(quote(piece, cfg, env)), /estimate/);
});

test('fit block is shown once, at markup, only for garments; no toile per piece', () => {
  const fb = env.order_level.fit_block;
  const m = env.markup.default;
  const garment = cat.apparel.find((p) => fb.applies_to_categories.includes(p.category));
  assert.deepEqual(fitBlockRange(env, garment), [cents(fb.cost[0] * (1 + m)), cents(fb.cost[1] * (1 + m))]);
  const note = fitBlockNoteHTML(env, garment);
  assert.match(note, /first garment order/);
  assert.match(note, /estimate/);
  assert.match(note, /not added to each piece/);
  const shoe = cat.apparel.find((p) => p.category === 'shoe');
  if (shoe) assert.equal(fitBlockNoteHTML(env, shoe), '');
  assert.equal(fitBlockNoteHTML({}, garment), '');
  assert.equal(setupLabel({ qty: 1, route: 'mtm_factory' }), 'Pattern from your fit block');
  assert.match(setupLabel({ qty: 1, route: 'atelier_one_off' }), /fitting for this piece/);
  const cfg = normalizeConfig(garment, {}, env);
  assert.doesNotMatch(breakdownHTML(quote(garment, cfg, env)), /toile/);
});
