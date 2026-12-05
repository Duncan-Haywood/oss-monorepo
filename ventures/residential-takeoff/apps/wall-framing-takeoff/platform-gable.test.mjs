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

// Gable vents and windows in a platform triangle (2026-12-01, platform-gable-vent).
const vent = (extra = {}) => ({ offset: 150, width: 36, height: 24, bottom: 24, label: "vent", ...extra });

test("a gable vent gets kings, a header and sill, and cripples, with nothing in the opening", () => {
  const wall = gableWall({ pitch: 6, framing: "platform", openings: [vent()] });
  const plan = planWith(wall);
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  const floor = w.members.find((m) => m.label === "gable bottom plate").y + THICK;
  const sill = w.members.find((m) => m.label === "gable sill");
  const head = w.members.find((m) => m.label === "gable header");
  assert.equal(sill.y + THICK, floor + 24);
  assert.equal(head.y, floor + 48);
  assert.equal(sill.length, 36);
  assert.equal(head.length, 36);
  // kings: full gable studs against both sides
  const studs = w.members.filter((m) => m.label === "gable stud");
  assert.ok(studs.some((s) => s.x === 150 - THICK));
  assert.ok(studs.some((s) => s.x === 186));
  // no full gable stud passes through the opening, and nothing sits in it
  for (const m of w.members) {
    const ox = Math.min(m.x + m.w, 186) - Math.max(m.x, 150);
    const oy = Math.min(m.y + m.h, floor + 48) - Math.max(m.y, floor + 24);
    if (!m.sloped) assert.ok(!(ox > 1e-6 && oy > 1e-6), `${m.label} at ${m.x} in the vent`);
  }
  // the layout studs at 152 and 168 (16 in o.c.) and the peak stud become cripples above and below
  const cripples = w.members.filter((m) => m.label === "gable cripple");
  assert.ok(cripples.length >= 4, `${cripples.length} cripples`);
  for (const c of cripples) assert.ok(c.x >= 150 - 1e-9 && c.x + THICK <= 186 + 1e-9);
  assert.ok(cripples.some((c) => Math.abs(c.y - floor) < 1e-9 && Math.abs(c.length - (24 - THICK)) < 1e-9));
  // the cut list carries the new rows
  const kinds = new Set(takeoff(plan).cuts.map((c) => c.kind));
  for (const k of ["cripple", "gable sill", "gable header"]) assert.ok(kinds.has(k), k);
  assert.match(w.notes.join(" "), /gable opening \(vent 36 in x 24 in\)|gable opening \(vent/);
});

test("a gable vent that does not fit, or sits in a balloon gable, is refused with a reason", () => {
  const err = (openings, framing = "platform") => validatePlan(planWith(gableWall({ pitch: 6, framing, openings }))).join(" ");
  assert.match(err([vent({ offset: 20 })]), /does not fit under the sloped gable top plate/);
  assert.match(err([vent({ height: 80 })]), /does not fit under the sloped gable top plate/);
  assert.match(err([vent({ offset: 0 })]), /king stud on each side/);
  assert.match(err([vent({ bottom: 0 })]), /room for the sill/);
  assert.match(err([vent(), vent({ offset: 170, width: 10 })]), /overlaps the gable opening before it/);
  assert.match(err([vent()], "balloon"), /set the gable's framing to "platform"/);
  assert.match(err("vent"), /gable openings are a list/);
  assert.deepEqual(validatePlan(planWith(gableWall({ pitch: 6, framing: "platform", openings: [] }))), []);
});

test("two vents and an off-centre peak lay out and verify; the sill defaults onto the gable bottom plate", () => {
  const wall = gableWall({ pitch: 8, peak: 200, framing: "platform", openings: [vent({ offset: 120, width: 14, height: 14 }), { offset: 220, width: 14, height: 14 }] });
  const plan = planWith(wall);
  assert.deepEqual(validatePlan(plan), []);
  const w = layoutWall(plan, wall);
  assert.deepEqual(verifyWall(w, wall), []);
  const floor = w.members.find((m) => m.label === "gable bottom plate").y + THICK;
  // the second vent has no bottom: its sill sits on the gable bottom plate, with no cripples under it
  const sill2 = w.members.find((m) => m.label === "gable sill" && m.x === 220);
  assert.equal(sill2.y, floor);
  assert.ok(!w.members.some((m) => m.label === "gable cripple" && m.x >= 220 && m.x < 234 && m.y === floor));
});

test("rake-wall-studs.html's gable vent figure: 60 pieces from 36 boards", async () => {
  const wall = { id: "G", length: 336, stud: "2x4", gable: { pitch: 6, framing: "platform", openings: [{ offset: 159, width: 18, height: 24, bottom: 12 }] }, openings: [] };
  const t = takeoff({ ...samplePlan(), walls: [wall] });
  assert.equal(t.cuts.reduce((s, r) => s + r.qty, 0), 60);
  assert.equal(t.orders[0].bars.length, 36);
  assert.equal((t.orders[0].bought / 12).toFixed(1), "402.7");
  assert.equal((t.orders[0].needed / 12).toFixed(1), "397.1");
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("./rake-wall-studs.html", import.meta.url), "utf8"), /60 pieces from 36 boards \(402\.7 ft bought for 397\.1 ft\)/);
});
