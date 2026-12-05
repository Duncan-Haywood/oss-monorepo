// The arithmetic behind the /how-to-quote-plate-rolling guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// cylinder shell rolled from steel plate on a three-roll pyramid plate roll, its two ends dealt
// with one of two ways:
//
// 1. Pre-bent on the press brake before rolling: the blank is cut to the developed length, and
//    each end is bumped to the shell's radius so the roll leaves no flat. The die that matches the
//    radius is not on the shelf, so the setup is long.
// 2. Rolled with the flats left on and trimmed off: the blank is cut longer by a flat allowance at
//    each end, the roll leaves those ends straight, and a track torch cuts them off before the
//    seam is closed. No press brake setup, but more plate on every shell and two cuts.
//
// Developed length = π × mean diameter = π × (inside diameter + thickness), less the root gap the
// seam weld needs; the blank is cut to that, rounded up to the sixteenth, plus the flats on route 2.
// Roll time = load + passes × (blank length ÷ roll surface speed + an adjust-and-check per pass).
// Seam weld = seam length × weld passes ÷ travel speed is the arc-on time; ÷ the operator factor
// is the welder's time; wire and gas are a cost per arc-on minute.
//
// Job Shop Quote does not compute any of this (it has no rolling model); the page says so. The
// price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a
// rectangular plate blank by the pound with a scrap allowance and a supplier minimum, one machine
// rate per operation, wire and gas as a cost per shell (an extra, marked up as a purchase),
// markups and a line minimum. The test apps/jobshop-quote/test/unit/site-plate-rolling-example.test.ts
// prices both routes with the real engine and checks every figure to the cent. Every input is made
// up for illustration (labelled so on the page), never presented as an industry figure. The one
// physical constant is the density of carbon steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface RollMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface RollOperation {
  label: string;
  /** Index into PlateRollingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface RollExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface PlateRollingExample {
  partName: string;
  quantities: number[];
  insideDiameterIn: number;
  thicknessIn: number;
  /** Shell length along its axis: the plate's width, and the seam's length, inches. */
  shellLengthIn: number;
  /** Gap left at the seam for the root pass, inches. */
  rootGapIn: number;
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Shear the blank square to size. Both routes. */
  shear: RollOperation;
  /** Route 1: bump both ends on the press brake. Setup includes finding and proving a die. */
  preBend: RollOperation;
  /** Route 2: the straight end the roll leaves at each end, inches, and the trim. */
  flatAllowanceIn: number;
  trim: RollOperation;
  roll: {
    machine: number;
    setupMinutes: number;
    /** Crane the plate in, square it to the rolls, crane the shell out. */
    loadMinutes: number;
    passes: number;
    /** Roll surface speed, inches of plate a minute. */
    rollInPerMin: number;
    /** Lower the top roll, reverse, check against the template, each pass. */
    adjustMinutesPerPass: number;
  };
  weld: {
    machine: number;
    setupMinutes: number;
    /** Close the shell, line up the edges, tack. */
    fitUpMinutes: number;
    weldPasses: number;
    travelInPerMin: number;
    /** Share of the welder's time the arc is on, 0 to 1. */
    operatorFactor: number;
    /** Wire and gas, cents per arc-on minute. */
    consumableCentsPerArcMinute: number;
  };
  /** Back through the roll after welding to take out the peaking at the seam. */
  reRoll: RollOperation;
  /** Measure the circumference with a pi tape, check roundness and peaking, mark. */
  inspect: RollOperation;
  machines: RollMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface RollBreak {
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

export interface RollQuote {
  blankLengthIn: number;
  operations: RollOperation[];
  extras: RollExtra[];
  break: RollBreak;
}

export interface RollPlan {
  blankLengthIn: number;
  blankWeightLb: number;
  passMinutes: number;
  minutesExact: number;
  /** Minutes a shell on the roll, rounded up to the hundredth, as typed into the quote. */
  minutesPerShell: number;
}

export interface WeldPlan {
  arcMinutes: number;
  minutesExact: number;
  minutesPerShell: number;
  consumablePerShellCents: number;
}

export interface PlateRollingResult {
  meanDiameterIn: number;
  developedLengthIn: number;
  /** What the developed length comes to from the inside and from the outside diameter instead. */
  fromInsideIn: number;
  fromOutsideIn: number;
  preBent: RollPlan;
  trimmed: RollPlan;
  weld: WeldPlan;
  preBentQuotes: RollQuote[];
  trimmedQuotes: RollQuote[];
}

/** Carbon steel plate such as A36, lb per cubic inch (about 7.85 g/cm³). */
export const CARBON_STEEL_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** Up to the next sixteenth of an inch, the way the blank is marked out for the shear. */
export const upToSixteenth = (x: number) => Math.ceil(x * 16 - 1e-9) / 16;

export function meanDiameterIn(e: PlateRollingExample): number {
  if (e.insideDiameterIn <= 0 || e.thicknessIn <= 0) throw new Error("the sizes are above 0");
  return e.insideDiameterIn + e.thicknessIn;
}

export function developedLengthIn(e: PlateRollingExample): number {
  return Math.PI * meanDiameterIn(e);
}

export function rollPlan(e: PlateRollingExample, preBent: boolean): RollPlan {
  const r = e.roll;
  if (r.rollInPerMin <= 0 || !Number.isInteger(r.passes) || r.passes < 1)
    throw new Error("a roll speed above 0 and a whole number of passes");
  const net = upToSixteenth(developedLengthIn(e) - e.rootGapIn);
  const blankLengthIn = preBent ? net : net + 2 * e.flatAllowanceIn;
  const blankWeightLb = blankLengthIn * e.shellLengthIn * e.thicknessIn * e.densityLbPerIn3;
  const passMinutes = blankLengthIn / r.rollInPerMin + r.adjustMinutesPerPass;
  const minutesExact = r.loadMinutes + r.passes * passMinutes;
  return {
    blankLengthIn,
    blankWeightLb,
    passMinutes,
    minutesExact,
    minutesPerShell: upToHundredth(minutesExact),
  };
}

export function weldPlan(e: PlateRollingExample): WeldPlan {
  const w = e.weld;
  if (w.travelInPerMin <= 0 || w.operatorFactor <= 0 || w.operatorFactor > 1)
    throw new Error("a travel speed above 0 and an operator factor from 0 to 1");
  const arcMinutes = (e.shellLengthIn * w.weldPasses) / w.travelInPerMin;
  const minutesExact = w.fitUpMinutes + arcMinutes / w.operatorFactor;
  return {
    arcMinutes,
    minutesExact,
    minutesPerShell: upToHundredth(minutesExact),
    // Typed into the quote as a whole number of cents a shell, rounded up.
    consumablePerShellCents: Math.ceil(arcMinutes * w.consumableCentsPerArcMinute - 1e-9),
  };
}

/** The operations and bought items one route puts on the quote line. */
export function routeLines(
  e: PlateRollingExample,
  preBent: boolean,
): { blankLengthIn: number; operations: RollOperation[]; extras: RollExtra[] } {
  const roll = rollPlan(e, preBent);
  const weld = weldPlan(e);
  const rolling: RollOperation = {
    label: `Roll the shell, ${e.roll.passes} passes, checked to the template`,
    machine: e.roll.machine,
    setupMinutes: e.roll.setupMinutes,
    cycleMinutesPerPart: roll.minutesPerShell,
  };
  const welding: RollOperation = {
    label: `Fit up, tack and weld the seam, ${e.weld.weldPasses} passes`,
    machine: e.weld.machine,
    setupMinutes: e.weld.setupMinutes,
    cycleMinutesPerPart: weld.minutesPerShell,
  };
  const ends = preBent ? [e.shear, e.preBend, rolling] : [e.shear, rolling, e.trim];
  return {
    blankLengthIn: roll.blankLengthIn,
    operations: [...ends, welding, e.reRoll, e.inspect],
    extras: [
      { label: "Welding wire and gas", perPartCents: weld.consumablePerShellCents, lotCents: 0 },
    ],
  };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: PlateRollingExample,
  blankLengthIn: number,
  operations: readonly RollOperation[],
  extras: readonly RollExtra[],
  quantity: number,
): RollBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of shells");
  const weight = blankLengthIn * e.shellLengthIn * e.thicknessIn * e.densityLbPerIn3;
  const starts = startsFor(quantity, e.falloutBps);
  const materialCents = Math.max(
    roundCents(weight * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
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
  const finishingCents = 0;
  const extrasCents = extras.reduce((t, x) => t + x.perPartCents * quantity + x.lotCents, 0);
  const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
  const markupCents =
    roundCents(materialCents * pct(e.materialMarkupBps)) +
    roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
    roundCents(extrasCents * pct(e.materialMarkupBps));
  const priced = costCents + markupCents;
  const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
  // Every shell is far above a dollar, so the engine prices it in whole cents.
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
}

export function quoteRoute(e: PlateRollingExample, quantity: number, preBent: boolean): RollQuote {
  const { blankLengthIn, operations, extras } = routeLines(e, preBent);
  return {
    blankLengthIn,
    operations,
    extras,
    break: priceLines(e, blankLengthIn, operations, extras, quantity),
  };
}

export function pricePlateRollingExample(e: PlateRollingExample): PlateRollingResult {
  return {
    meanDiameterIn: meanDiameterIn(e),
    developedLengthIn: developedLengthIn(e),
    fromInsideIn: Math.PI * e.insideDiameterIn,
    fromOutsideIn: Math.PI * (e.insideDiameterIn + 2 * e.thicknessIn),
    preBent: rollPlan(e, true),
    trimmed: rollPlan(e, false),
    weld: weldPlan(e),
    preBentQuotes: e.quantities.map((q) => quoteRoute(e, q, true)),
    trimmedQuotes: e.quantities.map((q) => quoteRoute(e, q, false)),
  };
}

/**
 * The smallest quantity, up to `max`, at which pre-bending on the press brake gives a lower line
 * total than rolling with the flats on and trimming them, or null when it never does.
 */
export function preBendPaysFrom(e: PlateRollingExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, true).break.totalCents < quoteRoute(e, q, false).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: an A36 steel shell, 30 in inside diameter, 3/8 in plate, 36 in long,
 * one longitudinal seam welded in three passes, rerolled and checked, quoted at 1, 4 and 12. Every
 * rate, speed, time, allowance and price here is invented to show the arithmetic; labor markup is 0
 * because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: PlateRollingExample = {
  partName: "shell",
  quantities: [1, 4, 12],
  insideDiameterIn: 30,
  thicknessIn: 0.375,
  shellLengthIn: 36,
  rootGapIn: 0.0625,
  materialName: "A36 steel plate",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 55,
  scrapBps: 500,
  materialMinimumCents: 15_000,
  shear: {
    label: "Shear the blank square to size",
    machine: 0,
    setupMinutes: 15,
    cycleMinutesPerPart: 6,
  },
  preBend: {
    label: "Pre-bend both ends on the press brake",
    machine: 1,
    setupMinutes: 90,
    cycleMinutesPerPart: 9,
  },
  flatAllowanceIn: 5,
  trim: {
    label: "Trim the flat off both ends with the track torch",
    machine: 2,
    setupMinutes: 10,
    cycleMinutesPerPart: 14,
  },
  roll: {
    machine: 3,
    setupMinutes: 30,
    loadMinutes: 8,
    passes: 5,
    rollInPerMin: 240,
    adjustMinutesPerPass: 1,
  },
  weld: {
    machine: 4,
    setupMinutes: 20,
    fitUpMinutes: 12,
    weldPasses: 3,
    travelInPerMin: 10,
    operatorFactor: 0.4,
    consumableCentsPerArcMinute: 45,
  },
  reRoll: {
    label: "Reroll to take out the peaking at the seam",
    machine: 3,
    setupMinutes: 0,
    cycleMinutesPerPart: 6,
  },
  inspect: {
    label: "Pi tape the circumference, check roundness and peaking, mark",
    machine: 5,
    setupMinutes: 0,
    cycleMinutesPerPart: 4,
  },
  machines: [
    { name: "Plate shear", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Press brake", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Track torch", hourlyRateCents: 8_000, setupRateCents: null },
    { name: "Plate roll", hourlyRateCents: 11_000, setupRateCents: null },
    { name: "Welding bay", hourlyRateCents: 9_000, setupRateCents: null },
    { name: "Inspection bench", hourlyRateCents: 7_500, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 25_000,
};
