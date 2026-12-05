// The storage unit taxes page: its worked unit goes through the app's own lot split (allocateLotCost) both
// ways, so the page and the "Add a lot" form cannot drift apart.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { REG_161_6_QUOTE, STORAGE_UNIT_EXAMPLE, splitLot, storageUnitYear } from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/storage-unit-taxes");
const html = () => read(fileFor("/storage-unit-taxes"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-storage-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

async function appSplit(total, items, split) {
  const { allocateLotCost } = await import("../../seller-books/src/worker/services/books/lots.ts");
  const r = allocateLotCost(
    total,
    items.map((i) => ({
      id: i.id,
      manualCostCents: null,
      estimatedValueCents: i.expectedCents,
    })),
    split,
  );
  assert.equal(r.splitUsed, split);
  assert.equal(r.unallocatedCents, 0);
  return items.map((i) => ({ id: i.id, cents: r.costs.get(i.id) }));
}

describe("the storage unit taxes page", () => {
  test("both splits are what the app's lot split gives", async () => {
    const ex = STORAGE_UNIT_EXAMPLE;
    const total = ex.bidCents + ex.premiumCents;
    for (const split of ["even", "value"]) {
      assert.deepEqual(
        splitLot(total, ex.items, split),
        await appSplit(total, ex.items, split),
        split,
      );
    }
    // Odd totals and ties, so the rounding rules are exercised too.
    const odd = [
      { id: "a", expectedCents: 333 },
      { id: "b", expectedCents: 333 },
      { id: "c", expectedCents: 1 },
    ];
    for (const t of [1, 2, 667, 1001, 99999]) {
      for (const split of ["even", "value"]) {
        assert.deepEqual(splitLot(t, odd, split), await appSplit(t, odd, split), `${split} ${t}`);
      }
    }
  });

  test("the year's figures add up", () => {
    const even = storageUnitYear("even");
    const value = storageUnitYear("value");
    assert.equal(even.lotCents, 44000);
    assert.deepEqual(
      even.shares.map((s) => s.cents),
      [8800, 8800, 8800, 8800, 8800],
    );
    assert.deepEqual(
      value.shares.map((s) => s.cents),
      [22000, 11000, 7334, 1833, 1833],
    );
    assert.equal(even.salesCents, 37000);
    assert.equal(even.cogsCents, 17600);
    assert.equal(value.cogsCents, 29334);
    assert.equal(even.grossProfitCents, 19400);
    assert.equal(value.grossProfitCents, 7666);
    for (const y of [even, value]) {
      assert.equal(y.cogsCents + y.closingCents, y.lotCents);
      assert.equal(
        y.shares.reduce((s, x) => s + x.cents, 0),
        y.lotCents,
      );
    }
  });

  test("the page shows the figures, the rule's wording, the disclaimer and the call to action", () => {
    const h = html();
    assert.match(h, /<h1>Storage unit and pallet flipping taxes<\/h1>/);
    for (const f of [
      "$440.00",
      "$88.00",
      "$220.00",
      "$73.34",
      "$194.00",
      "$76.66",
      "$146.66",
      "$264.00",
    ]) {
      assert.ok(h.includes(f), f);
    }
    assert.ok(h.includes(REG_161_6_QUOTE));
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.match(h, /"@type":"FAQPage"|"@type": "FAQPage"/);
    assert.ok(page().text.includes(REG_161_6_QUOTE));
    assert.ok(page().description.length <= 160, page().description.length);
    assert.ok(read(fileFor("/cost-of-goods-sold")).includes("/storage-unit-taxes"));
  });
});
