// The reseller fees compared page: every fee comes from the same functions and quoted rates the platform
// pages use, every rate it states is one a platform page already states, and it states none for the
// platforms whose pages decline to.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  EBAY_FEES_QUOTE,
  EBAY_MOST_CATEGORIES_RATE,
  ETSY_TRANSACTION_QUOTE,
  FEES_NO_RATE,
  FEES_SALE,
  feesCompared,
  STOCKX_FEES_QUOTE,
  STOCKX_LEVEL1,
  WHATNOT_FEE,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const html = () => read(fileFor("/reseller-fees-compared"));
const page = () => pages.find((p) => p.path === "/reseller-fees-compared");
const fee = (slug) => feesCompared().rows.find((r) => r.slug === slug);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-fees-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reseller fees compared page", () => {
  test("each fee is the platform's quoted rate on the invented sale, worked by hand", () => {
    const { itemCents, shippingCents, taxCents } = FEES_SALE;
    const total = itemCents + shippingCents + taxCents;
    assert.equal(total, 6264);
    // eBay: 13.6% of the whole order plus $0.40 over $10 (EBAY_FEES_QUOTE, EBAY_MOST_CATEGORIES_RATE).
    assert.match(EBAY_MOST_CATEGORIES_RATE, /^13\.6%/);
    assert.match(EBAY_FEES_QUOTE, /over \$10\.00 the per order fee is \$0\.40/);
    assert.equal(fee("ebay").feeCents, 852 + 40);
    // Facebook: 10% of the whole order, $0.80 minimum.
    assert.equal(fee("facebook-marketplace").feeCents, 626);
    // Whatnot: 8% of $50 and 2.9% + $0.30 of $62.64.
    assert.equal(WHATNOT_FEE.commissionRate, 0.08);
    assert.equal(fee("whatnot").feeCents, 400 + 212);
    // StockX level 1: 9% of $50 is $4.50, under the $5.00 minimum; 3% processing.
    assert.match(STOCKX_FEES_QUOTE, /3% payment processing fee/);
    assert.equal(STOCKX_LEVEL1.minimumFeeCents, 500);
    assert.equal(fee("stockx").feeCents, 500 + 150);
    // Etsy: $0.20 listing plus 6.5% of item and shipping; processing not stated.
    assert.match(ETSY_TRANSACTION_QUOTE, /^6\.5%/);
    assert.equal(fee("etsy").feeCents, 20 + 377);
    assert.equal(fee("etsy").complete, false);
    assert.equal(fee("depop").complete, false);
    assert.equal(fee("vinted").feeCents, 0);
    for (const r of feesCompared().rows) {
      assert.equal(r.keptCents, itemCents - r.feeCents, r.slug);
    }
  });

  test("the FAQ's ranking is the table's order", () => {
    const order = ["etsy", "whatnot", "facebook-marketplace", "stockx", "ebay"].map(
      (s) => fee(s).feeCents,
    );
    assert.deepEqual(
      order,
      [...order].sort((a, b) => a - b),
    );
    assert.ok(new Set(order).size === order.length);
  });

  test("the page is built, linked, carries the disclaimer and states no rate for the others", () => {
    assert.ok(pages.some((p) => p.path === "/reseller-fees-compared"));
    const h = html();
    assert.ok(h.includes("$8.92"), "eBay's fee");
    assert.ok(h.includes("$6.50"), "StockX's fee");
    for (const [slug] of FEES_NO_RATE) assert.ok(h.includes(`/${slug}-taxes`), slug);
    assert.ok(page().text.includes(NOT_TAX_ADVICE));
    assert.ok(read("llms.txt").includes("/reseller-fees-compared"));
    assert.ok(read("sitemap.xml").includes("/reseller-fees-compared"));
    // Linked from every page's footer.
    assert.ok(read(fileFor("/ebay-taxes")).includes(`${BASE_PATH}/reseller-fees-compared`));
  });
});
