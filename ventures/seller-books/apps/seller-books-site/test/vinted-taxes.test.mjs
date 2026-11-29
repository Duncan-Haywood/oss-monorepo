// The Vinted taxes page: its sales are the app's own fixture (test/fixtures/vinted-sales-sheet.csv), which
// apps/seller-books/test/unit/mapped-import.test.ts runs through the real column-mapped import. Here the page's
// figures are checked against that file, by hand, and against the importer's rules: the Vinted fee column is the
// buyer's and is never suggested as the seller's fee.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import {
  IRS_1099K_THRESHOLD_QUOTE,
  VINTED_BUYER_FEE_URL,
  VINTED_CHECKED_ON,
  VINTED_EXAMPLE,
  VINTED_FEE_URL,
  VINTED_TAX_URL,
  vintedLines,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/vinted-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-vinted-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Vinted taxes page", () => {
  test("the sales are the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/vinted-sales-sheet.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, VINTED_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = VINTED_EXAMPLE[i];
      assert.equal(ex.id, r["Order ID"]);
      assert.equal(ex.title, r.Item);
      assert.equal(ex.status, r.Status);
      assert.equal(ex.itemCents, cents(r["Item Price"]));
      assert.equal(ex.buyerFeeCents, cents(r["Vinted Fee"]));
      assert.equal(ex.mfTaxCents, cents(r["Marketplace Facilitator Tax"]));
      assert.equal(ex.payoutCents, cents(r.Payout));
      // No selling fee: a sold item's payout is its price; the buyer's fee never reaches the seller.
      if (ex.kind !== "cancelled") assert.equal(ex.payoutCents, ex.itemCents, ex.id);
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r.Status), ex.id);
    });
  });

  test("the Schedule C lines, by hand: nothing on line 10, the seller's own coat out", () => {
    const L = vintedLines();
    assert.deepEqual(L, {
      line1: 8300,
      line10: 0,
      cogs: 1400,
      payouts: 8300,
      profit: 6900,
      buyerFeesOnFlips: 555,
      buyerFees: 925,
      taxCollected: 1216,
      soldGross: 14300,
    });
    assert.equal(L.line1, L.payouts);
    const own = VINTED_EXAMPLE.find((r) => r.kind === "personal");
    assert.equal(L.soldGross, L.line1 + own.itemCents);
    assert.ok(own.paidCents > own.itemCents, "sold at a loss");
    const h = html();
    for (const s of ["$83.00", "$0.00", "$14.00", "$69.00", "$5.55", "$9.25", "$12.16", "$143.00"])
      assert.ok(h.includes(s), s);
  });

  test("the page's rule is the importer's: Vinted is column-mapped, its fee and tax kept out", () => {
    const cm = appFile("src/shared/column-mapping.ts");
    assert.match(cm, /"vinted"/);
    assert.match(cm, /vinted: \/\^vintedfees\?\$\//);
    assert.doesNotMatch(
      appFile("src/shared/sales-tax.ts").match(/SELLER_TAX_CHANNELS = \[([^\]]+)\]/)[1],
      /vinted/,
    );
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /vinted-sales-sheet\.csv/);
    assert.match(t, /buyerFees\)\.toEqual\(\["Vinted Fee"\]\)/);
  });

  test("no Vinted rate is stated, the sources are linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(VINTED_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [VINTED_FEE_URL, VINTED_BUYER_FEE_URL, VINTED_TAX_URL, '"@type":"FAQPage"'])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.match(h, /We found no Vinted help article on the 1099-K/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the Vinted platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/vinted-taxes"`;
    assert.ok(read(fileFor("/platforms/vinted")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/vinted-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/vinted-taxes`));
  });
});
