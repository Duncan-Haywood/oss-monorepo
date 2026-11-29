// The arithmetic behind the /how-to-quote-plasma-cutting guide. The page prints a worked example
// whose figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: the path length of
//    each profile plus a lead-in at its pierce, each profile at the cut speed it needs (holes slower
//    than the outside), a pierce time per pierce, and the consumables as a cost per start (electrode
//    and nozzle life is counted in starts) plus a cost per arc-on minute. Job Shop Quote does not
//    compute these (it has no plasma path reader); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    the part's share of the plate priced by the pound with a scrap allowance for the skeleton and a
//    supplier minimum, one machine rate per operation, the consumables as a per-part extra, grinding
//    the dross on a bench, an outside galvanize with a lot minimum, markups and a line minimum.
//
// The guide also prices the same plate with the bolt holes drilled instead of cut (drilledVariant):
// fewer pierces and less slow cutting on the table, a drill setup and a time per hole instead.
//
// apps/jobshop-quote/test/unit/site-plasma-example.test.ts prices EXAMPLE and the drilled variant with
// the real engine and checks every figure to the cent. The inputs are made up for illustration
// (labelled so on the page), never presented as industry figures. The one physical constant is the
// density of steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";
import { STEEL_LB_PER_IN3 } from "./welding-example";

export { STEEL_LB_PER_IN3 };

export interface PlasmaMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface PlasmaOperation {
  label: string;
  /** Index into PlasmaExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface PlasmaProfile {
  label: string;
  /** How many of this profile one part has; each is its own pierce. */
  count: number;
  /** Path length of one, inches. */
  lengthIn: number;
  /** Cut speed this profile is run at, inches per minute. */
  speedInPerMin: number;
  /** Minutes to drill one on a drill press instead, when the hole could be drilled. */
  drillMinutesEach?: number;
}

export interface PlasmaExample {
  partName: string;
  quantities: number[];
  profiles: PlasmaProfile[];
  /** Lead-in and lead-out per pierce, inches of extra path at the profile's speed. */
  leadInIn: number;
  /** Seconds the torch spends piercing before each profile (with the pierce delay and the height move). */
  pierceSeconds: number;
  /** Electrode, nozzle and shield cost divided by their life in starts, per pierce. */
  consumablesPerStartCents: number;
  /** Gas, power and wear by arc time, per minute the arc is on. */
  consumablesPerArcMinuteCents: number;
  table: { machine: number; setupMinutes: number };
  /** The part's share of the plate: its outline plus the spacing to its neighbours in the nest. */
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  /** The skeleton and the plate's edge, on top of the part's share. */
  scrapBps: number;
  materialMinimumCents: number;
  /** Work after the table (grind the dross, deburr). */
  afterOperations: PlasmaOperation[];
  /** Where drilled holes are made in the drilled variant. */
  drill: { machine: number; setupMinutes: number };
  machines: PlasmaMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface PlasmaBreak {
  quantity: number;
  starts: number;
  materialCents: number;
  setupCents: number;
  runCents: number;
  finishingCents: number;
  extrasCents: number;
  costCents: number;
  markupCents: number;
  minimumAdjustmentCents: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface PlasmaProfileTime {
  label: string;
  /** count × (length + lead-in), inches. */
  pathIn: number;
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
}

export interface PlasmaResult {
  pierces: number;
  /** Every profile's path plus its lead-ins, inches. */
  pathIn: number;
  profileTimes: PlasmaProfileTime[];
  pierceMinutesExact: number;
  pierceMinutes: number;
  /** Arc-on minutes per part: every profile and every pierce. */
  arcMinutes: number;
  /** Per part: starts × per start, then arc minutes × per minute, rounded to the cent. */
  startsConsumablesCents: number;
  arcConsumablesCentsExact: number;
  consumablesCents: number;
  blankWeightLb: number;
  operations: PlasmaOperation[];
  breaks: PlasmaBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function pricePlasmaExample(
  e: PlasmaExample,
  extraOperations: PlasmaOperation[] = [],
): PlasmaResult {
  if (e.profiles.length === 0) throw new Error("the torch cuts at least one profile");
  if (e.profiles.some((p) => p.speedInPerMin <= 0 || p.count < 1 || p.lengthIn <= 0))
    throw new Error("every profile has a length, a count and a cut speed above 0");
  const pierces = e.profiles.reduce((s, p) => s + p.count, 0);
  const profileTimes = e.profiles.map((p) => {
    const pathIn = p.count * (p.lengthIn + e.leadInIn);
    const minutesExact = pathIn / p.speedInPerMin;
    return { label: p.label, pathIn, minutesExact, minutes: upToHundredth(minutesExact) };
  });
  const pathIn = profileTimes.reduce((s, t) => s + t.pathIn, 0);
  const pierceMinutesExact = (pierces * e.pierceSeconds) / 60;
  const pierceMinutes = upToHundredth(pierceMinutesExact);
  const arcMinutes = profileTimes.reduce((s, t) => s + t.minutes, pierceMinutes);
  const startsConsumablesCents = pierces * e.consumablesPerStartCents;
  const arcConsumablesCentsExact = arcMinutes * e.consumablesPerArcMinuteCents;
  const consumablesCents = roundCents(startsConsumablesCents + arcConsumablesCentsExact);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  const m = e.table.machine;
  const operations: PlasmaOperation[] = [
    {
      label: `Plasma: load the plate, ${pierces} ${pierces === 1 ? "pierce" : "pierces"}`,
      machine: m,
      setupMinutes: e.table.setupMinutes,
      cycleMinutesPerPart: pierceMinutes,
    },
    ...profileTimes.map((t) => ({
      label: `Plasma: cut ${t.label}`,
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    })),
    ...extraOperations,
    ...e.afterOperations,
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(blankWeightLb * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const machine = e.machines[op.machine];
      if (!machine) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents(
        (op.setupMinutes / 60) * (machine.setupRateCents ?? machine.hourlyRateCents),
      );
      runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = consumablesCents * quantity;
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps)) +
      roundCents(extrasCents * pct(e.materialMarkupBps));
    const priced = costCents + markupCents;
    const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
    const unitPriceCents = Math.ceil((priced + minimumAdjustmentCents) / quantity);
    return {
      quantity,
      starts,
      materialCents,
      setupCents,
      runCents,
      finishingCents,
      extrasCents,
      costCents,
      markupCents,
      minimumAdjustmentCents,
      unitPriceCents,
      totalCents: unitPriceCents * quantity,
    };
  });
  return {
    pierces,
    pathIn,
    profileTimes,
    pierceMinutesExact,
    pierceMinutes,
    arcMinutes,
    startsConsumablesCents,
    arcConsumablesCentsExact,
    consumablesCents,
    blankWeightLb,
    operations,
    breaks,
  };
}

export interface DrilledVariant {
  example: PlasmaExample;
  /** The drill press operation that replaces the cut holes. */
  drillOperation: PlasmaOperation;
  drilledHoles: number;
}

/**
 * The same plate with every profile that has a drill time drilled on the drill press instead of cut:
 * those profiles (and their pierces) leave the table, and one drilling operation takes their place.
 */
export function drilledVariant(e: PlasmaExample): DrilledVariant {
  const drilled = e.profiles.filter((p) => p.drillMinutesEach !== undefined);
  if (drilled.length === 0) throw new Error("no profile can be drilled");
  const drilledHoles = drilled.reduce((s, p) => s + p.count, 0);
  const minutes = upToHundredth(
    drilled.reduce((s, p) => s + p.count * (p.drillMinutesEach ?? 0), 0),
  );
  return {
    example: { ...e, profiles: e.profiles.filter((p) => p.drillMinutesEach === undefined) },
    drillOperation: {
      label: `Drill ${drilledHoles} ${drilledHoles === 1 ? "hole" : "holes"}`,
      machine: e.drill.machine,
      setupMinutes: e.drill.setupMinutes,
      cycleMinutesPerPart: minutes,
    },
    drilledHoles,
  };
}

export function priceDrilledVariant(e: PlasmaExample): PlasmaResult & { variant: DrilledVariant } {
  const variant = drilledVariant(e);
  return { ...pricePlasmaExample(variant.example, [variant.drillOperation]), variant };
}

/**
 * The made-up job on the page: a 1/2 in thick A36 steel base plate, 10 in square with 1 in corner
 * radii and four 7/8 in bolt holes, cut on a CNC plasma table: the outside at a speed for a plain
 * edge, the holes slower for a rounder, straighter hole. The dross is ground off, and the plates are
 * hot-dip galvanized by a vendor, quoted at 1, 25 and 100. Every rate, speed and price here is
 * invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: PlasmaExample = {
  partName: "base plate",
  quantities: [1, 25, 100],
  profiles: [
    // 4 straight sides of 8 in plus four quarter circles of 1 in radius: 32 + 2π ≈ 38.28 in.
    { label: "the outside profile", count: 1, lengthIn: 38.28, speedInPerMin: 70 },
    // π × 7/8 in ≈ 2.75 in each.
    {
      label: "four 7/8 in bolt holes",
      count: 4,
      lengthIn: 2.75,
      speedInPerMin: 28,
      drillMinutesEach: 1.25,
    },
  ],
  leadInIn: 0.375,
  pierceSeconds: 2,
  consumablesPerStartCents: 40,
  consumablesPerArcMinuteCents: 35,
  table: { machine: 0, setupMinutes: 20 },
  blank: { lengthIn: 10.5, widthIn: 10.5, thicknessIn: 0.5 },
  materialName: "A36 steel plate",
  densityLbPerIn3: STEEL_LB_PER_IN3,
  pricePerLbCents: 65,
  scrapBps: 2_000,
  materialMinimumCents: 4_000,
  afterOperations: [
    {
      label: "Grind the dross, break the edges",
      machine: 1,
      setupMinutes: 0,
      cycleMinutesPerPart: 4,
    },
  ],
  drill: { machine: 2, setupMinutes: 15 },
  machines: [
    { name: "Plasma table", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
    { name: "Drill press", hourlyRateCents: 7_000, setupRateCents: null },
  ],
  finishingName: "Hot-dip galvanize (outside vendor)",
  finishingPerPartCents: 450,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 12_500,
};

/** What a DXF of the part gives: the profiles' path length (no lead-ins) and one pierce per contour. */
export function dxfMeasures(e: PlasmaExample): { cutLengthIn: number; pierceCount: number } {
  return {
    cutLengthIn: e.profiles.reduce((s, p) => s + p.count * p.lengthIn, 0),
    pierceCount: e.profiles.reduce((s, p) => s + p.count, 0),
  };
}

/**
 * The minutes Job Shop Quote's "Cut from DXF" suggestion gives for the part: the DXF's cut length at
 * one speed (the shop's speed for the material) plus each pierce, rounded up to the hundredth
 * (suggestCuttingOperation in apps/jobshop-quote/src/shared/costing.ts; the test checks the two agree).
 */
export function dxfSuggestionMinutes(e: PlasmaExample, speedInPerMin: number): number {
  const d = dxfMeasures(e);
  return upToHundredth(d.cutLengthIn / speedInPerMin + (d.pierceCount * e.pierceSeconds) / 60);
}
