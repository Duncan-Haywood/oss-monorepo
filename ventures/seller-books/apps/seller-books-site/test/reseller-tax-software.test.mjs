// The "filing in tax software" page: its invented year goes through the app's own buildScheduleC, so the
// "type this" column is the worksheet's, line for line, and the four mistakes are priced off the same lines.
// The app imports with its `@shared/` alias and extensionless paths, so a resolve hook maps them for this test
// only (as in test/reseller-returns.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  TAX_SOFTWARE_EXAMPLE,
  taxSoftwareInput,
  taxSoftwareLines,
  taxSoftwareMistakes,
} from "../src/pages.mjs";

const appSrc = new URL("../../seller-books/src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    let s = spec;
    if (s.startsWith("@shared/")) s = new URL(`shared/${s.slice(8)}`, appSrc).href;
    if ((s.startsWith(".") || s.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(s) && ctx.parentURL) {
      const u = new URL(s, ctx.parentURL);
      if (existsSync(`${fileURLToPath(u)}.ts`)) s = `${u.href}.ts`;
    }
    return next(s, ctx);
  },
});
const app = (rel) => import(new URL(rel, appSrc).href);

let out;
let pages;
const P = "/reseller-tax-software";
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));
const usd = (c) =>
  `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// &amp; last, so "&amp;#39;" stays "&#39;" rather than becoming an apostrophe.
const decode = (s) =>
  s
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-taxsoftware-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the filing-in-tax-software page", () => {
  test("its lines are what the app's worksheet gives for the year, with no warning", async () => {
    const { buildScheduleC } = await app("worker/services/books/schedule-c.ts");
    const ws = buildScheduleC(taxSoftwareInput());
    const all = new Map();
    for (const l of [...ws.lines, ...ws.partIII])
      if (!all.has(l.line)) all.set(l.line, l.amountCents);
    const L = taxSoftwareLines();
    for (const n of [
      "1",
      "2",
      "3",
      "4",
      "5",
      "7",
      "8",
      "9",
      "10",
      "22",
      "27b",
      "28",
      "29",
      "31",
      "35",
      "36",
      "40",
      "41",
      "42",
    ])
      assert.equal(all.get(n) ?? 0, L[`line${n}`], `line ${n}`);
    const other = Object.fromEntries(ws.otherExpenses.map((l) => [l.label, l.amountCents]));
    assert.equal(other["Postage and shipping labels"], L.postage);
    assert.equal(other["Software and platform subscriptions"], L.software);
    assert.deepEqual(ws.warnings, []);
    assert.equal(ws.openingInventory.booksCents, ws.openingInventory.filedCents);
    assert.equal(ws.unlinkedSales, null);
    // Cost of goods sold is the four sold items' cost.
    const sold = TAX_SOFTWARE_EXAMPLE.items.filter((i) => i.sold);
    assert.equal(
      L.line42,
      sold.reduce((s, i) => s + i.costCents, 0),
    );
    assert.ok(L.line31 > 0);
  });

  test("line 9 is priced by trip date across the July 1, 2026 change, as the app prices it", async () => {
    const { priceMileage } = await app("shared/reference/mileage-rates.ts");
    const L = taxSoftwareLines();
    assert.equal(priceMileage(TAX_SOFTWARE_EXAMPLE.trips, null).cents, L.line9);
    assert.deepEqual([L.rateFirst, L.rateSecond], [72.5, 76]);
    assert.ok(L.milesFirst > 0 && L.milesSecond > 0);
  });

  test("each mistake moves line 31 by what the page says", () => {
    const L = taxSoftwareLines();
    const M = taxSoftwareMistakes();
    assert.equal(M.payouts, L.line1 - L.line2 - L.line10 - L.line8 - L.postage);
    assert.equal(M.fromPayouts.off, -(L.line10 + L.line8 + L.postage));
    assert.equal(M.noOpening.off, L.line35);
    assert.equal(M.purchasesAsSupplies.off, L.line35 - L.line41);
    assert.ok(M.oneRate.atFirst < L.line9 && L.line9 < M.oneRate.atSecond);
  });

  test("the page shows every figure, in the llms text too", () => {
    const L = taxSoftwareLines();
    const M = taxSoftwareMistakes();
    const figures = [
      L.line1,
      L.line2,
      L.line35,
      L.line36,
      L.line41,
      L.line42,
      L.line8,
      L.line9,
      L.line10,
      L.line22,
      L.line27b,
      L.line31,
      L.line5,
      L.line28,
      M.payouts,
      M.fromPayouts.line31,
      M.noOpening.line31,
      M.purchasesAsSupplies.line31,
      M.oneRate.atFirst,
      M.oneRate.atSecond,
    ];
    for (const c of figures) {
      assert.ok(html().includes(usd(c)), usd(c));
      assert.ok(page().text.includes(usd(c)), `text ${usd(c)}`);
    }
  });

  test("describes no program's screens, quotes no price, and carries the disclaimer", () => {
    const h = decode(html());
    const beforeCta = h.replace(/<div class="wrap"><div class="cta[\s\S]*$/, "");
    assert.ok(!/\$\d+(\.\d\d)? (a|per) (month|year|return)/i.test(beforeCta));
    for (const banned of [
      "Deluxe",
      "Premier",
      "Self-Employed edition",
      "Free Edition",
      "stars",
      "rating",
      "click ",
    ])
      assert.ok(!beforeCta.includes(banned), banned);
    assert.ok(h.includes("describes no program's screens"));
    assert.ok(h.includes("does not prepare or file returns"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.ok(page().text.includes(NOT_TAX_ADVICE));
  });

  test("its FAQ is in the page's structured data", () => {
    const faq = page().jsonLd.find((j) => j["@type"] === "FAQPage");
    assert.ok(faq.mainEntity.length >= 4);
    for (const q of faq.mainEntity) assert.ok(decode(html()).includes(q.name), q.name);
  });

  test("is in the sitemap, llms.txt and the footer", () => {
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${P}`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${P}`));
    assert.ok(read(fileFor("/")).includes(`href="${BASE_PATH}${P}"`));
  });
});
