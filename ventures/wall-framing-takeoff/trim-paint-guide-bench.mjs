// Re-runs the worked house in the trim and paint takeoff guide
// (docs/posts/2026-11-29-trim-and-paint-takeoff-baseboard-casing-shoe-and-gallons-from-the-plan.md).
// `node trim-paint-guide-bench.mjs` prints every figure the guide quotes; trim-paint-guide-bench.test.mjs
// pins them, so a change to trim.mjs or paint.mjs that moves a number fails a test. Stock lengths,
// coverage, waste and every price below are figures typed for the guide, not a maker's or a supplier's.
import { samplePlan } from "./engine.mjs";
import { layoutTrim } from "./trim.mjs";
import { layoutPaint } from "./paint.mjs";
import { pathToFileURL } from "node:url";

/** The sample 40 x 28 ft ranch: four exterior walls, four partitions, 2 exterior doors, 6 windows, 4 interior doors. */
export const plan = () => /** @type {any} */ (samplePlan());

/** Prices typed for the guide; invented, not a supplier's. Per board (12 ft base, 8 ft casing and shoe) and per gallon. */
export const PRICES = { basePrice: 14, casingPrice: 9, shoePrice: 5 };
export const PAINT_PRICES = { gallonPrice: 38, fivePrice: 160, primerPrice: 28 };

export const TRIM = {
  base: {},
  priced: { ...PRICES },
  shoe: { ...PRICES, shoe: true },
  scarf: { ...PRICES, shoe: true, scarf: 1.5 },
  /** 16 ft baseboard stock instead of 12 ft. */
  long: { ...PRICES, shoe: true, scarf: 1.5, baseStock: 192 },
  /** Baseboard alone, 12 ft and 16 ft stock, to count its own splices. */
  baseOnly: { casing: false },
  baseOnlyLong: { casing: false, baseStock: 192 },
};

/** One ceiling for the whole 40 x 28 ft floor, typed as a rectangle. */
export const CEILING = [{ width: 480, depth: 336 }];

/** The rule of thumb for paint: floor perimeter x 8 ft, no openings, no partitions, two coats at 350 sq ft. */
export function paintRule(p) {
  const perim = p.walls.filter((/** @type {any} */ w) => w.sheathed !== false).reduce((s, /** @type {any} */ w) => s + w.length, 0) / 12;
  const sqFt = perim * 8;
  return { perimFt: perim, sqFt, gallons: Math.ceil((sqFt * 2) / 350 - 1e-9) };
}

/** The rule of thumb for trim: the floor perimeter plus 10%, in 12 ft boards (base), and 17 ft a door, 14 ft a window (casing, 8 ft boards). */
export function trimRule(p) {
  const perim = p.walls.filter((/** @type {any} */ w) => w.sheathed !== false).reduce((s, /** @type {any} */ w) => s + w.length, 0) / 12;
  return { baseFt: perim, baseBoards: Math.ceil((perim * 1.1) / 12 - 1e-9) };
}

const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;

export function run() {
  const p = plan();
  /** @type {Record<string, any>} */
  const out = { trimRule: trimRule(p), paintRule: paintRule(p), trim: {}, paint: {} };
  for (const [k, d] of Object.entries(TRIM)) {
    const t = /** @type {any} */ (layoutTrim(d, p));
    if (!t.ok) { out.trim[k] = { errors: t.errors }; continue; }
    out.trim[k] = { baseFt: r1(t.baseFeet), baseBoards: t.baseBoards, casingFt: r1(t.casingFeet), casingBoards: t.casingBoards, byFeet: { base: Math.ceil((t.baseFeet * 1.1) / (t.baseStock / 12) - 1e-9), casing: Math.ceil((t.casingFeet * 1.1) / 8 - 1e-9) }, shoeFt: r1(t.shoeFeet), shoeBoards: t.shoeBoards, doorFaces: t.doorFaces, windowFaces: t.windowFaces, splices: t.splices, cost: t.cost == null ? null : r2(t.cost) };
  }
  const shoe = /** @type {any} */ (layoutTrim(TRIM.scarf, p));
  const trimFeet = shoe.baseFeet + shoe.casingFeet + shoe.shoeFeet;
  out.trimFeet = r1(trimFeet);
  const PAINT = {
    walls: {},
    rooms: { ceilings: CEILING, ...PAINT_PRICES },
    all: { ceilings: CEILING, trimFeet, ...PAINT_PRICES },
    primed: { ceilings: CEILING, trimFeet, primerCoats: 1, ...PAINT_PRICES },
    oneCoat: { ceilings: CEILING, trimFeet, coats: 1, ...PAINT_PRICES },
    /** The default before 2026-11-29: a flat 150 ft of trim a gallon. */
    oldDefault: { ceilings: CEILING, trimFeet, trimFtPerGal: 150, ...PAINT_PRICES },
  };
  for (const [k, d] of Object.entries(PAINT)) {
    const t = /** @type {any} */ (layoutPaint(d, p));
    if (!t.ok) { out.paint[k] = { errors: t.errors }; continue; }
    out.paint[k] = { height: t.height, wallSqFt: r1(t.wallSqFt), openingSqFt: r1(t.openingSqFt), ceilingSqFt: r1(t.ceilingSqFt), doorLeaves: t.doorLeaves, doorSqFt: r1(t.doorSqFt), exact: r2(t.paintGallonsExact), gallons: t.paintGallons, pails: t.paintPails, primerExact: r2(t.primerGallonsExact), primer: t.primerGallons, trimFtPerGal: Math.round(t.trimFtPerGal), trimGal: r2(t.trimGallonsExact), cost: t.cost == null ? null : r2(t.cost) };
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
