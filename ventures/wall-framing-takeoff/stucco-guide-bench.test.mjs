// Pins every figure the stucco takeoff guide quotes
// (docs/posts/2026-11-29-stucco-takeoff-lath-plaster-bags-weep-screed-casing-bead-and-control-joints.md),
// and checks the paid copy in ventures/residential-takeoff gives the same stucco.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { run } from "./stucco-guide-bench.mjs";

const out = await run();

test("the sample house: 940 sq ft net, 132 bags, 64 lath sheets, 2 barrier rolls", () => {
  const b = out.base;
  assert.equal(b.height, 96);
  assert.equal(b.netSqFt, 939.8);
  assert.equal(b.openingSqFt, 148.2);
  assert.equal(b.barrierRolls, 2);
  assert.equal(b.barrierSqFt, 2068);
  assert.equal(b.lathSqFt, 1034);
  assert.equal(b.lathSheets, 64);
  assert.equal(b.fasteners, 1706);
  assert.equal(b.fastenerBoxes, 2);
  assert.equal(b.volumeCuFt, 68.5);
  assert.equal(b.bags, 132);
  assert.equal(b.totalLb, 10560);
});

test("the rule of thumb lands near by accident: openings left in stand in for rebound", () => {
  assert.deepEqual(out.rule, { perimeter: 136, area: 1088, bags: 133, sqFtPerBag: 8.2 });
  assert.equal(out.gross.bags, 153);
  assert.equal(out.gross.lathSheets, 74);
  assert.equal(out.noRebound.bags, 115);
});

test("coat thickness, barrier layers, stud spacing and wall height", () => {
  assert.deepEqual([out.oneCoat.thickness, out.oneCoat.volumeCuFt, out.oneCoat.bags], [0.5, 39.2, 76]);
  assert.deepEqual([out.threeQuarter.thickness, out.threeQuarter.bags], [0.75, 113]);
  assert.deepEqual([out.oneLayer.barrierRolls, out.oneLayer.barrierSqFt], [1, 1034]);
  assert.equal(out.studs24.fasteners, 1138);
  assert.deepEqual([out.nineFoot.netSqFt, out.nineFoot.lathSheets, out.nineFoot.bags, out.nineFoot.cornerFt], [1075.8, 73, 151, 36]);
});

test("trim: screed stops at the doors, casing bead per side, joints by run and by panel", () => {
  const b = out.base;
  assert.deepEqual(out.frontRuns, [204, 238]);
  assert.deepEqual(out.backRuns, [72, 334]);
  assert.deepEqual([b.screedFt, b.screedPieces], [126.7, 16]);
  assert.deepEqual([b.casingFt, b.casingPieces], [124.8, 15]);
  assert.deepEqual([b.cornerFt, b.cornerPieces], [32, 5]);
  assert.deepEqual([b.joints, b.jointPieces], [6, 7]);
  assert.equal(out.runOnly.joints, 6);
  assert.equal(out.panelOnly.joints, 6);
  assert.deepEqual([out.stock12.screedPieces, out.stock12.casingPieces], [13, 13]);
});

test("gable ends: 130 sq ft more, 150 bags, two more control joints", () => {
  const g = out.gables;
  assert.deepEqual([g.netSqFt, g.lathSheets, g.bags, g.joints, g.jointPieces], [1070.5, 72, 150, 8, 9]);
});

test("the paid copy gives the same stucco", async () => {
  const paid = fileURLToPath(new URL("../residential-takeoff/apps/wall-framing-takeoff/", import.meta.url));
  if (!existsSync(paid)) return;
  const p = await run("../residential-takeoff/apps/wall-framing-takeoff");
  for (const k of Object.keys(out)) assert.deepEqual(p[k], out[k], k);
});
