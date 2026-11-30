import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, PITCHES, ROLLS, SILL_LAP, WALLS, courses, table } from "./house-wrap-bench.mjs";
import { housePlan } from "./siding-bench.mjs";
import { layoutSiding, layWrap, validateSiding } from "./siding.mjs";

const html = readFileSync(new URL("./how-much-house-wrap.html", import.meta.url), "utf8");
const rows = table();
const sill = table(SILL_LAP, [108]);

test("hand check: one ring course on 8 ft walls, gable courses cut to the slope", () => {
  // 24 x 36 ft, level: one course 120 ft round + 6 in, one 150 ft roll.
  assert.deepEqual(courses(24, 36, 0, 96, ROLLS.r9x150), [1446]);
  // 9 ft wall, 9 ft wrap: one course from the plate, two from 2 in below.
  assert.equal(courses(24, 36, 0, 108, ROLLS.r9x150).length, 1);
  assert.equal(courses(24, 36, 0, 108, ROLLS.r9x150, 2).length, 2);
  // 24 x 36 ft at 4:12: a 48 in rise; the second course starts 6 in above the plate (102 in), 240 in wide there.
  const c = courses(24, 36, 4, 96, ROLLS.r9x150);
  assert.equal(c.length, 3);
  assert.ok(Math.abs(c[1] - 288 * (1 - 6 / 48)) < 1e-9 && c[1] === c[2]);
});

test("siding.mjs's own layout agrees with the bench on every house, wall height, roll and start", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length * WALLS.length);
  for (const r of [...rows, ...sill]) for (const k of Object.keys(ROLLS)) assert.equal(r[k].engine, r[k].rolls, `${r.w} x ${r.len} ${r.pitch} ${r.height} ${k}`);
});

test("the area rule is never over the rolled-out count, and is what the engine's area figure says", () => {
  for (const r of [...rows, ...sill]) for (const k of Object.keys(ROLLS)) {
    assert.ok(r[k].rule <= r[k].rolls);
    assert.equal(r[k].engineArea, r[k].rule);
  }
  const short = (/** @type {any[]} */ xs, /** @type {string} */ k) => xs.filter((r) => r[k].rule < r[k].rolls).length;
  const at = (/** @type {number} */ h) => rows.filter((r) => r.height === h);
  assert.deepEqual([short(at(96), "r9x150"), short(at(96), "r10x150"), short(at(96), "r9x100")], [7, 10, 6]);
  assert.deepEqual([short(at(108), "r9x150"), short(at(108), "r10x150"), short(at(108), "r9x100")], [3, 7, 4]);
  assert.deepEqual([short(sill, "r9x150"), short(sill, "r10x150"), short(sill, "r9x100")], [15, 7, 20]);
  const sum = (/** @type {any[]} */ xs, /** @type {string} */ k) => xs.reduce((t, r) => t + r[k].rolls, 0);
  assert.deepEqual([sum(at(108), "r9x150"), sum(sill, "r9x150"), sum(at(108), "r9x100"), sum(sill, "r9x100"), sum(at(108), "r10x150"), sum(sill, "r10x150")], [38, 50, 50, 72, 38, 38]);
});

test("the material list and calculator default: 8 ft plan, 9 x 150 ft wrap, a second roll on a 24 x 36 ft 4:12 house", () => {
  const s = /** @type {any} */ (layoutSiding({}, housePlan(24, 36, 4)));
  assert.equal(s.wrapAreaRolls, 1);
  assert.equal(s.wrapRolls, 2);
  assert.equal(s.wrapLaid.courses, 3);
  const flat = /** @type {any} */ (layoutSiding({}, housePlan(24, 36, 0)));
  assert.equal(flat.wrapRolls, 1);
  assert.equal(layWrap(1440, 96, [], 108, 1800, 0).rolls, 1);
});

test("the new settings are validated", () => {
  assert.equal(validateSiding({ wrapRollWidth: 108, wrapBelow: 2 }).length, 0);
  assert.ok(validateSiding({ wrapRollWidth: 10 }).length);
  assert.ok(validateSiding({ wrapBelow: 30 }).length);
  assert.ok(validateSiding({ wrapRollWidth: 144, wrapRollSqFt: 100 }).length);
  assert.ok(validateSiding({ wrapRollWidth: /** @type {any} */ ("9 ft") }).length);
});

test("the page quotes the bench's numbers", () => {
  const cell = (/** @type {any} */ n) => `<td class="n">${n}</td>`;
  const row = (/** @type {any} */ r, /** @type {string} */ tag) => `<tr data-wrap="${tag}"><td>${r.w} x ${r.len} ft</td>${cell(r.pitch ? `${r.pitch}:12` : "none")}${cell(r.netSqFt.toFixed(0))}${cell(r.grossSqFt.toFixed(0))}${cell(r.r9x150.courses)}${cell(r.r9x150.usedFeet.toFixed(0))}${cell(r.r9x150.rule)}${cell(r.r9x150.rolls)}${cell(r.r10x150.rule)}${cell(r.r10x150.rolls)}${cell(r.r9x100.rule)}${cell(r.r9x100.rolls)}</tr>`;
  for (const r of rows) assert.ok(html.includes(row(r, String(r.height))), `${r.w} x ${r.len} ${r.pitch} ${r.height}`);
  for (const r of sill) assert.ok(html.includes(row(r, "108-sill")), `sill ${r.w} x ${r.len} ${r.pitch}`);
  const extra = rows.filter((r) => r.height === 96).map((r) => r.r9x150.laidSqFt / r.netSqFt - 1);
  assert.equal(Math.round(Math.min(...extra) * 100), 23);
  assert.equal(Math.round(Math.max(...extra) * 100), 52);
  assert.match(html, /23 to 52% more than the net wall area/);
  assert.match(html, /<link rel="canonical" href="\.\/how-much-house-wrap\.html">/);
  assert.match(html, /No warranty/);
});
