// Re-runs the worked house in the rough-in takeoff guide
// (docs/posts/2026-11-29-rough-in-takeoff-outlets-cable-drain-pex-ducts-and-stud-holes-from-the-plan.md).
// `node rough-in-guide-bench.mjs` prints every figure the guide quotes; rough-in-guide-bench.test.mjs
// pins them, so a change to electrical.mjs, plumbing.mjs, hvac.mjs, drilling.mjs or supplysize.mjs that
// moves a number fails a test. Pipe and duct run lengths, fitting counts, spacings and every price below
// are figures typed for the guide, not a plumber's, an HVAC contractor's or a supplier's.
import { samplePlan, layoutWall } from "./engine.mjs";
import { layoutElectrical } from "./electrical.mjs";
import { layoutPlumbing } from "./plumbing.mjs";
import { layoutHvac } from "./hvac.mjs";
import { layoutDrilling } from "./drilling.mjs";
import { sizeSupply } from "./supplysize.mjs";
import { pathToFileURL } from "node:url";

/** The sample 40 x 28 ft ranch, with the three short partitions marked non-bearing (the hall wall stays bearing). */
export function plan() {
  const p = /** @type {any} */ (samplePlan());
  for (const w of p.walls) if (["Bed 1 / Bath", "Bath / Bed 2", "Kitchen"].includes(w.id)) w.bearing = false;
  return p;
}

/** Stud layouts by wall id, so receptacle boxes go on a stud side and cable holes can be counted. */
export function layouts(p) {
  return Object.fromEntries(p.walls.map((/** @type {any} */ w) => [w.id, /** @type {any} */ (layoutWall(p, w))]));
}

export const ELECTRICAL = { receptaclePrice: 2.5, switchPrice: 3, boxPrice: 1.5, cablePrice: 95 };

/** One bath, a kitchen and a laundry. Run lengths are typed for this guide, the kind of figure a plumber gives from the plan. */
export const PLUMBING = {
  fixtures: [
    { id: "Toilet", trap: false, drainFt: 6, ventFt: 8, coldFt: 14, drainFittings: 3, supplyFittings: 2 },
    { id: "Lavatory", drainFt: 4, ventFt: 6, hotFt: 12, coldFt: 12, drainFittings: 3, supplyFittings: 4 },
    { id: "Tub/shower", drainFt: 6, ventFt: 8, hotFt: 14, coldFt: 14, drainFittings: 4, supplyFittings: 6 },
    { id: "Kitchen sink", drainFt: 8, ventFt: 10, hotFt: 30, coldFt: 30, drainFittings: 4, supplyFittings: 4 },
    { id: "Dishwasher", hotFt: 6, supplyFittings: 1, stops: 1 },
    { id: "Washer box", drainFt: 6, ventFt: 8, hotFt: 20, coldFt: 20, drainFittings: 3, supplyFittings: 4 },
    { id: "Hose bibbs", count: 2, coldFt: 15, supplyFittings: 2, stops: 0 },
  ],
  drainHangerSpacingFt: 4, supplyStrapSpacingFt: 3,
};
export const PLUMBING_PRICES = { drainPipePrice: 14, pexCoilPrice: 45, trapPrice: 9, stopPrice: 8, drainFittingPrice: 4, supplyFittingPrice: 3, hangerPrice: 1.2, strapPrice: 0.4 };

/** Supply and return runs per room, typed for this guide from a trunk down the hall. */
export const HVAC = {
  trunkFt: 32, trunkFittings: 4,
  rooms: [
    { id: "Living", supplyFt: 14, registers: 2, fittings: 2 },
    { id: "Kitchen", supplyFt: 12, fittings: 1 },
    { id: "Bed 1", supplyFt: 12, fittings: 1 },
    { id: "Bed 2", supplyFt: 14, fittings: 1 },
    { id: "Bath", supplyFt: 10, fittings: 1 },
    { id: "Hall return", returnFt: 8, returnGrilles: 1 },
    { id: "Bedroom returns", count: 2, returnFt: 10 },
  ],
  supportSpacingFt: 4, tapeRollFt: 60, tapeFtPerDuctFt: 0.5,
};
export const HVAC_PRICES = { trunkPrice: 22, flexRollPrice: 60, bootPrice: 12, registerPrice: 8, returnGrillePrice: 18, fittingPrice: 9, supportPrice: 1, tapeRollPrice: 15 };

/** The holes the rough-in puts through the frame. */
export const DRILLING = {
  runs: [
    { wall: "Bed 1 / Bath", kind: "bore", pipe: "3", label: "toilet drain" },
    { wall: "Bed 1 / Bath", kind: "bore", pipe: "2", label: "tub drain" },
    { wall: "Bed 1 / Bath", kind: "bore", pipe: "1-1/2", label: "lavatory drain" },
    { wall: "Back", kind: "bore", pipe: "1-1/2", label: "kitchen sink drain" },
    { wall: "Back", kind: "bore", pipe: "1-1/2", doubled: true, label: "kitchen sink drain, studs doubled" },
    { wall: "Hall", kind: "bore", size: 1, label: "3/4 in PEX pair sleeve" },
    { wall: "Hall", kind: "bore", size: 0.75, label: "cable" },
    { wall: "Front", kind: "notch", size: 1, label: "notch for a cable" },
  ],
};

/** The water supply for this house: one bath, kitchen, dishwasher, washer and two hose bibbs, on PEX. */
export const SUPPLY = {
  material: "pex", staticPsi: 60, meterLossPsi: 5, minPsi: 20, maxVelocityFps: 8, tempF: 60,
  fixtureTypes: {
    lav: { name: "Bathroom sink", gpm: 1.5, minutesPerUse: 1, usesPerPeakHour: 6 },
    wc: { name: "Toilet (tank refill)", gpm: 3, minutesPerUse: 1, usesPerPeakHour: 4 },
    shower: { name: "Shower", gpm: 2, minutesPerUse: 8, usesPerPeakHour: 2 },
    kitchen: { name: "Kitchen sink", gpm: 2.2, minutesPerUse: 1.5, usesPerPeakHour: 6 },
    dw: { name: "Dishwasher", gpm: 1.5, minutesPerUse: 2, usesPerPeakHour: 1 },
    cw: { name: "Clothes washer", gpm: 4, minutesPerUse: 4, usesPerPeakHour: 2 },
    hose: { name: "Hose bibb", gpm: 5, minutesPerUse: 10, usesPerPeakHour: 1 },
  },
  segments: [
    { id: "main", lengthFt: 50, riseFt: 2, fittingsFt: 15, fixtures: { hose: 2 } },
    { id: "kitchen-laundry", parent: "main", lengthFt: 30, fittingsFt: 8, fixtures: { kitchen: 1, dw: 1, cw: 1 } },
    { id: "bath", parent: "main", lengthFt: 25, fittingsFt: 8, fixtures: { lav: 1, wc: 1, shower: 1 } },
  ],
};

const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;

export function run() {
  const p = plan();
  const lay = layouts(p);
  const perimFt = p.walls.filter((/** @type {any} */ w) => w.sheathed !== false).reduce((s, /** @type {any} */ w) => s + w.length, 0) / 12;
  const el = /** @type {any} */ (layoutElectrical(ELECTRICAL, p, lay));
  const elEven = /** @type {any} */ (layoutElectrical({}, p));
  const pl = /** @type {any} */ (layoutPlumbing({ ...PLUMBING, ...PLUMBING_PRICES }));
  const hv = /** @type {any} */ (layoutHvac({ ...HVAC, ...HVAC_PRICES }));
  const dr = /** @type {any} */ (layoutDrilling(DRILLING, p));
  const su = /** @type {any} */ (sizeSupply(SUPPLY));
  const cuSu = /** @type {any} */ (sizeSupply({ ...SUPPLY, material: "copper-l" }));
  return {
    perimFt,
    electrical: el.ok ? { receptacles: el.receptacles, switches: el.switches, boxes: el.boxes, cableFt: el.cableFt, cableRolls: el.cableRolls, cableHoles: el.cableHoles, overRule: el.notes.length, notes: el.notes, perWall: el.perWall, cost: r2(el.cost), snappedSpaces: el.spaces.filter((/** @type {any} */ s) => s.snapped).length, spaces: el.spaces.length } : el.errors,
    electricalEven: elEven.ok ? { receptacles: elEven.receptacles, cableHoles: elEven.cableHoles } : elEven.errors,
    plumbing: pl.ok ? { fixtures: pl.fixtureCount, drainFt: pl.drainFt, ventFt: pl.ventFt, drainSticks: pl.drainSticks, hotFt: pl.hotFt, coldFt: pl.coldFt, hotCoils: pl.hotCoils, coldCoils: pl.coldCoils, traps: pl.traps, stops: pl.stops, drainFittings: pl.drainFittings, supplyFittings: pl.supplyFittings, hangers: pl.hangers, straps: pl.straps, cost: r2(pl.cost) } : pl.errors,
    hvac: hv.ok ? { rooms: hv.roomCount, supplyFt: hv.supplyFt, returnFt: hv.returnFt, flexRolls: hv.flexRolls, trunkSticks: hv.trunkSticks, boots: hv.boots, registers: hv.registers, returnGrilles: hv.returnGrilles, fittings: hv.fittings, supports: hv.supports, tapeFt: hv.tapeFt, tapeRolls: hv.tapeRolls, cost: r2(hv.cost) } : hv.errors,
    drilling: dr.ok ? dr.rows.map((/** @type {any} */ r) => ({ label: r.label, stud: r.stud, bearing: r.bearing, size: r.size, maxSize: r.maxSize, usedPct: r.usedPct, ok: r.ok, fix: r.fix })) : dr.errors,
    supply: su.ok ? su.segments.map((/** @type {any} */ s) => ({ id: s.id, size: s.size, demand: s.demandGpm, allOn: s.allOnGpm, normal: s.normalGpm, v: r2(s.velocityFps), endPsi: s.endPsi, sizedBy: s.sizedBy })) : su.errors,
    supplyLowest: su.ok ? su.lowest : null,
    supplyCopper: cuSu.ok ? cuSu.segments.map((/** @type {any} */ s) => ({ id: s.id, size: s.size, endPsi: s.endPsi })) : cuSu.errors,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
