// Pins every figure the wall sheathing and bracing takeoff guide quotes
// (docs/posts/2026-11-29-wall-sheathing-takeoff-osb-sheets-nails-rim-lap-and-wall-bracing.md),
// and checks the paid copy in ventures/residential-takeoff gives the same sheathing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { run } from "./wall-sheathing-guide-bench.mjs";

const out = await run();

test("8 ft walls: 35 sheets of 4x9 against a 34-sheet rule of thumb", () => {
  const b = out.base;
  assert.equal(out.wallHeight, 97.125);
  assert.deepEqual(out.rule, { perimeter: 136, sheets: 34 });
  assert.equal(b.panels, 38);
  assert.equal(b.sheets, 35); // 36 until 2026-12-01 (rip kerf charged, furthest-stud joints)
  assert.deepEqual(b.orders, ["35 x 4x9"]);
  assert.equal(b.cost, 1260);
  assert.equal(b.bound, 1260);
  assert.equal(b.naive, 1368);
  assert.equal(b.covered, 953);
  assert.equal(b.cutOut, 148);
  assert.equal(b.waste, 0.244);
  assert.equal(b.narrow, 9);
  assert.equal(b.narrowest, 16);
  assert.equal(b.sheathingNails, 2401);
  assert.deepEqual(b.checks, []);
});

test("a header within 3/8 in of the plate gets no nailer", () => {
  assert.equal(out.base.nailers, 0);
  assert.ok(out.base.notes.some((n) => n.includes("comes within 3/8\" of the top plate, too little for a nailer")));
  assert.ok(!out.base.notes.some((n) => n.includes("nailer 3/8\" long")));
});

test("4x8 sheets do not reach the plates of an 8 ft wall", () => {
  assert.match(out.only4x8.errors[0], /walls need 97-1\/8" and the longest listed is 96"/);
  assert.deepEqual(out.only4x8low.orders, ["35 x 4x8"]);
  assert.equal(out.only4x8low.cost, 1120);
});

test("rim lap, corner overhang, 9 ft walls", () => {
  assert.deepEqual(out.rimLap.orders, ["35 x 4x10"]);
  assert.equal(out.rimLap.cost, 1400);
  assert.deepEqual(out.overhang.overhangs, [3.5, 3.5, 3.5, 0]);
  assert.equal(out.overhang.sheets, 36);
  assert.deepEqual(out.nine.orders, ["34 x 4x10"]);
});

test("stud spacing: 24 in costs no sheet, 19.2 in costs six", () => {
  assert.equal(out.at24.sheets, 35);
  assert.equal(out.at24.narrow, 12);
  assert.equal(out.at24.sheathingNails, 2136);
  assert.equal(out.at19.sheets, 41);
  assert.equal(out.at19.narrow, 38);
  assert.equal(out.at19.waste, 0.355);
  assert.equal(out.at19.sheathingNails, 2626);
});

test("horizontal: 28 sheets of 4x12, 182 joint blocks", () => {
  const h = out.horizontal;
  assert.equal(h.sheets, 28);
  assert.equal(h.cost, 1344);
  assert.equal(h.naive, 1568);
  assert.equal(h.jointBlocks, 182);
  assert.equal(h.sheathingNails, 2897);
});

test("braces: 8 at 45 degrees, 11 ft 5-3/8 in each", () => {
  assert.equal(out.braces.count, 8);
  assert.equal(out.braces.braceInches, 137.36);
  assert.equal(out.braces.feet, 91.57);
  assert.equal(out.braces60.braceInches, 112.15);
  assert.equal(out.braces60.feet, 74.77);
});

test("the paid copy gives the same sheathing", async () => {
  const paid = fileURLToPath(new URL("../residential-takeoff/apps/wall-framing-takeoff/", import.meta.url));
  if (!existsSync(paid)) return;
  const p = await run("../residential-takeoff/apps/wall-framing-takeoff");
  for (const k of Object.keys(out)) assert.deepEqual(p[k], out[k], k);
});
