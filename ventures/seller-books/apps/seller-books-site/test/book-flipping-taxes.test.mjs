// The book flipping taxes page: its invented year goes through the app's own lot split (allocateLotCost) and
// Schedule C worksheet (buildScheduleC), so the page and the app cannot drift apart. buildScheduleC imports
// with the app's `@shared/` alias and extensionless paths, so a resolve hook maps them for this test only (as
// in test/thrift-flipping-taxes.test.mjs).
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
  BOOK_EXAMPLE,
  BOOK_YEAR,
  bookYear,
  PUB_334_PERSONAL_QUOTE,
  PUB_538_POSSESSION_QUOTE,
  REG_161_6_QUOTE,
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
const page = () => pages.find((p) => p.path === "/book-flipping-taxes");
const html = () => read(fileFor("/book-flipping-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-books-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

const status = (i) =>
  i.sold ? "sold" : i.kept ? "personal_use" : i.recycled ? "written_off" : "in_stock";
const disposed = (i) => (i.sold ? i.sold.date : (i.kept ?? i.recycled ?? null));

describe("the book flipping taxes page", () => {
  test("the bag's even split is what the app's lot split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const bag = BOOK_EXAMPLE.bag;
    const r = allocateLotCost(
      bag.totalCents,
      bag.items.map((i) => ({ id: i.id, manualCostCents: null, estimatedValueCents: null })),
      "even",
    );
    assert.equal(r.unallocatedCents, 0);
    const y = bookYear();
    for (const i of bag.items) {
      assert.equal(y.items.find((x) => x.id === i.id).costCents, r.costs.get(i.id), i.id);
    }
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = bookYear();
    const sold = y.items.filter((i) => i.sold);
    const ws = buildScheduleC({
      year: BOOK_YEAR,
      sales: sold.map((i) => ({
        kind: "order",
        date: i.sold.date,
        itemCents: i.sold.cents,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: i.sold.labelCents,
        fees: [
          {
            kind: i.sold.where === "Amazon" ? "marketplace_fee" : "final_value",
            amountCents: i.sold.fees.referral,
          },
          ...(i.sold.fees.fba ? [{ kind: "fulfillment", amountCents: i.sold.fees.fba }] : []),
        ],
        cogsCents: i.costCents,
      })),
      charges: [],
      expenses: [
        { date: "2026-04-01", category: "supplies", amountCents: BOOK_EXAMPLE.suppliesCents },
        ...Array.from({ length: 12 }, (_, m) => ({
          date: `2026-${String(m + 1).padStart(2, "0")}-05`,
          category: "software_subscriptions",
          amountCents: BOOK_EXAMPLE.scoutingMonthCents,
        })),
      ],
      items: y.items.map((i) => ({
        acquiredDate: i.acquiredDate,
        costCents: i.costCents,
        status: status(i),
        disposedDate: disposed(i),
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
    const y = bookYear();
    assert.deepEqual(y.lines, {
      1: 23750,
      4: 1550,
      5: 22200,
      10: 4510,
      22: 1260,
      "27a": 13353,
      28: 19123,
      31: 3077,
    });
    assert.deepEqual(y.partIII, { 35: 0, 36: 1974, 40: 1974, 41: 424, 42: 1550 });
    assert.equal(y.purchasesCents, BOOK_EXAMPLE.bag.totalCents + 800 + 299);
    // Every cent bought is sold, recycled, kept or still on hand.
    const soldCost = y.items.filter((i) => i.sold).reduce((s, i) => s + i.costCents, 0);
    assert.equal(soldCost + y.recycledCents, y.partIII[42]);
    assert.equal(y.partIII[42] + y.partIII[41] + y.keptCents, y.purchasesCents);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Book flipping taxes: bag sales, FBA, recycled books<\/h1>/);
    for (const f of [
      "$1.25",
      "$4.24",
      "$15.50",
      "$2.50",
      "$237.50",
      "$119.88",
      "$30.77",
      "$45.10",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes(PUB_538_POSSESSION_QUOTE));
    assert.ok(h.includes(PUB_334_PERSONAL_QUOTE.slice(0, 40)));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(PUB_538_POSSESSION_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes("/book-flipping-taxes"));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/book-flipping-taxes"));
  });
});
