// Pins every figure the insulation takeoff guide quotes (docs/posts/2026-11-29-insulation-takeoff-...).
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "./insulation-guide-bench.mjs";

const o = run();

test("rule of thumb against the takeoff's wall cavities (exterior walls only)", () => {
  assert.deepEqual(o.rule, { sqFt: 953, bags: 12 });
  assert.deepEqual([o.walls.cavitySqFt, o.walls.bags, o.walls.framingSharePct, o.walls.openingSqFt], [709, 9, 22.1, 148]);
  // partitions as sound batts: their own row, never pooled into the shell
  assert.deepEqual(o.wallsOldDefault.partitions, { sqFt: 426, bags: 6 });
  assert.equal(o.wallsOldDefault.bags, 15);
});

test("effective wall R from the framing placed", () => {
  assert.deepEqual(o.r.assembly, { effectiveR: 11.8, atAssumed: 11.9, clearWallR: 16.9, framingPct: 25.6, opaqueSqFt: 953, ua: 80.6 });
  assert.deepEqual([o.r2x6.cavitySqFt, o.r2x6.assembly.effectiveR, o.r2x6.assembly.atAssumed, o.r2x6.assembly.clearWallR, o.r2x6.assembly.framingPct], [683, 15.8, 16.4, 22.9, 28.3]);
  assert.deepEqual([o.rContinuous.assembly.effectiveR, o.rContinuous.assembly.clearWallR], [17.7, 21.9]);
});

test("rim joist bays and the attic", () => {
  assert.deepEqual(o.rim.rim, { sqFt: 56, bags: 1 });
  assert.deepEqual(o.attic.attic, { sqFt: 1120, depthIn: 19.6, cuFt: 1921, bags: 97 });
  assert.deepEqual(o.atticHeel.attic, { sqFt: 1120, depthIn: 19.6, cuFt: 1788, bags: 90, eave: { runIn: 30.2, bandSqFt: 201, lostCuFt: 133 }, baffles: { count: 40, bays: 20 } });
  assert.deepEqual(o.atticEnergyHeel.attic.eave, { runIn: 0, bandSqFt: 0, lostCuFt: 0 });
});

test("shell heat loss: exterior doors only, ceiling from the attic fill", () => {
  assert.deepEqual(o.heat.heat, { opaqueUA: 80.6, windowSqFt: 84, windowUA: 25.2, doorSqFt: 64, doorUA: 25.7, ceilingR: 50.9, ceilingUA: 22, ua: 153.4, designBtuh: 9206 });
});
