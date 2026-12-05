// The unsold inventory page: its invented year goes through the app's own Schedule C worksheet
// (buildScheduleC), marked and unmarked, so the page's Part III lines and the worksheet's cannot drift apart.
// buildScheduleC imports with the app's `@shared/` alias and extensionless paths, so a resolve hook maps
// them for this test only.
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
  PUB_334_PERSONAL_QUOTE,
  PUB_526_REMOVE_QUOTE,
  PUB_526_SAME_YEAR_QUOTE,
  PUB_538_LOSS_QUOTE,
  UNSOLD_EXAMPLE,
  UNSOLD_YEAR,
  unsoldPartIII,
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
const page = () => pages.find((p) => p.path === "/unsold-inventory");
const html = () => read(fileFor("/unsold-inventory"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-unsold-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** The app's worksheet for the invented year, with no sales, expenses or mileage: Part III alone. */
async function appPartIII(items) {
  const { buildScheduleC } = await import(
    new URL("worker/services/books/schedule-c.ts", appSrc).href
  );
  const ws = buildScheduleC({
    year: UNSOLD_YEAR,
    sales: [],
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
  return Object.fromEntries(ws.partIII.map((l) => [l.line, l.amountCents]));
}

describe("the unsold inventory page", () => {
  test("Part III, marked and unmarked, is what the app's worksheet gives", async () => {
    const unmarkedItems = UNSOLD_EXAMPLE.map((i) =>
      i.status === "sold" ? i : { ...i, status: "in_stock", disposedDate: null },
    );
    for (const [items, mine] of [
      [UNSOLD_EXAMPLE, unsoldPartIII()],
      [unmarkedItems, unsoldPartIII(UNSOLD_EXAMPLE, UNSOLD_YEAR, { marked: false })],
    ]) {
      const app = await appPartIII(items);
      assert.equal(app["35"], mine.line35, "line 35");
      assert.equal(app["36"], mine.line36, "line 36");
      assert.equal(app["40"], mine.line40, "line 40");
      assert.equal(app["41"], mine.line41, "line 41");
      assert.equal(app["42"], mine.line42, "line 42");
    }
  });

  test("the year's figures add up to the story the page tells", () => {
    const m = unsoldPartIII();
    const u = unsoldPartIII(UNSOLD_EXAMPLE, UNSOLD_YEAR, { marked: false });
    assert.deepEqual(
      [m.line35, m.line36, m.line40, m.line41, m.line42],
      [12500, 25000, 37500, 16000, 21500],
    );
    // Cost of goods: the sneakers that sold plus the three items written off.
    assert.equal(m.line42, 8000 + 6000 + 2500 + 5000);
    // Unmarked, only the sale is cost of goods; the rest sits in line 41.
    assert.equal(u.line42, 8000);
    assert.equal(u.line41 - m.line41, 6000 + 2500 + 5000 + 3000);
  });

  test("the page is built, quotes its sources and is linked", () => {
    const h = html();
    assert.ok(page(), "in allPages");
    assert.match(h, /<h1>Unsold, donated or damaged inventory/);
    assert.ok(h.includes('href="https://www.irs.gov/publications/p526"'));
    assert.ok(h.includes('href="https://www.irs.gov/publications/p538"'));
    for (const q of [PUB_526_REMOVE_QUOTE, PUB_334_PERSONAL_QUOTE, PUB_538_LOSS_QUOTE]) {
      assert.ok(page().text.includes(q), q.slice(0, 40));
    }
    assert.ok(page().text.includes(PUB_526_SAME_YEAR_QUOTE));
    assert.ok(page().text.includes(NOT_TAX_ADVICE));
    assert.match(h, /\$215\.00/);
    assert.match(h, /FAQPage/);
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/unsold-inventory"));
    assert.ok(read("llms.txt").includes("/unsold-inventory"));
  });
});
