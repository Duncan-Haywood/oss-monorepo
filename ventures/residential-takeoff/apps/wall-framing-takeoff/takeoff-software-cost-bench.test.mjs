// Pins every figure takeoff-software-cost.html quotes to takeoff-software-cost-bench.mjs, and the
// per-house price to the Job report's price in plans.mjs (paid edition) so the page cannot quote a
// price the product does not charge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { REPORT_USD, MONTHLY, ROOF_REPORT, breakEvenHouses, yearOf, breakEvenRows, volumeRows } from "./takeoff-software-cost-bench.mjs";

const html = readFileSync(new URL("./takeoff-software-cost.html", import.meta.url), "utf8");

test("break-even is the first whole house count whose per-house total passes the monthly price", () => {
  assert.equal(breakEvenHouses(149), 6); // 5 x 29 = 145 < 149, 6 x 29 = 174
  assert.equal(breakEvenHouses(199), 7); // 6 x 29 = 174, 7 x 29 = 203
  assert.equal(breakEvenHouses(249.99), 9); // 8 x 29 = 232
  assert.equal(breakEvenHouses(299.99), 11); // 10 x 29 = 290
  assert.equal(breakEvenHouses(58), 3); // exactly 2 houses is a tie, not cheaper
  assert.throws(() => breakEvenHouses(0));
  assert.deepEqual(yearOf(149), { yearUsd: 1788, housesForSame: 61 });
  assert.deepEqual(yearOf(299.99), { yearUsd: 3599.88, housesForSame: 124 });
});

test("the page's tables are the bench's rows", () => {
  for (const row of [...breakEvenRows(), ...volumeRows()]) assert.ok(html.includes(row), row);
});

test("every listed price links its source and the page dates them", () => {
  for (const m of MONTHLY) assert.ok(html.includes(`<a href="${m.href}" rel="noopener">${m.basis}</a>`), m.name);
  assert.ok(html.includes(ROOF_REPORT.href));
  assert.match(html, /gathered on 2026-11-24/);
  assert.match(html, /Checkout is not open yet/);
});

test("the per-house price is the Job report's price where plans.mjs exists", { skip: !existsSync(new URL("./plans.mjs", import.meta.url)) }, async () => {
  const { PLANS } = await import("./plans.mjs");
  assert.equal(PLANS.report.priceUsd, REPORT_USD);
  assert.equal(PLANS.pro.priceUsd, 149);
});
