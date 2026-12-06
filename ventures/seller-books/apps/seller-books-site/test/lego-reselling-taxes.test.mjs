// The LEGO reselling taxes page: its invented part-out goes through the app's own lot split (allocateLotCost, the
// "value" split) and its year through the app's Schedule C worksheet (buildScheduleC), so the page and the app
// cannot drift apart. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve
// hook maps them for this test only (as in test/sneaker-reselling-taxes.test.mjs).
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
  LEGO_EXAMPLE,
  LEGO_YEAR,
  legoYear,
  PUB_334_SALES_TAX_QUOTE,
  PUB_334_WITHDRAWN_QUOTE,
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
const P = "/lego-reselling-taxes";
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-lego-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the LEGO reselling taxes page", () => {
  test("the part-out's split is what the app's expected-price split gives", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const p = LEGO_EXAMPLE.partOut;
    const a = allocateLotCost(
      p.totalCents,
      p.items.map((i) => ({
        id: i.id,
        manualCostCents: null,
        estimatedValueCents: i.expectedCents,
      })),
      "value",
    );
    assert.equal(a.splitUsed, "value");
    assert.equal(a.unallocatedCents, 0);
    const y = legoYear();
    for (const i of p.items)
      assert.equal(y.items.find((x) => x.id === i.id).costCents, a.costs.get(i.id), i.id);
    assert.deepEqual(
      p.items.map((i) => y.items.find((x) => x.id === i.id).costCents),
      [2700, 1928, 926, 4628, 617],
    );
  });

  test("the year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const y = legoYear();
    const sold = y.items.filter((i) => i.sold);
    const ws = buildScheduleC({
      year: LEGO_YEAR,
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
        { date: "2026-04-04", category: "supplies", amountCents: LEGO_EXAMPLE.suppliesCents },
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
      mileage: [],
    });
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.deepEqual(y.partIII, { 35: 12000, 36: 12871, 40: 24871, 41: 4628, 42: 20243 });
    assert.equal(y.lines[31], 6728);
    // Cost of goods sold is exactly the costs of the pieces that sold.
    assert.equal(
      sold.reduce((s, i) => s + i.costCents, 0),
      y.partIII[42],
    );
  });

  test("the page shows the figures, the sources' wording, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>LEGO reselling taxes: parting out and retired sets<\/h1>/);
    for (const f of [
      "$107.99",
      "$27.00",
      "$19.28",
      "$46.28",
      "$120.00",
      "$128.71",
      "$202.43",
      "$387.00",
      "$67.28",
    ])
      assert.ok(h.includes(f), f);
    assert.ok(!h.includes("$-"), "no malformed negative amounts");
    for (const q of [REG_161_6_QUOTE, PUB_334_SALES_TAX_QUOTE, PUB_334_WITHDRAWN_QUOTE]) {
      assert.ok(page().text.includes(q), q);
    }
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes(P));
  });
});
