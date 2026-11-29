// The Discogs taxes page: its worked month is the app's own fixture (test/fixtures/discogs-orders-like.csv),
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
  DISCOGS_CHECKED_ON,
  DISCOGS_EXAMPLE,
  DISCOGS_FEE_URL,
  DISCOGS_STATEMENT_URL,
  DISCOGS_TAX_FAQ_URL,
  discogsLines,
  IRS_1099K_THRESHOLD_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/discogs-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-discogs-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Discogs taxes page", () => {
  test("the example is the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/discogs-orders-like.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, DISCOGS_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = DISCOGS_EXAMPLE[i];
      assert.equal(ex.id, r["Order Number"]);
      assert.equal(ex.title, r.Item);
      assert.equal(ex.status, r.Status);
      assert.equal(ex.itemCents, cents(r["Item Price"]));
      assert.equal(ex.shippingCents, cents(r.Shipping));
      assert.equal(0, cents(r["Tax Amount"]), "no tax of the seller's in this month");
      assert.equal(ex.mfTaxCents, cents(r["Marketplace Facilitator Tax"]));
      assert.equal(ex.discogsFeeCents, cents(r["Discogs Fee"]));
      assert.equal(0, cents(r["Fee Tax Amount"]), "a US seller: no tax on the fee");
      assert.equal(ex.paypalFeeCents, cents(r["PayPal Fee"]));
      assert.equal(ex.payoutCents, cents(r["Total Payout"]));
      // The invented file is consistent: the payout is the item and shipping less the two fees (the tax
      // Discogs collected never reaches the seller).
      if (ex.kind !== "cancelled")
        assert.equal(
          ex.itemCents + ex.shippingCents - ex.discogsFeeCents - ex.paypalFeeCents,
          ex.payoutCents,
          ex.id,
        );
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r.Status), ex.id);
    });
  });

  test("the Schedule C lines, by hand, and the gap to a gross figure is the seller's own record", () => {
    const L = discogsLines();
    assert.deepEqual(L, {
      line1: 13900,
      line10: 1914,
      postage: 1140,
      cogs: 3700,
      payouts: 11986,
      profit: 7146,
      taxCollected: 1400,
      soldGross: 17500,
    });
    assert.equal(L.line1 - L.line10, L.payouts);
    const own = DISCOGS_EXAMPLE.find((r) => r.kind === "personal");
    assert.equal(L.soldGross - L.line1, own.itemCents + own.shippingCents);
    assert.ok(own.paidCents > own.itemCents + own.shippingCents, "sold at a loss");
    const h = html();
    for (const s of [
      "$139.00",
      "$19.14",
      "$11.40",
      "$37.00",
      "$119.86",
      "$71.46",
      "$175.00",
      "$36.00",
      "$55.00",
      "$14.00",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: Discogs is column-mapped, its tax caveated", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"discogs"/);
    const tax = appFile("src/shared/sales-tax.ts");
    assert.match(tax, /discogs:\s*\n?\s*"Discogs collects/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /f\.kind === "advertising" \? "8" : "10"/);
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /discogs-orders-like\.csv/);
    assert.match(t, /\["marketplace_fee", 459\]/);
  });

  test("no Discogs rate is stated, the sources are linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(DISCOGS_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [
      DISCOGS_TAX_FAQ_URL,
      DISCOGS_FEE_URL,
      DISCOGS_STATEMENT_URL,
      '"@type":"FAQPage"',
    ])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the Discogs platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/discogs-taxes"`;
    assert.ok(read(fileFor("/platforms/discogs")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/discogs-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/discogs-taxes`));
  });
});
