import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan } from "./engine.mjs";
import { sampleFloor } from "./floor.mjs";
import { sampleRoof } from "./roof.mjs";
import { sampleDrywall } from "./drywall.mjs";
import { sampleStair } from "./stairs.mjs";
import { main } from "./cli.mjs";
import { materialListFromPlan } from "./planlist.mjs";

// The CLI's material list for the same plan, as CSV.
const cli = (/** @type {any} */ plan, /** @type {string[]} */ extra = []) => {
  const out = main(["p.json", "--material-list", "--csv", ...extra], () => JSON.stringify(plan));
  assert.equal(out.code, 0, out.out);
  return out.out;
};

const withLongBoards = (/** @type {any} */ p) => {
  p.stock = [...p.stock, ...["2x6", "2x8", "2x10", "2x12"].flatMap((size) => [192, 240].map((length) => ({ size, length, price: length / 12 })))];
  return p;
};

/** Plans that carry every section the list has, one or a few at a time. */
const PLANS = {
  "walls only": () => samplePlan(),
  "walls, floor, gable roof, sheathing": () => ({ ...samplePlan(), floor: sampleFloor(), roof: sampleRoof(), sheathing: { orientation: "horizontal" } }),
  "siding, soffit and fascia with ventilation": () => ({ ...samplePlan(), roof: sampleRoof(), siding: {}, eaves: { waste: 0 }, ventilation: {} }),
  "outline that frames as a gable": () => ({ ...samplePlan(), roof: { outline: [[0, 0], ["40'", 0], ["40'", "28'"], [0, "28'"]], pitch: 6, overhang: 12, rafter: "2x8", spacing: 24 } }),
  "outline framed as an all-hip roof, with eaves": () => withLongBoards({ ...samplePlan(), roof: { outline: [[0, 0], ["30'", 0], ["30'", "10'"], ["20'", "10'"], ["20'", "20'"], ["10'", "20'"], ["10'", "30'"], [0, "30'"]], pitch: 6, overhang: 12 }, eaves: { waste: 0 } }),
  "stairs, drywall and a dormer": () => withLongBoards({ ...samplePlan(), floor: sampleFloor(), stairs: sampleStair(), drywall: sampleDrywall(), roof: { ...sampleRoof(), width: "20ft", length: "40ft", pitch: 8, rafter: "2x12" }, dormer: { shape: "shed", width: 144, eaveHeight: 48, pitch: 3 } }),
  "lengths typed as text": () => {
    const p = /** @type {any} */ (samplePlan());
    p.walls[0].length = `${Math.floor(p.walls[0].length / 12)}' ${p.walls[0].length % 12}"`;
    p.studLength = "92-5/8\"";
    return p;
  },
};

for (const [name, make] of Object.entries(PLANS)) {
  test(`the same CSV as the CLI's --material-list: ${name}`, () => {
    const want = cli(make());
    const got = materialListFromPlan(make());
    assert.equal(got.ok, true, got.errors.join("; "));
    assert.equal(got.csv.trimEnd(), want);
  });
}

test("priced: the plan's own prices, as the CLI's --priced", () => {
  const p = { ...samplePlan(), roof: sampleRoof(), prices: { roofSheet: 32 } };
  const got = materialListFromPlan(p, { priced: true });
  assert.equal(got.csv.trimEnd(), cli(p, ["--priced"]));
  assert.ok(got.totals.cost != null && got.totals.cost > 0);
});

test("JSON text in, and the caller's plan object is left as it was", () => {
  const p = /** @type {any} */ (samplePlan());
  p.walls[0].length = `${p.walls[0].length}in`;
  const before = JSON.stringify(p);
  const a = materialListFromPlan(p);
  assert.equal(JSON.stringify(p), before);
  const b = materialListFromPlan(before);
  assert.equal(a.csv, b.csv);
  assert.ok(a.rows.some((r) => r.section === "Framing lumber"));
});

test("a plan the takeoff refuses comes back with reasons, not a throw", () => {
  assert.match(materialListFromPlan("{not json").errors[0], /Could not read the plan/);
  assert.match(materialListFromPlan([]).errors[0], /not a list/);
  assert.match(materialListFromPlan({ walls: 3 }).errors[0], /"walls" must be a list/);
  const bad = materialListFromPlan({ ...samplePlan(), roof: { width: 10, length: "x", pitch: 99 } });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /^Roof: /);
  assert.equal(bad.csv, "");
  const walls = /** @type {any} */ (samplePlan());
  walls.walls[0].openings = [{ kind: "window", offset: 0, width: 100000, height: 10 }];
  const r = materialListFromPlan(walls);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test("a paint block the list does not read does not stop the list", () => {
  const p = { ...samplePlan(), paint: { coats: "many" } };
  assert.equal(materialListFromPlan(p).ok, true);
});
