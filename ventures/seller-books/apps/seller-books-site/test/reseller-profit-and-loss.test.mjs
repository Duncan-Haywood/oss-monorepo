// The reseller profit and loss page: its invented shop goes through the app's own Schedule C worksheet
// (buildScheduleC), so every figure the page prints is the app's. buildScheduleC imports with the app's
// `@shared/` alias and extensionless paths, so a resolve hook maps them for this test only (as in
// test/year-end-inventory-count.test.mjs).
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
  PNL_COSTS,
  PNL_SALES,
  PNL_STOCK,
  PNL_YEAR,
  pnlMileageRateCents,
  resellerPnl,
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

const PATH = "/reseller-profit-and-loss";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === PATH);
const html = () => read(fileFor(PATH));
const usd = (c) =>
  `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-pnl-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** The shop as the app's worksheet takes it: the year's sales in one order and one refund. */
function appInput() {
  const s = PNL_SALES;
  return {
    year: PNL_YEAR,
    sales: [
      {
        kind: "order",
        date: `${PNL_YEAR}-06-30`,
        itemCents: s.itemCents,
        shippingChargedCents: s.shippingChargedCents,
        refundCents: 0,
        shippingLabelCents: s.shippingLabelCents,
        fees: [
          { kind: "final_value", amountCents: s.finalValueFeeCents },
          { kind: "advertising", amountCents: s.promotedFeeCents },
        ],
      },
      {
        kind: "refund",
        date: `${PNL_YEAR}-07-15`,
        itemCents: 0,
        shippingChargedCents: 0,
        refundCents: s.refundCents,
        shippingLabelCents: 0,
        fees: [],
      },
    ],
    charges: [
      {
        date: `${PNL_YEAR}-01-01`,
        kind: "subscription",
        amountCents: PNL_COSTS.storeSubscriptionCents,
      },
    ],
    expenses: [
      { date: `${PNL_YEAR}-03-01`, category: "supplies", amountCents: PNL_COSTS.suppliesCents },
    ],
    items: PNL_STOCK.map((i) => ({
      acquiredDate: i.acquiredDate,
      costCents: i.costCents,
      status: i.status,
      disposedDate: i.disposedDate,
    })),
    unallocatedLots: [],
    businessMiles: PNL_COSTS.businessMiles,
    mileageRateCents: pnlMileageRateCents(),
  };
}

describe("the reseller profit and loss page", () => {
  test("every Schedule C line the page names is what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const ws = buildScheduleC(appInput());
    const got = Object.fromEntries(
      [...ws.lines, ...ws.partIII].map((l) => [l.line, l.amountCents]),
    );
    const mine = resellerPnl().lines;
    for (const [n, v] of Object.entries(mine)) assert.equal(got[n], v, `line ${n}`);
  });

  test("the figures hold together", () => {
    const p = resellerPnl();
    assert.equal(p.netProfit, 565_600);
    assert.equal(p.cogs, 800_000);
    assert.equal(p.cashView, 669_600);
    assert.equal(p.lines[3] - p.lines[4], p.lines[5]);
    assert.equal(p.lines[7] - p.lines[28], p.lines[31]);
    assert.equal(p.lines[35] + p.lines[36] - p.lines[41], p.lines[42]);
    // The gap to "payouts minus spending" is mileage plus cost of goods less purchases, nothing else.
    assert.equal(p.cashView - p.netProfit, p.car + (p.cogs - p.purchases));
    assert.equal(pnlMileageRateCents(), 70);
  });

  test("the page prints the worked figures and links into the site", () => {
    const h = html();
    const p = resellerPnl();
    for (const c of [
      p.netSales,
      p.cogs,
      p.grossProfit,
      p.expenses,
      p.netProfit,
      p.payouts,
      p.cashView,
    ])
      assert.ok(h.includes(usd(c)), usd(c));
    for (const to of ["/cost-of-goods-sold", "/schedule-c-worksheet", "/mileage-deduction"])
      assert.ok(h.includes(`href="${BASE_PATH}${to}"`), to);
    assert.ok(h.includes("FAQPage"));
    assert.ok(page().text.includes(NOT_TAX_ADVICE));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}<`));
  });
});
