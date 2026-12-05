// The coin flipping taxes page: its invented year goes through the app's own Schedule C worksheet
// (buildScheduleC), so the page and the app cannot drift apart. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve
// hook maps them for this test only (as in test/unsold-inventory.test.mjs).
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
  COIN_EXAMPLE,
  COIN_YEAR,
  coinCost,
  coinYear,
  FORM_8300_QUOTE,
  I1099B_METALS_QUOTE,
  I1099B_SINGLE_COIN_QUOTE,
  TOPIC_409_COLLECTIBLES_QUOTE,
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

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/coin-flipping-taxes");
const html = () => read(fileFor("/coin-flipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-coins-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the coin flipping taxes page", () => {
  test("the year's lines and Part III, grading on 39, are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = coinYear();
    const ex = COIN_EXAMPLE;
    const ws = buildScheduleC({
      year: COIN_YEAR,
      sales: ex.coins
        .filter((c) => c.sold)
        .map((c) => ({
          kind: "order",
          date: c.sold.date,
          itemCents: c.sold.cents,
          shippingChargedCents: 0,
          refundCents: 0,
          shippingLabelCents: 0,
          fees: c.sold.feeCents ? [{ kind: "marketplace_fee", amountCents: c.sold.feeCents }] : [],
          cogsCents: coinCost(c),
        })),
      charges: [],
      expenses: [
        { date: "2026-01-20", category: "supplies", amountCents: ex.suppliesCents },
        { date: "2026-06-13", category: "rent", amountCents: ex.tableCents },
      ],
      items: ex.coins.map((c) => ({
        acquiredDate: c.date,
        costCents: coinCost(c),
        materialsCents: 0,
        otherCostsCents: c.gradingCents,
        status: c.sold ? "sold" : "in_stock",
        disposedDate: c.sold ? c.sold.date : null,
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
      mileage: [],
    });
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    assert.deepEqual(partIII, y.partIII);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the figures hold together", () => {
    const y = coinYear();
    assert.deepEqual(y.partIII, { 35: 0, 36: 113250, 39: 4300, 40: 117550, 41: 43800, 42: 73750 });
    assert.deepEqual(y.lines, {
      1: 89200,
      4: 73750,
      5: 15450,
      10: 5640,
      "20b": 4500,
      22: 2150,
      28: 12290,
      31: 3160,
    });
    const all = COIN_EXAMPLE.coins.reduce((s, c) => s + coinCost(c), 0);
    assert.equal(y.partIII[42] + y.partIII[41], all);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Coin flipping taxes: dealer or collector, 1099-B<\/h1>/);
    for (const f of ["$1,132.50", "$43.00", "$438.00", "$737.50", "$892.00", "$31.60", "$12.50"]) {
      assert.ok(h.includes(f), f);
    }
    for (const q of [
      I1099B_METALS_QUOTE,
      I1099B_SINGLE_COIN_QUOTE,
      TOPIC_409_COLLECTIBLES_QUOTE,
      FORM_8300_QUOTE,
    ]) {
      assert.ok(h.includes(q), q);
      assert.ok(page().text.includes(q), q);
    }
    assert.ok(h.includes("Add to cost"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/coin-flipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/coin-flipping-taxes"));
  });
});
