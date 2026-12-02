// The reselling-with-a-day-job page: every figure it shows goes through the app's own tax functions
// (apps/seller-books src/shared/estimated-tax.ts: yearTax and estimate), so the page and the quarterly
// estimates cannot drift.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { DAY_JOB_EXAMPLE, DAY_JOB_TABLE, perPaycheck } from "../src/pages.mjs";

let out;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor("/reselling-with-a-day-job"));
const engine = () => import("../../seller-books/src/shared/estimated-tax.ts");
const usd = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ex = DAY_JOB_EXAMPLE;
const ctx = { year: ex.year, filing: "single", wages: ex.wages, otherIncome: 0 };
// Profit spread evenly through the year, to each Schedule AI period end (Mar, May, Aug, Dec).
const even = (p) => [Math.round(p * 0.25), Math.round((p * 5) / 12), Math.round((p * 8) / 12), p];
const run = async (profit, withholding, priorYearTax, priorYearAgi) => {
  const { estimate } = await engine();
  return estimate({
    ...ctx,
    asOf: `${ex.year}-12-31`,
    profitToDate: even(profit),
    withholding,
    priorYearTax,
    priorYearAgi,
    paid: [0, 0, 0, 0],
  });
};

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-dayjob-"));
  build(out);
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reselling with a day job page", () => {
  test("the job's own tax and each row are what yearTax gives", async () => {
    const { yearTax } = await engine();
    const job = yearTax(0, ctx);
    assert.equal(job.total, ex.jobTax);
    for (const r of DAY_JOB_TABLE) {
      const t = yearTax(r.profit, ctx);
      assert.deepEqual(
        { added: t.total - job.total, incomeTax: t.incomeTax - job.incomeTax, seTax: t.se.tax },
        { added: r.added, incomeTax: r.incomeTax, seTax: r.seTax },
        usd(r.profit),
      );
      assert.equal(r.added, r.incomeTax + r.seTax, "no Additional Medicare at these figures");
      assert.ok(r.seTax * 2 > r.added, "the mistakes table says SE tax is more than half");
    }
    assert.equal(yearTax(ex.profit, ctx).total, ex.totalTax);
    assert.equal(ex.addedTax, ex.totalTax - ex.jobTax);
    assert.equal(ex.current90, Math.round(ex.totalTax * 0.9));
  });

  test("'estimates required?' is the engine's $1,000 exemption", async () => {
    for (const r of DAY_JOB_TABLE) {
      const e = await run(r.profit, ex.jobTax, null, null);
      assert.equal(e.exempt, r.added < 100000, usd(r.profit));
    }
    assert.ok(DAY_JOB_TABLE.some((r) => r.added < 100000));
    assert.ok(DAY_JOB_TABLE.some((r) => r.added >= 100000));
  });

  test("first year: withholding beats last year's tax, so nothing is due by the dates and no penalty", async () => {
    const e = await run(ex.profit, ex.jobTax, ex.priorYearTax, ex.priorYearAgi);
    assert.equal(e.projected.total, ex.totalTax);
    assert.equal(e.safeHarbor.required, Math.min(ex.current90, ex.priorYearTax));
    assert.equal(e.safeHarbor.priorPercent, 100);
    assert.deepEqual(
      e.rows.map((r) => r.stillToPay),
      [0, 0, 0, 0],
    );
    assert.equal(e.penalty.cents, 0);
  });

  test("second year: the job alone falls short; 90% of this year's tax withheld is enough", async () => {
    const agi = ex.priorYearAgi + ex.profit;
    const short = await run(ex.profit, ex.jobTax, ex.totalTax, agi);
    assert.equal(short.safeHarbor.required, ex.current90);
    assert.ok(short.rows[3].stillToPay > 0);
    assert.ok(short.penalty.cents > 0);
    for (const w of [ex.current90, ex.totalTax]) {
      const e = await run(ex.profit, w, ex.totalTax, agi);
      assert.deepEqual(
        e.rows.map((r) => r.stillToPay),
        [0, 0, 0, 0],
        usd(w),
      );
      assert.equal(e.penalty.cents, 0, usd(w));
    }
  });

  test("the page shows the figures, the per-paycheck amounts, the links and the disclaimer", () => {
    const h = html();
    for (const r of DAY_JOB_TABLE) {
      for (const c of [
        r.profit,
        r.added,
        r.incomeTax,
        r.seTax,
        perPaycheck(r.added, 26),
        perPaycheck(r.added, 13),
      ])
        assert.ok(h.includes(usd(c)), usd(c));
    }
    for (const c of [
      ex.jobTax,
      ex.priorYearTax,
      ex.totalTax,
      ex.current90,
      ex.current90 - ex.jobTax,
    ])
      assert.ok(h.includes(usd(c)), usd(c));
    assert.equal(perPaycheck(345770, 26), 13299);
    assert.match(h, /Step 4\(c\)/);
    assert.ok(h.includes("not tax advice") || h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /FAQPage/);
    for (const p of ["/quarterly-estimated-tax", "/self-employment-tax", "/qbi-deduction"])
      assert.ok(h.includes(`${BASE_PATH}${p}`), p);
  });

  test("it is linked from the footer, llms.txt, the sitemap and the estimates and SE pages", () => {
    const link = `${BASE_PATH}/reselling-with-a-day-job`;
    assert.ok(read(fileFor("/quarterly-estimated-tax")).includes(link));
    assert.ok(read(fileFor("/self-employment-tax")).includes(link));
    assert.ok(read(fileFor("/pricing")).includes(link), "footer");
    assert.ok(read("llms.txt").includes("/reselling-with-a-day-job"));
    assert.ok(read("sitemap.xml").includes("/reselling-with-a-day-job"));
  });
});
