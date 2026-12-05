// Pins every figure the flooring takeoff guide quotes
// (docs/posts/2026-11-29-flooring-takeoff-plank-boxes-tile-grout-and-carpet-from-the-roll.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./flooring-guide-bench.mjs";

const r = run();
const POST = "../../docs/posts/2026-11-29-flooring-takeoff-plank-boxes-tile-grout-and-carpet-from-the-roll.md";

test("plank: 500 sq ft, 540.5 with per-room waste, 28 boxes, the same as area plus 10%", () => {
  const p = r.house.plank;
  assert.equal(p.sqFt, 500); assert.equal(p.orderSqFt, 540.5); assert.equal(p.boxes, 28); assert.equal(p.leftover, 19.5);
  assert.equal(p.rolls, 5); assert.equal(r.house.rule.plankBoxes, 28);
});

test("tile: the joint makes 89 tiles where the rule says 91; grout follows the tile size", () => {
  const t = r.house.tile;
  assert.equal(t.sqFt, 82); assert.equal(t.orderSqFt, 90.2); assert.equal(t.tiles, 89); assert.equal(r.house.rule.tiles, 91);
  assert.equal(t.thinsetBags, 2); assert.equal(t.groutLb, 5.3); assert.equal(t.groutBags, 1);
  assert.equal(r.small.tile.tiles, 764); assert.equal(r.small.tile.groutLb, 10.4); assert.equal(r.small.tile.groutBags, 1);
  assert.equal(r.large.tile.tiles, 23); assert.equal(r.large.tile.groutLb, 2.7);
});

test("carpet: 72 sq yd off the roll where the area rule says 56; turning the roll saves 4", () => {
  const c = r.house.carpet;
  assert.equal(c.sqFt, 458); assert.equal(c.linFt, 54); assert.equal(c.sqYd, 72); assert.equal(c.seams, 1); assert.equal(r.house.rule.carpetSqYd, 56);
  assert.deepEqual(c.perRoom.map((x) => [x.strips, x.stripLength]), [[2, 174], [1, 150], [1, 150]]);
  assert.equal(c.padSqYd, 53.4); assert.equal(c.tackFt, 148);
  assert.equal(r.wide.carpet.sqYd, 38.7); assert.equal(r.wide.rule.carpetSqYd, 22.2); assert.equal(r.wideBest.carpet.linFt, 27);
  const b = r.best.carpet;
  assert.equal(b.linFt, 51); assert.equal(b.sqYd, 68);
  assert.deepEqual(b.perRoom.map((x) => [x.strips, x.stripLength, x.acrossLongSide]), [[2, 162, true], [1, 150, false], [1, 138, true]]);
});

test("transitions and the budget", () => {
  assert.deepEqual(r.house.transitions, { doorways: 5, bars: 3, perBar: 2 });
  assert.equal(r.house.plank.cost, 1911); assert.equal(r.house.tile.cost, 285.6); assert.equal(r.house.carpet.cost, 2536.1);
  assert.equal(r.house.cost, 4804.7); assert.equal(r.best.carpet.cost, 2416.1); assert.equal(r.best.cost, 4684.7);
});

test("the guide quotes these figures and the calculator page links to it", () => {
  const post = readFileSync(new URL(POST, import.meta.url), "utf8");
  for (const s of ["540.5 sq ft", "28 boxes", "5 rolls", "89 tiles", "91 tiles", "5.3 lb", "| 764 | 10.4 lb |", "| 23 | 2.7 lb |", "54 linear feet", "72 sq yd", "56 sq yd", "38.7 sq yd", "51 linear feet", "68 sq yd", "53.4 sq yd", "148 ft", "3 bars", "$1,911.00", "$285.60", "$2,536.10", "$4,804.70", "$2,416.10", "$4,684.70"]) assert.ok(post.includes(s), s);
  assert.match(readFileSync(new URL("./flooring-calculator.html", import.meta.url), "utf8"), /flooring-takeoff-plank-boxes-tile-grout-and-carpet-from-the-roll/);
});
