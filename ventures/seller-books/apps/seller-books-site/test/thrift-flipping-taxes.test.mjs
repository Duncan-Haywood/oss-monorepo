// The thrift flipping taxes page: its invented year goes through the app's own lot split (allocateLotCost),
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
  PUB_334_PERSONAL_QUOTE,
  REG_161_6_QUOTE,
  THRIFT_EXAMPLE,
  THRIFT_YEAR,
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
const page = () => pages.find((p) => p.path === "/thrift-flipping-taxes");
const html = () => read(fileFor("/thrift-flipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-thrift-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the thrift flipping taxes page", () => {
  test("each haul's split is what the app's lot split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const y = thriftYear();
    for (const lot of THRIFT_EXAMPLE.lots) {
      const r = allocateLotCost(
        lot.totalCents,
        lot.items.map((i) => ({
          id: i.id,
          manualCostCents: null,
          estimatedValueCents: i.expectedCents,
        })),
        "value",
      );
      assert.equal(r.splitUsed, "value");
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
    const app = priceMileage(THRIFT_EXAMPLE.trips, null);
    const y = thriftYear();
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
    const y = thriftYear();
    const sold = y.items.filter((i) => i.sold);
    const ws = buildScheduleC({
      year: THRIFT_YEAR,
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
        { date: "2026-04-01", category: "supplies", amountCents: THRIFT_EXAMPLE.suppliesCents },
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
      mileage: THRIFT_EXAMPLE.trips.map((t) => ({ date: t.date, miles: t.miles })),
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
    const y = thriftYear();
    assert.deepEqual(y.lines, {
      1: 23500,
      4: 6665,
      5: 16835,
      9: 4644,
      10: 3055,
      22: 1840,
      "27a": 1944,
      28: 11483,
      31: 5352,
    });
    assert.deepEqual(y.partIII, { 35: 0, 36: 8661, 40: 8661, 41: 1996, 42: 6665 });
    const lotTotal = THRIFT_EXAMPLE.lots.reduce((s, l) => s + l.totalCents, 0) + 1299;
    assert.equal(y.purchasesCents, lotTotal);
    assert.equal(y.partIII[42] + y.partIII[41] + y.keptCents, y.purchasesCents);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Thrift flipping taxes: hauls, mileage, receipts<\/h1>/);
    for (const f of [
      "$46.20",
      "$16.31",
      "$4.08",
      "$46.44",
      "$86.61",
      "$19.96",
      "$66.65",
      "$53.52",
      "$30.55",
      "72.5",
      "76",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes(PUB_334_PERSONAL_QUOTE.slice(0, 40)));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(REG_161_6_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/thrift-flipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/thrift-flipping-taxes"));
  });
});
