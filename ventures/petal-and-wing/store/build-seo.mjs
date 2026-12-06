#!/usr/bin/env node
// Writes the store's crawl and shopping files:
//   store/sitemap.xml        public pages plus one product.html?id=... per piece
//   store/data/products.xml  Google Merchant Center RSS 2.0 feed
//   store/robots.txt         rules, plus a Sitemap: line once the site URL is known
//
// Usage: node store/build-seo.mjs [--base-url https://shop.example.com/]
//   The site URL comes from --base-url, then PW_SITE_URL, then config.json
//   `siteUrl`. Until one is set (the owner has not picked a domain), absolute
//   URLs use PLACEHOLDER_BASE, a reserved .example domain, and robots.txt
//   carries no Sitemap: line. Re-run at deploy time with the real URL.
//
// Prices in the feed are from-price planning estimates (the low end at default
// options on the default route), never quotes, and every item says so.
// Availability is 'preorder': every piece is made to order.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadCatalog } from './lib/catalog.mjs';
import { cents } from './lib/pricing.mjs';
import { DEFAULT_ROUTE } from './lib/cart.mjs';
import { imageFor } from './lib/images.mjs';
import { piecePrice, categoryLabel } from './js/shop.js';

const STORE = dirname(fileURLToPath(import.meta.url));

export const PLACEHOLDER_BASE = 'https://marisstella.app/petal-and-wing/';
export const BRAND = 'Petal & Wing';
export const CURRENCY = 'USD';
export const ESTIMATE_NOTE =
  'Price shown is a from-price planning estimate at cost plus 40-60%, not a quote; the final price is confirmed in writing after a maker quotes. Made to order to your measurements.';

// Public, indexable pages (priority, changefreq). Transactional and private
// pages (cart, account, order status, maker, admin) are left out and disallowed
// in robots.txt; draft legal pages carry noindex so are left out too.
export const PUBLIC_PAGES = [
  ['index.html', '1.0', 'weekly'],
  ['shop.html', '0.9', 'weekly'],
  ['clothing.html', '0.8', 'weekly'],
  ['plan.html', '0.8', 'monthly'],
  ['how-it-works.html', '0.7', 'monthly'],
  ['pricing.html', '0.7', 'monthly'],
  ['measure.html', '0.6', 'monthly'],
  ['lookbook.html', '0.6', 'weekly'],
  ['story.html', '0.5', 'monthly'],
  ['faq.html', '0.5', 'monthly'],
];
export const PRIVATE_PAGES = ['account.html', 'admin.html', 'cart.html', 'maker.html', 'order-status.html', 'checkout.html'];

// Google product taxonomy ids: 1604 Apparel & Accessories > Clothing,
// 188 Apparel & Accessories > Jewelry.
const TAXONOMY = { apparel: '1604', jewelry: '188' };

/** XML text/attribute escape (also drops characters XML 1.0 forbids). */
export function xmlEsc(s) {
  return String(s ?? '')
    .replace(/[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Normalise a base URL: http(s) only, ends with '/'. Throws otherwise. */
export function normBase(url) {
  const u = new URL(String(url));
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`base URL must be http(s): ${url}`);
  u.search = '';
  u.hash = '';
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  return u.href;
}

export function resolveBase({ argv = [], env = {}, config = {} } = {}) {
  const i = argv.indexOf('--base-url');
  const fromArg = i >= 0 ? argv[i + 1] : argv.find((a) => a.startsWith('--base-url='))?.slice(11);
  const raw = fromArg || env.PW_SITE_URL || config.siteUrl || null;
  return raw ? { base: normBase(raw), placeholder: false } : { base: PLACEHOLDER_BASE, placeholder: true };
}

// product.html serves apparel only; a jewelry piece is a card on jewelry.html
// (its id is the card's anchor). Linking jewelry to product.html sent every
// sitemap and feed visitor to "We couldn't find that piece".
export const productPath = (p) => (p.kind === 'jewelry'
  ? `jewel.html?id=${encodeURIComponent(p.id)}`
  : `product.html?id=${encodeURIComponent(p.id)}`);

const isoDate = (d) => d.toISOString().slice(0, 10);

/** sitemap.xml text. pages: [[file, priority, changefreq]] already filtered to existing files. */
export function sitemapXml(cat, { base, pages = PUBLIC_PAGES, lastmod } = {}) {
  const urls = [];
  for (const [file, pri, freq] of pages) {
    urls.push({ loc: file === 'index.html' ? base : new URL(file, base).href, pri, freq });
  }
  // Every apparel piece and every priced jewelry piece has a page of its own.
  for (const p of cat.apparel) {
    urls.push({ loc: new URL(productPath(p), base).href, pri: '0.6', freq: 'monthly' });
  }
  for (const p of cat.jewelry) {
    if (Array.isArray(p.variants) && p.variants.length) urls.push({ loc: new URL(productPath({ ...p, kind: 'jewelry' }), base).href, pri: '0.7', freq: 'monthly' });
  }
  const body = urls.map((u) => [
    '  <url>',
    `    <loc>${xmlEsc(u.loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    `    <changefreq>${u.freq}</changefreq>`,
    `    <priority>${u.pri}</priority>`,
    '  </url>',
  ].filter(Boolean).join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** The from-price (low estimate) for a piece, or null when it cannot be priced. */
export function fromPrice(p, env, markup = null) {
  if (p.kind === 'jewelry') {
    const r = p.priceRange || p.price;
    const lo = Array.isArray(r) ? r[0] : r;
    return typeof lo === 'number' && Number.isFinite(lo) && lo > 0 ? cents(lo) : null;
  }
  const pr = piecePrice(p, env, markup, DEFAULT_ROUTE);
  return pr && pr[0] > 0 ? pr[0] : null;
}

/** Longest lead time (weeks) of the default route, for availability_date. */
export function leadWeeks(env, route = DEFAULT_ROUTE) {
  const lt = env && env.environments && env.environments[route] && env.environments[route].lead_time_weeks;
  const w = Array.isArray(lt) ? Number(lt[lt.length - 1]) : Number(lt);
  return Number.isFinite(w) && w > 0 ? w : 6;
}

function truncate(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`;
}

// Not for Merchant Center yet: g:price is the low end of a planning estimate,
// while Merchant Center expects the price the buyer pays, which here comes
// only from a maker's written quote. Before any submission: checkout must
// charge a stated price, and lookbook.py must write IPTC
// DigitalSourceType=trainedAlgorithmicMedia into every AI image used as
// g:image_link. robots.txt keeps crawlers off the file meanwhile.
export const FEED_NOT_FOR_SUBMISSION =
  'NOT FOR SUBMISSION to Google Merchant Center: g:price is an estimate floor, not the price a buyer pays. See store/build-seo.mjs.';

/** Google Merchant RSS 2.0 feed text, plus the ids skipped because they have no estimate. */
export function merchantFeed(cat, { base, markup = null, images = null, now = new Date() } = {}) {
  const env = cat.env;
  const avail = new Date(now.getTime() + leadWeeks(env) * 7 * 86400000);
  const availDate = `${isoDate(avail)}T00:00:00Z`;
  const items = [];
  const skipped = [];
  for (const p of [...cat.apparel, ...cat.jewelry]) {
    const lo = fromPrice(p, env, markup);
    if (lo == null) { skipped.push(p.id); continue; }
    const img = imageFor(p, 'product', images);
    // Only real image URLs (AI images from images.json, labelled in their alt);
    // flats are inline SVG, which Merchant Center does not accept.
    const render = p.kind === 'jewelry' && typeof p.image === 'string' && /^img\/jewelry\/[\w/-]+\.webp$/.test(p.image) ? p.image : null;
    const imgUrl = img && img.src ? new URL(img.src, base).href : render ? new URL(render, base).href : null;
    const desc = truncate(`${p.description} ${ESTIMATE_NOTE}${img && img.ai ? ' Images are AI visualisations.' : ''}`, 5000);
    const type = [p.kind === 'jewelry' ? 'Jewelry' : 'Apparel', p.category ? categoryLabel(p.category) : null].filter(Boolean).join(' > ');
    const lines = [
      '    <item>',
      `      <g:id>${xmlEsc(p.id)}</g:id>`,
      `      <g:title>${xmlEsc(truncate(`${p.name} (${p.kind === 'jewelry' ? 'made to order' : 'made to measure'})`, 150))}</g:title>`,
      `      <g:description>${xmlEsc(desc)}</g:description>`,
      `      <g:link>${xmlEsc(new URL(productPath(p), base).href)}</g:link>`,
      imgUrl ? `      <g:image_link>${xmlEsc(imgUrl)}</g:image_link>` : null,
      `      <g:price>${lo.toFixed(2)} ${CURRENCY}</g:price>`,
      '      <g:availability>preorder</g:availability>',
      `      <g:availability_date>${availDate}</g:availability_date>`,
      '      <g:condition>new</g:condition>',
      `      <g:brand>${xmlEsc(BRAND)}</g:brand>`,
      '      <g:identifier_exists>no</g:identifier_exists>',
      `      <g:google_product_category>${Object.hasOwn(TAXONOMY, p.kind) ? TAXONOMY[p.kind] : TAXONOMY.apparel}</g:google_product_category>`,
      `      <g:product_type>${xmlEsc(type)}</g:product_type>`,
      '      <g:is_bundle>no</g:is_bundle>',
      '    </item>',
    ];
    items.push(lines.filter(Boolean).join('\n'));
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- ${FEED_NOT_FOR_SUBMISSION} -->
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${xmlEsc(BRAND)}: made-to-measure clothes and custom jewelry</title>
    <link>${xmlEsc(base)}</link>
    <description>${xmlEsc(`Made-to-order pieces priced at cost plus 40-60%. Prices are from-price planning estimates until a maker quotes.`)}</description>
${items.join('\n')}
  </channel>
</rss>
`;
  return { xml, count: items.length, skipped };
}

/** robots.txt text. The Sitemap: line only when the real site URL is known. */
export function robotsTxt({ base = null, placeholder = true } = {}) {
  const lines = [
    '# Petal & Wing store. Generated by store/build-seo.mjs; edit that file, not this one.',
    'User-agent: *',
    'Allow: /',
    ...PRIVATE_PAGES.map((f) => `Disallow: /${f}`),
    'Disallow: /api/',
    'Disallow: /data/products.xml',
  ];
  if (base && !placeholder) {
    lines.push('', `Sitemap: ${new URL('sitemap.xml', base).href}`);
  } else {
    lines.push('', '# Sitemap: line added when build-seo.mjs runs with --base-url or PW_SITE_URL.');
  }
  return `${lines.join('\n')}\n`;
}

/** Build everything. Returns a summary; writes files unless write=false. */
export function buildSeo({ store = STORE, argv = [], env = {}, now = new Date(), write = true } = {}) {
  const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
  const catPath = join(store, 'data', 'catalog.json');
  if (!existsSync(catPath)) throw new Error('store/data/catalog.json is missing: run node store/build.mjs first');
  const cat = loadCatalog(readFileSync(catPath, 'utf8'));
  const config = readJson(join(store, 'config.json'), {});
  const images = readJson(join(store, 'data', 'images.json'), null);
  const { base, placeholder } = resolveBase({ argv, env, config });
  const markup = typeof config.markup === 'number' ? config.markup : null;
  const pages = PUBLIC_PAGES.filter(([f]) => existsSync(join(store, f)));
  const sitemap = sitemapXml(cat, { base, pages, lastmod: isoDate(now) });
  const feed = merchantFeed(cat, { base, markup, images, now });
  const robots = robotsTxt({ base, placeholder });
  if (write) {
    mkdirSync(join(store, 'data'), { recursive: true });
    writeFileSync(join(store, 'sitemap.xml'), sitemap);
    writeFileSync(join(store, 'data', 'products.xml'), feed.xml);
    writeFileSync(join(store, 'robots.txt'), robots);
  }
  return { base, placeholder, pages: pages.length, products: feed.count, skipped: feed.skipped, sitemap, feed: feed.xml, robots };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const r = buildSeo({ argv: process.argv.slice(2), env: process.env });
  console.log(`sitemap.xml: ${r.pages} pages + ${r.products + r.skipped.length} pieces; products.xml: ${r.products} items at ${r.base}`);
  if (r.skipped.length) console.log(`skipped (no estimate): ${r.skipped.join(', ')}`);
  if (r.placeholder) console.log(`note: no site URL set; used ${PLACEHOLDER_BASE}. Pass --base-url or PW_SITE_URL at deploy.`);
}
