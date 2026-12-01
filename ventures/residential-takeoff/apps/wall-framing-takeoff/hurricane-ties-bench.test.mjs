// Pins every figure how-many-hurricane-ties.html quotes to hurricane-ties-bench.mjs: a change to roof.mjs
// or fasteners.mjs that moves a tie count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { benchPlan, houses, hipSweep, pitchFree, pageRows, pairRule, perimeterRule } from "./hurricane-ties-bench.mjs";

const html = readFileSync(new URL("./how-many-hurricane-ties.html", import.meta.url), "utf8");
const plan = benchPlan();
const pct = (/** @type {number} */ a, /** @type {number} */ b) => Math.round((a / b - 1) * 100);

test("the rules by hand", () => {
  assert.equal(pairRule(480, 16), 62);
  assert.equal(pairRule(480, 24), 42);
  assert.equal(perimeterRule(288, 432, 16), 90);
});

test("the house table equals the benchmark, and the gable pair rule is the count on all four", () => {
  for (const row of pageRows(plan)) assert.ok(html.includes(row), row);
  const h = houses(plan);
  for (const x of h) {
    assert.equal(/** @type {any} */ (x.gable).count, x.pair16);
    assert.equal(/** @type {any} */ (x.truss).count, x.pair24);
    assert.equal(/** @type {any} */ (x.gable).count, /** @type {any} */ (x.gable).rafters); // one tie per rafter
    assert.equal(/** @type {any} */ (x.truss).count, 2 * /** @type {any} */ (x.truss).trusses);
  }
  assert.deepEqual(h.map((x) => x.hip?.count ?? null), [86, 100, null, null]);
  assert.deepEqual(h.map((x) => x.hip?.hips ?? null), [4, 4, null, null]);
  // hip over gable, and the perimeter rule over the gable count
  assert.deepEqual([pct(86, 56), pct(100, 62)], [54, 61]);
  assert.ok(html.includes("A hip took 54% and 61% more than a gable on the same walls</strong>: 86 against 56"));
  const over = h.map((x) => pct(x.perim16, /** @type {any} */ (x.gable).count));
  assert.deepEqual([Math.min(...over), Math.max(...over)], [57, 65]);
  assert.ok(html.includes("Gable roofs: 57 to 65% too many on these four houses."));
  assert.ok(html.includes("ordered 90 ties for the 24 x 36 ft gable that takes 56, and 144 for the 36 x 60 ft gable that takes 92"));
  assert.ok(html.includes("38 against 56 on the 24 x 36 ft house, 62 against 92 on the 36 x 60"));
});

test("the hip sweep and the pitch claim equal the benchmark", () => {
  const s = hipSweep(plan);
  assert.deepEqual([s.n, s.within3, s.min, s.max], [901, 665, -4, 6]);
  assert.equal(html.split("within 3 ties of the laid-out count on 665 of 901").length - 1, 3); // body, FAQ, FAQ schema
  assert.ok(html.includes("never more than 6 over or 4 under"));
  assert.ok(pitchFree(plan));
});
