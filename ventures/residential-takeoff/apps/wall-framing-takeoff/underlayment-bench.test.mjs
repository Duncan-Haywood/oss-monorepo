import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, ICE, PITCHES, ROLLS, courseCount, courses, iceCourses, rollsFor, table } from "./underlayment-bench.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-many-rolls-of-underlayment.html", import.meta.url), "utf8");
const rows = table();

/** The sample plan's boards plus 20 to 32 ft lengths, so long hip rafters lay out. */
function benchPlan() {
  const plan = samplePlan();
  const sizes = [...new Set(plan.stock.map((s) => s.size))];
  return { ...plan, stock: [...plan.stock, ...sizes.flatMap((size) => [240, 288, 384].map((length) => ({ size, length, price: 30 })))] };
}
const roof = (/** @type {any} */ r, /** @type {"gable"|"hip"} */ shape, roofing = {}) =>
  /** @type {any} */ (layoutRoof({ ...sampleRoof(), width: r.w * 12, length: r.len * 12, pitch: r.pitch, overhang: 12, gableOverhang: 12, shape, roofing }, benchPlan()));

test("hand check: courses, and a roll's remnant carried to the next course", () => {
  assert.equal(courseCount(36, 36, 3), 1);
  assert.equal(courseCount(36.5, 36, 3), 2);
  assert.equal(courseCount(69, 36, 3), 2);
  assert.equal(courseCount(69.5, 36, 3), 3);
  // Two 100 in courses from a 150 in roll: 150 lays course 1 and half of course 2, then a new roll for the other 50 + a 6 in end lap.
  const r = rollsFor([100, 100], { length: 150, endLap: 6 });
  assert.equal(r.rolls, 2);
  assert.equal(r.used, 206);
  // A 24 x 36 ft gable at 4:12 with #15 felt: 13 ft 2 in up the slope, 5 courses of 34 in net, each 38 ft rake to rake, both sides.
  const c = courses(24, 36, 4, "gable", ROLLS.felt15);
  assert.equal(c.length, 10);
  assert.ok(c.every((x) => x === 456));
});

test("the rule the page quotes is roof.mjs's underlayment count (#15 felt, 400 sq ft)", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length);
  for (const r of rows) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const l = roof(r, shape);
    assert.ok(l.ok, l.errors?.[0]);
    assert.ok(Math.abs(l.roofing.squares * 100 - r[shape].area) < 0.01);
    assert.equal(l.roofing.underlaymentRolls, r[shape].felt15.rule, `${r.w} x ${r.len} ${r.pitch}:12 ${shape}`);
  }
});

test("every layout covers the surface; the area rule for ice shield is short on all 32 roofs", () => {
  for (const r of rows) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    for (const key of Object.keys(ROLLS)) assert.ok(r[shape][key].extra > 0, `${key} ${shape}`);
    const i = r[shape].ice;
    assert.equal(i.courses, 2); // 12 in overhang: (12 + 24) x slope factor is always over 36 in
    assert.ok(i.covered >= i.depth);
    assert.ok(i.rolls > i.areaRule, `${r.w} x ${r.len} ${r.pitch}:12 ${shape}`);
  }
});

test("roof.mjs's ice shield count (from 2026-11-29) is never under the laid count and at most one roll over", () => {
  for (const r of rows) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const l = roof(r, shape, { iceShield: 24 });
    assert.equal(l.roofing.iceShieldCourses, r[shape].ice.courses);
    const d = l.roofing.iceShieldRolls - r[shape].ice.rolls;
    assert.ok(d >= 0 && d <= 1, `${r.w} x ${r.len} ${r.pitch}:12 ${shape}: engine ${l.roofing.iceShieldRolls}, laid ${r[shape].ice.rolls}`);
  }
});

test("only a short overhang on a low pitch gets by with one course", () => {
  const one = iceCourses().flatMap((p) => p.cells.filter((c) => c.courses === 1).map((c) => `${p.pitch}:${c.overhang}`));
  assert.deepEqual(one, ["4:6", "6:6"]);
  assert.equal(ICE.width, 36);
});

test("the page quotes the bench's numbers", () => {
  for (const r of rows) {
    const g = r.gable, h = r.hip;
    const cells = [g.ice.areaRule, g.ice.rolls, h.ice.areaRule, h.ice.rolls].map((n) => `<td class="n">${n}</td>`).join("");
    assert.ok(html.includes(`<tr><td>${r.w} x ${r.len} ft</td><td class="n">${r.pitch}:12</td>${cells}</tr>`), `ice row ${r.w} x ${r.len} ${r.pitch}`);
    for (const key of Object.keys(ROLLS)) {
      const c = [g[key].rule, g[key].rolls, h[key].rule, h[key].rolls].map((n) => `<td class="n">${n}</td>`).join("");
      assert.ok(html.includes(`<tr data-roll="${key}"><td>${r.w} x ${r.len} ft</td><td class="n">${r.pitch}:12</td>${c}</tr>`), `${key} row ${r.w} x ${r.len} ${r.pitch}`);
    }
  }
  for (const p of iceCourses()) for (const c of p.cells) assert.ok(html.includes(`data-ice="${p.pitch}-${c.overhang}">${c.depth.toFixed(1)} in, ${c.courses}<`), `ice courses ${p.pitch} ${c.overhang}`);
  assert.match(html, /<link rel="canonical" href="\.\/how-many-rolls-of-underlayment\.html">/);
  assert.match(html, /No warranty/);
});
