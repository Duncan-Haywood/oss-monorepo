// The year-end inventory count page: its invented shop goes through the app's own stock count
// (src/shared/stock-count.ts) and Schedule C worksheet (buildScheduleC), before and after the count, so
// the page and the app cannot drift apart. buildScheduleC imports with the app's `@shared/` alias and
// extensionless paths, so a resolve hook maps them for this test only (as in test/unsold-inventory.test.mjs).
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
  COUNT_DATE,
  COUNT_EXAMPLE,
  COUNT_SHEET_COLUMNS,
  COUNT_YEAR,
  countItemState,
  countPartIII,
  countResult,
  PUB_334_PERSONAL_QUOTE,
  PUB_538_LOSS_QUOTE,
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

const stockCount = () => import(new URL("shared/stock-count.ts", appSrc).href);

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/year-end-inventory-count");
const html = () => read(fileFor("/year-end-inventory-count"));

const appItem = (i, afterCount) => ({
  id: i.id,
  title: i.title,
  sku: i.sku,
  acquiredDate: i.acquiredDate,
  costCents: i.costCents,
  lotName: null,
  source: null,
  ...countItemState(i, afterCount),
});

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-count-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the year-end inventory count page", () => {
  test("the count sheet's columns are the app's", async () => {
    const { COUNT_SHEET_HEADER } = await stockCount();
    assert.deepEqual(COUNT_SHEET_COLUMNS, [...COUNT_SHEET_HEADER]);
  });

  test("the count's list and sums are what the app's stock count gives", async () => {
    const { expectedOnCount, summariseCount, matchCode } = await stockCount();
    const c = countResult();
    const expected = expectedOnCount(
      COUNT_EXAMPLE.map((i) => appItem(i, false)),
      COUNT_DATE,
    );
    assert.deepEqual(
      expected.map((i) => i.id),
      c.expected.map((i) => i.id),
    );
    // Ticking by SKU, as a scanner would, finds the same items.
    const found = new Set();
    for (const i of c.found) {
      const m = matchCode(expected, found, i.sku.toLowerCase());
      assert.equal(m.kind, "found");
      found.add(m.item.id);
    }
    const s = summariseCount(expected, found);
    assert.equal(s.expected, c.expected.length);
    assert.equal(s.expectedCents, c.expectedCents);
    assert.equal(s.found, c.found.length);
    assert.equal(s.foundCents, c.foundCents);
    assert.equal(s.missingCents, c.missingCents);
    assert.equal(c.goneCents + c.keptCents, c.missingCents);
  });

  test("what the page says the count does is what the app says", async () => {
    const { countEffect } = await stockCount();
    const c = countResult();
    const B = countPartIII(COUNT_EXAMPLE, false);
    const A = countPartIII(COUNT_EXAMPLE, true);
    const usd = (n) => `$${(n / 100).toFixed(2)}`;
    assert.ok(countEffect(COUNT_DATE, "written_off", c.goneCents).includes(usd(A[42] - B[42])));
    assert.ok(countEffect(COUNT_DATE, "personal_use", c.keptCents).includes(usd(B[36] - A[36])));
  });

  test("Part III before and after the count is what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    for (const afterCount of [false, true]) {
      const ws = buildScheduleC({
        year: COUNT_YEAR,
        sales: [],
        charges: [],
        expenses: [],
        items: COUNT_EXAMPLE.map((i) => appItem(i, afterCount)),
        unallocatedLots: [],
        businessMiles: 0,
        mileageRateCents: null,
        mileage: [],
      });
      const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
      const mine = countPartIII(COUNT_EXAMPLE, afterCount);
      for (const n of ["35", "36", "40", "41", "42"])
        assert.equal(partIII[n], mine[n], `Part III line ${n}, after=${afterCount}`);
    }
  });

  test("the figures hold together", () => {
    const B = countPartIII(COUNT_EXAMPLE, false);
    const A = countPartIII(COUNT_EXAMPLE, true);
    assert.deepEqual([B[35], B[36], B[41], B[42]], [2300, 15450, 12250, 5500]);
    assert.deepEqual([A[35], A[36], A[41], A[42]], [2300, 13600, 6600, 9300]);
    const c = countResult();
    assert.equal(c.goneCents, 3800);
    assert.equal(c.keptCents, 1850);
    assert.equal(A[42] - B[42], c.goneCents);
    assert.equal(B[41] - A[41], c.missingCents);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Year-end inventory count for resellers<\/h1>/);
    for (const f of ["$122.50", "$66.00", "$55.00", "$93.00", "$38.00", "$18.50", "$136.00"])
      assert.ok(h.includes(f), f);
    assert.ok(h.includes(PUB_334_PERSONAL_QUOTE.slice(0, 40)));
    assert.ok(h.includes(PUB_538_LOSS_QUOTE.slice(0, 40)));
    assert.ok(h.includes("Found (Y/N)"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/year-end-inventory-count"));
    assert.ok(read("sitemap.xml").includes("/year-end-inventory-count"));
    for (const from of ["/cost-of-goods-sold", "/unsold-inventory"])
      assert.ok(read(fileFor(from)).includes("/year-end-inventory-count"), from);
  });
});
