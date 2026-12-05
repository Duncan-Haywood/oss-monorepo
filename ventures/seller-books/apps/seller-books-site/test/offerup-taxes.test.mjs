// The OfferUp taxes page: its shipped sales are the app's own fixture (test/fixtures/offerup-shipped-sales.csv),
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
  OFFERUP_1099K_URL,
  OFFERUP_CHECKED_ON,
  OFFERUP_EXAMPLE,
  OFFERUP_LOCAL,
  OFFERUP_TAX_URL,
  offerupLines,
} from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/offerup-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.round(Number(v || "0") * 100);
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-offerup-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the OfferUp taxes page", () => {
  test("the shipped sales are the fixture, row for row and figure for figure", () => {
    const [head, ...lines] = appFile("test/fixtures/offerup-shipped-sales.csv").trim().split("\n");
    const cols = head.split(",");
    const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
    assert.equal(rows.length, OFFERUP_EXAMPLE.length);
    rows.forEach((r, i) => {
      const ex = OFFERUP_EXAMPLE[i];
      assert.equal(ex.id, r["Order ID"]);
      assert.equal(ex.title, r.Item);
      assert.equal(ex.status, r.Status);
      assert.equal(ex.itemCents, cents(r["Sale Price"]));
      assert.equal(ex.mfTaxCents, cents(r["Marketplace Facilitator Tax"]));
      assert.equal(ex.feeCents, cents(r["Service Fee"]));
      assert.equal(ex.payoutCents, cents(r.Payout));
      // The invented file is consistent: the payout is the price less the fee (OfferUp's tax never reaches
      // the seller).
      if (ex.kind !== "cancelled") assert.equal(ex.itemCents - ex.feeCents, ex.payoutCents, ex.id);
      assert.equal(ex.kind === "cancelled", /cancel/i.test(r.Status), ex.id);
    });
  });

  test("the Schedule C lines, by hand: the cash pickup is in, the seller's own mixer is out", () => {
    const L = offerupLines();
    assert.deepEqual(L, {
      shipped1: 14900,
      line1: 18900,
      line10: 1725,
      cogs: 3100,
      payouts: 13175,
      profit: 14075,
      taxCollected: 2542,
      shippedGross: 29900,
    });
    assert.equal(L.shipped1 - L.line10, L.payouts);
    assert.equal(L.line1 - L.shipped1, OFFERUP_LOCAL.itemCents);
    const own = OFFERUP_EXAMPLE.find((r) => r.kind === "personal");
    // The shipped gross a form would count: the flips and the mixer, never the cash table.
    assert.equal(L.shippedGross, L.shipped1 + own.itemCents);
    assert.ok(own.paidCents > own.itemCents, "sold at a loss");
    const h = html();
    for (const s of [
      "$189.00",
      "$17.25",
      "$31.00",
      "$131.75",
      "$140.75",
      "$25.42",
      "$299.00",
      "$40.00",
      "$329.00",
    ])
      assert.ok(h.includes(s), s);
  });

  test("the page's mapping is the importer's: OfferUp is column-mapped, its tax kept out", () => {
    assert.match(appFile("src/shared/column-mapping.ts"), /"offerup"/);
    assert.match(appFile("src/shared/enums.ts"), /offerup: "OfferUp"/);
    const st = appFile("src/shared/sales-tax.ts");
    assert.match(st, /OfferUp/);
    assert.doesNotMatch(st.match(/SELLER_TAX_CHANNELS = \[([^\]]+)\]/)[1], /offerup/);
    const t = appFile("test/unit/mapped-import.test.ts");
    assert.match(t, /offerup-shipped-sales\.csv/);
    assert.match(t, /\["marketplace_fee", 980\]/);
    assert.match(appFile("docs/IMPORTERS.md"), /### OfferUp/);
  });

  test("no OfferUp rate is stated, the sources are linked and the read is dated", () => {
    const h = html();
    assert.doesNotMatch(h, /\d(\.\d+)?%/);
    assert.match(OFFERUP_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const u of [OFFERUP_TAX_URL, OFFERUP_1099K_URL, '"@type":"FAQPage"'])
      assert.ok(h.includes(u), u);
    assert.ok(
      h.includes(IRS_1099K_THRESHOLD_QUOTE) || h.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.match(h, /search-engine excerpts/);
    assert.match(h, /nothing here is quoted from OfferUp/);
    assert.ok(page().description.length <= 160, String(page().description.length));
  });

  test("linked from the OfferUp platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/offerup-taxes"`;
    assert.ok(read(fileFor("/platforms/offerup")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/offerup-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/offerup-taxes`));
  });
});
