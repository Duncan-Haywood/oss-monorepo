// The vintage clothing reseller taxes page: its invented year goes through the app's own lot split
// (allocateLotCost), mileage pricing (priceMileage) and Schedule C worksheet (buildScheduleC), so the page and
// the app cannot drift apart. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so
// a resolve hook maps them for this test only (as in test/thrift-flipping-taxes.test.mjs).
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
  LINE_37_FORM_TEXT,
  PUB_334_FREIGHT_IN_QUOTE,
  PUB_334_MATERIALS_QUOTE,
  PUB_334_PERSONAL_QUOTE,
  VINTAGE_EXAMPLE,
  VINTAGE_YEAR,
  vintageYear,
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

const PATH = "/vintage-clothing-reseller-taxes";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === PATH);
const html = () => read(fileFor(PATH));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-vintage-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the vintage clothing reseller taxes page", () => {
  test("the bale and its freight split as the app's lot split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const b = VINTAGE_EXAMPLE.bale;
    const r = allocateLotCost(
      b.priceCents + b.freightCents,
      b.items.map((i) => ({
        id: i.id,
        manualCostCents: null,
        estimatedValueCents: i.expectedCents,
      })),
      "value",
    );
    assert.equal(r.splitUsed, "value");
    assert.equal(r.unallocatedCents, 0);
    const y = vintageYear();
    for (const i of b.items) {
      assert.equal(y.items.find((x) => x.id === i.id).shareCents, r.costs.get(i.id), i.id);
    }
  });

  test("line 9 is what the app's mileage pricing gives at the IRS rates", async () => {
    const { priceMileage } = await import(
      new URL("shared/reference/mileage-rates.ts", appSrc).href
    );
    const app = priceMileage(VINTAGE_EXAMPLE.trips, null);
    assert.equal(vintageYear().mileage.cents, app.cents);
    assert.equal(app.unpricedMiles, 0);
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = vintageYear();
    const ex = VINTAGE_EXAMPLE;
    const ws = buildScheduleC({
      year: VINTAGE_YEAR,
      sales: y.items
        .filter((i) => i.sold)
        .map((i) => ({
          kind: "order",
          date: i.sold.date,
          itemCents: i.sold.cents,
          shippingChargedCents: 0,
          refundCents: 0,
          shippingLabelCents: 0,
          fees: [{ kind: "marketplace_fee", amountCents: i.sold.feeCents }],
          cogsCents: i.costCents,
        })),
      charges: [],
      expenses: [
        { date: "2026-03-01", category: "supplies", amountCents: ex.suppliesCents },
        { date: ex.steamer.date, category: "equipment", amountCents: ex.steamer.cents },
      ],
      items: y.items.map((i) => ({
        acquiredDate: i.acquiredDate,
        costCents: i.costCents,
        materialsCents: i.materialsCents,
        otherCostsCents: 0,
        status: i.sold ? "sold" : i.kept ? "personal_use" : "in_stock",
        disposedDate: i.sold ? i.sold.date : (i.kept ?? null),
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
      mileage: ex.trips.map((t) => ({ date: t.date, miles: t.miles })),
    });
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    assert.deepEqual(partIII, y.partIII);
    assert.deepEqual(ws.unlinkedSales, null);
  });

  test("the figures hold together", () => {
    const y = vintageYear();
    assert.deepEqual(y.partIII, { 35: 0, 36: 28393, 38: 2280, 40: 30673, 41: 10229, 42: 20444 });
    assert.deepEqual(y.lines, {
      1: 46200,
      4: 20444,
      5: 25756,
      9: 1737,
      10: 6006,
      22: 2360,
      "27b": 6999,
      28: 17102,
      31: 8654,
    });
    // Every dollar paid for the bale, its freight, the jacket and the mending is this year's cost of goods,
    // next year's opening stock, or the piece kept to wear.
    const b = VINTAGE_EXAMPLE.bale;
    const paid =
      b.priceCents +
      b.freightCents +
      VINTAGE_EXAMPLE.singles.reduce((s, i) => s + i.costCents, 0) +
      y.partIII[38];
    assert.equal(y.partIII[42] + y.partIII[41] + y.keptCents, paid);
  });

  test("the page shows the figures, the quoted rules, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Vintage clothing reseller taxes: bales, mending<\/h1>/);
    for (const f of ["$266.50", "$283.93", "$22.80", "$102.29", "$204.44", "$86.54", "$17.57"]) {
      assert.ok(h.includes(f), f);
    }
    for (const q of [
      PUB_334_FREIGHT_IN_QUOTE,
      PUB_334_MATERIALS_QUOTE,
      PUB_334_PERSONAL_QUOTE,
      LINE_37_FORM_TEXT,
    ]) {
      assert.ok(h.includes(q), q);
    }
    assert.ok(h.includes("Add to cost"));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(PUB_334_FREIGHT_IN_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().title.length <= 60, page().title.length);
    assert.ok(read("llms.txt").includes(PATH));
    assert.ok(read(fileFor("/thrift-flipping-taxes")).includes(PATH));
  });
});
