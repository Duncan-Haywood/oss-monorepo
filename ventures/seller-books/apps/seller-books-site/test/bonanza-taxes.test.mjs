// The Bonanza taxes page: its worked month is the app's own fixture (test/fixtures/bonanza-sales-sheet.csv),
// which apps/seller-books/test/unit/mapped-import.test.ts runs through the real column-mapped import. Here the
// page's figures are checked against that file, by hand, and against the importer's rules.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import {
  BONANZA_CHECKED_ON,
  BONANZA_EXAMPLE,
  BONANZA_FEE_URL,
  BONANZA_TAX_BLOG_URL,
  BONANZA_TAX_URL,
  bonanzaLines,
  IRS_1099K_THRESHOLD_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/bonanza-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-bonanza-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Bonanza taxes page", () => {
  test("the example is the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/bonanza-sales-sheet.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, BONANZA_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = BONANZA_EXAMPLE[i];
      assert.equal(ex.id, r["Order Number"]);
      assert.equal(ex.title, r["Listing Title"]);
      assert.equal(ex.status, r["Order Status"]);
      assert.equal(ex.itemCents, cents(r["Sale Price"]));
      assert.equal(ex.shippingCents, cents(r["Shipping Charged"]));
      assert.equal(ex.mfTaxCents, cents(r["Tax Collected by Bonanza"]));
      assert.equal(ex.ownTaxCents, cents(r["Your Sales Tax"]));
      assert.equal(ex.feeCents, cents(r["Bonanza Fee"]));
      assert.equal(ex.payoutCents, cents(r.Payout));
      // The invented file is consistent: the payout is the item, the shipping and the seller's own tax less
      // Bonanza's fee (the tax Bonanza collected never reaches the seller).
      if (ex.kind !== "cancelled")
        assert.equal(
          ex.itemCents + ex.shippingCents + ex.ownTaxCents - ex.feeCents,
          ex.payoutCents,
          ex.id,
        );
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r["Order Status"]), ex.id);
    });
  });

  test("the Schedule C lines, by hand, with the two kinds of sales tax kept apart", () => {
    const L = bonanzaLines();
    assert.deepEqual(L, {
      line1: 20850,
      line10: 2205,
      postage: 2150,
      cogs: 5300,
      payouts: 18888,
      profit: 11195,
      bonanzaTax: 1144,
      ownTax: 243,
    });
    assert.equal(L.line1 - L.line10 + L.ownTax, L.payouts);
    const h = html();
    for (const s of [
      "$208.50",
      "$22.05",
      "$21.50",
      "$53.00",
      "$111.95",
      "$11.44",
      "$2.43",
      "$188.88",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: Bonanza is column-mapped, its tax caveated", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"bonanza"/);
    assert.match(appFile("src/shared/column-mapping.ts"), /\(collected\|remitted\)by/);
    const tax = appFile("src/shared/sales-tax.ts");
    assert.match(tax, /bonanza:\s*\n?\s*"Bonanza collects/);
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /bonanza-sales-sheet\.csv/);
    assert.match(t, /salesTax: "Your Sales Tax"/);
    assert.match(t, /\["marketplace_fee", 610\]/);
  });

  test("no Bonanza rate is stated, the sources are linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(BONANZA_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [BONANZA_TAX_URL, BONANZA_TAX_BLOG_URL, BONANZA_FEE_URL, '"@type":"FAQPage"'])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the Bonanza platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/bonanza-taxes"`;
    assert.ok(read(fileFor("/platforms/bonanza")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/bonanza-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/bonanza-taxes`));
  });
});
