// The QBI deduction page: every figure it shows goes through the app's own yearTax
// (apps/seller-books src/shared/estimated-tax.ts), so the page and the quarterly estimates cannot drift.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  QBI_2026,
  QBI_8995_INSTRUCTIONS_URL,
  QBI_8995_URL,
  QBI_CAP_QUOTE,
  QBI_RP_URL,
  QBI_TABLE,
  QBI_WAGES_EXAMPLES,
  QBI_ZERO_UP_TO_CENTS,
} from "../src/pages.mjs";

let out;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor("/qbi-deduction"));
const engine = () => import("../../seller-books/src/shared/estimated-tax.ts");
const usd = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What the app gives a single 2026 filer, in the page's shape. */
async function figure(profit, wages = 0) {
  const { yearTax, bracketTax, BRACKETS } = await engine();
  const y = yearTax(profit, { year: 2026, filing: "single", wages, otherIncome: 0 });
  const beforeQbi = y.taxable + y.qbiDeduction;
  return {
    qbiIncome: profit - y.se.deduction,
    beforeQbi,
    qbi: y.qbiDeduction,
    saved: bracketTax(beforeQbi, BRACKETS[2026].single.b) - y.incomeTax,
  };
}

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-qbi-"));
  build(out);
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the QBI deduction page", () => {
  test("its tables are what the app's yearTax gives for 2026", async () => {
    for (const r of QBI_TABLE) {
      const { profit, ...want } = r;
      assert.deepEqual(await figure(profit), want, usd(profit));
    }
    for (const r of QBI_WAGES_EXAMPLES) {
      const { profit, wages, ...want } = r;
      assert.deepEqual(await figure(profit, wages), want, `${usd(profit)} + ${usd(wages)}`);
    }
  });

  test("the zero line, the $400 minimum and the phase-out are where the copy says", async () => {
    assert.equal((await figure(QBI_ZERO_UP_TO_CENTS)).beforeQbi, 0);
    assert.ok((await figure(QBI_ZERO_UP_TO_CENTS + 1)).beforeQbi > 0);
    const [small] = QBI_WAGES_EXAMPLES;
    assert.ok(small.qbiIncome >= 100000 && Math.round(small.qbiIncome * 0.2) < 40000);
    assert.equal(small.qbi, 40000);
    const s = QBI_2026.single;
    const last = QBI_TABLE.at(-1);
    const prev = QBI_TABLE.at(-2);
    assert.ok(
      last.beforeQbi > s.threshold * 100 && last.beforeQbi < s.top * 100,
      "inside the range",
    );
    assert.ok(prev.beforeQbi <= s.threshold * 100, "below the threshold");
    assert.ok(last.qbi < prev.qbi);
    // With no other income the taxable-income cap binds on every row below the threshold (the copy says so);
    // with a W-2 job the second example gets the full 20% of QBI.
    for (const r of QBI_TABLE.slice(0, -1))
      assert.equal(r.qbi, Math.round(0.2 * r.beforeQbi), usd(r.profit));
    assert.equal(QBI_WAGES_EXAMPLES[1].qbi, Math.round(0.2 * QBI_WAGES_EXAMPLES[1].qbiIncome));
  });

  test("the thresholds are the app's and Rev. Proc. 2025-32's ranges", () => {
    const src = readFileSync(
      new URL("../../seller-books/src/shared/estimated-tax.ts", import.meta.url),
      "utf8",
    );
    // The app keeps one threshold per filing status (QBI_THRESHOLD_2026, one per line since qss and
    // mfs were added); the page's two columns are single (also hoh) and joint.
    const block = /QBI_THRESHOLD_2026[^{]*\{([^}]*)\}/.exec(src)?.[1] ?? "";
    for (const [status, amount] of [
      ["single", 201750],
      ["hoh", 201750],
      ["mfj", 403500],
    ]) {
      assert.match(block, new RegExp(`\\b${status}: D\\(${amount}\\)`), status);
    }
    assert.match(src, /c\.year >= 2026 \? 75000 : 50000/);
    assert.equal(QBI_2026.single.top - QBI_2026.single.threshold, 75000);
    assert.equal(QBI_2026.joint.top - QBI_2026.joint.threshold, 150000);
  });

  test("the page shows the figures, the limits and the sources, with the disclaimer", () => {
    const h = html();
    for (const r of [...QBI_TABLE, ...QBI_WAGES_EXAMPLES])
      for (const n of [r.profit, r.qbi, r.saved]) assert.ok(h.includes(usd(n)), usd(n));
    for (const s of [
      "$201,750",
      "$276,750",
      "$403,500",
      "$553,500",
      "$400",
      "$1,000",
      "Form 8995-A",
      "line 13a",
      usd(QBI_ZERO_UP_TO_CENTS),
    ])
      assert.ok(h.includes(s), s);
    assert.ok(h.includes(QBI_CAP_QUOTE), "the cap, quoted");
    const hrefs = [...h.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    for (const url of [QBI_RP_URL, QBI_8995_INSTRUCTIONS_URL])
      assert.ok(
        hrefs.some((u) => u === url),
        `links ${url}`,
      );
    assert.ok(read("llms-full.txt").includes(QBI_8995_URL));
    assert.ok(h.includes('"@type":"FAQPage"'));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.doesNotMatch(h, /\baudit/i, "no fear marketing");
  });

  test("linked from the estimated tax page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/qbi-deduction"`;
    assert.ok(read(fileFor("/quarterly-estimated-tax")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/qbi-deduction)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/qbi-deduction`));
    assert.ok(read("llms-full.txt").includes("# The QBI deduction for resellers"));
  });
});
