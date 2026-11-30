// The shipping costs page: its invented year goes through the app's own Schedule C worksheet (buildScheduleC),
// with the box's freight as each jacket's dated "Hauling or freight in" addition and the counter label as a
// postage expense, so the page and the app cannot drift apart. buildScheduleC imports with the app's `@shared/`
// alias and extensionless paths, so a resolve hook maps them for this test only (as in
// test/book-flipping-taxes.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { PUB_334_FREIGHT_IN_QUOTE, SHIP_EXAMPLE, SHIP_YEAR, shipYear } from "../src/pages.mjs";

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
const page = () => pages.find((p) => p.path === "/shipping-costs");
const html = () => read(fileFor("/shipping-costs"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-shipping-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the shipping costs page", () => {
  test("the box's price and freight split evenly, as the app's lot split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const y = shipYear();
    const ids = SHIP_EXAMPLE.box.items.map((t) => ({
      id: t,
      manualCostCents: null,
      estimatedValueCents: null,
    }));
    const price = allocateLotCost(SHIP_EXAMPLE.box.priceCents, ids, "even");
    const freight = allocateLotCost(SHIP_EXAMPLE.box.freightCents, ids, "even");
    for (const i of y.items) {
      assert.equal(i.priceCents, price.costs.get(i.title), i.title);
      assert.equal(i.freightCents, freight.costs.get(i.title), i.title);
    }
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const ex = SHIP_EXAMPLE;
    const y = shipYear();
    const counter = ex.sales.filter((s) => s.labelFrom === "counter");
    const ws = buildScheduleC({
      year: SHIP_YEAR,
      sales: ex.sales.map((s) => ({
        kind: "order",
        date: s.date,
        itemCents: s.itemCents,
        shippingChargedCents: s.shippingChargedCents,
        refundCents: 0,
        // A marketplace label arrives on the sale; a counter label is typed in as an expense.
        shippingLabelCents: s.labelFrom === "platform" ? s.labelCents : 0,
        fees: [{ kind: "final_value", amountCents: s.feeCents }],
        cogsCents: y.items.find((i) => i.title === s.what).costCents,
      })),
      charges: [],
      expenses: [
        { date: "2026-02-20", category: "supplies", amountCents: ex.suppliesCents },
        ...counter.map((s) => ({
          date: s.date,
          category: "shipping_postage",
          amountCents: s.labelCents,
        })),
      ],
      items: y.items.map((i) => ({
        acquiredDate: ex.box.date,
        costCents: i.costCents,
        additions: [{ date: ex.box.delivered, kind: "other", amountCents: i.freightCents }],
        status: i.sale ? "sold" : "in_stock",
        disposedDate: i.sale ? i.sale.date : null,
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
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the figures hold together", () => {
    const y = shipYear();
    assert.deepEqual(y.lines, {
      1: 20800,
      4: 10350,
      5: 10450,
      10: 2065,
      22: 2400,
      "27a": 1920,
      28: 6385,
      31: 4065,
    });
    assert.deepEqual(y.partIII, { 35: 0, 36: 12000, 39: 1800, 40: 13800, 41: 3450, 42: 10350 });
    assert.equal(y.buyerShipping, 1100);
    // eBay's payouts: sales and buyer shipping less fees and labels.
    assert.equal(y.payouts, 8600 - 1040 - 525 + (6500 - 845 - 610));
    // Every cent of price and freight is in cost of goods sold or closing inventory.
    assert.equal(
      y.partIII[42] + y.partIII[41],
      SHIP_EXAMPLE.box.priceCents + SHIP_EXAMPLE.box.freightCents,
    );
  });

  test("the page shows the figures, the quoted rule, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Shipping costs for resellers: labels, supplies, freight<\/h1>/);
    for (const f of [
      "$208.00",
      "$11.00",
      "$19.20",
      "$34.50",
      "$4.50",
      "$103.50",
      "$40.65",
      "$120.80",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(h.includes(PUB_334_FREIGHT_IN_QUOTE));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(PUB_334_FREIGHT_IN_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/shipping-costs"));
    assert.ok(read(fileFor("/ebay-taxes")).includes("/shipping-costs"));
  });
});
