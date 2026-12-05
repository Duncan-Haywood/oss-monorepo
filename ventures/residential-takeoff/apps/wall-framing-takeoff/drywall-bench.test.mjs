import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HEIGHTS, HOUSES, SHEETS, count, ruleSheets, table } from "./drywall-bench.mjs";
import { housePlan } from "./siding-bench.mjs";
import { layoutDrywall } from "./drywall.mjs";

const html = readFileSync(new URL("./how-many-sheets-of-drywall.html", import.meta.url), "utf8");
const rows = table();

test("hand check: 24 x 36 ft house, 8 ft walls, 4 x 8 sheets", () => {
  // walls: 120 ft round x 8 ft = 960, less 2 doors (36 x 80 in) and 4 windows (36 x 48 in) = 872; ceiling 864
  const r = count(24, 36, 96, 96);
  assert.equal(r.wallSqFt, 960 - 2 * (36 * 80) / 144 - 4 * (36 * 48) / 144);
  assert.equal(r.ceilingSqFt, 864);
  assert.equal(r.bare, Math.ceil(1736 / 32));
  assert.equal(r.rule10, Math.ceil((1736 * 1.1) / 32));
  assert.deepEqual([r.packed, r.framed], [58, 59]);
});

test("the rule's arithmetic", () => {
  assert.equal(ruleSheets(320, 96, 0), 10);
  assert.equal(ruleSheets(320, 96, 0.1), 11);
  assert.equal(ruleSheets(480, 144, 0), 10);
});

test("the 32 ft ceiling with 12 ft sheets: three sheets a course, no offcut reused", () => {
  const p = housePlan(32, 48, 0);
  const all = /** @type {any} */ (layoutDrywall({ height: 96, sheetLength: 144, ceiling: [{ width: 384, depth: 576 }] }, p));
  const walls = /** @type {any} */ (layoutDrywall({ height: 96, sheetLength: 144 }, p));
  assert.equal(all.sheets.count, 64);
  assert.equal(all.sheets.count - walls.sheets.count, 36);
});

test("what the page says about the 16 cases", () => {
  assert.equal(rows.length, HOUSES.length * HEIGHTS.length * SHEETS.length);
  for (const r of rows) assert.ok(r.packed > r.bare && r.framed > r.bare);
  const short10 = rows.filter((r) => r.rule10 < r.packed);
  assert.deepEqual(short10.map((r) => [r.w, r.len, r.height, r.sheetLength, r.packed - r.rule10]), [[32, 48, 96, 144, 2], [32, 48, 108, 144, 2]]);
  assert.equal(rows.filter((r) => r.rule10 < r.framed).length, 0);
  assert.equal(rows.filter((r) => r.rule15 < r.packed || r.rule15 < r.framed).length, 0);
  const over = rows.map((r) => r.packed / r.bare - 1);
  assert.deepEqual([Math.round(Math.min(...over) * 100), Math.round(Math.max(...over) * 100)], [2, 13]);
  assert.equal(Math.max(...rows.map((r) => r.rule10 - r.packed)), 7);
  const r15 = rows.map((r) => r.rule15 - r.packed);
  assert.deepEqual([Math.min(...r15), Math.max(...r15)], [1, 13]);
  const fr = rows.map((r) => r.framed - r.packed);
  assert.deepEqual([Math.min(...fr), Math.max(...fr.filter((x) => x >= 0)), fr.filter((x) => x < 0).length], [-2, 3, 2]);
});

test("the page quotes the bench's numbers", () => {
  const cell = (/** @type {any} */ n) => `<td class="n">${n}</td>`;
  for (const r of rows) {
    const row = `<tr data-dw="${r.sheetLength}-${r.height}"><td>${r.w} x ${r.len} ft</td>${cell(r.height / 12 + " ft")}${cell(r.wallSqFt.toFixed(0))}${cell(r.ceilingSqFt)}${cell(r.netSqFt.toFixed(0))}${cell(r.bare)}${cell(r.rule10)}${cell(r.rule15)}${cell(r.packed)}${cell(r.framed)}</tr>`;
    assert.ok(html.includes(row), `${r.w} x ${r.len} ${r.height} ${r.sheetLength}`);
  }
  assert.match(html, /2 to 13% more than the bare area count/);
  assert.match(html, /<link rel="canonical" href="\.\/how-many-sheets-of-drywall\.html">/);
  assert.match(html, /No warranty/);
  const ld = JSON.parse(/** @type {RegExpMatchArray} */ (html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s))[1]);
  assert.equal(ld["@type"], "FAQPage");
});
