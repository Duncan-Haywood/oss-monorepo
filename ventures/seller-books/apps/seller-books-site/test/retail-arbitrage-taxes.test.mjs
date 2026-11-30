// The retail arbitrage taxes page: each receipt's items get their cost from the app's own allocateLotCost
// ("receipt" split: the total paid, tax included and coupons off, shared by shelf price), and the year goes
// through the app's priceMileage and buildScheduleC, so the page and the app cannot drift apart. The app's
// modules use its `@shared/` alias and extensionless paths, so a resolve hook maps them for this test only (as
// in test/furniture-flipping-taxes.test.mjs).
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
  ARBITRAGE_EXAMPLE,
  ARBITRAGE_YEAR,
  arbitrageYear,
  PUB_334_RETURNS_QUOTE,
  PUB_334_SALES_TAX_QUOTE,
  PUB_334_TRADE_DISCOUNT_QUOTE,
  PUB_334_WITHDRAWN_QUOTE,
  receiptShares,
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
const page = () => pages.find((p) => p.path === "/retail-arbitrage-taxes");
const html = () => read(fileFor("/retail-arbitrage-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-arbitrage-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the retail arbitrage taxes page", () => {
  test("each receipt's shares are what the app's receipt split gives, before and after a return", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    for (const r of ARBITRAGE_EXAMPLE.receipts) {
      const mine = receiptShares(r);
      const kept = r.items.filter((i) => !i.returned);
      const app = allocateLotCost(
        mine.totalCents,
        kept.map((i) => ({ id: i.id, manualCostCents: null, receiptPriceCents: i.priceCents })),
        "receipt",
      );
      assert.equal(app.splitUsed, "receipt");
      assert.deepEqual(app.warnings, []);
      assert.equal(app.unallocatedCents, 0);
      for (const s of mine.shares) assert.equal(app.costs.get(s.id), s.cents, `${r.id} ${s.id}`);
    }
    // The returned board game's refund is what its share of the receipt was before it went back.
    const march = ARBITRAGE_EXAMPLE.receipts[0];
    const before = allocateLotCost(
      march.totalCents,
      march.items.map((i) => ({
        id: i.id,
        manualCostCents: null,
        receiptPriceCents: i.priceCents,
      })),
      "receipt",
    );
    assert.equal(before.costs.get("game"), march.items[2].returned.refundCents);
  });

  test("line 9 is what the app's mileage pricing gives at the IRS rates", async () => {
    const { priceMileage } = await import(
      new URL("shared/reference/mileage-rates.ts", appSrc).href
    );
    const app = priceMileage(ARBITRAGE_EXAMPLE.trips, null);
    assert.equal(arbitrageYear().mileage.cents, app.cents);
    assert.equal(app.unpricedMiles, 0);
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = arbitrageYear();
    const ws = buildScheduleC({
      year: ARBITRAGE_YEAR,
      sales: y.items
        .filter((i) => i.sold)
        .map((i) => ({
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
        { date: "2026-03-01", category: "supplies", amountCents: ARBITRAGE_EXAMPLE.suppliesCents },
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
      mileage: ARBITRAGE_EXAMPLE.trips.map((t) => ({ date: t.date, miles: t.miles })),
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
    const y = arbitrageYear();
    assert.deepEqual(y.partIII, { 35: 0, 36: 21977, 40: 21977, 41: 964, 42: 21013 });
    assert.deepEqual(y.lines, {
      1: 40995,
      4: 21013,
      5: 19982,
      9: 4459,
      10: 6150,
      22: 2240,
      "27a": 3455,
      28: 16304,
      31: 3678,
    });
    // Every cent paid at a register is an item's cost, a refund, or the kept mixer.
    assert.equal(y.purchasesCents + y.refunds, y.paidAll);
    assert.equal(y.partIII[36] + y.keptCents + y.refunds, y.paidAll);
    // Tax on the three receipts: $5.80 + $6.52 + $18.12 (the June coupon took $10.00 off before tax).
    assert.equal(y.paidAll + 1000 - y.shelfAll, 580 + 652 + 1812);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Retail arbitrage taxes: sales tax, coupons, returns<\/h1>/);
    for (const f of [
      "$42.89",
      "$9.64",
      "$214.49",
      "$219.77",
      "$210.13",
      "$36.78",
      "$30.44",
      "$16.08",
    ]) {
      assert.ok(h.includes(f), f);
    }
    for (const q of [
      PUB_334_SALES_TAX_QUOTE,
      PUB_334_TRADE_DISCOUNT_QUOTE,
      PUB_334_RETURNS_QUOTE,
      PUB_334_WITHDRAWN_QUOTE,
    ]) {
      assert.ok(h.includes(q), q);
      assert.ok(page().text.includes(q), q);
    }
    assert.ok(h.includes("price on the receipt"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/retail-arbitrage-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/retail-arbitrage-taxes"));
  });
});
