import { test } from "node:test";
import assert from "node:assert/strict";
import { coursesCrossed, slopeFactor, stepFlashing } from "./stepflash.mjs";
import { layoutDormer, layoutShedDormer, dormerText } from "./dormer.mjs";

test("courses crossed, by hand", () => {
  // 56.25 in is exactly ten 5-5/8 in courses from a course line
  assert.equal(coursesCrossed(56.25, 5.625, 0), 10);
  // started 1 in into a course, the same run touches 11 courses
  assert.equal(coursesCrossed(56.25, 5.625, 1), 11);
  assert.equal(coursesCrossed(57, 5.625, 0), 11);
  // a run shorter than one course touches one, or none if it has no length
  assert.equal(coursesCrossed(3, 5.625, 4), 1);
  assert.equal(coursesCrossed(0, 5.625, 0), 0);
});

test("a sidewall from the eave: slope length, plus the starter piece", () => {
  // 8 ft in plan at 6:12 is 107.33 in along the slope: 19.08 courses -> 20, +1 starter
  const s = stepFlashing({ plan: 96, pitch: 6, fromEave: true });
  assert.ok(Math.abs(s.slope - 96 * slopeFactor(6)) < 1e-9);
  assert.equal(s.pieces, 21);
  assert.equal(stepFlashing({ plan: 96, pitch: 6, fromEave: true, starter: false }).pieces, 20);
});

test("a run part way up the roof orders the worst case over where courses fall", () => {
  // 32 in in plan at 8:12: 38.46 in, 6.84 courses -> 7 or 8
  const s = stepFlashing({ plan: 32, pitch: 8 });
  assert.deepEqual([s.min, s.max, s.pieces], [7, 8, 8]);
  // a whole number of courses: 10 or 11
  const w = stepFlashing({ slope: 56.25 });
  assert.deepEqual([w.min, w.max], [10, 11]);
});

test("a gable dormer counts step flashing up both cheeks", () => {
  // cheek run 84 x 12 / 8 = 126 in in plan, 151.44 in along an 8:12 slope: 26.92 courses -> 28 worst case, x2
  const r = /** @type {any} */ (layoutDormer({ width: 72, eaveHeight: 84, pitch: 8, mainPitch: 8, roofOpening: true }));
  assert.equal(r.flashing.stepPieces, 56);
  assert.equal(r.flashing.cheekSlopeLength, 151.4375);
  assert.ok(dormerText(r).some((l) => /step flashing 56 pieces/.test(l)));
  assert.ok(!r.notes.some((/** @type {string} */ n) => /overhangs, flashing/.test(n)), r.notes.join(" | "));
  // a 5 in exposure: 30.29 courses -> 32 worst case, x2
  assert.equal(/** @type {any} */ (layoutDormer({ width: 72, eaveHeight: 84, pitch: 8, mainPitch: 8, shingleExposure: 5 })).flashing.stepPieces, 64);
});

test("a shed dormer counts its cheeks to where the planes meet", () => {
  // xr = 60 x 12 / (10 - 3) = 102.86 in in plan, 133.89 in along a 10:12 slope: 23.8 courses -> 25 worst case, x2
  const r = /** @type {any} */ (layoutShedDormer({ width: 120, eaveHeight: 60, pitch: 3, mainPitch: 10 }));
  assert.equal(r.flashing.stepPieces, 50);
  assert.ok(dormerText(r).some((l) => /step flashing 50 pieces/.test(l)));
});

test("a shingle exposure out of range or not a number is refused", () => {
  assert.equal(layoutDormer({ width: 72, eaveHeight: 84, pitch: 8, mainPitch: 8, shingleExposure: 2 }).ok, false);
  assert.equal(layoutShedDormer({ width: 120, eaveHeight: 60, pitch: 3, mainPitch: 10, shingleExposure: 11 }).ok, false);
  assert.equal(layoutDormer({ width: 72, eaveHeight: 84, pitch: 8, mainPitch: 8, shingleExposure: /** @type {any} */ ("5") }).ok, false);
});
