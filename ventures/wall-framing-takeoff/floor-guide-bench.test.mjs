// Pins every figure the floor framing takeoff guide quotes
// (docs/posts/2026-11-29-floor-framing-takeoff-joists-rim-blocking-stairwell-and-subfloor.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./floor-guide-bench.mjs";

const r = run();

test("the plain 40 x 28 ft floor: joist lines match the rule, the lumber and sheets do not", () => {
  const b = r.base;
  assert.equal(b.lines, 31); assert.equal(b.rule.joists, 31);
  assert.equal(b.pieces, 62); assert.equal(b.rims, 6); assert.equal(b.blocks, 30);
  assert.deepEqual(b.order.byLen, { 10: 3, 12: 2, 14: 62, 16: 4 }); assert.equal(b.order.boards, 71); assert.equal(b.order.feet, 986);
  assert.equal(b.area, 1120); assert.equal(b.sheets, 35); assert.equal(b.rule.sheets, 39); assert.equal(b.waste, 0);
  // a typed 1/8 in kerf on the subfloor: each staggered course's two half sheets no longer share a sheet
  assert.equal(r.halvesKerf.sheets, 38); assert.equal(r.halvesKerf.waste, 7.9);
});

test("24 in on centre drops joists and blocks, not sheets", () => {
  assert.equal(r.at24.lines, 21); assert.equal(r.at24.blocks, 20); assert.equal(r.at24.sheets, 35);
  assert.equal(r.at24.order.boards, 53); assert.equal(r.at24.order.feet, 708);
});

test("a stairwell: tail joists, trimmers, headers, hangers and the subfloor cut round it", () => {
  const s = r.stair;
  assert.deepEqual(s.cuts.filter((c) => /tail|trimmer|header/.test(c)), ["2 x 21 tail joist", "2 x 19.5 tail joist", "4 x 166.5 trimmer joist", "4 x 46.5 floor header"]);
  assert.equal(s.hangers.count, 8); assert.equal(s.hangers.singles, 4); assert.equal(s.hangers.doubles, 4); assert.equal(s.hangers.nails, 104);
  assert.equal(s.area, 1081); assert.equal(s.sheets, 35); assert.equal(s.order.boards, 74);
});

test("a wall along the joists doubles one line; a 2 ft cantilever adds a ripped course", () => {
  assert.equal(r.wall.doubled, 1); assert.equal(r.wall.order.boards, 73);
  assert.equal(r.cantilever.sheets, 38); assert.equal(r.cantilever.rule.sheets, 42); assert.equal(r.cantileverKerf.sheets, 44);
  assert.deepEqual(r.cantilever.order.byLen, { 8: 1, 10: 1, 12: 2, 14: 31, 16: 36 });
  assert.ok(r.cantilever.notes.some((n) => /0\.14 of the 14' 0" backspan/.test(n)));
});

test("adhesive, subfloor fasteners and framing nails on the full floor", () => {
  const f = r.full;
  assert.equal(f.adhesive.tubes, 30); assert.equal(Math.round(f.adhesive.feet), 1018);
  assert.equal(f.fasteners.count, 1571); assert.equal(f.fasteners.boxes, 2);
  assert.equal(f.framingNails.count, 588); assert.equal(f.framingNails.endNails, 408); assert.equal(f.framingNails.rimNails, 60); assert.equal(f.framingNails.blockNails, 120);
  assert.equal(f.order.boards, 76); assert.equal(f.order.feet, 1064);
});

test("holes and notches against the tool's editable limits", () => {
  assert.deepEqual(r.holes.penetrations.map((p) => p.ok), [true, false, false, true]);
});

test("the guide quotes these figures and the calculator page links to it", () => {
  const post = readFileSync(new URL("../../docs/posts/2026-11-29-floor-framing-takeoff-joists-rim-blocking-stairwell-and-subfloor.md", import.meta.url), "utf8");
  for (const s of ["31 joist lines", "71 boards", "38 sheets", "39 sheets", "35 sheets", "the sheets stay at 35", "takeoff says **35 sheets**", "1,081 sq ft", "8 hangers", "104 hanger nails", "44 sheets", "30 tubes", "1,571", "588", "76 boards"]) assert.ok(post.includes(s), s);
  assert.match(readFileSync(new URL("./floor-calculator.html", import.meta.url), "utf8"), /floor-framing-takeoff-joists-rim-blocking-stairwell-and-subfloor/);
});
