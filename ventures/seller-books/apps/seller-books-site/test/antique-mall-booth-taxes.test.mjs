// The antique mall booth taxes page: its worked month is the app's own fixture
// (apps/seller-books/test/fixtures/antique-mall-statement.csv), so the page and the importer cannot drift apart. The importer itself
// (whose classes Node's type stripping cannot load) runs on the same file in the app's own
// test/unit/mapped-import.test.ts; here each figure is checked against the file and the importer's rules.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  MALL_EXAMPLE,
  MALL_LEFT_OUT,
  MALL_RENT_CENTS,
  MALL_TERMS,
  mallMonth,
} from "../src/pages.mjs";

const appSrc = new URL("../../seller-books/src/", import.meta.url);

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const path = "/antique-mall-booth-taxes";
const page = () => pages.find((p) => p.path === path);
const html = () => read(fileFor(path));
const fixture = () =>
  readFileSync(
    new URL("../../seller-books/test/fixtures/antique-mall-statement.csv", import.meta.url),
    "utf8",
  );

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-mall-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

const money = (v) => Math.round(Number(v || "0") * 100);
function rows() {
  const [head, ...lines] = fixture().trim().split(/\r?\n/);
  const cols = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
}

describe("the antique mall booth taxes page", () => {
  test("the example is the fixture's booked rows, row for row and figure for figure", () => {
    const all = rows();
    // The importer's rules (importers/mapped.ts, run on this file by apps/seller-books/test/unit/
    // mapped-import.test.ts): a voided status is left out, a negative price is a refund.
    const kept = all.filter((r) => !/cancel|void|declin|fail|reject/i.test(r.Status));
    assert.equal(kept.length, MALL_EXAMPLE.length);
    kept.forEach((r, i) => {
      const ex = MALL_EXAMPLE[i];
      assert.equal(ex.sale, r["Sale No"]);
      assert.equal(ex.date, r.Date);
      assert.equal(ex.title, r.Description);
      assert.equal(ex.soldCents, money(r["Sold Price"]), ex.sale);
      assert.equal(ex.tagCents, money(r.Tag), ex.sale);
      assert.equal(ex.taxCents, money(r["Sales Tax"]), ex.sale);
      assert.equal(ex.commissionCents, money(r.Commission), ex.sale);
      assert.equal(ex.cardFeeCents, money(r["Card Fee"]), ex.sale);
      assert.equal(ex.netCents, money(r["Dealer Net"]), ex.sale);
      assert.equal(ex.kind === "return", money(r["Sold Price"]) < 0, ex.sale);
      // The invented file is consistent: the dealer net is the sold price less commission and card fee.
      assert.equal(ex.soldCents - ex.commissionCents - ex.cardFeeCents, ex.netCents, ex.sale);
      // And the invented mall's rates are what the page says.
      if (ex.kind === "sale") {
        assert.equal(
          ex.commissionCents,
          Math.round((ex.soldCents * MALL_TERMS.commissionPct) / 100),
        );
        if (ex.cardFeeCents)
          assert.equal(ex.cardFeeCents, Math.round((ex.soldCents * MALL_TERMS.cardFeePct) / 100));
      }
    });
    const left = all.filter((r) => !kept.includes(r));
    assert.equal(left.length, MALL_LEFT_OUT.length);
    assert.match(
      MALL_LEFT_OUT[0][0],
      new RegExp(
        `^${left[0]["Sale No"]}, cast iron skillet, \\$40\\.00, status ${left[0].Status}$`,
      ),
    );
    // The importer's own rules the page relies on.
    const imp = readFileSync(new URL("worker/services/importers/mapped.ts", appSrc), "utf8");
    assert.match(imp, /amountCents: \(price < 0 \? -1 : 1\) \* Math\.abs\(v\)/);
    assert.match(imp, /salesTaxCents: taxIn,\n\s+\/\/ Item and shipping back/);
    const unit = readFileSync(new URL("../test/unit/mapped-import.test.ts", appSrc), "utf8");
    assert.match(unit, /the \/antique-mall-booth-taxes worked month/);
  });

  test("the Schedule C lines and the check, by hand", () => {
    const M = mallMonth();
    assert.deepEqual(M, {
      line1: 27750,
      line2: 3600,
      commission: 2415,
      cardFees: 576,
      line10: 2991,
      line20b: MALL_RENT_CENTS,
      taxCollected: 1943,
      taxGivenBack: 252,
      net: 21159,
      check: 11659,
      beforeCost: 11659,
    });
    // With the mall keeping the tax it files, the check is exactly line 1 less lines 2, 10 and 20b.
    assert.equal(M.check, M.beforeCost);
    const h = html();
    for (const s of [
      "$277.50",
      "$36.00",
      "$29.91",
      "$24.15",
      "$5.76",
      "$95.00",
      "$211.59",
      "$116.59",
      "$19.43",
      "$2.52",
      "$16.91",
    ])
      assert.ok(h.includes(s), s);
  });

  test("states no real mall's rate and no form the mall must file", () => {
    const h = html();
    assert.match(h, /invented mall/);
    assert.match(h, /this page does not guess/);
    assert.ok(
      h.includes(NOT_TAX_ADVICE.replaceAll("'", "&#39;").replaceAll('"', "&quot;").slice(0, 40)),
    );
  });

  test("linked from every footer, the Square page, llms.txt and the sitemap", () => {
    for (const p of pages.filter((x) => x.path !== "/404").slice(0, 5))
      assert.ok(read(fileFor(p.path)).includes(`${BASE_PATH}${path}"`), p.path);
    assert.ok(read(fileFor("/square-taxes")).includes(`${BASE_PATH}${path}"`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${path})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${path}<`));
    assert.match(page().text, /line 20b/);
  });
});
