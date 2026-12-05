// The arithmetic behind the /how-to-quote-thread-rolling guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up stud,
// its thread quoted two ways:
//
// 1. Single-point on the lathe: the thread's depth split into infeed passes plus spring passes; the
//    spindle's rpm from the threading surface speed and the major diameter; each pass's minutes from
//    the thread length plus the approach at one pitch a revolution, plus the retract and return; a
//    short extra setup for the threading tool; the insert's edges as a bought cost per stud.
// 2. Rolled on a two-die cylindrical machine: the threaded end turned to the rolling blank diameter
//    in the same lathe operation; the stud's rpm from the dies' rpm × die diameter ÷ blank diameter;
//    the rolling minutes from the work revolutions to full depth plus the dwell; the die's infeed and
//    retract, loading and unloading a part; a long setup (dies matched and timed, the rest blade, the
//    infeed, first pieces gauged); the die set's life as a bought cost per stud.
//
// Job Shop Quote does not compute threading times (it times "Tap from CAD" for tapped holes, not
// external threads); the page says so. The price follows Job Shop Quote's costing engine
// (apps/jobshop-quote/src/shared/costing.ts): a round bar blank by the pound with a scrap allowance
// and a supplier minimum, one machine rate per operation, an outside zinc plate with a lot minimum,
// bought extras per part, markups and a line minimum.
// apps/jobshop-quote/test/unit/site-thread-rolling-example.test.ts prices both routes with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so
// on the page), never presented as an industry figure. The one physical constant is the density of
// carbon steel.

import { CARBON_STEEL_LB_PER_IN3 } from "./gear-hobbing-example";
import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface ThreadMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface ThreadOperation {
  label: string;
  /** Index into ThreadRollingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface ThreadExtra {
  label: string;
  perPartCents: number;
}

export interface SinglePointSetup {
  machine: number;
  /** Threading tool in, touched off, first thread gauged. */
  setupMinutes: number;
  /** Threading surface speed, feet per minute, at the major diameter. */
  sfm: number;
  /** Depth of the thread the passes cut, inches (from your threading chart). */
  depthIn: number;
  /** Average radial infeed per pass, inches. */
  infeedPerPassIn: number;
  /** Passes at full depth with no infeed, to clean the flanks. */
  springPasses: number;
  /** Run-up before the thread so the axis is at speed, inches. */
  approachIn: number;
  /** Retract and rapid back to the start of the thread, minutes a pass. */
  returnMinutesPerPass: number;
  insertCents: number;
  edgesPerInsert: number;
  studsPerEdge: number;
}

export interface RollingSetup {
  machine: number;
  /** Dies matched and timed, the rest blade set, the infeed set, first pieces gauged. */
  setupMinutes: number;
  /** The turned diameter the dies roll up into the thread (from the die maker's chart), inches. */
  blankDiaIn: number;
  dieDiaIn: number;
  dieRpm: number;
  /** Stud revolutions while the dies close to full depth. */
  penetrationRevs: number;
  /** Stud revolutions at full depth before the dies open. */
  dwellRevs: number;
  /** The dies closing and opening, minutes a stud. */
  infeedRetractMinutes: number;
  /** Load the stud on the rest blade, unload it, minutes. */
  handlingMinutes: number;
  dieSetCents: number;
  studsPerDieSet: number;
}

export interface ThreadRollingExample {
  partName: string;
  quantities: number[];
  /** The callout, e.g. "3/8-16 UNC-2A". */
  threadCallout: string;
  majorDiaIn: number;
  threadsPerInch: number;
  threadLengthIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Both routes: turn the shoulder and the threaded end, chamfer, part off. */
  turning: ThreadOperation;
  /** Both routes: thread ring gauges, pack. */
  inspection: ThreadOperation;
  singlePoint: SinglePointSetup;
  rolling: RollingSetup;
  machines: ThreadMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface ThreadBreak {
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

export interface SinglePointTime {
  pitchIn: number;
  infeedPasses: number;
  passes: number;
  /** sfm × 12 ÷ (π × major diameter). */
  rpm: number;
  /** rpm × pitch: the carriage moves one pitch a revolution. */
  feedInPerMin: number;
  cutMinutesPerPass: number;
  minutesPerPass: number;
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
  /** The insert's price over every stud its edges thread, rounded up to the cent. */
  insertPerStudCents: number;
}

export interface RollingTime {
  /** die rpm × die diameter ÷ blank diameter. */
  studRpm: number;
  revs: number;
  rollMinutes: number;
  minutesExact: number;
  minutes: number;
  /** The die set's price over its life in studs, rounded up to the cent. */
  diePerStudCents: number;
}

export interface ThreadRoute {
  operations: ThreadOperation[];
  extras: ThreadExtra[];
  breaks: ThreadBreak[];
}

export interface ThreadResult {
  blankWeightLb: number;
  singlePointTime: SinglePointTime;
  rollingTime: RollingTime;
  singlePoint: ThreadRoute;
  rolling: ThreadRoute;
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeUp = (x: number) => Math.ceil(x - 1e-9);
const centsUp = (x: number) => Math.ceil(x - 1e-9);

export function timeSinglePoint(e: ThreadRollingExample): SinglePointTime {
  const s = e.singlePoint;
  if (
    e.threadsPerInch <= 0 ||
    s.sfm <= 0 ||
    s.depthIn <= 0 ||
    s.infeedPerPassIn <= 0 ||
    s.edgesPerInsert <= 0 ||
    s.studsPerEdge <= 0
  )
    throw new Error("threads per inch, speed, depth, infeed, edges and studs per edge are above 0");
  const pitchIn = 1 / e.threadsPerInch;
  const infeedPasses = wholeUp(s.depthIn / s.infeedPerPassIn);
  const passes = infeedPasses + s.springPasses;
  const rpm = (s.sfm * 12) / (Math.PI * e.majorDiaIn);
  const feedInPerMin = rpm * pitchIn;
  const cutMinutesPerPass = (e.threadLengthIn + s.approachIn) / feedInPerMin;
  const minutesPerPass = cutMinutesPerPass + s.returnMinutesPerPass;
  const minutesExact = passes * minutesPerPass;
  return {
    pitchIn,
    infeedPasses,
    passes,
    rpm,
    feedInPerMin,
    cutMinutesPerPass,
    minutesPerPass,
    minutesExact,
    minutes: upToHundredth(minutesExact),
    insertPerStudCents: centsUp(s.insertCents / (s.edgesPerInsert * s.studsPerEdge)),
  };
}

export function timeRolling(e: ThreadRollingExample): RollingTime {
  const r = e.rolling;
  if (
    r.blankDiaIn <= 0 ||
    r.dieDiaIn <= 0 ||
    r.dieRpm <= 0 ||
    r.penetrationRevs <= 0 ||
    r.studsPerDieSet <= 0
  )
    throw new Error(
      "the blank, the dies, their speed, the revolutions and the die life are above 0",
    );
  if (r.blankDiaIn >= e.majorDiaIn)
    throw new Error("the rolling blank is under the major diameter");
  const studRpm = (r.dieRpm * r.dieDiaIn) / r.blankDiaIn;
  const revs = r.penetrationRevs + r.dwellRevs;
  const rollMinutes = revs / studRpm;
  const minutesExact = rollMinutes + r.infeedRetractMinutes + r.handlingMinutes;
  return {
    studRpm,
    revs,
    rollMinutes,
    minutesExact,
    minutes: upToHundredth(minutesExact),
    diePerStudCents: centsUp(r.dieSetCents / r.studsPerDieSet),
  };
}

export function blankWeightLb(e: ThreadRollingExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

/** Prices one route's operations and extras at every quantity, as the costing engine does. */
export function priceThreadRoute(
  e: ThreadRollingExample,
  operations: readonly ThreadOperation[],
  extras: readonly ThreadExtra[],
  quantities: readonly number[] = e.quantities,
): ThreadBreak[] {
  const weight = blankWeightLb(e);
  return quantities.map((quantity) => {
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
    // Extras go on the parts shipped, not the parts started.
    const extrasCents = extras.reduce((sum, x) => sum + x.perPartCents * quantity, 0);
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
  });
}

export function singlePointOperations(
  e: ThreadRollingExample,
  t: SinglePointTime,
): ThreadOperation[] {
  return [
    e.turning,
    {
      label: `Single-point the thread: ${t.infeedPasses} infeed and ${e.singlePoint.springPasses} spring passes`,
      machine: e.singlePoint.machine,
      setupMinutes: e.singlePoint.setupMinutes,
      cycleMinutesPerPart: t.minutes,
    },
    e.inspection,
  ];
}

export function rollingOperations(e: ThreadRollingExample, t: RollingTime): ThreadOperation[] {
  return [
    e.turning,
    {
      label:
        "Roll the thread: match and time the dies, set the blade and infeed; load, roll, unload",
      machine: e.rolling.machine,
      setupMinutes: e.rolling.setupMinutes,
      cycleMinutesPerPart: t.minutes,
    },
    e.inspection,
  ];
}

export function priceThreadRollingExample(e: ThreadRollingExample): ThreadResult {
  const singlePointTime = timeSinglePoint(e);
  const rollingTime = timeRolling(e);
  const sOps = singlePointOperations(e, singlePointTime);
  const rOps = rollingOperations(e, rollingTime);
  const sExtras = [
    { label: "Threading insert edges", perPartCents: singlePointTime.insertPerStudCents },
  ];
  const rExtras = [{ label: "Thread rolling die wear", perPartCents: rollingTime.diePerStudCents }];
  return {
    blankWeightLb: blankWeightLb(e),
    singlePointTime,
    rollingTime,
    singlePoint: { operations: sOps, extras: sExtras, breaks: priceThreadRoute(e, sOps, sExtras) },
    rolling: { operations: rOps, extras: rExtras, breaks: priceThreadRoute(e, rOps, rExtras) },
  };
}

/**
 * The smallest quantity, up to `max`, at which the rolled line total is below the single-point one,
 * or null when it never is.
 */
export function rollingFrom(e: ThreadRollingExample, max = 10_000): number | null {
  const r = priceThreadRollingExample(e);
  for (let q = 1; q <= max; q++) {
    const [a] = priceThreadRoute(e, r.singlePoint.operations, r.singlePoint.extras, [q]);
    const [b] = priceThreadRoute(e, r.rolling.operations, r.rolling.extras, [q]);
    if (a && b && b.totalCents < a.totalCents) return q;
  }
  return null;
}

/**
 * The made-up job on the page: a 1018 steel stud with a 1/2 in shoulder and a 3/8-16 thread 1 in
 * long on one end, turned from 9/16 in bar, zinc plated by a vendor, quoted at 25, 250 and 2,500 with
 * the thread single-pointed on the lathe and rolled. Every rate, speed, depth, revolution count, die
 * and insert price here is invented to show the arithmetic; labor markup is 0 because the shop rates
 * are taken to hold the margin already.
 */
export const EXAMPLE: ThreadRollingExample = {
  partName: "stud",
  quantities: [25, 250, 2500],
  threadCallout: "3/8-16 UNC-2A",
  majorDiaIn: 0.375,
  threadsPerInch: 16,
  threadLengthIn: 1,
  blank: { diameterIn: 0.5625, lengthIn: 2.625 },
  materialName: "1018 steel, cold drawn round bar",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 160,
  scrapBps: 1_000,
  materialMinimumCents: 5_000,
  turning: {
    label: "Turn the shoulder and the threaded end, chamfer, part off",
    machine: 0,
    setupMinutes: 40,
    cycleMinutesPerPart: 1.4,
  },
  inspection: {
    label: "Thread ring gauges go and no-go, pack",
    machine: 2,
    setupMinutes: 0,
    cycleMinutesPerPart: 0.3,
  },
  singlePoint: {
    machine: 0,
    setupMinutes: 10,
    sfm: 200,
    depthIn: 0.0383,
    infeedPerPassIn: 0.004,
    springPasses: 2,
    approachIn: 0.2,
    returnMinutesPerPass: 0.05,
    insertCents: 1_400,
    edgesPerInsert: 3,
    studsPerEdge: 150,
  },
  rolling: {
    machine: 1,
    setupMinutes: 60,
    blankDiaIn: 0.334,
    dieDiaIn: 6,
    dieRpm: 60,
    penetrationRevs: 12,
    dwellRevs: 3,
    infeedRetractMinutes: 0.05,
    handlingMinutes: 0.12,
    dieSetCents: 90_000,
    studsPerDieSet: 60_000,
  },
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Thread roller", hourlyRateCents: 8_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Zinc plate (outside vendor)",
  finishingPerPartCents: 12,
  finishingLotChargeCents: 9_500,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 15_000,
};
