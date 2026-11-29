// The Grailed taxes page: its worked month is the app's own fixture (test/fixtures/grailed-sales-sheet.csv),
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
  GRAILED_CHECKED_ON,
  GRAILED_EXAMPLE,
  GRAILED_FEES_URL,
  grailedLines,
  IRS_1099K_THRESHOLD_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/grailed-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-grailed-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Grailed taxes page", () => {
  test("the example is the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/grailed-sales-sheet.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, GRAILED_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = GRAILED_EXAMPLE[i];
      assert.equal(ex.id, r["Order ID"]);
      assert.equal(ex.title, r.Item);
      assert.equal(ex.status, r.Status);
      assert.equal(ex.itemCents, cents(r["Sold Price"]));
      assert.equal(ex.shippingCents, cents(r.Shipping));
      assert.equal(ex.mfTaxCents, cents(r["Marketplace Facilitator Tax"]));
      assert.equal(ex.commissionCents, cents(r["Grailed Commission"]));
      assert.equal(ex.processingCents, cents(r["Processing Fee"]));
      assert.equal(ex.labelCents, cents(r["Shipping Label"]));
      assert.equal(ex.payoutCents, cents(r.Payout));
      // The invented file is consistent: the payout is the price and shipping less the fees and the label
      // (the tax Grailed collected never reaches the seller).
      if (ex.kind !== "cancelled")
        assert.equal(
          ex.itemCents + ex.shippingCents - ex.commissionCents - ex.processingCents - ex.labelCents,
          ex.payoutCents,
          ex.id,
        );
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r.Status), ex.id);
    });
  });

  test("the Schedule C lines, by hand, and the gap to a gross figure is the seller's own coat", () => {
    const L = grailedLines();
    assert.deepEqual(L, {
      line1: 26200,
      line10: 2840,
      postage: 1825,
      cogs: 6700,
      payouts: 21535,
      profit: 14835,
      taxCollected: 5136,
      soldGross: 64200,
    });
    assert.equal(L.line1 - L.line10 - L.postage, L.payouts);
    const own = GRAILED_EXAMPLE.find((r) => r.kind === "personal");
    assert.equal(L.soldGross - L.line1, own.itemCents + own.shippingCents);
    assert.ok(own.paidCents > own.itemCents + own.shippingCents, "sold at a loss");
    const h = html();
    for (const s of [
      "$262.00",
      "$28.40",
      "$18.25",
      "$67.00",
      "$215.35",
      "$148.35",
      "$51.36",
      "$642.00",
      "$380.00",
      "$900.00",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: Grailed is column-mapped, its tax kept out", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"grailed"/);
    assert.match(appFile("src/shared/sales-tax.ts"), /Grailed/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /add\("27a:postage", s\.shippingLabelCents\)/);
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /grailed-sales-sheet\.csv/);
    assert.match(t, /\["commission", 1260\]/);
  });

  test("no Grailed rate is stated, the source is linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(GRAILED_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [GRAILED_FEES_URL, '"@type":"FAQPage"']) assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.match(h, /secondary sources/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the Grailed platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/grailed-taxes"`;
    assert.ok(read(fileFor("/platforms/grailed")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/grailed-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/grailed-taxes`));
  });
});
