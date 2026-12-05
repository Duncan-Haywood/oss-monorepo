// The site-wide Refund Policy and Pricing pages, served at /refunds/ and
// /pricing/ on https://marisstella.app/.
//
// Why: the decision queue's top item (`payout-rail`) is Paddle's account
// verification, whose website review reads the merchant domain for pricing,
// terms, privacy and a refund policy. Each paid product's own pages carry
// them (/payapps/refunds, /jobshop/refunds, ...), but the domain's root had
// Terms and Privacy only: /refunds/ and /pricing/ answered 404 (2026-12-01).
// A reviewer who lands on https://marisstella.app/ now finds both one click
// from every page's footer.
//
// Nothing here is new policy. The summary states only what every product's
// own refund document already says, and `paid-products-legal.test.mjs` reads
// each of those documents and fails if one stops saying it, so the two cannot
// drift apart. Prices are not copied: each row links the product's own
// pricing page, which is the one place a price is kept.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEGAL_OPERATOR, PRIVACY_PATH, TERMS_PATH } from './legal-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const REFUNDS_PATH = 'refunds/';
export const PRICING_PATH = 'pricing/';

/** The date the text of these two pages last changed. Bump with any edit. */
export const PAID_LEGAL_UPDATED = '2026-12-01';

/**
 * The paid products served on this domain. `dir` is the folder the catalogue
 * build writes each product's own site into; `source` is the product's refund
 * document in the tree (the text the summary below must agree with);
 * `refundsFallback` is where the refund policy lives when the site folder
 * has no page of its own yet.
 */
export const PAID_PRODUCTS = Object.freeze([
  {
    name: 'PayApps', dir: 'payapps', kind: 'subscription',
    for: 'specialty subcontractors and small general contractors: monthly pay applications, retainage, lien waivers',
    source: 'ventures/payapps/apps/payapps/docs/legal/refunds.md',
  },
  {
    name: 'Job Shop Quote', dir: 'jobshop', kind: 'subscription',
    for: 'CNC and fabrication job shops: quotes from RFQ emails and drawings at the shop\'s own rates',
    source: 'ventures/jobshop-quote/apps/jobshop-quote/docs/legal/refunds.md',
  },
  {
    name: 'CMMC Workspace', dir: 'cmmc', kind: 'subscription',
    for: 'small defense and aerospace shops: CMMC Level 1/2 and ISO 9001 evidence',
    source: 'ventures/cmmc/apps/cmmc/docs/legal/refunds.md',
    refundsFallback: 'https://cmmc.marisstella.app/legal/refunds',
  },
  {
    name: 'Seller Books', dir: 'seller-books', kind: 'subscription',
    for: 'multi-platform resellers: true profit and Schedule C books',
    source: 'ventures/seller-books/apps/seller-books/docs/legal/refunds.md',
  },
  {
    name: 'Residential Takeoff', dir: 'residential-takeoff', kind: 'one-off',
    for: 'remodelers, roofers and framers: framing, roof and siding lists from a plan',
    source: 'ventures/residential-takeoff/apps/wall-framing-takeoff/refunds.html',
    pricedOnHome: true, // its price is on the app page itself; there is no separate pricing page
  },
]);

/**
 * The sentences every product's own refund document must contain for the
 * summary on /refunds/ to be true of it (checked by the test, per kind).
 */
export const REFUND_TERMS = Object.freeze({
  subscription: ['full refund within 30 days', 'first paid subscription payment', 'merchant of record', 'business days'],
  'one-off': ['full refund within 30 days', 'of purchase', 'merchant of record', 'business days'],
});

/** The product's refund document, as text. */
export function refundSourceText(product, root = ROOT) {
  return readFileSync(path.join(root, product.source), 'utf8');
}

/**
 * Where a page of a product's site is served, if the build wrote it:
 * `dir/page.html` is served at `dir/page`, `dir/page/index.html` at `dir/page/`.
 * @returns {string|null} a path relative to the site root, or null
 */
function servedPage(outDir, dir, page) {
  if (existsSync(path.join(outDir, dir, `${page}.html`))) return `${dir}/${page}`;
  if (existsSync(path.join(outDir, dir, page, 'index.html'))) return `${dir}/${page}/`;
  return null;
}

/**
 * The paid products whose site this build wrote, each with the served paths
 * (relative to the site root) of its home, pricing, refund and terms pages,
 * or an absolute URL for the refund policy when the site has none yet.
 */
export function resolvePaidProducts(outDir, products = PAID_PRODUCTS) {
  return products
    .filter((p) => existsSync(path.join(outDir, p.dir, 'index.html')))
    .map((p) => ({
      ...p,
      home: `${p.dir}/`,
      pricing: servedPage(outDir, p.dir, 'pricing') ?? (p.pricedOnHome ? `${p.dir}/` : null),
      refunds: servedPage(outDir, p.dir, 'refunds') ?? p.refundsFallback ?? null,
      terms: servedPage(outDir, p.dir, 'terms'),
    }));
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Body HTML and metadata for /refunds/ and /pricing/, in the shape
 * `legalDocuments` returns, so `renderLegalPage` serves them.
 * @param {object} o
 * @param {string} o.toRoot relative path to the site root
 * @param {ReturnType<typeof resolvePaidProducts>} o.products
 */
export function paidProductDocuments({ toRoot = '../', products = [] } = {}) {
  const href = (p) => (/^https?:\/\//.test(p) ? p : `${toRoot}${p}`);
  const link = (p, label) => (p ? `<a href="${esc(href(p))}">${label}</a>` : '');
  const mail = `<a href="mailto:${LEGAL_OPERATOR.email}">${LEGAL_OPERATOR.email}</a>`;
  const updated = `<p class="legal-meta"><strong>Last updated ${PAID_LEGAL_UPDATED}</strong> · ${esc(LEGAL_OPERATOR.name)}</p>`;
  const subs = products.filter((p) => p.kind === 'subscription');
  const oneOff = products.filter((p) => p.kind === 'one-off');
  const names = (list) => list.map((p) => esc(p.name)).join(', ');

  const refundRows = products.map((p) => `
          <tr><td>${link(p.home, esc(p.name))}</td><td>${p.kind === 'one-off' ? 'One-off purchase' : 'Subscription'}</td><td>${link(p.refunds, 'Refund Policy') || '—'}</td><td>${link(p.terms, 'Terms') || '—'}</td></tr>`).join('');

  const refunds = `
      ${updated}
      <p>This page summarises how refunds work for the paid products ${esc(LEGAL_OPERATOR.name)} sells on
      ${esc('marisstella.app')}. Each product's own Refund Policy, linked below, is the binding text for
      that product; the free tools on this site cost nothing, so there is nothing to refund for them.</p>

      <h2>Who sells to you</h2>
      <p>Payments are processed by Paddle, our merchant of record. Paddle is the seller of record for
      your purchase: it takes the payment, issues the receipt and invoice, and handles sales tax and
      VAT. Its own buyer terms apply to the payment itself.</p>

      <h2>30-day money-back guarantee</h2>
      <ul>
${subs.length ? `        <li><strong>Subscriptions</strong> (${names(subs)}): a full refund within 30 days of your first
        paid subscription payment.</li>
` : ''}${oneOff.length ? `        <li><strong>One-off purchases</strong> (${names(oneOff)}): a full refund within 30 days of
        purchase.</li>
` : ''}      </ul>

      <h2>How to ask</h2>
      <ul>
        <li>Reply to the receipt from Paddle, or write to ${mail} with the order number from that receipt
        and the product it is for.</li>
        <li>Refunds go back to the original payment method, including any sales tax or VAT charged.</li>
        <li>They usually appear within 5 to 10 business days, depending on your bank.</li>
      </ul>

      <h2>After 30 days</h2>
      <p>You can cancel a subscription at any time; cancelling stops future renewals, and you keep the paid
      plan until the end of the period you paid for. Payments after the first 30 days are generally not
      refundable, except where the law requires it or for a billing error (or, for a subscription, an
      extended outage), which we review in good faith. Nothing here limits rights you have as a consumer under the law where you
      live.</p>

      <h2>Each product's policy</h2>
      <table>
        <thead><tr><th>Product</th><th>Sold as</th><th>Refunds</th><th>Terms</th></tr></thead>
        <tbody>${refundRows}
        </tbody>
      </table>

      <h2>Contact</h2>
      <p>${esc(LEGAL_OPERATOR.name)}, ${esc(LEGAL_OPERATOR.jurisdiction)}, ${esc(LEGAL_OPERATOR.country)} ·
      ${mail}. See also ${link(PRICING_PATH, 'Pricing')}, the ${link(TERMS_PATH, 'Terms of Use')} and the
      ${link(PRIVACY_PATH, 'Privacy Policy')}.</p>
`;

  const priceRows = products.map((p) => `
          <tr><td>${link(p.home, esc(p.name))}</td><td>${esc(p.for)}</td><td>${link(p.pricing, `${esc(p.name)} pricing`) || '—'}</td></tr>`).join('');

  const pricing = `
      ${updated}
      <p>${esc(LEGAL_OPERATOR.name)} makes software for small and medium businesses. The free tools on
      this site cost nothing and need no account. The paid products below each have a pricing page with
      their plans, what each plan includes, and whether checkout is open yet; a price is kept only there,
      so this page never shows an out-of-date one.</p>

      <table>
        <thead><tr><th>Product</th><th>For</th><th>Plans and prices</th></tr></thead>
        <tbody>${priceRows}
        </tbody>
      </table>

      <h2>How you pay</h2>
      <p>Checkout is run by Paddle, our merchant of record, which adds sales tax or VAT where it applies
      and issues your invoice. Every paid product comes with a 30-day money-back guarantee: see the
      ${link(REFUNDS_PATH, 'Refund Policy')}.</p>

      <h2>Contact</h2>
      <p>Questions about a plan or an invoice: ${mail}.</p>
`;

  return {
    refunds: {
      path: REFUNDS_PATH,
      title: 'Refund Policy',
      description: `How refunds work for ${LEGAL_OPERATOR.name}'s paid products: Paddle as merchant of record, a full refund within 30 days, and each product's own policy.`,
      body: refunds,
    },
    pricing: {
      path: PRICING_PATH,
      title: 'Pricing',
      description: `The paid products on marisstella.app, who each is for, and a link to its plans and prices; checkout by Paddle with a 30-day money-back guarantee.`,
      body: pricing,
    },
  };
}
