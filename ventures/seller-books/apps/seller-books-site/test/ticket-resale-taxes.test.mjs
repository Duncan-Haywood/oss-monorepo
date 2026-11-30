// The ticket resale taxes page: the season's per-game cost goes through the app's own lot split
// (allocateLotCost), the broker's year through its Schedule C worksheet (buildScheduleC), and the broker's sales
// are the app's fixture (test/fixtures/ticket-resale-sales.csv, imported by the column-mapped importer in
// apps/seller-books/test/unit/mapped-import.test.ts), so the page cannot drift from the app.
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
  BROKER_EXAMPLE,
  BROKER_YEAR,
  brokerLines,
  REG_161_6_QUOTE,
  REG_161_6_URL,
  SEASON_EXAMPLE,
  seasonLines,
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
const page = () => pages.find((p) => p.path === "/ticket-resale-taxes");
const html = () => read(fileFor("/ticket-resale-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-tickets-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the ticket resale taxes page", () => {
  test("each game's cost is the app's even lot split of the package", async () => {
    const { allocateLotCost } = await import(new URL("worker/services/books/lots.ts", appSrc).href);
    const games = Array.from({ length: SEASON_EXAMPLE.games }, (_, i) => ({
      id: `g${i + 1}`,
      manualCostCents: null,
      estimatedValueCents: null,
    }));
    const r = allocateLotCost(SEASON_EXAMPLE.packageCents, games, "even");
    assert.equal(r.unallocatedCents, 0);
    const S = seasonLines();
    for (const g of games) assert.equal(r.costs.get(g.id), S.perGameCents);
    assert.equal(S.perGameCents, 24000);
    assert.deepEqual(
      S.rows.map((x) => x.gainCents),
      [10000, -7000, 25300, 1500],
    );
    assert.equal(S.gainsCents, 36800);
    assert.equal(S.lossesCents, 7000);
    assert.equal(S.grossCents, 148000);
  });

  test("the broker's Part III and lines are what the app's worksheet gives, marked and unmarked", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const run = (items) =>
      buildScheduleC({
        year: BROKER_YEAR,
        sales: items
          .filter((i) => i.status === "sold")
          .map((i) => ({
            kind: "order",
            date: i.disposedDate,
            itemCents: i.priceCents,
            shippingChargedCents: 0,
            refundCents: 0,
            shippingLabelCents: 0,
            fees: [{ kind: "marketplace_fee", amountCents: i.feeCents }],
            cogsCents: i.costCents,
          })),
        charges: [],
        expenses: [],
        items: items.map((i) => ({
          acquiredDate: i.acquiredDate,
          costCents: i.costCents,
          status: i.status,
          disposedDate: i.disposedDate,
        })),
        unallocatedLots: [],
        businessMiles: 0,
        mileageRateCents: null,
      });
    const unmarked = BROKER_EXAMPLE.map((i) =>
      i.status === "written_off" ? { ...i, status: "in_stock", disposedDate: null } : i,
    );
    for (const [items, mine] of [
      [BROKER_EXAMPLE, brokerLines()],
      [unmarked, brokerLines(BROKER_EXAMPLE, { marked: false })],
    ]) {
      const ws = run(items);
      const p3 = Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
      const ln = Object.fromEntries(ws.lines.map((l) => [l.line, l.amountCents]));
      assert.equal(p3["35"], mine.line35);
      assert.equal(p3["36"], mine.line36);
      assert.equal(p3["41"], mine.line41);
      assert.equal(p3["42"], mine.line42);
      assert.equal(ln["1"], mine.line1);
      assert.equal(ln["10"], mine.line10);
    }
    const B = brokerLines();
    assert.deepEqual(
      [B.line1, B.line10, B.line36, B.line41, B.line42, B.profit],
      [154000, 23100, 127000, 18000, 109000, 21900],
    );
    assert.equal(brokerLines(BROKER_EXAMPLE, { marked: false }).profit, 36900);
  });

  test("the broker's sales are the app's fixture, row for row", () => {
    const csv = readFileSync(
      new URL("../../seller-books/test/fixtures/ticket-resale-sales.csv", import.meta.url),
      "utf8",
    );
    const rows = csv
      .trim()
      .split("\n")
      .slice(1)
      .map((l) => l.split(","))
      .filter((c) => c[3] === "Sold");
    const sold = BROKER_EXAMPLE.filter((i) => i.status === "sold");
    assert.deepEqual(
      rows.map((c) => [
        c[0],
        c[1],
        Math.round(+c[4] * 100),
        Math.round(+c[5] * 100),
        Math.round(+c[6] * 100),
      ]),
      sold.map((i) => [i.id, i.disposedDate, i.priceCents, i.feeCents, i.payoutCents]),
    );
  });

  test("quotes the regulation, shows the figures, and says what is invented", () => {
    const h = html();
    assert.ok(h.includes(esc(REG_161_6_QUOTE)));
    assert.ok(h.includes(`href="${REG_161_6_URL}"`));
    for (const f of ["$240.00", "$368.00", "$70.00", "$1480.00", "$219.00", "$369.00"])
      assert.ok(h.includes(f), f);
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(esc(NOT_TAX_ADVICE)) || h.includes(NOT_TAX_ADVICE));
  });

  test("does not market on fear, repeats no old threshold and states no ticket site's fee rate", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|audit|penalt/.test(text));
    assert.ok(!text.includes("$600"));
    assert.ok(!/\d+(\.\d+)?\s?%/.test(text));
  });

  test("is linked from the footer, the personal-items and cost pages, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/ticket-resale-taxes"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read(fileFor("/personal-items-or-business")).includes(link));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/ticket-resale-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/ticket-resale-taxes<`));
    assert.match(read("llms-full.txt"), /# Ticket resale taxes/);
  });
});
