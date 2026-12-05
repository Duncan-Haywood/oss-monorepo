// The arithmetic behind the /how-to-quote-surface-grinding guide. The page prints a worked example
// whose figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own grinding times, worked out before anything is typed into a quote: the
//    stock left on each face split into roughing passes, finishing passes and spark-out passes; the
//    strokes in each pass from the face's width and the crossfeed (coarse for roughing, fine for
//    finishing); the minutes per stroke from the face's length plus the overtravel at the table
//    speed; and a wheel dress before finishing each face. Job Shop Quote does not compute these (it
//    has no grinding model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    a sawn blank priced by the pound with a scrap allowance and a supplier minimum, one machine rate
//    per operation, an outside heat treat with a lot minimum, markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-grinding-example.test.ts prices EXAMPLE (and the same job with
// twice the stock left for grinding) with the real engine and checks every figure to the cent. The
// inputs are made up for illustration (labelled so on the page), never presented as industry
// figures. The one physical constant is the density of A2 tool steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface GrindMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface GrindOperation {
  label: string;
  /** Index into GrindingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface GrindFace {
  label: string;
  /** Length along the table's stroke, inches. */
  lengthIn: number;
  /** Width across the table, covered by the crossfeed, inches. */
  widthIn: number;
}

export interface GrindingExample {
  partName: string;
  quantities: number[];
  faces: GrindFace[];
  /** Stock left on each face by the mill for the grinder to take off, inches. */
  stockPerFaceIn: number;
  /** Of that stock, how much is left for the finishing passes, inches. */
  finishStockIn: number;
  /** Down feed per roughing pass and per finishing pass, inches. */
  roughDepthIn: number;
  finishDepthIn: number;
  /** Passes with no down feed at the end, at the finishing crossfeed. */
  sparkOutPasses: number;
  /** Crossfeed per stroke, inches: coarse while roughing, fine while finishing. */
  roughCrossfeedIn: number;
  finishCrossfeedIn: number;
  /** Table speed, feet per minute. */
  tableFeetPerMin: number;
  /** Extra stroke past both ends of the face, inches in all. */
  overtravelIn: number;
  /** Dressing the wheel before each face's finishing passes. */
  dressMinutesPerFace: number;
  /** Load, indicate, flip and clean the part between faces. */
  handlingMinutesPerPart: number;
  grinder: { machine: number; setupMinutes: number };
  /** The sawn blank, before milling. */
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Work before the grinder (saw, mill oversize) and after it (edges, inspection). */
  beforeOperations: GrindOperation[];
  afterOperations: GrindOperation[];
  machines: GrindMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface GrindBreak {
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

export interface GrindFaceTime {
  label: string;
  roughPasses: number;
  finishPasses: number;
  sparkOutPasses: number;
  roughStrokesPerPass: number;
  finishStrokesPerPass: number;
  /** (length + overtravel) ÷ (table ft/min × 12). */
  minutesPerStroke: number;
  roughMinutes: number;
  /** Finishing and spark-out passes, at the fine crossfeed. */
  finishMinutes: number;
  /** Rough + finish + the dress, before rounding. */
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
}

export interface GrindResult {
  faceTimes: GrindFaceTime[];
  /** Every face, rounded, plus the handling: the grinder's minutes per part. */
  grinderMinutes: number;
  blankWeightLb: number;
  operations: GrindOperation[];
  breaks: GrindBreak[];
}

/** A2 tool steel, lb per cubic inch (about 7.86 g/cm³). */
export const A2_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** Whole passes or strokes: a fraction of one is still one, with a little float slack. */
const wholeUp = (x: number) => Math.ceil(x - 1e-9);

export function timeFace(e: GrindingExample, f: GrindFace): GrindFaceTime {
  if (e.finishStockIn > e.stockPerFaceIn)
    throw new Error("finish stock is part of the face's stock");
  if (
    e.roughDepthIn <= 0 ||
    e.finishDepthIn <= 0 ||
    e.roughCrossfeedIn <= 0 ||
    e.finishCrossfeedIn <= 0 ||
    e.tableFeetPerMin <= 0
  )
    throw new Error("depths, crossfeeds and the table speed are above 0");
  const roughPasses = wholeUp((e.stockPerFaceIn - e.finishStockIn) / e.roughDepthIn);
  const finishPasses = wholeUp(e.finishStockIn / e.finishDepthIn);
  const roughStrokesPerPass = wholeUp(f.widthIn / e.roughCrossfeedIn);
  const finishStrokesPerPass = wholeUp(f.widthIn / e.finishCrossfeedIn);
  const minutesPerStroke = (f.lengthIn + e.overtravelIn) / (e.tableFeetPerMin * 12);
  const roughMinutes = roughPasses * roughStrokesPerPass * minutesPerStroke;
  const finishMinutes = (finishPasses + e.sparkOutPasses) * finishStrokesPerPass * minutesPerStroke;
  const minutesExact = roughMinutes + finishMinutes + e.dressMinutesPerFace;
  return {
    label: f.label,
    roughPasses,
    finishPasses,
    sparkOutPasses: e.sparkOutPasses,
    roughStrokesPerPass,
    finishStrokesPerPass,
    minutesPerStroke,
    roughMinutes,
    finishMinutes,
    minutesExact,
    minutes: upToHundredth(minutesExact),
  };
}

export function priceGrindingExample(e: GrindingExample): GrindResult {
  if (e.faces.length === 0) throw new Error("the grinder grinds at least one face");
  const faceTimes = e.faces.map((f) => timeFace(e, f));
  const grinderMinutes = faceTimes.reduce((s, t) => s + t.minutes, e.handlingMinutesPerPart);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  const g = e.grinder.machine;
  const operations: GrindOperation[] = [
    ...e.beforeOperations,
    {
      label: "Surface grind: set up the chuck, load, flip and clean",
      machine: g,
      setupMinutes: e.grinder.setupMinutes,
      cycleMinutesPerPart: e.handlingMinutesPerPart,
    },
    ...faceTimes.map((t) => ({
      label: `Surface grind ${t.label}: ${t.roughPasses} rough, ${t.finishPasses} finish, ${t.sparkOutPasses} spark-out passes`,
      machine: g,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    })),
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
    const extrasCents = 0;
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps));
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
  return { faceTimes, grinderMinutes, blankWeightLb, operations, breaks };
}

/** The same job with the mill leaving twice the stock on each face (the extra all roughed off). */
export function doubleStockVariant(e: GrindingExample): GrindingExample {
  return { ...e, stockPerFaceIn: e.stockPerFaceIn * 2 };
}

/**
 * The made-up job on the page: an A2 tool steel die plate, 6 × 4 in, sawn from bar, milled
 * oversize, hardened by a vendor, then surface ground on both faces to 0.750 ±0.0002 in thick and
 * parallel, with two edges ground square on an angle plate, quoted at 1, 5 and 25. Every rate, feed,
 * speed and price here is invented to show the arithmetic; labor markup is 0 because the shop rates
 * are taken to hold the margin already.
 */
export const EXAMPLE: GrindingExample = {
  partName: "die plate",
  quantities: [1, 5, 25],
  faces: [
    { label: "the first face", lengthIn: 6, widthIn: 4 },
    { label: "the second face", lengthIn: 6, widthIn: 4 },
  ],
  stockPerFaceIn: 0.01,
  finishStockIn: 0.002,
  roughDepthIn: 0.001,
  finishDepthIn: 0.0002,
  sparkOutPasses: 2,
  roughCrossfeedIn: 0.25,
  finishCrossfeedIn: 0.1,
  tableFeetPerMin: 50,
  overtravelIn: 1,
  dressMinutesPerFace: 2,
  handlingMinutesPerPart: 4,
  grinder: { machine: 2, setupMinutes: 20 },
  blank: { lengthIn: 6.25, widthIn: 4.25, thicknessIn: 1 },
  materialName: "A2 tool steel, annealed flat bar",
  densityLbPerIn3: A2_LB_PER_IN3,
  pricePerLbCents: 900,
  scrapBps: 500,
  materialMinimumCents: 7_500,
  beforeOperations: [
    { label: "Saw the blank from bar", machine: 0, setupMinutes: 5, cycleMinutesPerPart: 4 },
    {
      label: "Mill six sides oversize, leave grind stock",
      machine: 1,
      setupMinutes: 30,
      cycleMinutesPerPart: 18,
    },
  ],
  afterOperations: [
    {
      label: "Grind two edges square on an angle plate",
      machine: 2,
      setupMinutes: 15,
      cycleMinutesPerPart: 10,
    },
    {
      label: "Deburr, demagnetize and inspect",
      machine: 3,
      setupMinutes: 0,
      cycleMinutesPerPart: 8,
    },
  ],
  machines: [
    { name: "Bandsaw", hourlyRateCents: 6_500, setupRateCents: null },
    { name: "CNC mill", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Surface grinder", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Harden and temper (outside vendor)",
  finishingPerPartCents: 1_800,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};

/** The thickness callout on the example's drawing, as the app's tolerance check reads it. */
export const THICKNESS_CALLOUT = "0.750 ±0.0002";
