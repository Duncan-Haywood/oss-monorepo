// The self-employment tax page: every figure it shows goes through the app's own Schedule SE function
// (apps/seller-books src/shared/estimated-tax.ts), so the page and the quarterly estimates cannot drift.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  SE_FORM_URL,
  SE_OPTIONAL_2026,
  SE_TAX_TABLE,
  SE_THRESHOLD_PROFIT_CENTS,
  SE_WAGES_EXAMPLE,
} from "../src/pages.mjs";

let out;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor("/self-employment-tax"));
const engine = () => import("../../seller-books/src/shared/estimated-tax.ts");
const usd = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-setax-"));
  build(out);
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the self-employment tax page", () => {
  test("its table is what the app's Schedule SE function gives for 2026", async () => {
    const { selfEmploymentTax, SS_WAGE_BASE } = await engine();
    assert.equal(SS_WAGE_BASE[2026], 18450000, "the 2026 Schedule SE's line 7");
    for (const r of SE_TAX_TABLE) {
      const se = selfEmploymentTax(r.profit, SS_WAGE_BASE[2026]);
      assert.deepEqual(
        { netEarnings: se.netEarnings, tax: se.tax, deduction: se.deduction },
        { netEarnings: r.netEarnings, tax: r.tax, deduction: r.deduction },
        usd(r.profit),
      );
    }
  });

  test("the $400 line falls between the table's first row and the threshold it names", async () => {
    const { selfEmploymentTax, SS_WAGE_BASE } = await engine();
    const wb = SS_WAGE_BASE[2026];
    assert.equal(selfEmploymentTax(SE_THRESHOLD_PROFIT_CENTS - 1, wb).tax, 0);
    assert.ok(selfEmploymentTax(SE_THRESHOLD_PROFIT_CENTS, wb).tax > 0);
    assert.equal(SE_TAX_TABLE[0].profit, SE_THRESHOLD_PROFIT_CENTS - 1);
  });

  test("the W-2 example is the app's, and only social security changes", async () => {
    const { selfEmploymentTax, SS_WAGE_BASE } = await engine();
    const w = SE_WAGES_EXAMPLE;
    const pick = (s) => ({ socialSecurity: s.socialSecurity, medicare: s.medicare, tax: s.tax });
    assert.deepEqual(pick(selfEmploymentTax(w.profit, SS_WAGE_BASE[2026], w.wages)), w.withWages);
    assert.deepEqual(pick(selfEmploymentTax(w.profit, SS_WAGE_BASE[2026], 0)), w.withoutWages);
    assert.equal(w.withWages.medicare, w.withoutWages.medicare);
    assert.equal(w.withWages.socialSecurity, Math.round((SS_WAGE_BASE[2026] - w.wages) * 0.124));
  });

  test("the page shows the figures, the lines and the sources, with the disclaimer", () => {
    const h = html();
    for (const r of SE_TAX_TABLE)
      for (const n of [r.profit, r.tax]) assert.ok(h.includes(usd(n)), usd(n));
    for (const n of Object.values(SE_WAGES_EXAMPLE.withWages))
      assert.ok(h.includes(usd(n)), usd(n));
    for (const s of [
      "$184,500",
      "92.35%",
      "15.3%",
      "12.4%",
      "2.9%",
      "4c",
      "Form 8959",
      SE_OPTIONAL_2026.ratio,
    ])
      assert.ok(h.includes(s), s);
    // Exact href matches, not substrings: the page must link the IRS pages themselves.
    const hrefs = [...h.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    for (const url of [SE_FORM_URL, "https://www.irs.gov/forms-pubs/about-schedule-se-form-1040"])
      assert.ok(
        hrefs.some((u) => u === url),
        `links ${url}`,
      );
    assert.ok(h.includes('"@type":"FAQPage"'));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.doesNotMatch(h, /\baudit/i, "no fear marketing");
  });

  test("linked from the estimated tax page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/self-employment-tax"`;
    assert.ok(read(fileFor("/quarterly-estimated-tax")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/self-employment-tax)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/self-employment-tax`));
    assert.ok(read("llms-full.txt").includes("# Self-employment tax for resellers"));
  });
});
