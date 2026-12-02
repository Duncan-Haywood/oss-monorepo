// The crosslisting taxes page: its invented four-platform year goes through the app's own code, so the page and
// the app cannot drift apart: fullyRefundedOrderIds (the cancelled double sale is nothing sold), buildScheduleC
// (lines 1 to 31 and Part III), buildPnl (the by-platform table) and reconcile1099k (eBay's form against the
// books). The app's modules import with its `@shared/` alias and extensionless paths, so a resolve hook maps them
// for this test only (as in test/sneaker-reselling-taxes.test.mjs).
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
  CROSSLIST_EXAMPLE,
  CROSSLIST_YEAR,
  crosslistYear,
  IRS_1099K_THRESHOLD_QUOTE,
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
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const P = "/crosslisting-taxes";
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));

/** The year as the app's books hold it: per platform, one order row for the year's sales, plus the double sale. */
function saleRows() {
  const ds = CROSSLIST_EXAMPLE.doubleSale;
  const rows = [];
  for (const p of CROSSLIST_EXAMPLE.platforms) {
    const cancelled = p.name === ds.cancelledOn;
    rows.push({
      id: `${p.id}-year`,
      platform: p.id,
      kind: "order",
      orderId: `${p.id}-year`,
      date: "2026-06-30",
      itemCents: p.itemCents - (cancelled ? ds.itemCents : 0),
      shippingChargedCents: p.shippingChargedCents - (cancelled ? ds.shippingChargedCents : 0),
      refundCents: 0,
      shippingLabelCents: p.labelCents,
      fees: [{ kind: "marketplace_fee", amountCents: p.feeCents }],
      cogsCents: p.cogsCents,
    });
    if (cancelled) {
      const base = {
        platform: p.id,
        orderId: "double-sale",
        date: ds.date,
        shippingLabelCents: 0,
        fees: [],
      };
      rows.push({
        ...base,
        id: "double-sale",
        kind: "order",
        itemCents: ds.itemCents,
        shippingChargedCents: ds.shippingChargedCents,
        refundCents: 0,
        cogsCents: null,
      });
      rows.push({
        ...base,
        id: "double-sale-refund",
        kind: "refund",
        itemCents: 0,
        shippingChargedCents: 0,
        refundCents: ds.itemCents + ds.shippingChargedCents,
        cogsCents: null,
      });
    }
  }
  return rows;
}

/** The rows with the app's own rule applied: an order refunded in full carries no cost and none is missing. */
async function booked() {
  const { fullyRefundedOrderIds } = await app("worker/services/books/refunded.ts");
  const rows = saleRows();
  const refunded = fullyRefundedOrderIds(rows);
  return {
    refunded,
    sales: rows.map((r) => (refunded.has(r.id) ? { ...r, cogsCents: 0, unitsWithoutCost: 0 } : r)),
  };
}

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-crosslist-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the crosslisting taxes page", () => {
  test("the cancelled double sale is the only order the app reads as refunded in full", async () => {
    const { refunded } = await booked();
    assert.deepEqual([...refunded], ["double-sale"]);
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await app("worker/services/books/schedule-c.ts");
    const ex = CROSSLIST_EXAMPLE;
    const y = crosslistYear();
    const sold = ex.openingCents + ex.purchasesCents - ex.closingCents;
    const ws = buildScheduleC({
      year: CROSSLIST_YEAR,
      sales: (await booked()).sales,
      charges: [],
      expenses: [
        { date: "2026-03-01", category: "supplies", amountCents: ex.suppliesCents },
        ...Array.from({ length: 12 }, (_, m) => ({
          date: `2026-${String(m + 1).padStart(2, "0")}-05`,
          category: "software_subscriptions",
          amountCents: ex.toolMonthlyCents,
        })),
      ],
      // Inventory as three blocks: last year's stock (sold in 2026), this year's purchases sold, and those
      // still on hand at the end of the year.
      items: [
        {
          acquiredDate: "2025-11-01",
          costCents: ex.openingCents,
          status: "sold",
          disposedDate: "2026-02-01",
        },
        {
          acquiredDate: "2026-03-01",
          costCents: sold - ex.openingCents,
          status: "sold",
          disposedDate: "2026-08-01",
        },
        {
          acquiredDate: "2026-09-01",
          costCents: ex.closingCents,
          status: "in_stock",
          disposedDate: null,
        },
      ],
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
    });
    const lines = {};
    for (const l of ws.lines.filter((x) => x.amountCents != null))
      if (!(l.line in lines)) lines[l.line] = l.amountCents;
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.equal(ws.unlinkedSales, null, "the double sale is not a sale missing its item");
  });

  test("the by-platform table is the app's P&L by platform", async () => {
    const { buildPnl } = await app("worker/services/books/pnl.ts");
    const pnl = buildPnl("2026-01-01", "2026-12-31", {
      sales: (await booked()).sales.map((s) => ({ ...s, salesTaxCents: 0 })),
      charges: [],
      expenses: [],
    });
    assert.equal(pnl.total.ordersWithoutCost, 0);
    for (const p of crosslistYear().platforms) {
      const c = pnl.byPlatform.find((x) => x.platform === p.id);
      assert.ok(c, p.id);
      assert.equal(c.refundsCents, p.refundCents, `${p.id} refunds`);
      assert.equal(c.cogsCents, p.cogsCents, `${p.id} cost of goods`);
      assert.equal(c.itemSalesCents + c.shippingChargedCents, p.grossCents, `${p.id} sales`);
    }
  });

  test("eBay's box 1a, payments before the refund, matches the books in the app's 1099-K check", async () => {
    const { reconcile1099k } = await import(new URL("shared/reconcile-1099k.ts", appSrc).href);
    const ebay = crosslistYear().platforms.find((p) => p.id === "ebay");
    const books = (await booked()).sales
      .filter((s) => s.platform === "ebay")
      .map((s) => ({
        month: s.date.slice(0, 7),
        orders: s.kind === "order" ? 1 : 0,
        itemSalesCents: s.itemCents,
        shippingChargedCents: s.shippingChargedCents,
        salesTaxCollectedCents: 0,
        refundsCents: s.refundCents,
      }));
    const r = reconcile1099k({ year: 2026, platform: "ebay", box1aCents: ebay.grossCents, books });
    assert.equal(r.matches, true);
    assert.equal(r.closest, "items_shipping");
    assert.equal(r.refundsCents, CROSSLIST_EXAMPLE.doubleSale.itemCents + 900);
    // Kept, the cancelled order ties the books to the form exactly; the refund is named as its own finding.
    assert.equal(r.bases.find((b) => b.key === "items_shipping").differenceCents, 0);
    assert.ok(r.findings.some((f) => /Refunds of \$94\.00/.test(f)));
  });

  test("the figures hold together", () => {
    const y = crosslistYear();
    assert.deepEqual(y.lines, {
      1: 5471500,
      2: 9400,
      3: 5462100,
      4: 1616000,
      5: 3846100,
      10: 754240,
      22: 48500,
      "27b": 325788,
      28: 1128528,
      31: 2717572,
    });
    // Only eBay crosses the federal line; Poshmark has over 200 orders but stays under $20,000.
    assert.deepEqual(
      y.platforms.map((p) => [p.id, p.federalForm]),
      [
        ["ebay", true],
        ["poshmark", false],
        ["mercari", false],
        ["depop", false],
      ],
    );
    const posh = y.platforms.find((p) => p.id === "poshmark");
    assert.ok(posh.orders > 200 && posh.grossCents < 2000000);
    assert.ok(y.formsCents < y.lines[1] / 2);
    // The per-platform kept figures add up to gross profit less fees and labels.
    const kept = y.platforms.reduce((s, p) => s + p.netCents, 0);
    const labels = y.platforms.reduce((s, p) => s + p.labelCents, 0);
    assert.equal(
      kept,
      y.lines[3] - y.lines[10] - labels - y.platforms.reduce((s, p) => s + p.cogsCents, 0),
    );
    assert.equal(
      y.platforms.reduce((s, p) => s + p.cogsCents, 0),
      y.lines[4],
    );
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Crosslisting taxes: one stock, several platforms<\/h1>/);
    for (const f of [
      "$54,715.00",
      "$24,155.00",
      "$94.00",
      "$27,175.72",
      "$7,542.40",
      "$359.88",
      "66¢",
    ])
      assert.ok(h.includes(f), f);
    assert.ok(!h.includes("$-") && !h.includes("NaN") && !h.includes("undefined"));
    assert.ok(h.includes(IRS_1099K_THRESHOLD_QUOTE.slice(0, 60)));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes(P));
    assert.ok(read("sitemap.xml").includes("crosslisting-taxes"));
    assert.ok(read(fileFor("/1099-k")).includes(P));
  });
});
