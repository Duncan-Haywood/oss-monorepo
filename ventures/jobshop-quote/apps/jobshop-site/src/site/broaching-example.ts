// The arithmetic behind the /how-to-quote-broaching guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up hub
// with a keyway through its bore, the keyway cut two ways:
//
// 1. Push broached on the arbor press with a broach and bushing bought for this job: a few passes,
//    each one more shim behind the broach, at a cheap bench rate, plus the broach as a bought cost
//    on the order.
// 2. Single-point broached on the CNC lathe that already turns and bores the hub: the spindle
//    locked, a broaching tool stroking along Z, a few thousandths deeper each stroke, at the lathe's
//    rate, with no broach to buy, only the insert's wear.
//
// Push passes = ⌈keyway depth ÷ depth per pass⌉ (the broach's rise plus a shim each pass).
// Single-point strokes = ⌈keyway depth ÷ depth per stroke⌉ + spring strokes at full depth; each
// stroke travels the hub length plus a clearance in front and an overtravel past the far face,
// cutting at the cut feed, back at the return feed, plus a fixed reversal per stroke.
//
// Job Shop Quote does not compute any of this (it has no broaching model); the page says so. The
// price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a round
// bar blank by the pound with a scrap allowance and a supplier minimum, one machine rate per
// operation, the bought broach as a cost per lot and the insert's wear as a cost per hub (both
// extras, marked up as purchases), markups and a line minimum. The test
// apps/jobshop-quote/test/unit/site-broaching-example.test.ts prices both routes with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so
// on the page), never presented as an industry figure. The one physical constant is the density of
// carbon steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface BroachMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface BroachOperation {
  label: string;
  /** Index into BroachingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface BroachExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface PushBroaching {
  machine: number;
  /** Depth one pass cuts: the broach's rise, with one more shim behind it each pass, inches. */
  depthPerPassIn: number;
  /** Seat the hub and bushing, oil, push the broach through, catch it, add the shim. */
  minutesPerPass: number;
  /** Put the hub on the press and take it off. */
  loadMinutes: number;
  /** Find the bushing and shims, set the press, broach and check a first keyway. */
  setupMinutes: number;
  /** The broach and bushing bought for this job, cents (the shop's cost). */
  broachCents: number;
}

export interface SinglePointBroaching {
  machine: number;
  /** Radial depth each stroke cuts, inches. */
  depthPerStrokeIn: number;
  /** Strokes at full depth with no feed, to clean up the spring. */
  springStrokes: number;
  /** Clearance in front of the hub before the tool cuts, inches. */
  clearanceIn: number;
  /** Travel past the far face, inches. */
  overtravelIn: number;
  /** Cutting stroke along Z, inches a minute. */
  cutInPerMin: number;
  /** Return stroke, inches a minute. */
  returnInPerMin: number;
  /** Lift off, step in and reverse at each end of a stroke, minutes. */
  reversalMinutes: number;
  /** Load the broaching tool, touch it off, prove the program on a first keyway. */
  setupMinutes: number;
  /** One insert edge, cents, and the keyways it lasts. */
  insertCents: number;
  keywaysPerInsert: number;
}

export interface BroachingExample {
  partName: string;
  quantities: number[];
  hubLengthIn: number;
  boreIn: number;
  keywayWidthIn: number;
  /** Keyway depth from the drawing, measured from the bore, inches. */
  keywayDepthIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Both routes: turn, bore and chamfer the hub. */
  turning: BroachOperation;
  /** Both routes: deburr the keyway, check it with a gauge key, pack. */
  deburr: BroachOperation;
  push: PushBroaching;
  singlePoint: SinglePointBroaching;
  machines: BroachMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface PushPlan {
  passes: number;
  minutesExact: number;
  /** Minutes a hub, rounded up to the hundredth, as typed into the quote. */
  minutesPerHub: number;
}

export interface SinglePointPlan {
  feedStrokes: number;
  strokes: number;
  strokeLengthIn: number;
  strokeMinutes: number;
  minutesExact: number;
  minutesPerHub: number;
}

export interface BroachBreak {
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

export interface BroachQuote {
  operations: BroachOperation[];
  extras: BroachExtra[];
  break: BroachBreak;
}

export interface BroachingResult {
  blankWeightLb: number;
  push: PushPlan;
  singlePoint: SinglePointPlan;
  insertPerHubCents: number;
  pushed: BroachQuote[];
  lathe: BroachQuote[];
}

/** Carbon steel such as 1018, lb per cubic inch (about 7.85 g/cm³). */
export const CARBON_STEEL_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function pushPlan(e: BroachingExample): PushPlan {
  const p = e.push;
  if (e.keywayDepthIn <= 0 || p.depthPerPassIn <= 0)
    throw new Error("the keyway depth and the depth a pass are above 0");
  const passes = wholeAbove(e.keywayDepthIn / p.depthPerPassIn);
  const minutesExact = p.loadMinutes + passes * p.minutesPerPass;
  return { passes, minutesExact, minutesPerHub: upToHundredth(minutesExact) };
}

export function singlePointPlan(e: BroachingExample): SinglePointPlan {
  const s = e.singlePoint;
  if (e.keywayDepthIn <= 0 || s.depthPerStrokeIn <= 0)
    throw new Error("the keyway depth and the depth a stroke are above 0");
  if (s.cutInPerMin <= 0 || s.returnInPerMin <= 0) throw new Error("the stroke feeds are above 0");
  if (!Number.isInteger(s.springStrokes) || s.springStrokes < 0)
    throw new Error("a whole number of spring strokes");
  const feedStrokes = wholeAbove(e.keywayDepthIn / s.depthPerStrokeIn);
  const strokes = feedStrokes + s.springStrokes;
  const strokeLengthIn = s.clearanceIn + e.hubLengthIn + s.overtravelIn;
  const strokeMinutes =
    strokeLengthIn / s.cutInPerMin + strokeLengthIn / s.returnInPerMin + s.reversalMinutes;
  const minutesExact = strokes * strokeMinutes;
  return {
    feedStrokes,
    strokes,
    strokeLengthIn,
    strokeMinutes,
    minutesExact,
    minutesPerHub: upToHundredth(minutesExact),
  };
}

export function blankWeightLb(e: BroachingExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

export function insertPerHubCents(e: BroachingExample): number {
  if (e.singlePoint.keywaysPerInsert <= 0) throw new Error("keyways per insert is above 0");
  // Typed into the quote as a whole number of cents a hub, rounded up.
  return wholeAbove(e.singlePoint.insertCents / e.singlePoint.keywaysPerInsert);
}

/** The operations and bought items one route puts on the quote line. */
export function routeLines(
  e: BroachingExample,
  pushed: boolean,
): { operations: BroachOperation[]; extras: BroachExtra[] } {
  if (pushed) {
    const plan = pushPlan(e);
    return {
      operations: [
        e.turning,
        {
          label: `Push broach the keyway on the arbor press, ${plan.passes} passes with shims`,
          machine: e.push.machine,
          setupMinutes: e.push.setupMinutes,
          cycleMinutesPerPart: plan.minutesPerHub,
        },
        e.deburr,
      ],
      extras: [
        {
          label: "Keyway broach and bushing, bought for this job",
          perPartCents: 0,
          lotCents: e.push.broachCents,
        },
      ],
    };
  }
  const plan = singlePointPlan(e);
  return {
    operations: [
      e.turning,
      {
        label: `Single-point broach the keyway on the lathe, ${plan.strokes} strokes`,
        machine: e.singlePoint.machine,
        setupMinutes: e.singlePoint.setupMinutes,
        cycleMinutesPerPart: plan.minutesPerHub,
      },
      e.deburr,
    ],
    extras: [{ label: "Broaching insert wear", perPartCents: insertPerHubCents(e), lotCents: 0 }],
  };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: BroachingExample,
  operations: readonly BroachOperation[],
  extras: readonly BroachExtra[],
  quantity: number,
): BroachBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of hubs");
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
  const finishingCents = 0;
  const extrasCents = extras.reduce((t, x) => t + x.perPartCents * quantity + x.lotCents, 0);
  const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
  const markupCents =
    roundCents(materialCents * pct(e.materialMarkupBps)) +
    roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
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

export function quoteRoute(e: BroachingExample, quantity: number, pushed: boolean): BroachQuote {
  const { operations, extras } = routeLines(e, pushed);
  return { operations, extras, break: priceLines(e, operations, extras, quantity) };
}

export function priceBroachingExample(e: BroachingExample): BroachingResult {
  return {
    blankWeightLb: blankWeightLb(e),
    push: pushPlan(e),
    singlePoint: singlePointPlan(e),
    insertPerHubCents: insertPerHubCents(e),
    pushed: e.quantities.map((q) => quoteRoute(e, q, true)),
    lathe: e.quantities.map((q) => quoteRoute(e, q, false)),
  };
}

/**
 * The smallest quantity, up to `max`, at which buying the broach and push broaching gives a lower
 * line total than single-point broaching on the lathe, or null when it never does.
 */
export function broachPaysFrom(e: BroachingExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, true).break.totalCents < quoteRoute(e, q, false).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: a 1018 steel hub, 2.25 in across and 1.5 in long, with a 1.000 in
 * bore and a 1/4 in keyway 0.125 in deep through it, turned and bored from bar, the keyway cut one of
 * two ways, deburred and gauged, quoted at 10, 50 and 250. Every rate, feed, depth, time and price
 * here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken to
 * hold the margin already.
 */
export const EXAMPLE: BroachingExample = {
  partName: "hub",
  quantities: [10, 50, 250],
  hubLengthIn: 1.5,
  boreIn: 1,
  keywayWidthIn: 0.25,
  keywayDepthIn: 0.125,
  blank: { diameterIn: 2.25, lengthIn: 1.625 },
  materialName: "1018 steel round bar",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 150,
  scrapBps: 1_000,
  materialMinimumCents: 6_000,
  turning: {
    label: "Turn the hub: face, turn the outside, drill and bore, chamfer both ends, part off",
    machine: 0,
    setupMinutes: 40,
    cycleMinutesPerPart: 5,
  },
  deburr: {
    label: "Deburr the keyway, check it with a gauge key, pack",
    machine: 2,
    setupMinutes: 0,
    cycleMinutesPerPart: 1.5,
  },
  push: {
    machine: 1,
    depthPerPassIn: 0.0625,
    minutesPerPass: 0.75,
    loadMinutes: 0.5,
    setupMinutes: 15,
    broachCents: 26_000,
  },
  singlePoint: {
    machine: 0,
    depthPerStrokeIn: 0.0015,
    springStrokes: 2,
    clearanceIn: 0.1,
    overtravelIn: 0.1,
    cutInPerMin: 100,
    returnInPerMin: 400,
    reversalMinutes: 0.02,
    setupMinutes: 20,
    insertCents: 3_000,
    keywaysPerInsert: 150,
  },
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Arbor press and broach", hourlyRateCents: 6_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 20_000,
};
