// The "reselling with your spouse" page: both ways of filing go through the app's own Schedule SE function,
// so the page and the app's quarterly estimates cannot disagree; the IRS wording appears word for word; and
// the page says plainly that the app keeps one Schedule C, not two.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { esc } from "../src/html.mjs";
import {
  QJV_CREDIT_QUOTE,
  QJV_EIN_QUOTE,
  QJV_LLC_QUOTE,
  QJV_ONE_SPOUSE_QUOTE,
  QJV_PARTNERSHIP_QUOTE,
  QJV_PROPERTY_QUOTE,
  QJV_SE_QUOTE,
  QJV_SHARE_QUOTE,
  QJV_TESTS_QUOTE,
  SPOUSE_EXAMPLE,
} from "../src/pages.mjs";

const PATH = "/reseller-spouse-business";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === PATH);
const html = () => read(fileFor(PATH));
const has = (h, q) => h.includes(esc(q)) || h.includes(q);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-spouse-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reselling with your spouse page", () => {
  test("both ways of filing are the app's 2026 Schedule SE figures", async () => {
    const { selfEmploymentTax, SS_WAGE_BASE } = await import(
      "../../seller-books/src/shared/estimated-tax.ts"
    );
    const ex = SPOUSE_EXAMPLE;
    const wb = SS_WAGE_BASE[ex.year];
    const one = selfEmploymentTax(ex.profitCents, wb, 0);
    assert.equal(one.netEarnings, ex.netEarningsOneCents);
    assert.equal(one.tax, ex.seOneCents);
    assert.deepEqual(ex.shares, [50, 50]);
    const each = selfEmploymentTax(ex.profitCents / 2, wb, 0);
    assert.equal(each.netEarnings, ex.netEarningsEachCents);
    assert.equal(each.tax, ex.seEachCents);
    // The page's claim that splitting does not change the total, beyond rounding.
    assert.ok(Math.abs(one.tax - 2 * each.tax) <= 1);
    const h = html();
    for (const f of [
      "$30,000.00",
      "$15,000.00",
      "$27,705.00",
      "$13,852.50",
      "$4,238.87",
      "$2,119.43",
      "$4,238.86",
    ])
      assert.ok(h.includes(f), f);
  });

  test("quotes the IRS word for word", () => {
    const h = html();
    for (const q of [
      QJV_PARTNERSHIP_QUOTE,
      QJV_ONE_SPOUSE_QUOTE,
      QJV_CREDIT_QUOTE,
      QJV_TESTS_QUOTE,
      QJV_SHARE_QUOTE,
      QJV_LLC_QUOTE,
      QJV_SE_QUOTE,
      QJV_EIN_QUOTE,
      QJV_PROPERTY_QUOTE,
    ])
      assert.ok(has(h, q), q);
    assert.ok(has(h, NOT_TAX_ADVICE));
    assert.ok(h.includes("invented"));
  });

  test("says what the app does not do and does not market on fear", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|red flag|audit|save thousands|penalt/.test(text));
    assert.ok(text.includes("does not prepare form 1065"));
    assert.ok(text.includes("one schedule c-ready p&l"));
  });

  test("is linked from the footer, the LLC page, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}${PATH}"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read(fileFor("/reseller-llc")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}<`));
    assert.match(read("llms-full.txt"), /# Reselling with your spouse: one Schedule C or two\?/);
  });
});
