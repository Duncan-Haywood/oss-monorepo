import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  xmlEsc, normBase, resolveBase, sitemapXml, merchantFeed, robotsTxt, buildSeo,
  fromPrice, leadWeeks, PLACEHOLDER_BASE, PRIVATE_PAGES, PUBLIC_PAGES, productPath,
} from './build-seo.mjs';
import { loadCatalog } from './lib/catalog.mjs';
import { piecePrice } from './js/shop.js';

const STORE = dirname(fileURLToPath(import.meta.url));
const realCat = () => loadCatalog(readFileSync(join(STORE, 'data', 'catalog.json'), 'utf8'));
const NOW = new Date('2026-12-01T12:00:00Z');
const BASE = 'https://shop.test/';

test('xmlEsc escapes markup and drops forbidden control chars', () => {
  assert.equal(xmlEsc(`<a href="x">&'</a>\u0001`), '&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
  assert.equal(xmlEsc(null), '');
});

test('normBase and resolveBase', () => {
  assert.equal(normBase('https://a.test/shop'), 'https://a.test/shop/');
  assert.equal(normBase('https://a.test/?x=1#y'), 'https://a.test/');
  assert.throws(() => normBase('javascript:alert(1)'));
  assert.deepEqual(resolveBase({}), { base: PLACEHOLDER_BASE, placeholder: true });
  assert.equal(resolveBase({ argv: ['--base-url', 'https://x.test'] }).base, 'https://x.test/');
  assert.equal(resolveBase({ argv: ['--base-url=https://y.test'] }).base, 'https://y.test/');
  assert.equal(resolveBase({ env: { PW_SITE_URL: 'https://e.test' }, config: { siteUrl: 'https://c.test' } }).base, 'https://e.test/');
  assert.equal(resolveBase({ config: { siteUrl: 'https://c.test' } }).placeholder, false);
});

test('sitemap lists public pages and every apparel piece, none of the private pages', () => {
  const cat = realCat();
  const xml = sitemapXml(cat, { base: BASE, lastmod: '2026-12-01' });
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/shop\.test\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/shop\.test\/pricing\.html<\/loc>/);
  for (const f of PRIVATE_PAGES) assert.ok(!xml.includes(f), f);
  const locs = xml.match(/<loc>/g).length;
  // Jewelry pieces are cards on jewelry.html (a public page), not URLs of their own.
  assert.equal(locs, PUBLIC_PAGES.length + cat.apparel.length);
  const first = cat.apparel[0];
  assert.ok(xml.includes(`<loc>${BASE}product.html?id=${encodeURIComponent(first.id)}</loc>`));
});

test('product paths escape ids; jewelry links to its card on jewelry.html', () => {
  assert.equal(productPath({ id: 'a b&c', kind: 'apparel' }), 'product.html?id=a%20b%26c');
  // product.html serves apparel only: a jewelry link there showed "We couldn't find that piece".
  assert.equal(productPath({ id: 'R1', kind: 'jewelry' }), 'jewelry.html#R1');
  const xml = sitemapXml({ apparel: [], jewelry: [{ id: 'R1', kind: 'jewelry' }] }, { base: BASE, pages: [] });
  assert.ok(!xml.includes('R1'));
});

test('feed links each jewelry piece to its card and its CAD render', () => {
  const cat = realCat();
  const { xml } = merchantFeed(cat, { base: BASE, now: NOW });
  const withImage = cat.jewelry.find((p) => p.image);
  assert.ok(withImage, 'the built catalogue carries jewelry renders');
  const item = xml.split('<item>').find((x) => x.includes(`<g:id>${withImage.id}</g:id>`));
  assert.ok(item.includes(`<g:link>${BASE}jewelry.html#${withImage.id}</g:link>`));
  assert.ok(item.includes(`<g:image_link>${BASE}${withImage.image}</g:image_link>`));
  assert.ok(item.includes('(made to order)'));
});

test('feed: preorder, from-price equals the shop low estimate, every item says estimate', () => {
  const cat = realCat();
  const { xml, count, skipped } = merchantFeed(cat, { base: BASE, now: NOW });
  assert.ok(xml.includes('xmlns:g="http://base.google.com/ns/1.0"'));
  assert.equal(count + skipped.length, cat.apparel.length + cat.jewelry.length);
  assert.ok(count > 0);
  const items = xml.split('<item>').slice(1);
  assert.equal(items.length, count);
  for (const it of items) {
    assert.match(it, /<g:availability>preorder<\/g:availability>/);
    assert.match(it, /<g:availability_date>\d{4}-\d{2}-\d{2}T00:00:00Z<\/g:availability_date>/);
    assert.match(it, /<g:price>\d+\.\d{2} USD<\/g:price>/);
    assert.match(it, /from-price planning estimate/);
    assert.match(it, /not a quote/);
    assert.match(it, /<g:condition>new<\/g:condition>/);
    assert.ok(!/review|testimonial|as seen in/i.test(it));
  }
  const p = cat.apparel[0];
  const lo = piecePrice(p, cat.env)[0];
  assert.equal(fromPrice(p, cat.env), lo);
  assert.ok(xml.includes(`<g:id>${p.id}</g:id>`));
  assert.ok(items.find((i) => i.includes(`<g:id>${p.id}</g:id>`)).includes(`<g:price>${lo.toFixed(2)} USD</g:price>`));
  // atelier lead time upper bound (6 weeks) after NOW
  assert.equal(leadWeeks(cat.env), 6);
  assert.ok(xml.includes('<g:availability_date>2027-01-12T00:00:00Z'));
});

test('feed markup changes the from-price', () => {
  const cat = realCat();
  const p = cat.apparel[0];
  assert.ok(fromPrice(p, cat.env, 0.6) > fromPrice(p, cat.env, 0.4));
});

test('feed skips unpriceable pieces, escapes text, and uses only real image URLs labelled AI', () => {
  const cat = realCat();
  const p = { ...cat.apparel[0], name: 'Coat <b>&</b>', description: 'Warm & "soft"' };
  const bad = { ...cat.apparel[1], id: 'BAD', labourMinutes: undefined, labour_minutes: undefined, materials: [] };
  const jewel = { id: 'J1', kind: 'jewelry', name: 'Ring', description: 'Ring', category: 'rings', priceRange: [300, 500] };
  const jewelNoPrice = { id: 'J2', kind: 'jewelry', name: 'Pendant', description: '', category: 'pendants' };
  const mini = { env: cat.env, apparel: [p, bad], jewelry: [jewel, jewelNoPrice] };
  const images = { images: { [p.id]: { product: { src: 'img/coat.webp', alt: 'coat on a model' } } } };
  const { xml, skipped } = merchantFeed(mini, { base: BASE, images, now: NOW });
  assert.ok(xml.includes('Coat &lt;b&gt;&amp;&lt;/b&gt;'));
  assert.ok(xml.includes('Warm &amp; &quot;soft&quot;'));
  assert.ok(xml.includes(`<g:image_link>${BASE}img/coat.webp</g:image_link>`));
  assert.ok(xml.includes('Images are AI visualisations.'));
  assert.ok(xml.includes('<g:price>300.00 USD</g:price>'));
  assert.ok(xml.includes('<g:google_product_category>188</g:google_product_category>'));
  assert.ok(skipped.includes('J2'));
  assert.equal((xml.match(/<g:image_link>/g) || []).length, 1);
});

test('robots.txt disallows private pages; Sitemap only with a real URL', () => {
  const r0 = robotsTxt({ base: PLACEHOLDER_BASE, placeholder: true });
  for (const f of PRIVATE_PAGES) assert.ok(r0.includes(`Disallow: /${f}`));
  assert.ok(!/^Sitemap:/m.test(r0));
  const r1 = robotsTxt({ base: BASE, placeholder: false });
  assert.match(r1, /^Sitemap: https:\/\/shop\.test\/sitemap\.xml$/m);
});

test('buildSeo writes the three files into a store dir', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pw-seo-'));
  mkdirSync(join(dir, 'data'));
  copyFileSync(join(STORE, 'data', 'catalog.json'), join(dir, 'data', 'catalog.json'));
  writeFileSync(join(dir, 'config.json'), JSON.stringify({ markup: 0.5 }));
  for (const f of ['index.html', 'shop.html']) writeFileSync(join(dir, f), '<!doctype html>');
  const r = buildSeo({ store: dir, argv: ['--base-url', 'https://shop.test/store'], now: NOW });
  assert.equal(r.base, 'https://shop.test/store/');
  assert.equal(r.pages, 2);
  for (const f of ['sitemap.xml', 'robots.txt', join('data', 'products.xml')]) assert.ok(existsSync(join(dir, f)), f);
  assert.match(readFileSync(join(dir, 'robots.txt'), 'utf8'), /Sitemap: https:\/\/shop\.test\/store\/sitemap\.xml/);
  assert.ok(!readFileSync(join(dir, 'sitemap.xml'), 'utf8').includes('pricing.html'));
});

test('buildSeo fails clearly without a catalogue', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pw-seo-'));
  assert.throws(() => buildSeo({ store: dir, write: false }), /node store\/build\.mjs/);
});
