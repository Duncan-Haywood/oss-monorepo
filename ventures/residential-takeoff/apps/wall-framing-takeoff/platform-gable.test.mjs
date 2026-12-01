// Platform-framed gable ends (2026-11-30, platform-gable): a level wall with a gable triangle on its plates.
import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan, layoutWall, verifyWall, validatePlan, takeoff, THICK } from "./engine.mjs";

const gableWall = (gable, extra = {}) => ({
  id: "G",
  length: 336,
  stud: "2x4",
  gable,
  openings: [{ kind: "window", offset: 100, width: 36, height: 48, headerHeight: 82.5, header: "2x8" }],
  ...extra,
});
const planWith = (wall) => ({ ...samplePlan(), walls: [wall] });

test("the lower wall is the level wall, and the triangle sits on its cap plate", () => {
  const wall = gableWall({ pitch: 6, framing: "platform" });
  const plan = planWith(wall);
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, wall);
  const level = layoutWall(plan, { ...wall, gable: undefined });
  assert.deepEqual(verifyWall(w, wall), []);
  // every member of the level wall is still there, unchanged
  for (const m of level.members) assert.ok(w.members.some((n) => JSON.stringify(n) === JSON.stringify(m)), `${m.label} at ${m.x} kept`);
  const bottom = w.members.filter((m) => m.label === "gable bottom plate");
  assert.ok(bottom.length >= 1);
  for (const m of bottom) assert.equal(m.y, level.height);
  assert.equal(bottom.reduce((t, m) => t + m.length, 0), 336);
  const studs = w.members.filter((m) => m.label === "gable stud");
  for (const s of studs) {
    assert.equal(s.y, level.height + THICK);
    assert.ok(s.length >= 3);
  }
  // stacked over the level wall's layout, plus one stud under the peak
  const peak = studs.filter((s) => s.x < 168 && s.x + THICK > 168);
  assert.equal(peak.length, 1);
  for (const s of studs.filter((s) => s !== peak[0])) assert.ok(level.layout.includes(s.x), `gable stud at ${s.x} on the layout`);
  // symmetric roof: matching lengths each side of the peak
  const left = studs.filter((s) => s.x + THICK <= 168).map((s) => s.length.toFixed(3));
  const right = studs.filter((s) => s.x >= 168).map((s) => s.length.toFixed(3)).reverse();
  assert.deepEqual(left, right);
  assert.equal(w.gable.framing, "platform");
});

test("the roof line and wall height match the balloon-framed gable", () => {
  const plan = planWith(gableWall({ pitch: 6 }));
  const balloon = layoutWall(plan, gableWall({ pitch: 6 }));
  const platform = layoutWall(plan, gableWall({ pitch: 6, framing: "platform" }));
  assert.equal(platform.height, balloon.height);
  assert.equal(platform.gable.peakRise, balloon.gable.peakRise);
  assert.equal(platform.gable.eave, balloon.gable.eave);
});

test("the tallest gable stud is the peak rise less the level plates and the two gable plates (6:12, 28 ft)", () => {
  const wall = gableWall({ pitch: 6, framing: "platform" });
  const w = layoutWall(planWith(wall), wall);
  const peak = w.members.filter((m) => m.label === "gable stud").sort((a, b) => b.length - a.length)[0];
  // roof line at the peak: eave line (bottom plate + stud) + 84 in rise + two plates plumb (1.5 x sec 6:12 each);
  // the stud runs from the gable bottom plate (over the top and cap plates) to the gable top plate's underside
  const sec = Math.sqrt(1 + 0.25);
  const expected = 84 + 2 * THICK * sec - THICK * sec - 3 * THICK;
  assert.ok(Math.abs(peak.length - expected) < 1e-9, `${peak.length} vs ${expected}`);
});

test("the sloped plate starts where it lands on the gable bottom plate, and is measured along the slope", () => {
  const wall = gableWall({ pitch: 6, framing: "platform" });
  const w = layoutWall(planWith(wall), wall);
  const tops = w.members.filter((m) => m.label === "gable top plate");
  const run = tops.reduce((t, m) => t + m.w, 0);
  assert.ok(run < 336 && run > 320, `run ${run}`);
  for (const m of tops) assert.ok(Math.abs(m.length - m.w * Math.sqrt(1.25)) < 1e-9);
  assert.ok(tops.every((m) => m.sloped));
});

test("the gable pieces reach the cut list beside the level wall's plates and studs", () => {
  const plan = planWith(gableWall({ pitch: 6, framing: "platform" }));
  const t = takeoff(plan);
  assert.ok(t.ok);
  const kinds = new Set(t.cuts.map((c) => c.kind));
  for (const k of ["gable stud", "gable bottom plate", "gable top plate", "top plate", "cap plate", "stud"]) assert.ok(kinds.has(k), k);
});

test("an off-centre peak and a single slope lay out and verify", () => {
  for (const peak of [100, 336]) {
    const wall = gableWall({ pitch: 8, peak, framing: "platform" });
    const plan = planWith(wall);
    assert.deepEqual(validatePlan(plan), []);
    const w = layoutWall(plan, wall);
    assert.deepEqual(verifyWall(w, wall), []);
    assert.ok(w.members.filter((m) => m.label === "gable stud").length > 5);
  }
});

test("a header cannot rise into a platform triangle, and framing must be balloon or platform", () => {
  const high = { kind: "window", offset: 150, width: 36, height: 48, headerHeight: 95, header: "2x8" };
  assert.match(validatePlan(planWith(gableWall({ pitch: 6, framing: "platform" }, { openings: [high] }))).join(" "), /does not fit under the top plates/);
  assert.deepEqual(validatePlan(planWith(gableWall({ pitch: 6 }, { openings: [high] }))), []);
  assert.match(validatePlan(planWith(gableWall({ pitch: 6, framing: "truss" }))).join(" "), /"balloon" .* or "platform"/);
});
