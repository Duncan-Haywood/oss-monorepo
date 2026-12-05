// The arithmetic behind the /how-to-quote-swiss-machining guide. The page prints one made-up small
// turned part quoted two ways, so the prose, the tables and the tests cannot disagree:
//
// 1. On a Swiss-type lathe (sliding headstock, guide bushing, live tools and a sub-spindle): one
//    operation. The main-side cuts run one after another; the back-side work on the sub-spindle runs
//    while the main side cuts the next part, so a part's cycle is the longer of the two sides plus the
//    pick-off that cannot overlap. The bar must be ground to fit the guide bushing, and each bar leaves
//    a longer remnant.
// 2. On a CNC lathe with a bar feeder and no live tools or sub-spindle: the turning and part-off in
//    one op, then a second lathe op for the back end and a trip to the mill for the cross hole, each
//    with its own setup and its own handling on every part, on cold-drawn bar.
//
// The cut times are the estimator's own arithmetic (Job Shop Quote does not compute lathe times; the
// page says so): rpm from the surface speed and diameter, held to the spindle's or live tool's limit,
// and minutes = length ÷ (feed per rev × rpm). The price follows the app's costing engine
// (apps/jobshop-quote/src/shared/costing.ts) for round bar priced by the foot and bought in fixed
// bars (barStockUse): whole bars charged for the parts started, one machine rate per operation,
// fallout, an outside passivation with its lot minimum, markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-swiss-example.test.ts prices both routings with the real engine and
// checks every figure to the cent, and the crossover quantity the page names. The inputs are made up
// for illustration (labelled so on the page), never presented as industry figures.

import { startsFor } from "./quote-example";
import { rpmFor, upToHundredth } from "./turning-example";

export { rpmFor, upToHundredth };

export interface SwissMachine {
  name: string;
  hourlyRateCents: number;
}

/** One cut timed at a constant surface speed on one diameter, held to a speed limit. */
export interface SwissCut {
  label: string;
  /** Diameter the speed is worked out on, inches (the tool's own for a drill). */
  diameterIn: number;
  sfm: number;
  /** Feed per revolution, inches. */
  iprIn: number;
  /** Length of the cut along the feed, inches (radial for a face or part-off, depth for a drill). */
  lengthIn: number;
  /** The spindle's or live tool's top speed, rpm. */
  maxRpm: number;
}

export interface TimedSwissCut extends SwissCut {
  /** The speed the surface speed asks for, before the limit. */
  rpmAsked: number;
  rpm: number;
  limited: boolean;
  minutes: number;
}

export interface SwissOperation {
  label: string;
  /** Index into SwissExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface BarMaterial {
  name: string;
  stockDescription: string;
  pricePerFootCents: number;
  /** Part-off tool width plus facing, added to each part's length, inches. */
  cutAllowanceIn: number;
  barLengthIn: number;
  /** The end of each bar the machine cannot use, inches. */
  barRemnantIn: number;
}

export interface SwissExample {
  partName: string;
  quantities: number[];
  barDiameterIn: number;
  /** Finished part length, inches: the blank length each quote line carries. */
  partLengthIn: number;
  machines: SwissMachine[];
  swiss: {
    material: BarMaterial;
    /** Main-spindle cuts, one after another. */
    mainCuts: SwissCut[];
    /** Tool changes and moves between main-side cuts, minutes a part. */
    mainHandlingMinutes: number;
    /** Back-side cuts on the sub-spindle, run while the main side cuts the next part. */
    subCuts: SwissCut[];
    subHandlingMinutes: number;
    /** Pick-off and transfer to the sub-spindle, which neither side can overlap, minutes. */
    transferMinutes: number;
    machine: number;
    setupMinutes: number;
  };
  lathe: {
    material: BarMaterial;
    /** Op 1 cuts on the lathe: the main-side turning and the part-off. */
    turnCuts: SwissCut[];
    /** Tool indexes, rapids and the bar pull, minutes a part. */
    turnHandlingMinutes: number;
    turnMachine: number;
    turnSetupMinutes: number;
    /** Op 2: the back end, each part chucked again. */
    backCuts: SwissCut[];
    backLoadMinutes: number;
    backSetupMinutes: number;
    /** Op 3: the cross hole on a mill, in a fixture. */
    crossCuts: SwissCut[];
    crossLoadMinutes: number;
    crossMachine: number;
    crossSetupMinutes: number;
  };
  /** Operations after either routing, in quote order (deburr, first article). */
  afterOperations: SwissOperation[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface SwissBreak {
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

export interface RoutingPrice {
  cutLengthIn: number;
  partsPerBar: number;
  bars: number[];
  operations: SwissOperation[];
  setupMinutes: number;
  /** Machine minutes a part over every operation (after the rounding the app is typed). */
  cycleMinutesPerPart: number;
  breaks: SwissBreak[];
}

export interface SwissTimes {
  main: TimedSwissCut[];
  sub: TimedSwissCut[];
  mainMinutes: number;
  subMinutes: number;
  /** max(main, sub) + transfer, before rounding up to the hundredth. */
  cycleMinutesExact: number;
  cycleMinutes: number;
}

export interface LatheTimes {
  turn: TimedSwissCut[];
  back: TimedSwissCut[];
  cross: TimedSwissCut[];
  turnMinutes: number;
  backMinutes: number;
  crossMinutes: number;
}

export interface SwissResult {
  swissTimes: SwissTimes;
  latheTimes: LatheTimes;
  swiss: RoutingPrice;
  lathe: RoutingPrice;
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function timeCut(c: SwissCut): TimedSwissCut {
  if (c.diameterIn <= 0 || c.iprIn <= 0 || c.sfm <= 0 || c.maxRpm <= 0)
    throw new Error(`${c.label}: speeds, feeds and diameters are above zero`);
  const rpmAsked = rpmFor(c.sfm, c.diameterIn);
  const rpm = Math.min(rpmAsked, c.maxRpm);
  return {
    ...c,
    rpmAsked,
    rpm,
    limited: rpmAsked > c.maxRpm,
    minutes: c.lengthIn / (c.iprIn * rpm),
  };
}

const sumMinutes = (cuts: TimedSwissCut[]) => cuts.reduce((s, c) => s + c.minutes, 0);

export function swissTimes(e: SwissExample): SwissTimes {
  const s = e.swiss;
  const main = s.mainCuts.map(timeCut);
  const sub = s.subCuts.map(timeCut);
  const mainMinutes = sumMinutes(main) + s.mainHandlingMinutes;
  const subMinutes = sumMinutes(sub) + s.subHandlingMinutes;
  const cycleMinutesExact = Math.max(mainMinutes, subMinutes) + s.transferMinutes;
  return {
    main,
    sub,
    mainMinutes,
    subMinutes,
    cycleMinutesExact,
    cycleMinutes: upToHundredth(cycleMinutesExact),
  };
}

export function latheTimes(e: SwissExample): LatheTimes {
  const l = e.lathe;
  const turn = l.turnCuts.map(timeCut);
  const back = l.backCuts.map(timeCut);
  const cross = l.crossCuts.map(timeCut);
  return {
    turn,
    back,
    cross,
    turnMinutes: sumMinutes(turn) + l.turnHandlingMinutes,
    backMinutes: sumMinutes(back) + l.backLoadMinutes,
    crossMinutes: sumMinutes(cross) + l.crossLoadMinutes,
  };
}

/** Parts per bar the way the app counts them: floor((bar − remnant) ÷ (length + allowance)). */
export function partsPerBar(m: BarMaterial, partLengthIn: number) {
  return Math.floor((m.barLengthIn - m.barRemnantIn) / (partLengthIn + m.cutAllowanceIn) + 1e-9);
}

export function swissOperations(e: SwissExample, t = swissTimes(e)): SwissOperation[] {
  return [
    {
      label: "Swiss: turn, cross-drill, part off, back-work",
      machine: e.swiss.machine,
      setupMinutes: e.swiss.setupMinutes,
      cycleMinutesPerPart: t.cycleMinutes,
    },
    ...e.afterOperations,
  ];
}

export function latheOperations(e: SwissExample, t = latheTimes(e)): SwissOperation[] {
  const l = e.lathe;
  return [
    {
      label: "Op 1: turn and part off",
      machine: l.turnMachine,
      setupMinutes: l.turnSetupMinutes,
      cycleMinutesPerPart: upToHundredth(t.turnMinutes),
    },
    {
      label: "Op 2: face and drill the back end",
      machine: l.turnMachine,
      setupMinutes: l.backSetupMinutes,
      cycleMinutesPerPart: upToHundredth(t.backMinutes),
    },
    {
      label: "Op 3: cross-drill on the mill",
      machine: l.crossMachine,
      setupMinutes: l.crossSetupMinutes,
      cycleMinutesPerPart: upToHundredth(t.crossMinutes),
    },
    ...e.afterOperations,
  ];
}

export function priceRouting(
  e: SwissExample,
  material: BarMaterial,
  operations: SwissOperation[],
  quantities: number[] = e.quantities,
): RoutingPrice {
  if (quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const perBar = partsPerBar(material, e.partLengthIn);
  if (perBar < 1) throw new Error("a part is longer than the usable bar");
  const barCents = (material.barLengthIn / 12) * material.pricePerFootCents;
  const bars: number[] = [];
  const breaks = quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const barCount = Math.ceil(starts / perBar);
    bars.push(barCount);
    const materialCents = roundCents(barCount * barCents);
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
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
  return {
    cutLengthIn: e.partLengthIn + material.cutAllowanceIn,
    partsPerBar: perBar,
    bars,
    operations,
    setupMinutes: operations.reduce((s, o) => s + o.setupMinutes, 0),
    cycleMinutesPerPart: operations.reduce((s, o) => s + o.cycleMinutesPerPart, 0),
    breaks,
  };
}

export function priceSwissExample(e: SwissExample): SwissResult {
  const st = swissTimes(e);
  const lt = latheTimes(e);
  return {
    swissTimes: st,
    latheTimes: lt,
    swiss: priceRouting(e, e.swiss.material, swissOperations(e, st)),
    lathe: priceRouting(e, e.lathe.material, latheOperations(e, lt)),
  };
}

/**
 * The smallest quantity, from 1 to `upTo`, at which the Swiss routing's line total is below the
 * lathe-and-mill one's, or null if it never is. Below it the lathe routing quotes lower (or equal).
 */
export function crossoverQuantity(e: SwissExample, upTo = 10_000): number | null {
  const sOps = swissOperations(e);
  const lOps = latheOperations(e);
  for (let q = 1; q <= upTo; q++) {
    const [s] = priceRouting(e, e.swiss.material, sOps, [q]).breaks;
    const [l] = priceRouting(e, e.lathe.material, lOps, [q]).breaks;
    if (s && l && s.totalCents < l.totalCents) return q;
  }
  return null;
}

const BAR_D = 0.25;
const BODY_D = 0.188;
const NOSE_D = 0.125;

const turnBody = (maxRpm: number): SwissCut => ({
  label: `Turn the ${BODY_D} in body`,
  diameterIn: BAR_D,
  sfm: 350,
  iprIn: 0.0025,
  lengthIn: 0.6,
  maxRpm,
});
const turnNose = (maxRpm: number): SwissCut => ({
  label: `Turn the ${NOSE_D} in nose`,
  diameterIn: BODY_D,
  sfm: 350,
  iprIn: 0.0015,
  lengthIn: 0.2,
  maxRpm,
});
const crossDrill = (maxRpm: number): SwissCut => ({
  label: "Cross-drill a 1/16 in hole through",
  diameterIn: 0.0625,
  sfm: 100,
  iprIn: 0.0008,
  lengthIn: 0.22,
  maxRpm,
});
const partOff = (maxRpm: number): SwissCut => ({
  label: "Part off",
  diameterIn: BAR_D,
  sfm: 200,
  iprIn: 0.001,
  lengthIn: BAR_D / 2,
  maxRpm,
});
const faceBack = (maxRpm: number): SwissCut => ({
  label: "Face the back end",
  diameterIn: BAR_D,
  sfm: 300,
  iprIn: 0.0015,
  lengthIn: BAR_D / 2,
  maxRpm,
});
const drillBack = (maxRpm: number): SwissCut => ({
  label: "Drill 0.094 in × 0.25 deep in the back end",
  diameterIn: 0.094,
  sfm: 100,
  iprIn: 0.0015,
  lengthIn: 0.25,
  maxRpm,
});

/**
 * The made-up job on the page: a 303 stainless pin from 1/4 in bar, a 0.188 in body and a 0.125 in
 * nose, a 0.062 in cross hole, a drilled back end, 0.75 in long, deburred, inspected and passivated by
 * a vendor, quoted at 100, 1,000 and 5,000. Every rate, speed, feed, price and limit here is invented
 * to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the margin.
 */
export const EXAMPLE: SwissExample = {
  partName: "stainless pin",
  quantities: [100, 1_000, 5_000],
  barDiameterIn: BAR_D,
  partLengthIn: 0.75,
  machines: [
    { name: "Swiss-type lathe", hourlyRateCents: 11_000 },
    { name: "CNC lathe with bar feeder", hourlyRateCents: 8_500 },
    { name: "Vertical mill", hourlyRateCents: 7_500 },
    { name: "Bench", hourlyRateCents: 5_500 },
  ],
  swiss: {
    material: {
      name: "303 stainless, 1/4 in centerless-ground bar",
      stockDescription: "1/4 in ground round bar, 12 ft",
      pricePerFootCents: 160,
      cutAllowanceIn: 0.05,
      barLengthIn: 144,
      barRemnantIn: 10,
    },
    mainCuts: [turnBody(10_000), turnNose(10_000), crossDrill(6_000), partOff(10_000)],
    mainHandlingMinutes: 0.15,
    subCuts: [faceBack(8_000), drillBack(6_000)],
    subHandlingMinutes: 0.1,
    transferMinutes: 0.05,
    machine: 0,
    setupMinutes: 240,
  },
  lathe: {
    material: {
      name: "303 stainless, 1/4 in cold-drawn bar",
      stockDescription: "1/4 in round bar, 12 ft",
      pricePerFootCents: 120,
      cutAllowanceIn: 0.08,
      barLengthIn: 144,
      barRemnantIn: 6,
    },
    turnCuts: [turnBody(4_000), turnNose(4_000), partOff(4_000)],
    turnHandlingMinutes: 0.4,
    turnMachine: 1,
    turnSetupMinutes: 60,
    backCuts: [faceBack(4_000), drillBack(4_000)],
    backLoadMinutes: 0.35,
    backSetupMinutes: 40,
    crossCuts: [crossDrill(8_000)],
    crossLoadMinutes: 0.4,
    crossMachine: 2,
    crossSetupMinutes: 45,
  },
  afterOperations: [
    { label: "Deburr and inspect", machine: 3, setupMinutes: 0, cycleMinutesPerPart: 0.1 },
    { label: "First-article check", machine: 3, setupMinutes: 30, cycleMinutesPerPart: 0 },
  ],
  finishingName: "Passivation (outside vendor)",
  finishingPerPartCents: 8,
  finishingLotChargeCents: 12_500,
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
