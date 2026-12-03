import { test } from "node:test";
import assert from "node:assert/strict";
import { samplePlan } from "./engine.mjs";
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { layoutVentilation, validateVentilation, ventilationText } from "./ventilation.mjs";

const plan = () => ({ ...samplePlan(), walls: [] });
const gable = () => layoutRoof(sampleRoof(), plan());

test("1/150 by hand: 28 x 40 ft attic = 1120 sq ft -> 1075.2 sq in, half on the ridge", () => {
  const v = layoutVentilation({}, gable());
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.equal(v.atticSqFt, 1120);
  assert.ok(Math.abs(v.requiredSqIn - 1120 / 150 * 144) < 1e-9); // 1075.2
  // ridge 42 ft (480 + 2 x 12 in rakes) less 1 ft each end = 40 ft; half = 537.6 sq in / 18 = 29.87 ft
  assert.ok(Math.abs(v.ridgeFeetUsed - 537.6 / 18) < 1e-9);
  assert.equal(v.ridgePieces, Math.ceil(29.8667 * 12 / 48)); // 8 four-foot pieces
  assert.equal(v.soffitUnits, Math.ceil(537.6 / 56)); // 10
  assert.ok(v.providedSqIn >= v.requiredSqIn);
});

test("1/300 halves the area; with no ridge vent every square inch goes low", () => {
  const a = layoutVentilation({ ratio: 300 }, gable());
  assert.ok(Math.abs(a.requiredSqIn - 537.6) < 1e-9);
  const b = layoutVentilation({ ridgeVent: false }, gable());
  assert.equal(b.ridgePieces, 0);
  assert.equal(b.upperShare, 0);
  assert.equal(b.soffitUnits, Math.ceil(1075.2 / 56));
  assert.ok(b.notes.some((n) => /No ridge vent/.test(n)));
});

test("a hip roof vents only its short ridge, and a short ridge hands the rest to the soffit", () => {
  const roof = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 360 }, plan());
  const v = layoutVentilation({}, roof);
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.equal(v.shape, "hip");
  assert.equal(v.ridgeVentFeet, (360 - 240) / 12 - 2); // 8 ft
  assert.ok(Math.abs(v.ridgeFeetUsed - 8) < 1e-9);
  assert.ok(v.notes.some((n) => /short of/.test(n)));
  assert.ok(v.providedSqIn >= v.requiredSqIn);
});

test("bad inputs and no roof are refused; prices total", () => {
  assert.ok(validateVentilation({ ratio: 200 }).length);
  assert.ok(validateVentilation({ upperShare: 2 }).length);
  assert.equal(layoutVentilation({}, null).ok, false);
  const v = layoutVentilation({ ridgePrice: 20, soffitPrice: 3 }, gable());
  assert.equal(v.cost, 20 * v.ridgePieces + 3 * v.soffitUnits);
  assert.ok(ventilationText(v).join("\n").includes("Required:"));
});

test("ridge vent nails by hand: 29.8667 ft x 12 / 6 in = 60 per flange, 120 in all, 2 boxes of 100", () => {
  const v = layoutVentilation({ ridgeNailSpacing: 6, ridgeNailBox: 100 }, gable());
  assert.equal(v.ridgeNails, 2 * Math.ceil(29.8667 * 12 / 6 - 1e-9)); // 2 x 60
  assert.equal(v.ridgeNails, 120);
  assert.equal(v.ridgeNailBoxes, 2);
  assert.match(v.notes.join(" "), /Ridge vent nails/);
  assert.equal(layoutVentilation({}, gable()).ridgeNails, 0); // opt-in
  assert.equal(layoutVentilation({ ridgeVent: false, ridgeNailSpacing: 6 }, gable()).ridgeNails, 0);
  assert.ok(validateVentilation({ ridgeNailSpacing: 1 }).length > 0);
});

test("a nail box holds whole nails and ridgeVent is a true/false flag", () => {
  assert.ok(validateVentilation({ ridgeNailBox: 2.5 }).length > 0);
  assert.ok(validateVentilation({ ridgeVent: "no" }).length > 0);
  assert.deepEqual(validateVentilation({ ridgeNailBox: 100, ridgeVent: false }), []);
});

// Red team 2026-11-25: a short hip ridge at 1/300 used to report the asked 50% as "high" when the
// ridge supplied 22.5%, below the 40% the balanced 1/300 option needs, with no warning.
test("a short ridge at 1/300 reports the share it really supplies and says the balanced option is not met", () => {
  const roof = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 300 }, plan());
  const v = layoutVentilation({ ratio: 300 }, roof);
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.equal(v.ridgeSqIn, 3 * 18); // 5 ft ridge less 1 ft each end
  assert.ok(Math.abs(v.upperShare - 54 / 240) < 1e-9); // 22.5%, not the 50% asked
  assert.equal(v.upperShareAsked, 0.5);
  assert.match(ventilationText(v)[0], /23% high/);
  assert.ok(v.notes.some((n) => /below the 40%/.test(n) && /1\/150/.test(n)), v.notes.join("\n"));
  // a ridge long enough for its half gets no such note, and 1/150 never needs the split
  assert.ok(!layoutVentilation({ ratio: 300 }, gable()).notes.some((n) => /below the 40%/.test(n)));
  assert.ok(!layoutVentilation({}, roof).notes.some((n) => /below the 40%/.test(n)));
});

// Guards for mutants that escaped the 2026-11-25 campaign.
test("validation bounds sit where the messages say", () => {
  assert.ok(validateVentilation({ ridgeNfaPerFt: 0 }).length > 0); // 0 sq in/ft would divide by zero
  assert.deepEqual(validateVentilation({ ridgeNfaPerFt: 60, soffitUnitNfa: 200, soffitUnitWidth: 96, ridgeNailSpacing: 2 }), []);
  assert.ok(validateVentilation({ soffitUnitNfa: 200.5 }).length > 0);
  assert.ok(validateVentilation({ soffitUnitWidth: 96.5 }).length > 0);
  assert.ok(validateVentilation({ ridgeNailSpacing: 1.5 }).length > 0);
  const bad = layoutVentilation({ ratio: 200 }, gable());
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);
});

test("a square hip roof has no ridge to vent even with no end gap; baffles are one per rafter bay", () => {
  const sq = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 240 }, plan());
  const v = layoutVentilation({ ridgeEndGap: 0 }, sq);
  assert.equal(v.ridgeVentFeet, 0);
  assert.equal(v.ridgePieces, 0);
  const g = gable();
  const b = layoutVentilation({}, g);
  assert.equal(b.baffles, Math.ceil((g.roofing.eaveFeet * 12) / g.spacing - 1e-9)); // 84 ft x 12 / 16 = 63
  assert.equal(b.baffles, 63);
});

test("box vents in place of a ridge vent (2026-12-03): half the 1/150 area in whole vents, the same on a hip as on a gable", () => {
  // 28 x 40 ft attic: 1075.2 sq in; half = 537.6 / 50 = 10.75 -> 11 box vents (550 sq in); the low half 537.6 / 56 -> 10 soffit vents
  const v = layoutVentilation({ boxVents: true }, gable());
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.equal(v.highVent, "box");
  assert.equal(v.boxVents, 11);
  assert.equal(v.boxSqIn, 550);
  assert.equal(v.ridgePieces, 0);
  assert.equal(v.ridgeSqIn, 0);
  assert.equal(v.soffitUnits, 10);
  assert.equal(v.upperShare, 0.5);
  assert.ok(Math.abs(v.providedSqIn - (550 + 560)) < 1e-9);
  assert.ok(v.providedSqIn >= v.requiredSqIn);
  const text = ventilationText(v).join("\n");
  assert.match(text, /Box vents: 11 at 50 sq in = 550 sq in high/);
  assert.doesNotMatch(text, /Ridge vent:/);
  // the hip roof whose 8 ft ridge fell short above takes the same box vents as its footprint's gable
  const hip = layoutRoof({ ...sampleRoof(), shape: "hip", hip: "2x8", width: 240, length: 360 }, plan());
  const gb = layoutRoof({ ...sampleRoof(), width: 240, length: 360 }, plan());
  const h = layoutVentilation({ boxVents: true }, hip), g = layoutVentilation({ boxVents: true }, gb);
  assert.equal(h.boxVents, g.boxVents); // 600 sq ft: 576 sq in, 288 / 50 -> 6
  assert.equal(h.boxVents, 6);
  assert.equal(h.soffitUnits, g.soffitUnits);
  assert.ok(!h.notes.some((n) => /short of/.test(n)));
  assert.ok(h.notes.some((n) => /hip roof they do not depend on the short ridge/.test(n)));
});

test("box vents: 1/300, a typed label area, prices, and the exhaust-over-intake note", () => {
  const a = layoutVentilation({ boxVents: true, ratio: 300, boxVentNfa: 61, boxPrice: 14, soffitPrice: 3 }, gable());
  // 537.6 sq in; half 268.8 / 61 = 4.41 -> 5 box vents; 268.8 / 56 = 4.8 -> 5 soffit vents
  assert.equal(a.boxVents, 5);
  assert.equal(a.soffitUnits, 5);
  assert.equal(a.cost, 5 * 14 + 5 * 3);
  assert.ok(!a.notes.some((n) => /1\/300 balanced option puts/.test(n)));
  // a big box vent over small soffit vents: 2 x 300 = 600 sq in high against 10 x 56 = 560 low
  const b = layoutVentilation({ boxVents: true, boxVentNfa: 300 }, gable());
  assert.equal(b.boxVents, 2);
  assert.ok(b.notes.some((n) => /more exhaust than intake/.test(n)));
  // an upper share outside 40-50% at 1/300 is flagged for box vents as for a ridge vent
  const c = layoutVentilation({ boxVents: true, ratio: 300, upperShare: 0.3 }, gable());
  assert.ok(c.notes.some((n) => /40% to 50%/.test(n)));
});

test("box vents: validation, and the default stays a ridge vent", () => {
  assert.deepEqual(validateVentilation({ boxVents: true }), []);
  assert.ok(validateVentilation({ boxVents: "yes" }).some((e) => /boxVents must be true or false/.test(e)));
  assert.ok(validateVentilation({ boxVents: true, ridgeVent: true }).some((e) => /not both/.test(e)));
  assert.ok(validateVentilation({ boxVentNfa: 0 }).some((e) => /Box vent net free area/.test(e)));
  assert.ok(validateVentilation({ boxVentNfa: 401 }).some((e) => /Box vent net free area/.test(e)));
  const v = layoutVentilation({}, gable());
  assert.equal(v.highVent, "ridge");
  assert.equal(v.boxVents, 0);
  assert.equal(layoutVentilation({ ridgeVent: false }, gable()).highVent, "none");
});
