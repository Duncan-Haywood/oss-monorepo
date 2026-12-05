import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, PITCHES, STOCK, commonDifference, factors, ftIn, hipFactor, hipRoof, measure, pageRows, slopeFactor, table } from "./hip-rafter-bench.mjs";
import { benchPlan } from "./roof-waste-bench.mjs";
import { layoutRoof } from "../../../wall-framing-takeoff/roof.mjs";
import { layoutRoof as paidLayoutRoof } from "./roof.mjs";

const free = readFileSync(new URL("../../../wall-framing-takeoff/hip-roof-rafters.html", import.meta.url), "utf8");
const paid = readFileSync(new URL("./hip-roof-rafters.html", import.meta.url), "utf8");
const rows = table();

test("hand check: 28 x 40 ft at 6:12, 12 in overhang", () => {
  const r = measure(28, 40, 6);
  // hip: 15 ft of common run x sqrt(2 + 1/4) = 1.5 -> 22 ft 6 in
  assert.equal(r.hip, 270);
  // common: (168 - 0.75 + 12) x sqrt(1.25) = 200.41 -> 200-7/16
  assert.equal(r.common, 200.4375);
  assert.equal(r.commons, 20);
  assert.equal(r.jacks, 80);
  assert.equal(ftIn(r.hip), `22' 6"`);
  assert.equal(ftIn(r.common), `16' 8-7/16"`);
  assert.equal(r.layout.ridges[0].length, 144);
});

test("the factor table is the layout's own geometry", () => {
  const plan = benchPlan();
  assert.equal(hipFactor(6), 1.5);
  assert.ok(Math.abs(slopeFactor(12) - Math.SQRT2) < 1e-12);
  for (const pitch of [3, 4, 5, 6, 7, 8, 9, 10, 12]) for (const spacing of [16, 24]) {
    const l = /** @type {any} */ (layoutRoof(hipRoof(28, 40, pitch, spacing), plan));
    assert.ok(l.ok, `${pitch} ${spacing}`);
    // hip length = (half + overhang) x hip factor, to the sixteenth
    assert.ok(Math.abs(l.hipLength - 180 * hipFactor(pitch)) <= 1 / 32 + 1e-9);
    // consecutive jacks on one plane differ by the common difference, to the sixteenth
    const one = l.jacks.filter((/** @type {any} */ j) => j.corner === 0 && j.plane === "long");
    for (let i = 1; i < one.length; i++) assert.ok(Math.abs(one[i].length - one[i - 1].length - commonDifference(pitch, spacing)) <= 1 / 16 + 1e-9, `${pitch}:12 at ${spacing}`);
  }
});

test("the paid edition's hip layout cuts the same rafters", () => {
  const plan = benchPlan();
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) {
    const a = /** @type {any} */ (layoutRoof(hipRoof(w, len, pitch), plan)), b = /** @type {any} */ (paidLayoutRoof(hipRoof(w, len, pitch), plan));
    assert.ok(b.ok);
    assert.deepEqual(b.jacks.map((/** @type {any} */ j) => j.length), a.jacks.map((/** @type {any} */ j) => j.length));
    assert.equal(b.hipLength, a.hipLength);
    assert.equal(b.rafterLength, a.rafterLength);
  }
});

test("pairing never buys more than a board per jack, and stays near the bound", () => {
  assert.equal(rows.length, 16);
  for (const r of rows) {
    assert.ok(r.paired.feet <= r.single.feet && r.paired.boards < r.single.boards);
    assert.ok(r.paired.feet >= r.jackFeet && r.paired.feet - r.paired.bound <= 2 + 1e-9);
    for (const j of r.layout.jacks) assert.ok(STOCK.some((s) => s.length >= j.length));
  }
  const over = (/** @type {"single"|"paired"} */ k) => rows.map((r) => r[k].feet / r.jackFeet - 1);
  assert.deepEqual([Math.min(...over("single")), Math.max(...over("single"))].map((x) => (x * 100).toFixed(1)), ["13.1", "30.4"]);
  assert.deepEqual([Math.min(...over("paired")), Math.max(...over("paired"))].map((x) => (x * 100).toFixed(1)), ["0.3", "3.8"]);
  const sum = (/** @type {(r: any) => number} */ f) => rows.reduce((s, r) => s + f(r), 0);
  assert.deepEqual([sum((r) => r.single.boards), sum((r) => r.paired.boards), sum((r) => r.single.feet), sum((r) => r.paired.feet)], [1344, 785, 16224, 14080]);
  assert.equal(rows.filter((r) => r.paired.proven).length, 11);
});

test("both editions serve the same page, and it quotes the bench", () => {
  const strip = (/** @type {string} */ s) => s.replace(/<nav class="more-tools"[\s\S]*?<\/nav>/, "");
  assert.equal(strip(paid), strip(free));
  const { factorRows, jackRows, benchRows } = pageRows();
  assert.equal(factors().length, factorRows.length);
  for (const row of [...factorRows, ...jackRows, ...benchRows]) assert.ok(free.includes(row), row);
  assert.match(free, /13\.1 to 30\.4% more than the jacks' length/);
  assert.match(free, /785 boards instead of 1,344/);
  assert.match(free, /<link rel="canonical" href="\.\/hip-roof-rafters\.html">/);
  assert.match(free, /No warranty/);
  const desc = free.match(/<meta name="description" content="([^"]*)"/);
  assert.ok(desc && desc[1].length <= 160);
});
