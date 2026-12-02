// The reseller startup costs page: the $5,000 election, the 180 months and the $50,000 reduction go through the
// app's own startupCostsForYear, and the invented first year through the app's own buildScheduleC, so the page
// and the worksheet cannot disagree; the IRS wording appears word for word; and stock is never called a startup
// cost. buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve hook maps
// them for this test only (as in test/thrift-flipping-taxes.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { esc } from "../src/html.mjs";
import {
  F4562_ELECTION_QUOTE,
  PUB_334_MERCHANT_QUOTE,
  PUB_583_ASSET_QUOTE,
  SC_STARTUP_QUOTE,
  STARTUP_BEFORE_TEST_QUOTE,
  STARTUP_DEDUCTIBLE_TEST_QUOTE,
  STARTUP_DEFINITION_QUOTE,
  STARTUP_EXAMPLE,
  STARTUP_EXCLUDED_QUOTE,
  STARTUP_YEAR,
  startupYear,
} from "../src/pages.mjs";

const appSrc = new URL("../../seller-books/src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    let s = spec;
    if (s.startsWith("@shared/")) s = new URL(`shared/${s.slice(8)}.ts`, appSrc).href;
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
const page = () => pages.find((p) => p.path === "/reseller-startup-costs");
const html = () => read(fileFor("/reseller-startup-costs"));
const has = (h, q) => h.includes(esc(q)) || h.includes(q);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-startup-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reseller startup costs page", () => {
  test("the election, the 180 months and the reduction are the app's", async () => {
    const { startupCostsForYear, startupElection } = await import(
      new URL("shared/startup-costs.ts", appSrc).href
    );
    const y = startupYear();
    assert.deepEqual(startupElection(y.startupCents), {
      deductedCents: y.deductedCents,
      amortizedCents: y.amortizedCents,
    });
    const b = STARTUP_EXAMPLE.bigger;
    const began = "2026-04-15";
    const y1 = startupCostsForYear({ totalCents: b.totalCents, began }, 2026);
    const y2 = startupCostsForYear({ totalCents: b.totalCents, began }, 2027);
    assert.equal(y1.deductedCents, b.deductedCents);
    assert.equal(y1.amortizedCents, b.amortizedCents);
    assert.equal(y1.months, b.first.months);
    assert.equal(y1.amortizationCents, b.first.amortizationCents);
    assert.equal(y2.amortizationCents, b.second.amortizationCents);
    const p = STARTUP_EXAMPLE.phaseout;
    assert.deepEqual(startupElection(p.totalCents), {
      deductedCents: p.deductedCents,
      amortizedCents: p.amortizedCents,
    });
    const h = html();
    for (const f of ["$908.97", "$7,200.00", "$5,110.00", "$146.67", "$53,000.00", "$2,000.00"])
      assert.ok(h.includes(f), f);
  });

  test("the first year's lines and Part III are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const ex = STARTUP_EXAMPLE;
    const y = startupYear();
    const ws = buildScheduleC({
      year: STARTUP_YEAR,
      sales: ex.stock
        .filter((s) => s.sold)
        .map((s) => ({
          kind: "order",
          date: s.sold.date,
          itemCents: s.sold.cents,
          shippingChargedCents: 0,
          refundCents: 0,
          shippingLabelCents: 0,
          fees: [{ kind: "marketplace_fee", amountCents: s.sold.feeCents }],
          cogsCents: s.cents,
        })),
      charges: [],
      expenses: ex.equipment.map((e) => ({
        date: e.date,
        category: "equipment",
        amountCents: e.cents,
      })),
      items: ex.stock.map((s) => ({
        acquiredDate: s.date,
        costCents: s.cents,
        status: s.sold ? "sold" : "in_stock",
        disposedDate: s.sold ? s.sold.date : null,
      })),
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: null,
      startupCosts: { totalCents: y.startupCents, began: ex.began },
    });
    const lines = Object.fromEntries(
      ws.lines.filter((l) => l.amountCents != null).map((l) => [l.line, l.amountCents]),
    );
    for (const [n, c] of Object.entries(y.lines)) assert.equal(lines[n], c, `line ${n}`);
    const partIII = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
    for (const [n, c] of Object.entries(y.partIII))
      assert.equal(partIII[n], c, `Part III line ${n}`);
    assert.equal(ws.startupCosts.deductedThisYearCents, y.startupCents);
    assert.deepEqual(y.lines, {
      1: 380000,
      4: 131000,
      5: 249000,
      10: 57000,
      "27b": 115697,
      28: 172697,
      31: 76303,
    });
  });

  test("quotes the IRS word for word, and says which source is historical", () => {
    const h = html();
    for (const q of [
      SC_STARTUP_QUOTE,
      F4562_ELECTION_QUOTE,
      STARTUP_DEFINITION_QUOTE,
      STARTUP_DEDUCTIBLE_TEST_QUOTE,
      STARTUP_BEFORE_TEST_QUOTE,
      STARTUP_EXCLUDED_QUOTE,
      PUB_334_MERCHANT_QUOTE,
      PUB_583_ASSET_QUOTE,
    ])
      assert.ok(has(h, q), q);
    assert.ok(h.includes("historical"));
    assert.ok(has(h, NOT_TAX_ADVICE));
    assert.ok(h.includes("invented"));
  });

  test("never calls stock a startup cost and does not market on fear", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|red flag|audit|save thousands/.test(text));
    assert.ok(text.includes("not as a startup cost"));
    for (const s of STARTUP_EXAMPLE.stock) assert.ok(page().body.includes(esc(s.what)));
    assert.ok(page().body.includes("Part III, line 36"));
  });

  test("is linked from the footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-startup-costs"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-startup-costs)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-startup-costs<`));
    assert.match(read("llms-full.txt"), /# Starting a reselling business/);
  });
});
