// The consignment taxes page: its invented year goes through the app's own Schedule C worksheet
// (buildScheduleC) and donations list (listDonations), so the page and the app cannot drift apart.
// buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve hook maps them
// for this test only (as in test/book-flipping-taxes.test.mjs).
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
  CONSIGN_EXAMPLE,
  CONSIGN_TERMS,
  CONSIGN_YEAR,
  consignYear,
  IRS_1099K_THRESHOLD_QUOTE,
  PUB_526_SAME_YEAR_QUOTE,
  PUB_538_POSSESSION_QUOTE,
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

const path = "/consignment-taxes";
let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === path);
const html = () => read(fileFor(path));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-consign-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

const status = (i) => (i.sold ? "sold" : i.donated ? "written_off" : "in_stock");
const disposed = (i) => (i.sold ? i.sold.date : (i.donated?.date ?? null));

function worksheetInput(y) {
  return {
    year: CONSIGN_YEAR,
    sales: y.items
      .filter((i) => i.sold)
      .map((i) => ({
        kind: "order",
        date: i.sold.date,
        itemCents: i.sold.cents,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: i.sold.labelCents ?? 0,
        // The shop's share as the mapped import files it (MAPPED_FEE_KINDS' "commission"); eBay's as final value.
        fees: [
          { kind: i.sold.at === "shop" ? "commission" : "final_value", amountCents: i.feeCents },
        ],
        cogsCents: i.costCents,
      })),
    charges: [],
    expenses: [],
    items: y.items.map((i) => ({
      title: i.title,
      acquiredDate: i.bought,
      costCents: i.costCents,
      status: status(i),
      disposedDate: disposed(i),
      donatedValueCents: i.donated?.valueCents ?? null,
    })),
    unallocatedLots: [],
    businessMiles: 0,
    mileageRateCents: null,
    mileage: [],
  };
}

describe("the consignment taxes page", () => {
  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = consignYear();
    const ws = buildScheduleC(worksheetInput(y));
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the shop's donation is listed with a $0 Publication 526 limit (bought the same year)", async () => {
    const { listDonations } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = consignYear();
    const d = listDonations(worksheetInput(y).items, CONSIGN_YEAR, `${CONSIGN_YEAR}-12-31`);
    assert.ok(d);
    const [only, ...rest] = d.items;
    assert.equal(rest.length, 0);
    assert.equal(only.title, "Silk scarves (three)");
    assert.equal(only.fromOpening, false);
    assert.equal(only.deductibleCents, 0);
  });

  test("the figures hold together", () => {
    const y = consignYear();
    assert.deepEqual(y.lines, {
      1: 26500,
      4: 5800,
      5: 20700,
      10: 9130,
      "27b": 550,
      28: 9680,
      31: 11020,
    });
    assert.deepEqual(y.partIII, { 35: 0, 36: 11000, 40: 11000, 41: 5200, 42: 5800 });
    // The shop's share is its invented percentage of each sale at the shop, and the checks are the rest.
    for (const i of y.items.filter((x) => x.sold?.at === "shop")) {
      assert.equal(i.feeCents, (i.sold.cents * CONSIGN_TERMS.shopPct) / 100, i.id);
      assert.equal(i.feeCents + i.payoutCents, i.sold.cents, i.id);
    }
    assert.equal(y.shopSalesCents - y.shopShareCents, y.payoutsCents);
    // Every cent bought is sold, donated or still at the shop.
    const soldCost = y.items.filter((i) => i.sold).reduce((s, i) => s + i.costCents, 0);
    assert.equal(soldCost + y.donatedCostCents, y.partIII[42]);
    assert.equal(y.partIII[42] + y.partIII[41], y.purchasesCents);
    assert.equal(CONSIGN_EXAMPLE.items.length, 6);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Consignment taxes: the shop split and unsold pieces<\/h1>/);
    for (const f of ["$265.00", "$58.00", "$91.30", "$110.20", "$52.00", "$126.00", "$84.00"]) {
      assert.ok(h.includes(f), f);
    }
    for (const q of [
      PUB_538_POSSESSION_QUOTE,
      PUB_526_SAME_YEAR_QUOTE,
      IRS_1099K_THRESHOLD_QUOTE,
    ]) {
      assert.ok(h.includes(q.slice(0, 60)), q.slice(0, 30));
      assert.ok(page().text.includes(q.slice(0, 60)) || q === IRS_1099K_THRESHOLD_QUOTE);
    }
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes(path));
    assert.ok(read("sitemap.xml").includes(path));
    assert.ok(read(fileFor("/antique-mall-booth-taxes")).includes(path));
  });
});
