// Pins every figure the roof framing takeoff guide quotes
// (docs/posts/2026-11-29-roof-framing-takeoff-rafters-hips-valleys-ceiling-joists-and-trusses.md),
// and checks the paid copy in ventures/residential-takeoff gives the same framing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { run } from "./roof-framing-guide-bench.mjs";

const out = await run();

test("gable at 16 in: the rafter rule is exact, the lumber is 149 boards with the rake framed", () => {
  const g = out.gable;
  assert.equal(g.rise, 56);
  assert.equal(g.rafters, 62);
  assert.equal(g.rule.rafters, 62);
  assert.equal(g.rafterLength, 188.9375); // 188-15/16 in, a 16 footer
  assert.equal(Math.round(g.rule.rafterLength * 100) / 100, 189.74);
  assert.deepEqual(g.ridges, [188, 176, 140]);
  assert.equal(g.ceilingJoists, 62);
  assert.equal(g.collarTies, 16);
  assert.equal(g.collarLength, 145.5);
  assert.deepEqual(g.boards, { "2x8": { 14: 1, 16: 67 }, "2x10": { 12: 1, 16: 2 }, "2x6": { 16: 62 }, "2x4": { 14: 16 } });
  assert.equal(g.totalBoards, 149);
  assert.equal(g.boardFeet, 2346);
  // the rake overhang (2026-12-01): 4 barges of the common's length and 8 ladder blocks on each
  assert.equal(g.pieces["barge rafter"], 4);
  assert.equal(g.pieces["rake ladder block"], 32);
  assert.ok(g.cuts.includes("32 x 2x8 10.5 rake ladder block"));
  assert.deepEqual(g.birdsmouth, { plumb: 1.167, notch: 1.107, fraction: 0.153, maxBearing: 5.73, ok: true });
});

test("gable at 24 in: 42 rafters, 104 boards", () => {
  const g = out.at24;
  assert.equal(g.rafters, 42);
  assert.equal(g.rule.rafters, 42);
  assert.equal(g.collarTies, 11);
  assert.equal(g.totalBoards, 104);
  assert.equal(g.boardFeet, 1636);
});

test("steeper pitches: 6:12 needs 18 footers; 8:12 and 12:12 fail the notch until the rafter is deeper", () => {
  assert.match(out.pitch6.errors[0], /16' 8-7\/16" rafter is longer than the longest 2x8 listed/);
  assert.equal(out.pitch6long.rafterLength, 200.4375);
  assert.equal(out.pitch6long.birdsmouth.ok, true);
  assert.equal(out.pitch6long.collarLength, 97.5);
  assert.equal(out.pitch8.rafterLength, 215.4375);
  assert.deepEqual(out.pitch8.birdsmouth, { plumb: 2.333, notch: 1.941, fraction: 0.268, maxBearing: 3.27, ok: false });
  assert.ok(out.pitch8.notes.some((n) => n.includes("27% of the rafter against your 25% limit")));
  assert.equal(out.pitch8x10.birdsmouth.ok, true);
  assert.equal(out.pitch8x10.birdsmouth.fraction, 0.21);
  assert.equal(out.pitch12.rise, 168);
  assert.equal(out.pitch12.rafterLength, 253.5);
  assert.equal(out.pitch12.birdsmouth.fraction, 0.268);
  assert.equal(out.pitch12.birdsmouth.ok, false);
  assert.equal(out.pitch12x12.birdsmouth.fraction, 0.22);
  assert.equal(out.pitch12x12.birdsmouth.ok, true);
  assert.equal(out.pitch12x12.collarLength, 49.5);
  assert.deepEqual(out.pitch12x12.boards["2x12"], { 22: 53, 24: 15 });
  assert.equal(out.pitch6long.boards["2x8"][18], 66); // 62 rafters and 4 barges
});

test("trusses: 21 at 24 in, no rafter lumber", () => {
  assert.equal(out.trusses.trusses, 21);
  assert.equal(out.trusses.totalBoards, 0);
});

test("hip roof: 22 ft hips, 20 commons, 80 jacks stepping 16-7/8 in", () => {
  assert.match(out.hip16.errors[0], /21' 9-9\/16" hip rafter is longer than the longest 2x10 listed \(16' 0"\)/);
  const h = out.hip;
  assert.equal(h.hipLength, 261.5625);
  assert.equal(h.hips, 4);
  assert.equal(h.rafters, 20);
  assert.equal(h.jacks, 80);
  assert.deepEqual(h.ridges, [144]);
  assert.equal(h.collarTies, 5);
  const jacks = h.cuts.filter((c) => c.endsWith("jack rafter")).map((c) => Number(c.split(" ")[3]));
  assert.deepEqual(jacks, [28.375, 45.25, 62.125, 79, 95.875, 112.75, 129.5625, 146.4375, 163.3125, 180.1875]);
  assert.deepEqual(h.boards, { "2x8": { 8: 8, 16: 60 }, "2x10": { 12: 1, 22: 4 }, "2x6": { 16: 62 }, "2x4": { 14: 5 } });
  assert.equal(h.totalBoards, 140);
});

test("L-shaped house: valleys, valley jacks and the wing's own ridge", () => {
  const w = out.wing;
  assert.deepEqual(w.wing, { rafters: 24, jacks: 16, valleys: [191.8125, 191.8125], ridges: [188, 136], ceilingJoists: 24, collarTies: 6 });
  assert.equal(w.pieces.rafter, 45);
  assert.equal(w.pieces["valley jack rafter"], 33);
  assert.equal(w.totalBoards, 207);
  assert.equal(w.boardFeet, 3084);
  assert.equal(w.pieces["barge rafter"], 6);
  assert.equal(w.pieces["rake ladder block"], 44);
  assert.ok(w.notes.some((n) => n.startsWith("Wing ceiling joists are two pieces")));
  assert.ok(!w.notes.some((n) => n.includes("Ceiling joists are Wing")));
});

const paid = fileURLToPath(new URL("../residential-takeoff/apps/wall-framing-takeoff/roof.mjs", import.meta.url));
test("the paid copy frames every roof the same", { skip: !existsSync(paid) && "paid copy not in this checkout" }, async () => {
  const other = await run("../residential-takeoff/apps/wall-framing-takeoff");
  for (const k of Object.keys(out)) {
    if (out[k].errors) { assert.deepEqual(other[k].errors, out[k].errors, k); continue; }
    for (const f of ["rafterLength", "hipLength", "rafters", "jacks", "hips", "ridges", "ceilingJoists", "collarTies", "trusses", "birdsmouth", "wing", "pieces", "boards", "cuts"]) assert.deepEqual(other[k][f], out[k][f], `${k}.${f}`);
  }
});
