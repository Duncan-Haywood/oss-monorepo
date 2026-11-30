// The arithmetic behind the /how-to-quote-cylindrical-grinding guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// part, quoted two ways:
//
// 1. Between centers (OD grinding on a face driver): the stock on the diameter halved to the stock
//    per side, split into roughing, finishing and spark-out passes at a radial infeed per pass; the
//    work's rpm from its surface speed and diameter; each pass's minutes from the ground length plus
//    the overtravel at the traverse (rpm × traverse per revolution, coarse roughing, fine finishing);
//    a share of each wheel dress; and the handling (load on the driver, gauge, unload).
// 2. Centerless throughfeed: the parts' feed through the wheels from the regulating wheel's diameter,
//    speed and tilt (π × D × rpm × sin(angle)); passes from the stock on the diameter at a removal
//    per pass, rough at a steeper tilt and finish at a shallower one; each pass's minutes a part from
//    the part's length at that feed; a share of each dress; a long setup (blade height, wheel angle,
//    truing, first pieces to size); and no center holes.
//
// Job Shop Quote does not compute either (it has no grinding model); the page says so. The price
// follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a round bar
// blank by the pound with a scrap allowance and a supplier minimum, one machine rate per operation,
// an outside heat treat with a lot minimum, markups and a line minimum.
// apps/jobshop-quote/test/unit/site-cylindrical-grinding-example.test.ts prices both routes with the
// real engine and checks every figure to the cent. Every input is made up for illustration (labelled
// so on the page), never presented as an industry figure. The one physical constant is the density
// of alloy steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface CylMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface CylOperation {
  label: string;
  /** Index into CylGrindingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface CentersSetup {
  machine: number;
  setupMinutes: number;
  /** Work surface speed, feet per minute. */
  workSfm: number;
  /** Radial infeed per pass, inches (the diameter comes down twice this). */
  roughInfeedIn: number;
  finishInfeedIn: number;
  /** Of the stock per side, how much is left for the finishing passes, inches. */
  finishStockPerSideIn: number;
  sparkOutPasses: number;
  /** Traverse per work revolution, inches: coarse roughing, fine finishing. */
  roughTraversePerRevIn: number;
  finishTraversePerRevIn: number;
  /** Extra travel past the ground length on each pass, inches in all. */
  overtravelIn: number;
  dressMinutes: number;
  partsPerDress: number;
  /** Load on the face driver, gauge, unload. */
  handlingMinutesPerPart: number;
}

export interface CenterlessSetup {
  machine: number;
  /** Blade height, wheel angle, truing both wheels, first pieces to size. */
  setupMinutes: number;
  regulatingWheelDiaIn: number;
  regulatingWheelRpm: number;
  /** Regulating wheel tilt, degrees: steeper feeds faster. */
  roughAngleDeg: number;
  finishAngleDeg: number;
  /** Diameter removed per pass, inches. */
  roughPerPassIn: number;
  finishPerPassIn: number;
  /** Of the stock on the diameter, how much is left for the finishing passes, inches. */
  finishStockIn: number;
  dressMinutes: number;
  partsPerDress: number;
  /** Feeding the chute and gauging, per part per pass. */
  handlingMinutesPerPartPerPass: number;
}

export interface CylGrindingExample {
  partName: string;
  quantities: number[];
  finishDiaIn: number;
  /** Ground length: the whole pin. */
  lengthIn: number;
  /** Stock left on the diameter by the lathe for the grinder, inches. */
  stockOnDiaIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Lathe work both routes share. */
  turning: CylOperation;
  /** Between centers only: a center hole in each end. */
  centerDrill: CylOperation;
  /** After the grinder, both routes. */
  inspection: CylOperation;
  centers: CentersSetup;
  centerless: CenterlessSetup;
  machines: CylMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface CylBreak {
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

export interface CentersTime {
  stockPerSideIn: number;
  roughPasses: number;
  finishPasses: number;
  sparkOutPasses: number;
  /** workSfm × 12 ÷ (π × diameter). */
  workRpm: number;
  roughTraverseInPerMin: number;
  finishTraverseInPerMin: number;
  roughMinutesPerPass: number;
  finishMinutesPerPass: number;
  roughMinutes: number;
  /** Finishing and spark-out passes. */
  finishMinutes: number;
  dressShareMinutes: number;
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
}

export interface CenterlessTime {
  roughPasses: number;
  finishPasses: number;
  /** π × regulating wheel diameter × rpm × sin(angle), inches a minute. */
  roughFeedInPerMin: number;
  finishFeedInPerMin: number;
  roughMinutesPerPass: number;
  finishMinutesPerPass: number;
  roughMinutes: number;
  finishMinutes: number;
  dressShareMinutes: number;
  minutesExact: number;
  minutes: number;
  /** Handling over every pass, rounded up to the hundredth. */
  handlingMinutes: number;
}

export interface CylRoute {
  operations: CylOperation[];
  breaks: CylBreak[];
  /** Grinder minutes a part: grinding plus handling. */
  grinderMinutes: number;
}

export interface CylResult {
  blankWeightLb: number;
  centersTime: CentersTime;
  centerlessTime: CenterlessTime;
  centers: CylRoute;
  centerless: CylRoute;
}

/** Alloy steel such as 4140, lb per cubic inch (about 7.85 g/cm³). */
export const ALLOY_STEEL_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** Whole passes: a fraction of one is still one, with a little float slack. */
const wholeUp = (x: number) => Math.ceil(x - 1e-9);
const sinDeg = (deg: number) => Math.sin((deg * Math.PI) / 180);

export function timeCenters(e: CylGrindingExample): CentersTime {
  const c = e.centers;
  const stockPerSideIn = e.stockOnDiaIn / 2;
  if (c.finishStockPerSideIn > stockPerSideIn)
    throw new Error("finish stock is part of the stock per side");
  if (
    c.roughInfeedIn <= 0 ||
    c.finishInfeedIn <= 0 ||
    c.roughTraversePerRevIn <= 0 ||
    c.finishTraversePerRevIn <= 0 ||
    c.workSfm <= 0 ||
    c.partsPerDress <= 0
  )
    throw new Error("infeeds, traverses, the work speed and parts per dress are above 0");
  const roughPasses = wholeUp((stockPerSideIn - c.finishStockPerSideIn) / c.roughInfeedIn);
  const finishPasses = wholeUp(c.finishStockPerSideIn / c.finishInfeedIn);
  const workRpm = (c.workSfm * 12) / (Math.PI * e.finishDiaIn);
  const roughTraverseInPerMin = workRpm * c.roughTraversePerRevIn;
  const finishTraverseInPerMin = workRpm * c.finishTraversePerRevIn;
  const stroke = e.lengthIn + c.overtravelIn;
  const roughMinutesPerPass = stroke / roughTraverseInPerMin;
  const finishMinutesPerPass = stroke / finishTraverseInPerMin;
  const roughMinutes = roughPasses * roughMinutesPerPass;
  const finishMinutes = (finishPasses + c.sparkOutPasses) * finishMinutesPerPass;
  const dressShareMinutes = c.dressMinutes / c.partsPerDress;
  const minutesExact = roughMinutes + finishMinutes + dressShareMinutes;
  return {
    stockPerSideIn,
    roughPasses,
    finishPasses,
    sparkOutPasses: c.sparkOutPasses,
    workRpm,
    roughTraverseInPerMin,
    finishTraverseInPerMin,
    roughMinutesPerPass,
    finishMinutesPerPass,
    roughMinutes,
    finishMinutes,
    dressShareMinutes,
    minutesExact,
    minutes: upToHundredth(minutesExact),
  };
}

export function timeCenterless(e: CylGrindingExample): CenterlessTime {
  const c = e.centerless;
  if (c.finishStockIn > e.stockOnDiaIn) throw new Error("finish stock is part of the stock");
  if (
    c.roughPerPassIn <= 0 ||
    c.finishPerPassIn <= 0 ||
    c.roughAngleDeg <= 0 ||
    c.finishAngleDeg <= 0 ||
    c.regulatingWheelRpm <= 0 ||
    c.partsPerDress <= 0
  )
    throw new Error("removals, angles, the wheel speed and parts per dress are above 0");
  const roughPasses = wholeUp((e.stockOnDiaIn - c.finishStockIn) / c.roughPerPassIn);
  const finishPasses = wholeUp(c.finishStockIn / c.finishPerPassIn);
  const around = Math.PI * c.regulatingWheelDiaIn * c.regulatingWheelRpm;
  const roughFeedInPerMin = around * sinDeg(c.roughAngleDeg);
  const finishFeedInPerMin = around * sinDeg(c.finishAngleDeg);
  const roughMinutesPerPass = e.lengthIn / roughFeedInPerMin;
  const finishMinutesPerPass = e.lengthIn / finishFeedInPerMin;
  const roughMinutes = roughPasses * roughMinutesPerPass;
  const finishMinutes = finishPasses * finishMinutesPerPass;
  const dressShareMinutes = c.dressMinutes / c.partsPerDress;
  const minutesExact = roughMinutes + finishMinutes + dressShareMinutes;
  return {
    roughPasses,
    finishPasses,
    roughFeedInPerMin,
    finishFeedInPerMin,
    roughMinutesPerPass,
    finishMinutesPerPass,
    roughMinutes,
    finishMinutes,
    dressShareMinutes,
    minutesExact,
    minutes: upToHundredth(minutesExact),
    handlingMinutes: upToHundredth((roughPasses + finishPasses) * c.handlingMinutesPerPartPerPass),
  };
}

export function blankWeightLb(e: CylGrindingExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

/** Prices one route's operations at every quantity, as the costing engine does. */
export function priceOperations(
  e: CylGrindingExample,
  operations: readonly CylOperation[],
  quantities: readonly number[] = e.quantities,
): CylBreak[] {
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
    const extrasCents = 0;
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps));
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

export function centersOperations(e: CylGrindingExample, t: CentersTime): CylOperation[] {
  const c = e.centers;
  return [
    e.turning,
    e.centerDrill,
    {
      label: "OD grind between centers: set up the face driver, load, gauge, unload",
      machine: c.machine,
      setupMinutes: c.setupMinutes,
      cycleMinutesPerPart: c.handlingMinutesPerPart,
    },
    {
      label: `OD grind: ${t.roughPasses} rough, ${t.finishPasses} finish, ${t.sparkOutPasses} spark-out passes and a dress share`,
      machine: c.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    },
    e.inspection,
  ];
}

export function centerlessOperations(e: CylGrindingExample, t: CenterlessTime): CylOperation[] {
  const c = e.centerless;
  return [
    e.turning,
    {
      label:
        "Centerless: set the blade and wheel angle, true the wheels, size the first pieces; feed and gauge",
      machine: c.machine,
      setupMinutes: c.setupMinutes,
      cycleMinutesPerPart: t.handlingMinutes,
    },
    {
      label: `Centerless throughfeed: ${t.roughPasses} rough and ${t.finishPasses} finish passes and a dress share`,
      machine: c.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    },
    e.inspection,
  ];
}

export function priceCylGrindingExample(e: CylGrindingExample): CylResult {
  const centersTime = timeCenters(e);
  const centerlessTime = timeCenterless(e);
  const cOps = centersOperations(e, centersTime);
  const lOps = centerlessOperations(e, centerlessTime);
  return {
    blankWeightLb: blankWeightLb(e),
    centersTime,
    centerlessTime,
    centers: {
      operations: cOps,
      breaks: priceOperations(e, cOps),
      grinderMinutes: e.centers.handlingMinutesPerPart + centersTime.minutes,
    },
    centerless: {
      operations: lOps,
      breaks: priceOperations(e, lOps),
      grinderMinutes: centerlessTime.handlingMinutes + centerlessTime.minutes,
    },
  };
}

/**
 * The smallest quantity, up to `max`, at which the centerless line total is below the
 * between-centers one, or null when it never is.
 */
export function centerlessFrom(e: CylGrindingExample, max = 5_000): number | null {
  const r = priceCylGrindingExample(e);
  for (let q = 1; q <= max; q++) {
    const [a] = priceOperations(e, r.centers.operations, [q]);
    const [b] = priceOperations(e, r.centerless.operations, [q]);
    if (a && b && b.totalCents < a.totalCents) return q;
  }
  return null;
}

/**
 * The made-up job on the page: a plain 4140 pin, 0.7500 ±0.0002 in across and 3 in long, turned from
 * bar leaving 0.010 in on the diameter, hardened by a vendor, then ground all over its length, quoted
 * at 10, 100 and 1,000 between centers and centerless. Every rate, feed, speed and price here is
 * invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: CylGrindingExample = {
  partName: "pin",
  quantities: [10, 100, 1000],
  finishDiaIn: 0.75,
  lengthIn: 3,
  stockOnDiaIn: 0.01,
  blank: { diameterIn: 0.875, lengthIn: 3.125 },
  materialName: "4140 steel, annealed round bar",
  densityLbPerIn3: ALLOY_STEEL_LB_PER_IN3,
  pricePerLbCents: 300,
  scrapBps: 1_000,
  materialMinimumCents: 7_500,
  turning: {
    label: "Turn the OD with grind stock, chamfer, part off",
    machine: 0,
    setupMinutes: 45,
    cycleMinutesPerPart: 1.6,
  },
  centerDrill: {
    label: "Center drill both ends",
    machine: 0,
    setupMinutes: 15,
    cycleMinutesPerPart: 0.6,
  },
  inspection: {
    label: "Gauge the diameter, pack",
    machine: 3,
    setupMinutes: 0,
    cycleMinutesPerPart: 0.4,
  },
  centers: {
    machine: 1,
    setupMinutes: 30,
    workSfm: 100,
    roughInfeedIn: 0.0005,
    finishInfeedIn: 0.0001,
    finishStockPerSideIn: 0.001,
    sparkOutPasses: 3,
    roughTraversePerRevIn: 0.5,
    finishTraversePerRevIn: 0.15,
    overtravelIn: 0.5,
    dressMinutes: 3,
    partsPerDress: 20,
    handlingMinutesPerPart: 1.5,
  },
  centerless: {
    machine: 2,
    setupMinutes: 90,
    regulatingWheelDiaIn: 8,
    regulatingWheelRpm: 30,
    roughAngleDeg: 3,
    finishAngleDeg: 1.5,
    roughPerPassIn: 0.003,
    finishPerPassIn: 0.001,
    finishStockIn: 0.002,
    dressMinutes: 5,
    partsPerDress: 200,
    handlingMinutesPerPartPerPass: 0.05,
  },
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Cylindrical grinder", hourlyRateCents: 9_000, setupRateCents: null },
    { name: "Centerless grinder", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Harden and temper (outside vendor)",
  finishingPerPartCents: 45,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};

/** The diameter callout on the example's drawing, as the app's tolerance check reads it. */
export const DIAMETER_CALLOUT = "0.7500 ±0.0002";
