// The furniture flipping taxes page: its invented year goes through the app's own mileage pricing
// (priceMileage) and Schedule C worksheet (buildScheduleC), so the page and the app cannot drift apart. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve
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
  FURNITURE_EXAMPLE,
  FURNITURE_YEAR,
  furnitureYear,
  LINE_37_FORM_TEXT,
  PUB_334_FREIGHT_IN_QUOTE,
  PUB_334_MATERIALS_QUOTE,
  pieceCost,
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
const page = () => pages.find((p) => p.path === "/furniture-flipping-taxes");
const html = () => read(fileFor("/furniture-flipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-furniture-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the furniture flipping taxes page", () => {
  test("line 9 is what the app's mileage pricing gives at the IRS rates", async () => {
    const { priceMileage } = await import(
      new URL("shared/reference/mileage-rates.ts", appSrc).href
    );
    const app = priceMileage(FURNITURE_EXAMPLE.trips, null);
    const y = furnitureYear();
    assert.equal(y.mileage.cents, app.cents);
    assert.equal(app.unpricedMiles, 0);
  });

  test("the year's lines and the app's Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = furnitureYear();
    const ex = FURNITURE_EXAMPLE;
    const ws = buildScheduleC({
      year: FURNITURE_YEAR,
      sales: ex.pieces
        .filter((p) => p.sold)
        .map((p) => ({
          kind: "order",
          date: p.sold.date,
          itemCents: p.sold.cents,
          shippingChargedCents: 0,
          refundCents: 0,
          shippingLabelCents: 0,
          fees: p.sold.feeCents ? [{ kind: "marketplace_fee", amountCents: p.sold.feeCents }] : [],
          cogsCents: pieceCost(p),
        })),
      charges: [],
      expenses: [
        { date: "2026-03-01", category: "supplies", amountCents: ex.suppliesCents },
        { date: ex.sander.date, category: "equipment", amountCents: ex.sander.cents },
      ],
      items: ex.pieces.map((p) => ({
        acquiredDate: p.date,
        costCents: pieceCost(p),
        status: p.sold ? "sold" : "in_stock",
        disposedDate: p.sold ? p.sold.date : null,
        // "Add to cost" on the piece: its materials and its hauler, dated the day it came home.
        additions: [
          { date: p.date, kind: "materials", amountCents: p.materialsCents },
          { date: p.date, kind: "other", amountCents: p.haulingCents },
        ].filter((a) => a.amountCents > 0),
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
      mileage: ex.trips.map((t) => ({ date: t.date, miles: t.miles })),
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
    const y = furnitureYear();
    assert.deepEqual(y.partIII, {
      35: 0,
      36: 23200,
      38: 15325,
      39: 3500,
      40: 42025,
      41: 5860,
      42: 36165,
    });
    assert.deepEqual(y.lines, {
      1: 99000,
      4: 36165,
      5: 62835,
      9: 4655,
      10: 975,
      22: 4680,
      "27a": 12900,
      28: 23210,
      31: 39625,
    });
    // Every dollar put into a piece is either this year's cost of goods or next year's opening stock.
    const all = FURNITURE_EXAMPLE.pieces.reduce((s, p) => s + pieceCost(p), 0);
    assert.equal(y.partIII[42] + y.partIII[41], all);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Furniture flipping taxes: paint, hauling, profit<\/h1>/);
    for (const f of [
      "$133.40",
      "$153.25",
      "$420.25",
      "$58.60",
      "$361.65",
      "$396.25",
      "$46.55",
      "$18.60",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(h.includes(PUB_334_MATERIALS_QUOTE));
    assert.ok(h.includes(PUB_334_FREIGHT_IN_QUOTE));
    assert.ok(h.includes(LINE_37_FORM_TEXT));
    assert.ok(h.includes("Add to cost"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(PUB_334_MATERIALS_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/furniture-flipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/furniture-flipping-taxes"));
  });
});
