// The TCGplayer taxes page: its worked month is the app's own fixture (test/fixtures/tcgplayer-orders-like.csv),
// which apps/seller-books/test/unit/mapped-import.test.ts runs through the real column-mapped import. Here the
// page's figures are checked against that file, each fee is re-worked from the stated rates, and the lines are
// checked by hand.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import {
  IRS_1099K_THRESHOLD_QUOTE,
  TCGPLAYER_1099K_URL,
  TCGPLAYER_CHECKED_ON,
  TCGPLAYER_EXAMPLE,
  TCGPLAYER_FEE_CALCULATOR_URL,
  TCGPLAYER_FEES_URL,
  TCGPLAYER_RATES,
  TCGPLAYER_SALES_SUMMARY_URL,
  TCGPLAYER_SALES_TAX_URL,
  tcgplayerFeesCents,
  tcgplayerLines,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/tcgplayer-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-tcgplayer-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the TCGplayer taxes page", () => {
  test("the example is the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/tcgplayer-orders-like.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, TCGPLAYER_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = TCGPLAYER_EXAMPLE[i];
      assert.equal(ex.id, r["Order Number"]);
      assert.equal(ex.title, r["Product Name"]);
      assert.equal(ex.status, r.Status);
      assert.equal(ex.itemCents, cents(r["Product Amount"]));
      assert.equal(ex.shippingCents, cents(r["Shipping Amount"]));
      assert.equal(ex.mfTaxCents, cents(r["Marketplace Facilitator Tax"]));
      assert.equal(ex.commissionCents, cents(r["Commission Fee"]));
      assert.equal(ex.transactionCents, cents(r["Transaction Fee"]));
      assert.equal(ex.payoutCents, cents(r["Net Payout"]));
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r.Status), ex.id);
    });
  });

  test("each completed order's fees are the stated Level 1-4 rates, and the payout is the sale less them", () => {
    assert.deepEqual(TCGPLAYER_RATES, {
      commissionBp: 1075,
      commissionCapCents: 7500,
      transactionBp: 250,
      transactionFixedCents: 30,
    });
    for (const ex of TCGPLAYER_EXAMPLE.filter((r) => r.kind === "business")) {
      const f = tcgplayerFeesCents({
        itemCents: ex.itemCents,
        shippingCents: ex.shippingCents,
        taxCents: ex.mfTaxCents,
      });
      assert.equal(f.commission, ex.commissionCents, ex.id);
      assert.equal(f.transaction, ex.transactionCents, ex.id);
      assert.equal(
        ex.itemCents + ex.shippingCents - ex.commissionCents - ex.transactionCents,
        ex.payoutCents,
        ex.id,
      );
    }
    // The cap: $75 of commission per product, reached at about $697.67.
    assert.equal(
      tcgplayerFeesCents({ itemCents: 100000, shippingCents: 0, taxCents: 0 }).commission,
      7500,
    );
    // The transaction fee is charged on the tax too.
    assert.equal(
      tcgplayerFeesCents({ itemCents: 10000, shippingCents: 0, taxCents: 800 }).transaction,
      300,
    );
  });

  test("the Schedule C lines and the fee shares, by hand", () => {
    const L = tcgplayerLines();
    assert.deepEqual(L, {
      line1: 10561,
      line10: 1508,
      postage: 609,
      cogs: 2520,
      payouts: 9053,
      profit: 5924,
      taxCollected: 739,
      shares: [
        { id: "TCG-1001", saleCents: 8999, feeCents: 1238, percent: 13.8 },
        { id: "TCG-1002", saleCents: 1331, feeCents: 209, percent: 15.7 },
        { id: "TCG-1004", saleCents: 231, feeCents: 61, percent: 26.4 },
      ],
    });
    assert.equal(L.line1 - L.line10, L.payouts);
    const h = html();
    for (const s of [
      "$105.61",
      "$15.08",
      "$6.09",
      "$25.20",
      "$90.53",
      "$59.24",
      "$7.39",
      "26.4%",
      "13.8%",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: TCGplayer is column-mapped, its tax the marketplace's", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"tcgplayer"/);
    assert.match(appFile("src/shared/enums.ts"), /tcgplayer: "TCGplayer"/);
    const tax = appFile("src/shared/sales-tax.ts");
    assert.doesNotMatch(tax, /"tcgplayer",/, "not in the seller-collected lists");
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /tcgplayer-orders-like\.csv/);
    assert.match(t, /\[967, 271\]/);
  });

  test("the sources are linked, the read is dated and the free calculator is linked", () => {
    const h = html();
    assert.match(TCGPLAYER_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [
      TCGPLAYER_FEES_URL,
      TCGPLAYER_SALES_TAX_URL,
      TCGPLAYER_1099K_URL,
      TCGPLAYER_SALES_SUMMARY_URL,
      TCGPLAYER_FEE_CALCULATOR_URL,
      '"@type":"FAQPage"',
    ])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.match(h, /not affiliated with TCGplayer/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the TCGplayer platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/tcgplayer-taxes"`;
    assert.ok(read(fileFor("/platforms/tcgplayer")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/tcgplayer-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/tcgplayer-taxes`));
  });
});
