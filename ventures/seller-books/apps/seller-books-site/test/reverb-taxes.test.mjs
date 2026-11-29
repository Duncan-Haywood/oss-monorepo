// The Reverb taxes page: its worked month is the app's own fixture (test/fixtures/reverb-orders-like.csv),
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
  IRS_1099K_THRESHOLD_QUOTE,
  REVERB_1099K_URL,
  REVERB_CHECKED_ON,
  REVERB_EXAMPLE,
  REVERB_EXPORT_URL,
  REVERB_TAX_INFO_URL,
  reverbLines,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/reverb-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-reverb-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Reverb taxes page", () => {
  test("the example is the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/reverb-orders-like.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, REVERB_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = REVERB_EXAMPLE[i];
      assert.equal(ex.id, r["Order ID"]);
      assert.equal(ex.title, r.Title);
      assert.equal(ex.status, r["Order Status"]);
      assert.equal(ex.totalCents, cents(r["Order Total"]));
      assert.equal(ex.shippingCents, cents(r["Shipping Cost"]));
      assert.equal(ex.taxCents, cents(r["Tax Amount"]));
      assert.equal(ex.sellingCents, cents(r["Selling Fee"]));
      assert.equal(ex.paymentsCents, cents(r["Reverb Payments Fee"]));
      assert.equal(ex.bumpCents, cents(r["Bump Fee"]));
      assert.equal(ex.labelCents, cents(r["Shipping Label Fee"]));
      assert.equal(ex.payoutCents, cents(r["Order Payout"]));
      // The invented file is consistent: total fees are the three fees, and the payout is the total
      // less the tax, those fees and the label.
      assert.equal(
        ex.sellingCents + ex.paymentsCents + ex.bumpCents,
        cents(r["Total Fees"]),
        ex.id,
      );
      if (ex.kind !== "cancelled")
        assert.equal(
          ex.totalCents -
            ex.taxCents -
            ex.sellingCents -
            ex.paymentsCents -
            ex.bumpCents -
            ex.labelCents,
          ex.payoutCents,
          ex.id,
        );
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r["Order Status"]), ex.id);
    });
  });

  test("the Schedule C lines, by hand, and the gap to a gross figure is the seller's own amp", () => {
    const L = reverbLines();
    assert.deepEqual(L, {
      line1: 106300,
      line8: 900,
      line10: 9034,
      postage: 5450,
      cogs: 62000,
      payouts: 90916,
      profit: 28916,
      taxCollected: 12800,
      soldGross: 181300,
    });
    assert.equal(L.line1 - L.line8 - L.line10 - L.postage, L.payouts);
    const amp = REVERB_EXAMPLE.find((r) => r.kind === "personal");
    assert.equal(L.soldGross - L.line1, amp.totalCents - amp.taxCents);
    assert.ok(amp.paidCents > amp.totalCents - amp.taxCents - amp.shippingCents, "sold at a loss");
    const h = html();
    for (const s of [
      "$1063.00",
      "$9.00",
      "$90.34",
      "$54.50",
      "$620.00",
      "$909.16",
      "$289.16",
      "$1813.00",
      "$750.00",
      "$700.00",
      "$1200.00",
      "$128.00",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: Reverb is column-mapped, its tax is the marketplace's", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"reverb"/);
    const tax = appFile("src/shared/sales-tax.ts");
    const sellerList = tax.slice(
      tax.indexOf("SELLER_TAX_CHANNELS"),
      tax.indexOf("] as const", tax.indexOf("SELLER_TAX_CHANNELS")),
    );
    assert.doesNotMatch(sellerList, /"reverb"/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /add\("27a:postage", s\.shippingLabelCents\)/);
    assert.match(sc, /f\.kind === "advertising" \? "8" : "10"/);
    const test = appFile("test/unit/mapped-import.test.ts");
    assert.match(test, /reverb-orders-like\.csv/);
    assert.match(test, /\["advertising", 900\]/);
  });

  test("no Reverb rate is stated, the sources are linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(REVERB_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [REVERB_1099K_URL, REVERB_EXPORT_URL, REVERB_TAX_INFO_URL, '"@type":"FAQPage"'])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.ok(page().description.length <= 160);
  });

  test("linked from the Reverb platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reverb-taxes"`;
    assert.ok(read(fileFor("/platforms/reverb")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reverb-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reverb-taxes`));
  });
});
