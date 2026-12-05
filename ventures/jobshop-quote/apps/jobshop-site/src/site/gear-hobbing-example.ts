// The arithmetic behind the /how-to-quote-gear-hobbing guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up spur
// gear, hobbed two ways:
//
// 1. One blank at a time on the arbor: each cycle the hob travels the approach (from first touch to
//    full depth, √(h × (D − h)) for a hob of diameter D cutting a whole depth h), the face width and
//    an overtravel.
// 2. Blanks stacked on a longer arbor: one approach and one overtravel for the whole stack, shared
//    by every gear in it, a longer setup and a longer load per cycle. A last stack that is not full
//    is hobbed as a shorter stack, so the minutes a gear depend on the quantity.
//
// Hobbing time per cycle = (stack face + approach + overtravel) × teeth ÷ (hob rpm × hob starts ×
// axial feed per work revolution): the work turns once for every teeth ÷ starts turns of the hob,
// and the hob slides the feed along the face for every turn of the work. Hob rpm = surface speed ×
// 12 ÷ (π × hob diameter). Gear sizes follow the diametral pitch: pitch diameter = teeth ÷ P,
// outside diameter = (teeth + 2) ÷ P, whole depth = 2.25 ÷ P (full-depth teeth).
//
// Job Shop Quote does not compute any of this (it has no gear model); the page says so. The price
// follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a round bar
// blank by the pound with a scrap allowance and a supplier minimum, one machine rate per operation,
// an outside black oxide with a lot minimum, the hob's regrinds as a bought cost per gear (an
// extra), markups and a line minimum. apps/jobshop-quote/test/unit/site-gear-hobbing-example.test.ts
// prices both routes with the real engine and checks every figure to the cent. Every input is made
// up for illustration (labelled so on the page), never presented as an industry figure. The one
// physical constant is the density of carbon steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface GearMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface GearOperation {
  label: string;
  /** Index into GearHobbingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface HobbingSetup {
  machine: number;
  /** Hob diameter, inches. */
  hobDiaIn: number;
  hobStarts: number;
  /** Hob surface speed, feet per minute. */
  hobSfm: number;
  /** Axial feed per revolution of the work, inches. */
  feedPerWorkRevIn: number;
  /** Travel past the face after the cut, inches. */
  overtravelIn: number;
  /** One blank on the arbor: mount the hob, set the depth and the index, cut and check a first gear. */
  singleSetupMinutes: number;
  /** Load a blank, clamp, unload. */
  singleLoadMinutes: number;
  /** Blanks on the stack arbor at most. */
  stackSize: number;
  /** As the single setup, plus the stack arbor and its spacers. */
  stackSetupMinutes: number;
  /** Load a full stack, clamp, unload. */
  stackLoadMinutes: number;
}

export interface GearHobbingExample {
  partName: string;
  quantities: number[];
  teeth: number;
  diametralPitch: number;
  pressureAngleDeg: number;
  faceWidthIn: number;
  boreIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Before the hob: turn the blank, both routes. */
  turning: GearOperation;
  /** After the hob, both routes. */
  keyway: GearOperation;
  deburr: GearOperation;
  hobbing: HobbingSetup;
  /** A regrind of the hob, bought from a sharpening service. */
  regrindCents: number;
  gearsPerRegrind: number;
  machines: GearMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface GearSizes {
  pitchDiaIn: number;
  outsideDiaIn: number;
  wholeDepthIn: number;
  /** √(h × (D − h)): hob travel from first touch to full depth. */
  approachIn: number;
  /** surface speed × 12 ÷ (π × hob diameter). */
  hobRpm: number;
  /** hob rpm × starts ÷ teeth. */
  workRpm: number;
  /** work rpm × feed per work revolution, inches a minute along the face. */
  axialInPerMin: number;
}

export interface HobCycle {
  gears: number;
  travelIn: number;
  hobMinutes: number;
  /** Load and unload, in proportion to the gears on the arbor. */
  loadMinutes: number;
}

export interface HobbingPlan {
  quantity: number;
  /** Gears hobbed: the starts. */
  starts: number;
  cycles: HobCycle[];
  hobMinutesExact: number;
  loadMinutesExact: number;
  /** Hob minutes a gear, rounded up to the hundredth, as typed into the quote. */
  hobMinutesPerGear: number;
  loadMinutesPerGear: number;
}

export interface GearBreak {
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

export interface GearQuote {
  plan: HobbingPlan;
  operations: GearOperation[];
  break: GearBreak;
}

export interface GearResult {
  sizes: GearSizes;
  blankWeightLb: number;
  regrindPerGearCents: number;
  single: GearQuote[];
  stacked: GearQuote[];
}

/** Carbon steel such as 1045, lb per cubic inch (about 7.85 g/cm³). */
export const CARBON_STEEL_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function gearSizes(e: GearHobbingExample): GearSizes {
  const h = e.hobbing;
  if (e.teeth < 6 || !Number.isInteger(e.teeth))
    throw new Error("a whole number of teeth, 6 or more");
  if (e.diametralPitch <= 0 || h.hobDiaIn <= 0 || h.hobSfm <= 0 || h.feedPerWorkRevIn <= 0)
    throw new Error("the pitch, the hob's size and speed and the feed are above 0");
  if (h.hobStarts < 1 || !Number.isInteger(h.hobStarts))
    throw new Error("a whole number of starts");
  const wholeDepthIn = 2.25 / e.diametralPitch;
  if (wholeDepthIn >= h.hobDiaIn) throw new Error("the hob is larger than the tooth is deep");
  const hobRpm = (h.hobSfm * 12) / (Math.PI * h.hobDiaIn);
  const workRpm = (hobRpm * h.hobStarts) / e.teeth;
  return {
    pitchDiaIn: e.teeth / e.diametralPitch,
    outsideDiaIn: (e.teeth + 2) / e.diametralPitch,
    wholeDepthIn,
    approachIn: Math.sqrt(wholeDepthIn * (h.hobDiaIn - wholeDepthIn)),
    hobRpm,
    workRpm,
    axialInPerMin: workRpm * h.feedPerWorkRevIn,
  };
}

/** One cycle on the hobber with `gears` blanks on the arbor (on the stack arbor when `stacked`). */
export function hobCycle(
  e: GearHobbingExample,
  s: GearSizes,
  gears: number,
  stacked: boolean,
): HobCycle {
  const h = e.hobbing;
  const travelIn = gears * e.faceWidthIn + s.approachIn + h.overtravelIn;
  const loadMinutes = stacked ? (h.stackLoadMinutes * gears) / h.stackSize : h.singleLoadMinutes;
  return { gears, travelIn, hobMinutes: travelIn / s.axialInPerMin, loadMinutes };
}

/** The cycles to hob `quantity` good gears `perCycle` at a time: full stacks, then what is left. */
export function planHobbing(
  e: GearHobbingExample,
  s: GearSizes,
  quantity: number,
  stacked: boolean,
): HobbingPlan {
  const perCycle = stacked ? e.hobbing.stackSize : 1;
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of gears");
  if (!Number.isInteger(perCycle) || (stacked && perCycle < 2))
    throw new Error("a stack is 2 or more");
  const starts = startsFor(quantity, e.falloutBps);
  const full = Math.floor(starts / perCycle);
  const rest = starts - full * perCycle;
  const cycles: HobCycle[] = [];
  for (let i = 0; i < full; i++) cycles.push(hobCycle(e, s, perCycle, stacked));
  if (rest > 0) cycles.push(hobCycle(e, s, rest, stacked));
  const hobMinutesExact = cycles.reduce((t, c) => t + c.hobMinutes, 0);
  const loadMinutesExact = cycles.reduce((t, c) => t + c.loadMinutes, 0);
  return {
    quantity,
    starts,
    cycles,
    hobMinutesExact,
    loadMinutesExact,
    hobMinutesPerGear: upToHundredth(hobMinutesExact / starts),
    loadMinutesPerGear: upToHundredth(loadMinutesExact / starts),
  };
}

export function blankWeightLb(e: GearHobbingExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

export function regrindPerGearCents(e: GearHobbingExample): number {
  if (e.gearsPerRegrind <= 0) throw new Error("gears per regrind is above 0");
  // Typed into the quote as a whole number of cents a gear, rounded up.
  return Math.ceil(e.regrindCents / e.gearsPerRegrind - 1e-9);
}

export function hobbingOperations(
  e: GearHobbingExample,
  plan: HobbingPlan,
  stacked: boolean,
): GearOperation[] {
  const h = e.hobbing;
  const how = stacked ? `stacked ${h.stackSize} high` : "one blank at a time";
  return [
    e.turning,
    {
      label: stacked
        ? `Hobber: mount the hob and the stack arbor, set depth and index, first gear checked; load and unload ${h.stackSize} at a time`
        : "Hobber: mount the hob and the arbor, set depth and index, first gear checked; load and unload",
      machine: h.machine,
      setupMinutes: stacked ? h.stackSetupMinutes : h.singleSetupMinutes,
      cycleMinutesPerPart: plan.loadMinutesPerGear,
    },
    {
      label: `Hob ${e.teeth} teeth, ${how}`,
      machine: h.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: plan.hobMinutesPerGear,
    },
    e.keyway,
    e.deburr,
  ];
}

/** Prices one route's operations at one quantity, as the costing engine does. */
export function priceOperations(
  e: GearHobbingExample,
  operations: readonly GearOperation[],
  quantity: number,
): GearBreak {
  const weight = blankWeightLb(e);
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
  const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
  const extrasCents = regrindPerGearCents(e) * quantity;
  const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
  const markupCents =
    roundCents(materialCents * pct(e.materialMarkupBps)) +
    roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
    roundCents(finishingCents * pct(e.outsideServiceMarkupBps)) +
    roundCents(extrasCents * pct(e.materialMarkupBps));
  const priced = costCents + markupCents;
  const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
  // Every break on the page is a dollar or more each, so the engine prices it in whole cents.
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

export function quoteRoute(e: GearHobbingExample, quantity: number, stacked: boolean): GearQuote {
  const s = gearSizes(e);
  const plan = planHobbing(e, s, quantity, stacked);
  const operations = hobbingOperations(e, plan, stacked);
  return { plan, operations, break: priceOperations(e, operations, quantity) };
}

export function priceGearHobbingExample(e: GearHobbingExample): GearResult {
  return {
    sizes: gearSizes(e),
    blankWeightLb: blankWeightLb(e),
    regrindPerGearCents: regrindPerGearCents(e),
    single: e.quantities.map((q) => quoteRoute(e, q, false)),
    stacked: e.quantities.map((q) => quoteRoute(e, q, true)),
  };
}

/**
 * The smallest quantity, up to `max`, at which the stacked line total is below the
 * one-at-a-time one, or null when it never is.
 */
export function stackingFrom(e: GearHobbingExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, true).break.totalCents < quoteRoute(e, q, false).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: a 12 pitch, 36 tooth, 20° spur gear in 1045, 0.75 in face, 1.000 in
 * bore with a keyway, turned from bar, hobbed with a single-start hob, broached, deburred and black
 * oxided by a vendor, quoted at 10, 50 and 250. Every rate, speed, feed and price here is invented
 * to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the margin
 * already.
 */
export const EXAMPLE: GearHobbingExample = {
  partName: "gear",
  quantities: [10, 50, 250],
  teeth: 36,
  diametralPitch: 12,
  pressureAngleDeg: 20,
  faceWidthIn: 0.75,
  boreIn: 1,
  blank: { diameterIn: 3.25, lengthIn: 0.875 },
  materialName: "1045 steel round bar",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 180,
  scrapBps: 1_000,
  materialMinimumCents: 7_500,
  turning: {
    label: "Turn the blank: face both sides, turn the outside diameter, bore, chamfer, part off",
    machine: 0,
    setupMinutes: 45,
    cycleMinutesPerPart: 4.5,
  },
  keyway: {
    label: "Broach the keyway",
    machine: 2,
    setupMinutes: 10,
    cycleMinutesPerPart: 1,
  },
  deburr: {
    label: "Deburr the teeth, measure over pins, pack",
    machine: 3,
    setupMinutes: 0,
    cycleMinutesPerPart: 2,
  },
  hobbing: {
    machine: 1,
    hobDiaIn: 2.5,
    hobStarts: 1,
    hobSfm: 100,
    feedPerWorkRevIn: 0.04,
    overtravelIn: 0.1,
    singleSetupMinutes: 40,
    singleLoadMinutes: 1,
    stackSize: 5,
    stackSetupMinutes: 60,
    stackLoadMinutes: 2.5,
  },
  regrindCents: 6_000,
  gearsPerRegrind: 300,
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Gear hobber", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Arbor press and broach", hourlyRateCents: 6_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Black oxide (outside vendor)",
  finishingPerPartCents: 60,
  finishingLotChargeCents: 7_500,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};
