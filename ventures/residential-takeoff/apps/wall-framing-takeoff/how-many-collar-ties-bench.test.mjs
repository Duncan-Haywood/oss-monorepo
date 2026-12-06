// Pins every figure how-many-collar-ties.html quotes to how-many-collar-ties-bench.mjs: a change to
// roof.mjs that moves a tie count, height or length fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { benchPlan } from "./how-many-rafters-bench.mjs";
import { sweep, engineTies, ruleTies, chart, defaultFit, orders, pageRows, maxDrop } from "./how-many-collar-ties-bench.mjs";

const html = readFileSync(new URL("./how-many-collar-ties.html", import.meta.url), "utf8");
const plan = benchPlan();

test("every other rafter pair: more ties than the 4 ft rule at 16 in, the same or one fewer at 24 in", () => {
  assert.equal(ruleTies(480), 11);
  assert.equal(engineTies(480, 24, plan), 11); // 21 pairs, odd: a tie on both gable pairs
  const s16 = sweep(16, plan), s24 = sweep(24, plan);
  assert.equal(s16.more, 481);
  assert.equal(s24.more, 0);
  assert.equal(s24.match + s24.fewer, 481);
  for (let L = 240; L <= 720; L++) assert.ok(ruleTies(L) - engineTies(L, 24, plan) <= 1, `${L}`);
  for (const row of pageRows(plan).sweepRows) assert.ok(html.includes(row), row);
});

test("the upper third: a 24 in drop fits 28 of 42 roofs, never at 3:12, and the deepest tie is about a third of the width", () => {
  const f = defaultFit(plan);
  assert.equal(f.cells, 42);
  assert.equal(f.fits, 28);
  assert.deepEqual(f.narrowest, { 3: null, 4: 36, 5: 32, 6: 24, 8: 20, 10: 20, 12: 20 });
  assert.ok(html.includes(`sat in the upper third on ${f.fits} of these ${f.cells} roofs: on none at 3:12, at 4:12 only from 36 ft wide, at 6:12 from 24 ft`));
  assert.equal(maxDrop(240, 6), 20);
  assert.equal(maxDrop(240, 4), 13);
  for (const row of chart(plan)) {
    const third = row[0].wFt * 12 / 3 + 1.5;
    for (const c of row) if (c.length != null) assert.ok(c.length <= third + 1e-9 && c.length >= third - 4, `${c.wFt} ft ${c.pitch}:12 ${c.length}`);
  }
  // a fixed 24 in drop: the length is the pitch's, not the width's
  for (const row of chart(plan)) {
    const at4 = row.find((c) => c.pitch === 4), at6 = row.find((c) => c.pitch === 6);
    assert.equal(at4?.defaultLength, 145.5); // 12' 1-1/2"
    assert.equal(at6?.defaultLength, 97.5); // 8' 1-1/2"
  }
  for (const row of pageRows(plan).chartRows) assert.ok(html.includes(row), row);
});

test("the order table and its totals equal the benchmark", () => {
  for (const row of pageRows(plan).orderRows) assert.ok(html.includes(row), row);
  const o = orders(plan);
  assert.equal(o.length, 8);
  const sum = (/** @type {number} */ sp, /** @type {"ties" | "rule" | "feet"} */ k) => o.filter((x) => x.spacing === sp).reduce((t, x) => t + x[k], 0);
  assert.equal(sum(16, "ties"), 72);
  assert.equal(sum(16, "rule"), 50);
  assert.equal(sum(16, "feet"), 818);
  assert.equal(sum(24, "feet"), 568);
  for (const x of o.filter((x) => x.spacing === 24)) assert.equal(x.ties, x.rule);
  assert.ok(html.includes("every other pair took 72 ties where the 4 ft rule takes 50</strong>, 818 ft of 2x4 against 568 ft"));
  assert.equal(html.split("72 ties at 16 in against 50 by the 4 ft rule").length - 1, 2); // FAQ and FAQ schema
  assert.equal(html.split("on only 28 of the 42 roofs on this page and on none at 3:12").length - 1, 2);
});
