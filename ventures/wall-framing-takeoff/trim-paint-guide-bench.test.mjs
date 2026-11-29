// Pins every figure the trim and paint takeoff guide quotes
// (docs/posts/2026-11-29-trim-and-paint-takeoff-baseboard-casing-shoe-and-gallons-from-the-plan.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./trim-paint-guide-bench.mjs";
import { layoutPaint } from "./paint.mjs";

const r = run();
const POST = "../../docs/posts/2026-11-29-trim-and-paint-takeoff-baseboard-casing-shoe-and-gallons-from-the-plan.md";

test("baseboard: 253.7 ft on both faces of the partitions, 25 boards, where the perimeter rule says 13", () => {
  const t = r.trim.base;
  assert.equal(t.baseFt, 253.7); assert.equal(t.baseBoards, 25); assert.equal(t.byFeet.base, 24);
  assert.deepEqual(r.trimRule, { baseFt: 136, baseBoards: 13 });
  assert.equal(r.trim.baseOnly.splices, 10); assert.equal(r.trim.baseOnlyLong.splices, 6); assert.equal(r.trim.baseOnlyLong.baseBoards, 20);
  assert.equal(r.trim.scarf.baseFt, 254.9); assert.equal(r.trim.scarf.baseBoards, 25);
});

test("casing: 16 faces, 266 ft, 42 boards cut by the piece where lineal feet say 37", () => {
  const t = r.trim.base;
  assert.equal(t.doorFaces, 10); assert.equal(t.windowFaces, 6); assert.equal(t.casingFt, 266);
  assert.equal(t.casingBoards, 42); assert.equal(t.byFeet.casing, 37);
});

test("shoe moulding, scarf joints and the trim budget", () => {
  assert.equal(r.trim.shoe.shoeBoards, 38); assert.equal(r.trim.scarf.shoeBoards, 40);
  assert.equal(r.trim.priced.cost, 728); assert.equal(r.trim.shoe.cost, 918); assert.equal(r.trim.scarf.cost, 928);
});

test("paint: 1,982.8 sq ft of wall where the rule says 1,088; ceiling, trim, primer and pails", () => {
  const w = r.paint.walls;
  assert.equal(w.height, 96); assert.equal(w.wallSqFt, 1982.8); assert.equal(w.openingSqFt, 313.2);
  assert.equal(w.doorLeaves, 6); assert.equal(w.doorSqFt, 252); assert.equal(w.exact, 14.05); assert.equal(w.gallons, 15);
  assert.deepEqual(r.paintRule, { perimFt: 136, sqFt: 1088, gallons: 7 });
  const rooms = r.paint.rooms;
  assert.equal(rooms.ceilingSqFt, 1120); assert.equal(rooms.exact, 21.09); assert.deepEqual([rooms.pails, rooms.gallons, rooms.cost], [4, 2, 716]);
  assert.equal(r.trimFeet, 776.9);
  const all = r.paint.all;
  assert.equal(all.trimFtPerGal, 1050); assert.equal(all.trimGal, 1.63); assert.equal(all.exact, 22.72); assert.deepEqual([all.pails, all.gallons, all.cost], [4, 3, 754]);
  const old = r.paint.oldDefault;
  assert.equal(old.trimGal, 11.39); assert.equal(old.exact, 32.48); assert.deepEqual([old.pails, old.gallons, old.cost], [6, 3, 1074]);
  assert.equal(r.paint.primed.primer, 12); assert.equal(r.paint.primed.cost, 1090);
  assert.deepEqual([r.paint.oneCoat.pails, r.paint.oneCoat.gallons, r.paint.oneCoat.cost], [2, 2, 396]);
});

test("trim paint coverage follows the typed width and coverage; a typed trimFtPerGal wins; a bad width is refused", () => {
  const plan = { walls: [{ id: "A", length: 120 }] };
  assert.equal(layoutPaint({ trimFeet: 100 }, plan).trimFtPerGal, 1050);
  assert.equal(layoutPaint({ trimFeet: 100, trimWidth: 6 }, plan).trimFtPerGal, 700);
  assert.equal(layoutPaint({ trimFeet: 100, coverage: 400, trimWidth: 3 }, plan).trimFtPerGal, 1600);
  assert.equal(layoutPaint({ trimFeet: 100, trimWidth: 6, trimFtPerGal: 150 }, plan).trimFtPerGal, 150);
  for (const trimWidth of [0, -1, 25, Infinity]) assert.equal(layoutPaint({ trimFeet: 100, trimWidth }, plan).ok, false, String(trimWidth));
});

test("the guide quotes these figures and both calculator pages link to it", () => {
  const post = readFileSync(new URL(POST, import.meta.url), "utf8");
  for (const s of ["253.7 ft", "13 boards", "25 boards", "10 splices", "254.9 ft", "20 boards", "10 door faces", "6 window faces", "266 ft", "37 boards", "42 boards", "38 boards", "$728", "$918", "$928", "1,982.8 sq ft", "313.2 sq ft", "1,088 sq ft", "6 door leaves", "252 sq ft", "14.05 gallons", "15 gallons", "7 gallons", "21.09 gallons", "4 pails and 2 gallons", "$716", "776.9 ft", "11.39 gallons", "$1,074", "1,050 ft a gallon", "1.63 gallons", "22.72", "4 pails and 3 gallons", "$754", "12 gallons", "$1,090", "2 pails and 2 gallons", "$396"]) assert.ok(post.includes(s), s);
  for (const page of ["./trim-calculator.html", "./paint-calculator.html"]) assert.match(readFileSync(new URL(page, import.meta.url), "utf8"), /trim-and-paint-takeoff-baseboard-casing-shoe-and-gallons-from-the-plan/, page);
});
