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

// Trim, tape, flashing and caulk round a gable vent (2026-12-01, gable-vent-trim; the "Not done" above).
const ALL = { waste: 0, jChannel: true, openingTrim: true, undersillTrim: true, headFlashing: true, openingTape: true, caulk: true, corners: 0 };

test("a gable vent gets J-channel, trim, undersill, head flashing, tape and caulk as a window does", () => {
  const plain = layoutSiding(ALL, planWith([]));
  const vented = layoutSiding(ALL, planWith([VENT]));
  assert.ok(plain.ok !== false && vented.ok !== false, JSON.stringify(vented.errors));
  assert.equal(vented.gableOpenings, 1);
  const w = 36, h = 24;
  // J-channel: head and sill 1 in past each jamb, two jambs
  assert.equal(vented.jChannel.openings - plain.jChannel.openings, 1);
  assert.ok(Math.abs(vented.jChannel.feet - plain.jChannel.feet - (2 * (w + 2) + 2 * h) / 12) < 1e-9);
  assert.equal(vented.trim.windows - plain.trim.windows, 1);
  assert.ok(Math.abs(vented.trim.feet - plain.trim.feet - (2 * (w + 7) + 2 * h) / 12) < 1e-9);
  assert.equal(vented.undersill.windows, 1);
  assert.ok(Math.abs(vented.undersill.feet - (w + 2) / 12) < 1e-9);
  assert.equal(vented.flashing.openings, 1);
  assert.ok(Math.abs(vented.flashing.feet - (w + 4) / 12) < 1e-9);
  assert.equal(vented.tape.openings, 1);
  assert.ok(Math.abs(vented.tape.feet - (w + 4 + 2 * (h + 2)) / 12) < 1e-9);
  assert.ok(Math.abs(vented.caulk.feet - plain.caulk.feet - (2 * w + 2 * h) / 12) < 1e-9);
});

test("a flanged vent is taped, flashed and caulked but gets no J-channel, trim or undersill", () => {
  const trimmed = layoutSiding(ALL, planWith([VENT]));
  const flanged = layoutSiding({ ...ALL, gableVents: "flanged" }, planWith([VENT]));
  const plain = layoutSiding(ALL, planWith([]));
  assert.ok(flanged.ok !== false, JSON.stringify(flanged.errors));
  assert.equal(flanged.gableVents, "flanged");
  assert.equal(flanged.jChannel.openings, plain.jChannel.openings);
  assert.ok(Math.abs(flanged.jChannel.feet - plain.jChannel.feet) < 1e-9);
  assert.equal(flanged.trim.windows, plain.trim.windows);
  assert.equal(flanged.undersill.windows, 0);
  assert.equal(flanged.flashing.openings, trimmed.flashing.openings);
  assert.equal(flanged.tape.openings, trimmed.tape.openings);
  assert.ok(Math.abs(flanged.caulk.feet - trimmed.caulk.feet) < 1e-9);
});

test("the accessories stay off by default and a bad gableVents value is refused", () => {
  const vented = layoutSiding({ waste: 0 }, planWith([VENT]));
  assert.equal(vented.jChannel, null);
  assert.equal(vented.tape, null);
  const bad = layoutSiding({ gableVents: "louvered" }, planWith([VENT]));
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0], /trimmed.*flanged/);
});

test("the text names the gable vents when an accessory counts them", async () => {
  const { sidingText } = await import("./siding.mjs");
  const t = sidingText(layoutSiding({ ...ALL, gableVents: "flanged" }, planWith([VENT]))).join("\n");
  assert.match(t, /Gable vents: 1 vent\(s\) or window\(s\) in the gable triangles, flanged/);
  assert.doesNotMatch(sidingText(layoutSiding({ waste: 0 }, planWith([VENT]))).join("\n"), /Gable vents:/);
});
