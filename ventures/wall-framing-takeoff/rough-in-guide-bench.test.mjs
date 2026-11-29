// Pins every figure the rough-in takeoff guide quotes
// (docs/posts/2026-11-29-rough-in-takeoff-outlets-cable-drain-pex-ducts-and-stud-holes-from-the-plan.md).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run, plan } from "./rough-in-guide-bench.mjs";
import { layoutElectrical } from "./electrical.mjs";

const r = run();
const POST = "../../docs/posts/2026-11-29-rough-in-takeoff-outlets-cable-drain-pex-ducts-and-stud-holes-from-the-plan.md";

test("electrical: 32 receptacles (14 exterior, 18 partition), 6 switches, 456 ft of cable in 3 rolls, 71 studs bored, $440", () => {
  const e = r.electrical;
  assert.deepEqual([e.receptacles, e.switches, e.boxes, e.cableFt, e.cableRolls, e.cableHoles, e.cost], [32, 6, 38, 456, 3, 71, 440]);
  const ext = e.perWall.filter((/** @type {any} */ w) => ["Front", "Right", "Back", "Left"].includes(w.id)).reduce((s, /** @type {any} */ w) => s + w.receptacles, 0);
  assert.equal(ext, 14); assert.equal(e.receptacles - ext, 18);
  assert.equal(e.perWall.find((/** @type {any} */ w) => w.id === "Hall").receptacles, 8);
  assert.equal(e.spaces, 22); assert.equal(e.snappedSpaces, 22);
  assert.equal(r.electricalEven.receptacles, 32);
});

test("the 12 ft kitchen partition breaks the 6 ft rule once its box sits on a stud", () => {
  assert.equal(r.electrical.overRule, 1);
  assert.match(r.electrical.notes[0], /^Kitchen: /);
  const p = plan();
  const even = /** @type {any} */ (layoutElectrical({}, p)).spaces.find((/** @type {any} */ s) => s.wall === "Kitchen");
  assert.deepEqual(even.receptacles, [72]);
});

test("plumbing: 8 sticks, 1 hot and 2 cold coils, 4 traps with the toilet's own trap, 10 stops, 18 hangers, 68 straps, $554.80", () => {
  const p = r.plumbing;
  assert.deepEqual([p.drainFt, p.ventFt, p.drainSticks, p.hotFt, p.coldFt, p.hotCoils, p.coldCoils], [30, 40, 8, 82, 120, 1, 2]);
  assert.deepEqual([p.traps, p.stops, p.drainFittings, p.supplyFittings, p.hangers, p.straps, p.cost], [4, 10, 17, 25, 18, 68, 554.8]);
});

test("water supply: 24.2 gpm all on, 12.7 gpm design, 1 in PEX main and 3/4 in branches; copper L bath branch is 1/2 in", () => {
  const by = Object.fromEntries(r.supply.map((/** @type {any} */ s) => [s.id, s]));
  assert.equal(by.main.allOn, 24.2); assert.equal(by.main.demand, 12.7); assert.equal(by.main.size, "1");
  assert.equal(by.bath.size, "3/4"); assert.equal(by["kitchen-laundry"].size, "3/4");
  for (const s of r.supply) assert.equal(s.sizedBy, "velocity");
  assert.equal(r.supplyLowest.id, "kitchen-laundry"); assert.equal(Math.round(r.supplyLowest.psi * 10) / 10, 44.5);
  assert.equal(r.supplyCopper.find((/** @type {any} */ s) => s.id === "bath").size, "1/2");
});

test("hvac: 62 + 28 ft flex in 4 rolls, 8 trunk sticks, 6 boots and registers, 3 grilles, 10 fittings, 31 supports, 2 tape rolls, $741", () => {
  const h = r.hvac;
  assert.deepEqual([h.supplyFt, h.returnFt, h.flexRolls, h.trunkSticks, h.boots, h.registers, h.returnGrilles, h.fittings, h.supports, h.tapeFt, h.tapeRolls, h.cost], [62, 28, 4, 8, 6, 6, 3, 10, 31, 61, 2, 741]);
});

test("drilling: the bath wall's 2x4s refuse the 3 in and 2 in drains; the kitchen drain needs doubled studs", () => {
  const d = Object.fromEntries(r.drilling.map((/** @type {any} */ x) => [x.label, x]));
  assert.deepEqual([d["toilet drain"].size, d["toilet drain"].maxSize, d["toilet drain"].ok, d["toilet drain"].fix], [3.625, 2.1, false, "needs a 2x8 stud here"]);
  assert.deepEqual([d["tub drain"].size, d["tub drain"].ok, d["tub drain"].fix], [2.5, false, "needs a 2x6 stud here"]);
  assert.deepEqual([d["lavatory drain"].size, d["lavatory drain"].ok], [2.025, true]);
  assert.deepEqual([d["kitchen sink drain"].maxSize, d["kitchen sink drain"].ok], [1.4, false]);
  assert.match(d["kitchen sink drain"].fix, /double the bored studs/);
  assert.equal(d["kitchen sink drain, studs doubled"].ok, true);
  assert.equal(d["3/4 in PEX pair sleeve"].ok, true); assert.equal(d.cable.ok, true);
  assert.deepEqual([d["notch for a cable"].maxSize, d["notch for a cable"].ok], [0.875, false]);
});

test("the guide quotes these figures and every rough-in page links to it", () => {
  const post = readFileSync(new URL(POST, import.meta.url), "utf8");
  for (const s of ["32 receptacle boxes", "6 switch boxes", "38 boxes", "22 wall\nspaces", "65.9 in", "78.1 in", "456 ft", "3 rolls", "71 studs", "$440", "30 ft of drain and 40 ft of vent", "8 sticks", "82 ft of hot and 120 ft of cold", "4 traps", "18 drain hangers", "68 PEX straps", "17 drain fittings, 25 supply fittings", "$554.80", "24.2 gpm", "12.7 gpm", "44.5 psi", "62 ft of supply and 28 ft of return flex", "4 rolls", "8 trunk sticks", "6 boots and 6 registers", "3 return grilles", "10 fittings", "**31**", "61 ft", "$741", "3.625 in", "2.025 in", "1.4 in", "2.1 in", "0.875 in"]) assert.ok(post.includes(s), s);
  for (const page of ["./electrical-calculator.html", "./plumbing-calculator.html", "./hvac-calculator.html", "./stud-drilling-checker.html", "./water-supply-sizing-calculator.html", "./llms.txt"]) assert.match(readFileSync(new URL(page, import.meta.url), "utf8"), /rough-in-takeoff-outlets-cable-drain-pex-ducts-and-stud-holes-from-the-plan/, page);
});
