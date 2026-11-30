// The sneaker reselling taxes page: its invented year goes through the app's own lot split (allocateLotCost,
// the "receipt" split), mileage pricing (priceMileage) and Schedule C worksheet (buildScheduleC), so the page
// and the app cannot drift apart; StockX's fees are the StockX page's own stockxFees. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve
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
  PUB_334_SALES_TAX_QUOTE,
  PUB_334_WITHDRAWN_QUOTE,
  SNEAKER_EXAMPLE,
  SNEAKER_YEAR,
  STOCKX_LEVEL1,
  sneakerYear,
  stockxFees,
} from "../src/pages.mjs";

const appSrc = new URL("../../seller-books/src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    let s = spec;
    if (s.startsWith("@shared/"))
      s = new URL(`shared/${s.slice(8)}`, appSrc).href;
    if (
      (s.startsWith(".") || s.startsWith("file:")) &&
      !/\.[cm]?[jt]s$/.test(s) &&
      ctx.parentURL
    ) {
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
const P = "/sneaker-reselling-taxes";
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-sneakers-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the sneaker reselling taxes page", () => {
  test("the release receipt's split is what the app's receipt split gives", async () => {
    const { allocateLotCost } = await import(
      new URL("worker/services/books/lots.ts", appSrc).href
    );
    const y = sneakerYear();
    for (const r of SNEAKER_EXAMPLE.receipts) {
      const a = allocateLotCost(
        r.totalCents,
        r.items.map((i) => ({
          id: i.id,
          manualCostCents: null,
          receiptPriceCents: i.priceCents,
        })),
        "receipt",
      );
      assert.equal(a.splitUsed, "receipt");
      assert.equal(a.unallocatedCents, 0);
      for (const i of r.items)
        assert.equal(
          y.items.find((x) => x.id === i.id).costCents,
          a.costs.get(i.id),
          i.id,
        );
    }
  });

  test("StockX's fees are the Level 1 rates and the minimum never binds", () => {
    for (const i of sneakerYear().items.filter(
      (x) => x.sold?.via === "stockx",
    )) {
      const f = stockxFees(i.sold.cents);
      assert.ok(
        Math.round((i.sold.cents * STOCKX_LEVEL1.transactionBp) / 10000) >
          STOCKX_LEVEL1.minimumFeeCents,
      );
      assert.equal(i.feeCents, f.transaction + f.processing);
    }
  });

  test("line 9 is what the app's mileage pricing gives at the IRS rates", async () => {
    const { priceMileage } = await import(
      new URL("shared/reference/mileage-rates.ts", appSrc).href
    );
    const app = priceMileage(SNEAKER_EXAMPLE.trips, null);
    assert.equal(sneakerYear().mileage.cents, app.cents);
    assert.equal(app.unpricedMiles, 0);
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = sneakerYear();
    const sold = y.items.filter((i) => i.sold);
    const ws = buildScheduleC({
      year: SNEAKER_YEAR,
      sales: sold.map((i) => ({
        kind: "order",
        date: i.sold.date,
        itemCents: i.sold.cents,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: i.sold.labelCents,
        fees: i.feeCents
          ? [{ kind: "marketplace_fee", amountCents: i.feeCents }]
          : [],
        cogsCents: i.costCents,
      })),
      charges: [],
      expenses: [
        {
          date: "2026-04-01",
          category: "supplies",
          amountCents: SNEAKER_EXAMPLE.suppliesCents,
        },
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
      mileage: SNEAKER_EXAMPLE.trips.map((t) => ({
        date: t.date,
        miles: t.miles,
      })),
    });
    const lines = Object.fromEntries(
      ws.lines
        .filter((l) => l.amountCents != null)
        .map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines))
      assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(
      ws.partIII.map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the figures hold together", () => {
    const y = sneakerYear();
    assert.deepEqual(y.lines, {
      1: 122500,
      4: 79460,
      5: 43040,
      9: 3158,
      10: 11460,
      22: 4275,
      "27a": 1499,
      28: 20392,
      31: 22648,
    });
    assert.deepEqual(y.partIII, {
      35: 0,
      36: 98900,
      40: 98900,
      41: 19440,
      42: 79460,
    });
    assert.equal(y.partIII[42] + y.partIII[41] + y.keptCents, y.purchasesCents);
    assert.equal(y.stockxSalesCents - y.stockxPayoutCents, 4740 + 4080);
    // the receipt's 8% tax is wholly inside its two pairs' costs
    const r = SNEAKER_EXAMPLE.receipts[0];
    assert.equal(
      y.items
        .filter((i) => i.lot === r.id)
        .reduce((s, i) => s + i.costCents, 0),
      r.totalCents,
    );
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(
      h,
      /<h1>Sneaker reselling taxes: pairs you flip, pairs you wear<\/h1>/,
    );
    for (const f of [
      "$356.40",
      "$226.80",
      "$129.60",
      "$47.40",
      "$347.60",
      "$194.40",
      "$794.60",
      "$226.48",
      "$31.58",
      "$90.00",
      "72.5",
      "76",
    ])
      assert.ok(h.includes(f), f);
    assert.ok(
      !h.includes("$-") && !h.includes("NaN") && !h.includes("undefined"),
    );
    assert.ok(h.includes(PUB_334_SALES_TAX_QUOTE));
    assert.ok(h.includes(PUB_334_WITHDRAWN_QUOTE.slice(0, 40)));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes(P));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes(P));
    assert.ok(read(fileFor("/stockx-taxes")).includes(P));
  });
});
