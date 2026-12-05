// The estate and garage sale flipping taxes page: its invented year (a last-day box split evenly, an online
// auction lot split by expected price) goes through the app's own lot split (allocateLotCost),
// mileage pricing (priceMileage) and Schedule C worksheet (buildScheduleC), so the page and the app cannot
// drift apart. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve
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
  ESTATE_EXAMPLE,
  ESTATE_YEAR,
  IRC_1014_URL,
  PUB_334_PERSONAL_QUOTE,
  REG_161_6_QUOTE,
  thriftYear,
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
const page = () => pages.find((p) => p.path === "/estate-sale-flipping-taxes");
const html = () => read(fileFor("/estate-sale-flipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-estate-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the estate and garage sale flipping taxes page", () => {
  test("each lot's split is what the app's lot split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const y = thriftYear(ESTATE_EXAMPLE);
    for (const lot of ESTATE_EXAMPLE.lots) {
      const r = allocateLotCost(
        lot.totalCents,
        lot.items.map((i) => ({
          id: i.id,
          manualCostCents: null,
          estimatedValueCents: i.expectedCents,
        })),
        lot.split,
      );
      assert.equal(r.splitUsed, lot.split);
      assert.equal(r.unallocatedCents, 0);
      for (const i of lot.items) {
        assert.equal(y.items.find((x) => x.id === i.id).costCents, r.costs.get(i.id), i.id);
      }
    }
  });

  test("line 9 is what the app's mileage pricing gives at the IRS rates", async () => {
    const { priceMileage } = await import(
      new URL("shared/reference/mileage-rates.ts", appSrc).href
    );
    const app = priceMileage(ESTATE_EXAMPLE.trips, null);
    const y = thriftYear(ESTATE_EXAMPLE);
    assert.equal(y.mileage.cents, app.cents);
    assert.equal(app.unpricedMiles, 0);
    assert.deepEqual(
      y.mileage.byRate.map((g) => [g.from, g.cents, g.miles]),
      app.byRate.map((g) => [g.from, g.cents, g.miles]),
    );
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = thriftYear(ESTATE_EXAMPLE);
    const sold = y.items.filter((i) => i.sold);
    const ws = buildScheduleC({
      year: ESTATE_YEAR,
      sales: sold.map((i) => ({
        kind: "order",
        date: i.sold.date,
        itemCents: i.sold.cents,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: i.sold.labelCents,
        fees: [{ kind: "marketplace_fee", amountCents: i.sold.feeCents }],
        cogsCents: i.costCents,
      })),
      charges: [],
      expenses: [
        { date: "2026-04-01", category: "supplies", amountCents: ESTATE_EXAMPLE.suppliesCents },
      ],
      items: y.items.map((i) => ({
        acquiredDate: i.acquiredDate,
        costCents: i.costCents,
        status: i.sold ? "sold" : i.kept ? "personal_use" : "in_stock",
        disposedDate: i.sold ? i.sold.date : (i.kept ?? null),
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
      mileage: ESTATE_EXAMPLE.trips.map((t) => ({ date: t.date, miles: t.miles })),
    });
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the figures hold together", () => {
    const y = thriftYear(ESTATE_EXAMPLE);
    assert.deepEqual(y.lines, {
      1: 38300,
      4: 11042,
      5: 27258,
      9: 4861,
      10: 4979,
      22: 2650,
      "27b": 5075,
      28: 17565,
      31: 9693,
    });
    assert.deepEqual(y.partIII, { 35: 0, 36: 13306, 40: 13306, 41: 2264, 42: 11042 });
    const [box, auction] = ESTATE_EXAMPLE.lots;
    assert.equal(box.split, "even");
    assert.equal(auction.split, "value");
    assert.equal(auction.bidCents + auction.premiumCents + auction.taxCents, auction.totalCents);
    const lotTotal =
      ESTATE_EXAMPLE.lots.reduce((s, l) => s + l.totalCents, 0) +
      ESTATE_EXAMPLE.singles.reduce((s, x) => s + x.costCents, 0);
    assert.equal(y.purchasesCents, lotTotal);
    assert.equal(y.partIII[42] + y.partIII[41] + y.keptCents, y.purchasesCents);
    for (const i of y.items.filter((x) => x.lot === "box")) assert.equal(i.costCents, 800);
  });

  test("the page shows the three sellers, the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Estate and garage sale flipping taxes<\/h1>/);
    for (const f of [
      "$40.00",
      "$107.33",
      "$15.30",
      "$7.03",
      "$43.91",
      "$29.27",
      "$22.64",
      "$110.42",
      "$48.61",
      "$96.93",
      "66.5",
      "72.5",
      "76",
    ]) {
      assert.ok(h.includes(f), f);
    }
    for (const s of ["Your own things", "Things you inherited", "Things you bought to resell"]) {
      assert.ok(h.includes(s), s);
    }
    assert.ok(h.includes(IRC_1014_URL));
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes(PUB_334_PERSONAL_QUOTE.slice(0, 40)));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(REG_161_6_QUOTE));
    assert.ok(page().text.includes("IRC § 1014"));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/estate-sale-flipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/estate-sale-flipping-taxes"));
  });
});
