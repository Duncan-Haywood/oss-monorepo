import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutStucco, validateStucco, stuccoText } from "./stucco.mjs";

// Two exterior walls, 8 ft high: A is 20 ft with one 48 x 48 in window, B is 10 ft.
const plan = { studLength: 96, defaultHeaderHeight: 80, walls: [
  { id: "A", length: 240, openings: [{ kind: "window", offset: 60, width: 48, height: 48 }] },
  { id: "B", length: 120 },
] };

test("by hand: area, barrier, lath, plaster and trim for a 30 ft by 8 ft wall run", () => {
  const s = layoutStucco({}, plan);
  assert.equal(s.ok, true);
  assert.equal(s.height, 96);
  assert.equal(s.netSqFt, 224);                 // 360 in x 96 in = 240 sq ft, less a 4 x 4 ft window
  assert.ok(Math.abs(s.barrier.sqFt - 224 * 2 * 1.1) < 1e-9); assert.equal(s.barrier.rolls, 1);
  assert.equal(s.lath.sheets, 16);              // 224 x 1.1 / 18 x 1.1 = 15.06 -> 16
  assert.equal(s.lath.fasteners, 407);          // 246.4 sq ft x (144 / (16 x 6)) x 1.1 = 406.6
  assert.ok(Math.abs(s.plaster.volumeCuFt - 224 * 0.875 / 12) < 1e-9);
  assert.equal(s.plaster.bags, 32);             // 16.333 x 1.15 / 0.6 = 31.3
  assert.equal(s.trim.screed.feet, 30);
  assert.equal(s.trim.casing.feet, 16);         // 2 x 48 + 2 x 48 in
  assert.equal(s.trim.joints.count, 1);         // wall A is 20 ft, over the 18 ft run limit
  assert.equal(s.trim.corner.feet, 32);         // 4 corners x 8 ft
  assert.equal(s.cost, null);
});

test("typed figures move the answer the way the arithmetic says", () => {
  const thin = layoutStucco({ scratch: 0.25, brown: 0.25, finish: 0.125, rebound: 0 }, plan);
  assert.ok(Math.abs(thin.plaster.volumeCuFt - 224 * 0.625 / 12) < 1e-9);
  assert.equal(thin.plaster.bags, 20);          // 11.667 / 0.6 = 19.4
  assert.equal(layoutStucco({ barrierLayers: 0 }, plan).barrier.rolls, 0);
  assert.equal(layoutStucco({ corners: 0 }, plan).trim.corner.pieces, 0);
  assert.equal(layoutStucco({ maxRunFt: 8 }, plan).trim.joints.count, 2 + 1);   // A: ceil(20/8)-1 = 2, B: ceil(10/8)-1 = 1
});

test("a wall that is not sheathed is left out; prices total only what is priced", () => {
  const p2 = { ...plan, walls: [...plan.walls, { id: "Inside", length: 500, sheathed: false }] };
  assert.equal(layoutStucco({}, p2).netSqFt, 224);
  const c = layoutStucco({ bagPrice: 10, lathPrice: 5 }, plan);
  assert.equal(c.cost, 32 * 10 + 16 * 5);
  assert.match(stuccoText(c).join("\n"), /Cost of the lines you priced: 400\.00/);
});

test("bad input is refused with a message", () => {
  assert.ok(validateStucco({ waste: "0.1" }).length);
  assert.ok(validateStucco({ bagYieldCuFt: 0 }).length);
  assert.ok(validateStucco({ barrierLayers: 1.5 }).length);
  assert.ok(validateStucco([]).length);
  assert.equal(layoutStucco({ rebound: 0.9 }, plan).ok, false);
  assert.equal(layoutStucco({}, { ...plan, walls: [{ id: "x", length: 100, sheathed: false }] }).ok, false);
});

test("hostile input is refused with a reason, not a raw error or a null/negative count", () => {
  for (const p of [null, { studLength: 96 }, { ...plan, walls: [{ id: "A", length: 1e12 }] }, { ...plan, walls: [{ id: "A", length: 240, openings: [null] }] }, { ...plan, walls: [{ id: "A", length: 240, openings: [{ width: NaN, height: 4 }] }] }]) {
    const r = layoutStucco({}, p);
    assert.equal(r.ok, false); assert.ok(r.errors[0].length > 0);
  }
  for (const n of [0, -5, 0.001, "9"]) assert.equal(layoutStucco({ fastenerBoxCount: n }, plan).ok, false);
  assert.equal(layoutStucco({ fastenerBoxCount: 500 }, plan).lath.fastenerBoxes, 1); // 407 fasteners in one box of 500
});

// Guards added by the 2026-11-07 red-team campaign: each pins a mutant the suite let through.
test("the panel-area limit alone cuts a short wall, and the joints are measured in feet", () => {
  const p = { studLength: 96, walls: [{ id: "A", length: 192 }] };   // 16 ft x 8 ft = 128 sq ft, inside the 18 ft run
  const s = layoutStucco({ maxPanelSqFt: 50 }, p);
  assert.equal(s.trim.joints.count, 2);                              // ceil(128 / 50) = 3 panels
  assert.equal(s.trim.joints.feet, 16);                              // 2 joints x 96 in / 12
});

test("cost adds every priced line, fasteners included", () => {
  const prices = { barrierPrice: 1, lathPrice: 2, bagPrice: 3, screedPrice: 5, casingPrice: 7, cornerPrice: 11, jointPrice: 13, fastenerBoxPrice: 17 };
  const s = layoutStucco(prices, plan);
  const want = s.barrier.rolls * 1 + s.lath.sheets * 2 + s.plaster.bags * 3 + s.trim.screed.pieces * 5 +
    s.trim.casing.pieces * 7 + s.trim.corner.pieces * 11 + s.trim.joints.pieces * 13 + Math.ceil(s.lath.fasteners / 1000) * 17;
  assert.ok(want > 0);
  assert.equal(s.cost, want);
});

test("barrierRollSqFt is accepted at its limits and refused just outside them", () => {
  for (const v of [50, 3000]) assert.equal(validateStucco({ barrierRollSqFt: v }).length, 0, String(v));
  for (const v of [49, 3001]) assert.ok(validateStucco({ barrierRollSqFt: v }).length > 0, String(v));
});

test("weep screed stops at doors and a door's casing bead has no sill piece", async () => {
  const { screedRuns } = await import("./stucco.mjs");
  // A 20 ft wall with a 3 ft door at 5 ft and a 6 ft door at 12 ft: runs of 5, 4 and 2 ft.
  const w = { id: "D", length: 240, openings: [{ kind: "door", offset: 144, width: 72, height: 80 }, { kind: "door", offset: 60, width: 36, height: 80 }] };
  assert.deepEqual(screedRuns(w), [60, 48, 24]);
  assert.deepEqual(screedRuns({ length: 240, openings: [{ kind: "door", width: 36, height: 80 }] }), [204]);
  assert.deepEqual(screedRuns({ length: 120, openings: [{ kind: "window", offset: 10, width: 36, height: 48 }] }), [120]);
  assert.deepEqual(screedRuns({ length: 36, openings: [{ kind: "door", offset: 0, width: 36, height: 80 }] }), []);
  const s = layoutStucco({}, { studLength: 96, walls: [w] });
  assert.equal(s.trim.screed.feet, 11);
  assert.equal(s.trim.casing.feet, (36 + 80 + 80 + 72 + 80 + 80) / 12); // head and two jambs each, no sill
  // the window in the first plan keeps all four sides: 2 x 48 + 2 x 48 in
  assert.equal(layoutStucco({}, plan).trim.casing.feet, 16);
});

test("a gable wall's triangle counts toward its control joints, and a joint under the slope runs up to it", () => {
  // A 28 ft wall, 8 ft to the eave, 4:12 gable peaking in the middle (rise 56 in): 224 + 65.3 = 289.3 sq ft,
  // over two 144 sq ft panels, so three panels and two joints at 112 and 224 in, each 96 + 112 x 4/12 = 133.33 in tall.
  const flat = layoutStucco({}, { studLength: 96, walls: [{ id: "G", length: 336 }] });
  assert.equal(flat.trim.joints.count, 1);
  const g = layoutStucco({}, { studLength: 96, walls: [{ id: "G", length: 336, gable: { pitch: 4 } }] });
  assert.equal(g.trim.joints.count, 2);
  assert.ok(Math.abs(g.trim.joints.feet - (2 * (96 + 112 / 3)) / 12) < 1e-9);
});
