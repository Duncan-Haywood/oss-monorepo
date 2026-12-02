// The dropshipping taxes page: the year goes through the app's own buildScheduleC, each supplier order an item
// bought and sold the same day and linked to its sale, so the page and the app cannot drift apart. The app's
// modules use its `@shared/` alias and extensionless paths, so a resolve hook maps them for this test only (as
// in test/retail-arbitrage-taxes.test.mjs).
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
  DROPSHIP_EXAMPLE,
  DROPSHIP_YEAR,
  dropshipCost,
  dropshipYear,
  PUB_334_RETURNS_QUOTE,
  PUB_334_SALES_TAX_QUOTE,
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
const page = () => pages.find((p) => p.path === "/dropshipping-taxes");
const html = () => read(fileFor("/dropshipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-dropship-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the dropshipping taxes page", () => {
  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const ex = DROPSHIP_EXAMPLE;
    const y = dropshipYear();
    const ws = buildScheduleC({
      year: DROPSHIP_YEAR,
      sales: [
        ...ex.orders.map((o) => ({
          kind: "order",
          date: o.date,
          itemCents: o.itemCents,
          shippingChargedCents: o.shippingCents,
          refundCents: 0,
          shippingLabelCents: 0,
          fees: [{ kind: "payment_processing", amountCents: o.feeCents }],
          cogsCents: dropshipCost(o),
        })),
        ...ex.orders
          .filter((o) => o.refund)
          .map((o) => ({
            kind: "refund",
            date: o.refund.date,
            itemCents: 0,
            shippingChargedCents: 0,
            refundCents: o.refund.buyerCents,
            shippingLabelCents: 0,
            fees: [],
          })),
      ],
      charges: [],
      expenses: [
        ...ex.orders.map((o) => ({
          date: o.date,
          category: "shipping_postage",
          amountCents: o.supplier.shippingCents,
        })),
        { date: "2026-06-30", category: "advertising", amountCents: ex.adsCents },
        {
          date: "2026-12-31",
          category: "software_subscriptions",
          amountCents: ex.subscriptionsCents,
        },
      ],
      // Each supplier order is an item bought for a sale already made: acquired and sold the same day.
      items: ex.orders.map((o) => ({
        acquiredDate: o.date,
        costCents: dropshipCost(o),
        status: "sold",
        disposedDate: o.date,
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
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
    const y = dropshipYear();
    assert.deepEqual(y.partIII, { 35: 0, 36: 106793, 40: 106793, 41: 0, 42: 106793 });
    assert.deepEqual(y.lines, {
      1: 307593,
      2: 12497,
      3: 295096,
      4: 106793,
      5: 188303,
      8: 52000,
      10: 10692,
      "27b": 63355,
      28: 126047,
      31: 62256,
    });
    // Every cent paid to suppliers is cost of goods, shipping on line 27b, or came back as a refund.
    assert.equal(y.partIII[42] + y.postage + y.supplierRefunds, y.paidSuppliers);
    assert.equal(y.partIII[41], 0);
    assert.equal(y.supplierTax, 103);
    assert.equal(dropshipCost(DROPSHIP_EXAMPLE.orders.find((o) => o.id === "posture")), 0);
    assert.equal(dropshipCost(DROPSHIP_EXAMPLE.orders.find((o) => o.id === "massager")), 4150);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    const y = dropshipYear();
    assert.match(h, /<h1>Dropshipping taxes: income, supplier costs, refunds<\/h1>/);
    const usd = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
    for (const c of [y.lines[1], y.lines[2], y.lines[31], y.partIII[42], 1523, 4150]) {
      assert.ok(h.includes(usd(c)), usd(c));
    }
    for (const q of [PUB_334_SALES_TAX_QUOTE, PUB_334_RETURNS_QUOTE]) {
      assert.ok(h.includes(q), q);
      assert.ok(page().text.includes(q), q);
    }
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/dropshipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/dropshipping-taxes"));
  });
});
