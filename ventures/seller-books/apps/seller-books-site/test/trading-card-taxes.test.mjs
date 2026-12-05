// The trading card taxes page: its invented hobby box goes through the app's own lot split (allocateLotCost)
// both ways, so the page and the "Add a lot" form cannot drift apart; the break's lines add up.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  CARD_BOX_EXAMPLE,
  cardBoxYear,
  cardBreakLines,
  REG_161_6_QUOTE,
  splitLot,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/trading-card-taxes");
const html = () => read(fileFor("/trading-card-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-cards-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the trading card taxes page", () => {
  test("both splits are what the app's lot split gives", async () => {
    const { allocateLotCost } = await import(
      "../../seller-books/src/worker/services/books/lots.ts"
    );
    const ex = CARD_BOX_EXAMPLE;
    const total = ex.boxCents + ex.shippingCents;
    for (const split of ["even", "value"]) {
      const r = allocateLotCost(
        total,
        ex.items.map((i) => ({
          id: i.id,
          manualCostCents: null,
          estimatedValueCents: i.expectedCents,
        })),
        split,
      );
      assert.equal(r.splitUsed, split);
      assert.equal(r.unallocatedCents, 0);
      assert.deepEqual(
        splitLot(total, ex.items, split),
        ex.items.map((i) => ({ id: i.id, cents: r.costs.get(i.id) })),
        split,
      );
    }
  });

  test("the year's figures and the break add up", () => {
    const even = cardBoxYear("even");
    const value = cardBoxYear("value");
    assert.equal(even.lotCents, 31500);
    assert.deepEqual(
      even.shares.map((s) => s.cents),
      [6300, 6300, 6300, 6300, 6300],
    );
    assert.deepEqual(
      value.shares.map((s) => s.cents),
      [18000, 4500, 4500, 2000, 2500],
    );
    assert.equal(even.salesCents, 24200);
    assert.equal(even.grossProfitCents, 5300);
    assert.equal(value.grossProfitCents, -800);
    for (const y of [even, value]) assert.equal(y.cogsCents + y.closingCents, y.lotCents);
    assert.deepEqual(cardBreakLines(), {
      salesCents: 36000,
      cogsCents: 30000,
      grossProfitCents: 6000,
    });
  });

  test("the page shows the figures, the rule's wording, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Sports card and Pokémon card taxes<\/h1>/);
    for (const f of [
      "$315.00",
      "$63.00",
      "$180.00",
      "$53.00",
      "a loss of $8.00",
      "−$8.00",
      "$126.00",
      "$65.00",
      "$360.00",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(!h.includes("$-"), "no malformed negative amounts");
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(page().text.includes(REG_161_6_QUOTE));
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/trading-card-taxes"));
  });
});
