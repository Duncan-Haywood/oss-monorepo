// The arithmetic behind the /how-to-quote-gun-drilling guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up 4140
// shaft with a long through hole down its center, drilled two ways:
//
// 1. Peck drilled on the CNC lathe with an extra-long twist drill: no special machine and a short
//    setup, but the drill comes all the way out to clear chips at every peck, so the rapid travel
//    grows with the square of the depth and the lathe spends most of the cycle not cutting.
// 2. Gun drilled on a gun drilling machine: one pass, chips flushed out by the coolant through the
//    drill, no pecks, but a long setup (guide bushing, whip supports, coolant pressure, a first hole
//    checked for drift) and a dearer tool.
//
// Peck minutes = depth ÷ (feed a rev × rpm) + the rapid travel ÷ the rapid rate + a dwell a peck.
// With a full retract the tool goes back to the top after each peck and rapids down to where it was
// before the next, so the rapid travel = Σ (depth reached at each peck) + Σ (depth before each later
// peck). Gun drill minutes = load + (depth + the entry into the bushing) ÷ the penetration rate +
// depth ÷ the retract rate. Tool wear a part = the tool's price × the depth drilled ÷ the inches a tool
// drills over its life (regrinds included), rounded up to the cent.
//
// Job Shop Quote does not compute any of this (it has no drilling-cycle model); the page says so. The
// price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a round bar
// blank by the pound with a scrap allowance and a supplier minimum, one machine rate per operation,
// the tool wear as a cost per part (an extra, marked up as a purchase), markups and a line minimum.
// The test apps/jobshop-quote/test/unit/site-gun-drilling-example.test.ts prices both routes with the
// real engine and checks every figure to the cent. Every input is made up for illustration (labelled
// so on the page), never presented as an industry figure. The one physical constant is the density of
// carbon steel.

import { CARBON_STEEL_LB_PER_IN3 } from "./broaching-example";
import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface DrillMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface DrillOperation {
  label: string;
  /** Index into GunDrillingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface DrillExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface PeckDrill {
  machine: number;
  rpm: number;
  /** Feed a revolution, inches. */
  feedInPerRev: number;
  /** Depth of each peck, inches. */
  peckIn: number;
  /** Rapid traverse in and out of the hole, inches a minute. */
  rapidInPerMin: number;
  /** Pause at the top of each peck while the chips clear, minutes. */
  dwellMinutesPerPeck: number;
  /** Load the long drill and its holder, set its length, drill and check a first hole. */
  setupMinutes: number;
  /** One extra-long drill, cents (the shop's cost). */
  toolCents: number;
  /** Inches of hole one drill makes, regrinds included, before it is scrapped. */
  inchesPerTool: number;
}

export interface GunDrill {
  machine: number;
  /** Penetration rate, inches a minute. */
  penetrationInPerMin: number;
  /** Travel through the guide bushing before the drill cuts, inches. */
  entryIn: number;
  /** Withdraw rate, inches a minute. */
  retractInPerMin: number;
  /** Load the shaft, clamp, start the coolant, unload, minutes. */
  loadMinutes: number;
  /** Set the bushing and whip supports, the coolant pressure, drill and check a first hole for drift. */
  setupMinutes: number;
  /** One gun drill, cents (the shop's cost). */
  toolCents: number;
  /** Inches of hole one gun drill makes, regrinds included, before it is scrapped. */
  inchesPerTool: number;
}

export interface GunDrillingExample {
  partName: string;
  quantities: number[];
  holeIn: number;
  depthIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Both routes: face both ends, turn the outside, chamfer, part off. */
  turning: DrillOperation;
  /** Both routes: deburr the hole ends, blow out the chips, check runout at the far end, pack. */
  finish: DrillOperation;
  peck: PeckDrill;
  gun: GunDrill;
  machines: DrillMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface PeckPlan {
  pecks: number;
  cutMinutes: number;
  /** Rapid travel out and back in over every peck, inches. */
  rapidTravelIn: number;
  rapidMinutes: number;
  dwellMinutes: number;
  minutesExact: number;
  /** Minutes a part, rounded up to the hundredth, as typed into the quote. */
  minutesPerPart: number;
  /** Drill wear a part, whole cents rounded up, as typed into the quote. */
  toolPerPartCents: number;
}

export interface GunPlan {
  cutMinutes: number;
  retractMinutes: number;
  minutesExact: number;
  minutesPerPart: number;
  toolPerPartCents: number;
}

export interface DrillBreak {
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

export interface DrillQuote {
  operations: DrillOperation[];
  extras: DrillExtra[];
  break: DrillBreak;
}

export interface GunDrillingResult {
  blankWeightLb: number;
  depthToDiameter: number;
  peck: PeckPlan;
  gun: GunPlan;
  pecked: DrillQuote[];
  gunDrilled: DrillQuote[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

/** Rapid travel of a full-retract peck cycle: out from each peck's depth, back down to the last one. */
export function peckRapidTravelIn(
  depthIn: number,
  peckIn: number,
): { pecks: number; travelIn: number } {
  if (depthIn <= 0 || peckIn <= 0) throw new Error("the depth and the peck are above 0");
  const pecks = wholeAbove(depthIn / peckIn);
  let travelIn = 0;
  for (let k = 1; k <= pecks; k++) {
    travelIn += Math.min(k * peckIn, depthIn); // out to the top
    if (k > 1) travelIn += (k - 1) * peckIn; // back down to where the last peck stopped
  }
  return { pecks, travelIn };
}

export function peckPlan(e: GunDrillingExample): PeckPlan {
  const p = e.peck;
  if (p.rpm <= 0 || p.feedInPerRev <= 0 || p.rapidInPerMin <= 0)
    throw new Error("the speed, feed and rapid are above 0");
  if (p.inchesPerTool <= 0) throw new Error("a drill makes some hole");
  const { pecks, travelIn } = peckRapidTravelIn(e.depthIn, p.peckIn);
  const cutMinutes = e.depthIn / (p.feedInPerRev * p.rpm);
  const rapidMinutes = travelIn / p.rapidInPerMin;
  const dwellMinutes = pecks * p.dwellMinutesPerPeck;
  const minutesExact = cutMinutes + rapidMinutes + dwellMinutes;
  return {
    pecks,
    cutMinutes,
    rapidTravelIn: travelIn,
    rapidMinutes,
    dwellMinutes,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    toolPerPartCents: wholeAbove((p.toolCents * e.depthIn) / p.inchesPerTool),
  };
}

export function gunPlan(e: GunDrillingExample): GunPlan {
  const g = e.gun;
  if (g.penetrationInPerMin <= 0 || g.retractInPerMin <= 0)
    throw new Error("the penetration and retract rates are above 0");
  if (g.inchesPerTool <= 0) throw new Error("a gun drill makes some hole");
  const cutMinutes = (e.depthIn + g.entryIn) / g.penetrationInPerMin;
  const retractMinutes = e.depthIn / g.retractInPerMin;
  const minutesExact = g.loadMinutes + cutMinutes + retractMinutes;
  return {
    cutMinutes,
    retractMinutes,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    toolPerPartCents: wholeAbove((g.toolCents * e.depthIn) / g.inchesPerTool),
  };
}

export function blankWeightLb(e: GunDrillingExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

/** The operations and bought items one route puts on the quote line. */
export function routeLines(
  e: GunDrillingExample,
  gunDrilled: boolean,
): { operations: DrillOperation[]; extras: DrillExtra[] } {
  const operations: DrillOperation[] = [e.turning];
  let extras: DrillExtra[];
  if (gunDrilled) {
    const g = gunPlan(e);
    operations.push({
      label: `Gun drill the ${e.holeIn} in hole through, ${e.depthIn} in deep`,
      machine: e.gun.machine,
      setupMinutes: e.gun.setupMinutes,
      cycleMinutesPerPart: g.minutesPerPart,
    });
    extras = [{ label: "Gun drill wear", perPartCents: g.toolPerPartCents, lotCents: 0 }];
  } else {
    const p = peckPlan(e);
    operations.push({
      label: `Peck drill the ${e.holeIn} in hole through, ${e.depthIn} in deep, ${p.pecks} pecks`,
      machine: e.peck.machine,
      setupMinutes: e.peck.setupMinutes,
      cycleMinutesPerPart: p.minutesPerPart,
    });
    extras = [{ label: "Extra-long drill wear", perPartCents: p.toolPerPartCents, lotCents: 0 }];
  }
  operations.push(e.finish);
  return { operations, extras };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: GunDrillingExample,
  operations: readonly DrillOperation[],
  extras: readonly DrillExtra[],
  quantity: number,
): DrillBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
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

export function quoteRoute(
  e: GunDrillingExample,
  quantity: number,
  gunDrilled: boolean,
): DrillQuote {
  const { operations, extras } = routeLines(e, gunDrilled);
  return { operations, extras, break: priceLines(e, operations, extras, quantity) };
}

export function priceGunDrillingExample(e: GunDrillingExample): GunDrillingResult {
  return {
    blankWeightLb: blankWeightLb(e),
    depthToDiameter: e.depthIn / e.holeIn,
    peck: peckPlan(e),
    gun: gunPlan(e),
    pecked: e.quantities.map((q) => quoteRoute(e, q, false)),
    gunDrilled: e.quantities.map((q) => quoteRoute(e, q, true)),
  };
}

/**
 * The smallest quantity, up to `max`, at which gun drilling gives a lower line total than peck
 * drilling on the lathe, or null when it never does.
 */
export function gunDrillPaysFrom(e: GunDrillingExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, true).break.totalCents < quoteRoute(e, q, false).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: a 4140 steel shaft, 1.25 in across and 8 in long, with a 0.375 in hole
 * through its length, turned from bar, the hole peck drilled on the lathe or gun drilled, deburred,
 * checked and packed, quoted at 10, 100 and 500. Every rate, speed, feed, peck, time and tool price
 * here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold
 * the margin already.
 */
export const EXAMPLE: GunDrillingExample = {
  partName: "shaft",
  quantities: [10, 100, 500],
  holeIn: 0.375,
  depthIn: 8,
  blank: { diameterIn: 1.25, lengthIn: 8.125 },
  materialName: "4140 pre-hardened round bar",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 250,
  scrapBps: 1_000,
  materialMinimumCents: 6_000,
  turning: {
    label: "Turn the shaft: face both ends, turn the outside, chamfer, part off",
    machine: 0,
    setupMinutes: 45,
    cycleMinutesPerPart: 6,
  },
  finish: {
    label: "Deburr the hole ends, blow out the chips, check runout at the far end, pack",
    machine: 2,
    setupMinutes: 0,
    cycleMinutesPerPart: 1.5,
  },
  peck: {
    machine: 0,
    rpm: 1_200,
    feedInPerRev: 0.003,
    peckIn: 0.25,
    rapidInPerMin: 200,
    dwellMinutesPerPeck: 0.02,
    setupMinutes: 15,
    toolCents: 6_000,
    inchesPerTool: 200,
  },
  gun: {
    machine: 1,
    penetrationInPerMin: 4,
    entryIn: 0.25,
    retractInPerMin: 100,
    loadMinutes: 1,
    setupMinutes: 60,
    toolCents: 40_000,
    inchesPerTool: 2_000,
  },
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Gun drilling machine", hourlyRateCents: 11_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 20_000,
};
