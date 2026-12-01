// A vent or window in a platform gable triangle is taken off the gable's sheathing and siding
// (2026-12-01, gable-vent-area-sheathing-siding; the "Not done" of platform-gable-vent).
import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan, takeoff, THICK } from "./engine.mjs";
import { sheathe, defaultSheathing } from "./sheathing.mjs";
import { layoutSiding } from "./siding.mjs";

const wallWith = (openings) => ({
  id: "G", length: 336, stud: "2x4", openings: [],
  gable: { pitch: 6, framing: "platform", openings },
});
const planWith = (openings) => ({ ...samplePlan(), walls: [wallWith(openings)] });
const VENT = { offset: 150, width: 36, height: 24, bottom: 24, label: "gable vent" };

const gableSheathing = (plan) => {
  const r = takeoff(plan);
  return sheathe({ ...plan, sheathing: defaultSheathing() }, r).gables;
};

test("the gable vent's area comes off the gable sheathing and the panel over it names the cut-out", () => {
  const plain = gableSheathing(planWith([]));
  const vented = gableSheathing(planWith([VENT]));
  assert.ok(plain && vented);
  const cut = (36 * 24) / 144; // 6 sq ft
  assert.ok(Math.abs(plain.summary.areaCovered - vented.summary.areaCovered - cut) < 1e-9);
  assert.ok(Math.abs(vented.summary.areaCutOut - plain.summary.areaCutOut - cut) < 1e-9);
  const panels = vented.walls[0].panels;
  assert.ok(panels.some((p) => p.cutouts.includes("gable vent")));
  // the vent sits between two full gable studs, so the panel breaks do not move
  assert.deepEqual(panels.map((p) => [p.x0, p.x1]), plain.walls[0].panels.map((p) => [p.x0, p.x1]));
});

test("a vent split across two panels counts each panel's part once", () => {
  const plain = gableSheathing(planWith([]));
  const edge = plain.walls[0].panels[0].x1; // a panel edge on a gable stud
  const vented = gableSheathing(planWith([{ offset: edge + THICK, width: 14, height: 14 }]));
  assert.ok(Math.abs(plain.summary.areaCovered - vented.summary.areaCovered - (14 * 14) / 144) < 1e-9);
});

test("the gable vent comes off the house wrap's net area and cuts the siding courses it clears", () => {
  const plain = layoutSiding({ waste: 0 }, planWith([]));
  const vented = layoutSiding({ waste: 0 }, planWith([VENT]));
  assert.ok(plain.ok !== false && vented.ok !== false);
  assert.ok(Math.abs(vented.openingSqFt - plain.openingSqFt - 6) < 1e-9);
  assert.ok(Math.abs(plain.netSqFt - vented.netSqFt - 6) < 1e-9);
  // 24 in at 7 in exposure: at least two whole courses run short by the vent's 36 in
  const cut = plain.runFeet - vented.runFeet;
  assert.ok(cut >= 2 * 3 - 1e-9 && cut <= 4 * 3 + 1e-9, `${cut} ft fewer`);
});

test("vertical siding leaves a piece above and below the vent in the columns it spans", () => {
  const d = { waste: 0, style: "vertical", boardWidth: 12, stock: 240 }; // a gable column is taller than 12 ft
  const plain = layoutSiding(d, planWith([]));
  const vented = layoutSiding(d, planWith([{ ...VENT, offset: 144, width: 36 }]));
  assert.ok(plain.ok !== false && vented.ok !== false, JSON.stringify(plain.errors ?? vented.errors));
  // the three columns from 144 to 180 in each lose the vent's 24 in
  assert.ok(Math.abs(plain.runFeet - vented.runFeet - 3 * 2) < 1e-9, `${plain.runFeet - vented.runFeet} ft`);
});

test("a balloon gable or a gable with no openings is unchanged", () => {
  const a = layoutSiding({ waste: 0 }, { ...samplePlan(), walls: [{ ...wallWith([]), gable: { pitch: 6 } }] });
  const b = layoutSiding({ waste: 0 }, planWith([]));
  assert.equal(a.openingSqFt, b.openingSqFt);
  assert.equal(a.runFeet, b.runFeet);
});

test("rake-wall-studs.html's figure: the 18 x 24 vent's 3 sq ft off the sheathing and siding, same order", async () => {
  const p = planWith([{ offset: 159, width: 18, height: 24, bottom: 12 }]);
  const g = gableSheathing(p).summary;
  const s = layoutSiding({}, p);
  assert.equal(g.areaCovered.toFixed(1), "322.5");
  assert.equal(g.sheets, 9);
  assert.equal(s.runFeet.toFixed(1), "561.5");
  assert.equal(s.netSqFt.toFixed(0), "319");
  assert.equal(s.boards, 53);
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("./rake-wall-studs.html", import.meta.url), "utf8"), /325\.5 to 322\.5 sq ft covered\) and the siding \(566 to 561\.5 ft/);
});
