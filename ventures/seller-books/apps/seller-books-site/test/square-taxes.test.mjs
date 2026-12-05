// The Square taxes page: its worked example is the app's own Square fixture, taken through the importer's
// rules, so the page and the importer cannot drift apart.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  IRS_1099K_THRESHOLD_QUOTE,
  SQUARE_CHECKED_ON,
  SQUARE_EXAMPLE,
  SQUARE_LEFT_OUT,
  squareLines,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
const page = () => pages.find((p) => p.path === "/square-taxes");
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-square-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** "-$5.00" -> -500, "$37.10" -> 3710, "" -> 0. The fixture has no quoted cells. */
const money = (v) => {
  const m = /^(-)?\$?([\d,]+(?:\.\d+)?)$/.exec((v || "").trim());
  if (!m) return 0;
  return (m[1] ? -1 : 1) * Math.round(Number(m[2].replaceAll(",", "")) * 100);
};

function fixture() {
  const [head, ...lines] = appFile("test/fixtures/square-transactions.csv").trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => {
    const cells = l.split(",");
    return Object.fromEntries(cols.map((k, i) => [k, cells[i] ?? ""]));
  });
}

describe("the Square taxes page", () => {
  test("the example is the fixture's booked rows, in file order, figure for figure", () => {
    const rows = fixture();
    assert.equal(rows.length, SQUARE_EXAMPLE.length + SQUARE_LEFT_OUT.length);
    // The importer's rules (importers/square.ts): an unsettled status is left out; payments and refunds kept.
    const kept = rows.filter(
      (r) => !/fail|cancel|declin|void|pending/i.test(r["Transaction Status"]),
    );
    assert.equal(kept.length, SQUARE_EXAMPLE.length);
    kept.forEach((r, i) => {
      const ex = SQUARE_EXAMPLE[i];
      const refund = r["Event Type"] === "Refund";
      const sign = refund ? -1 : 1;
      const signed = (v) => sign * money(v) || 0;
      assert.equal(ex.title.startsWith(r.Description.split(" ")[0]) || refund, true, ex.title);
      assert.equal(ex.date, r.Date, ex.title);
      assert.equal(ex.kind === "refund", refund, ex.title);
      assert.equal(ex.goodsCents, signed(r["Net Sales"]), ex.title);
      assert.equal(ex.tipCents, signed(r.Tip), ex.title);
      assert.equal(ex.taxCents, signed(r.Tax), ex.title);
      assert.equal(ex.giftCardCents, money(r["Gift Card Sales"]), ex.title);
      // Square signs fees from the seller's side: "-$0.97" charged, "$0.97" on a refund given back.
      assert.equal(ex.feeCents, 0 - money(r.Fees) || 0, ex.title);
      // A payment with no goods is a gift card alone: only its fee is booked.
      if (!refund) assert.equal(ex.kind === "fee", money(r["Net Sales"]) === 0, ex.title);
      if (/cash/.test(ex.tender)) assert.equal(money(r.Cash), money(r["Total Collected"]));
    });
    const out = rows.filter((r) => !kept.includes(r));
    assert.equal(out.length, 1);
    assert.match(
      SQUARE_LEFT_OUT[0][0],
      new RegExp(`${out[0].Description}, \\$20\\.00, status ${out[0]["Transaction Status"]}`),
    );
    // The importer's own rules the example relies on.
    const imp = appFile("src/worker/services/importers/square.ts");
    assert.match(imp, /const NOT_SETTLED = \/fail\|cancel\|declin\|void\|pending\/i/);
    assert.match(imp, /const income = goods \+ tip \+ service/);
    assert.match(imp, /salesTaxCents: Math\.abs\(tax\)/);
    assert.match(
      imp,
      /const refund = Math\.abs\(goods\) \+ Math\.abs\(tip\) \+ Math\.abs\(service\)/,
    );
    assert.match(imp, /amountCents: -feeRaw/);
    assert.match(imp, /description: `Square fee on \$\{title\}`/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /else returns \+= s\.refundCents/);
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(squareLines(), {
      line1: 11000,
      line2: 4500,
      line10: 230,
      tips: 300,
      giftCards: 2500,
      taxCollected: 210,
      taxGivenBack: 210,
    });
    const html = htmlOf(page());
    for (const s of [
      "$110.00",
      "$45.00",
      "$2.30",
      "$62.70",
      "$3.00",
      "$25.00",
      "$2.10",
      "$0.66",
      "$1.64",
    ])
      assert.ok(html.includes(s), s);
    for (const [row] of SQUARE_LEFT_OUT) assert.ok(html.includes(row), row);
  });

  test("the IRS's own words with the source; nothing quoted from Square and no fee rate", () => {
    const html = htmlOf(page());
    assert.match(SQUARE_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(
      html.includes(IRS_1099K_THRESHOLD_QUOTE) || html.includes(quoted(IRS_1099K_THRESHOLD_QUOTE)),
    );
    assert.ok(html.includes("without regard to any adjustments for credits"));
    assert.ok(html.includes('"@type":"FAQPage"'));
    assert.ok(!/squareup\.com/.test(html), "no Square page was readable, so none is cited");
    assert.ok(!/\d(\.\d+)?\s?%/.test(html), "no fee rate stated");
    assert.ok(html.includes(quoted(NOT_TAX_ADVICE)) || html.includes(NOT_TAX_ADVICE));
  });

  test("linked from the Square platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/square-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/platforms/square")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/square-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/square-taxes`));
  });
});
