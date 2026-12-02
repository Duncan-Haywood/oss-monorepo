// The arithmetic behind the /how-to-quote-tapping guide. The page prints a worked example whose figures
// come from here, so the prose, the tables and the tests cannot disagree. One made-up 17-4 stainless
// manifold block with a row of blind tapped holes, threaded two ways on the same machining center:
//
// 1. Rigid tapped: the quickest cycle a hole (the tap feeds one pitch a revolution in, reverses and
//    comes out faster), a cheap tool, but a tap that breaks in a blind hole in stainless usually
//    scraps the part after all its machining is done.
// 2. Thread milled: the cutter is smaller than the hole and orbits it on a helix, so the cycle a hole
//    is longer and the tool dearer, and the program wants proving out on a first hole, but a broken
//    thread mill comes out of the hole and the part is re-run (taken here as no scrap).
//
// Tap minutes a hole = depth ÷ (rpm × pitch) in + the same out at the spindle's retract multiple + a
// move to the hole and the spindle reverse. Thread mill minutes a hole = (the helix of one orbit +
// a lead-in and lead-out arc of half an orbit between them) ÷ the feed at the cutter's centre + the
// move to the hole, where the orbit's diameter is the thread's major diameter less the cutter's, the
// helix is √((π × orbit diameter)² + pitch²) and the centre feed is the edge feed (chip load × flutes
// × rpm) × orbit diameter ÷ major diameter. A multi-form thread mill as long as the thread cuts it in
// one orbit. A broken tap scraps the part, so the part's scrap chance = 1 − (1 − the chance a hole)^holes,
// typed as fallout in whole basis points, rounded up.
//
// Job Shop Quote does not compute any of this (it has no tapping or thread-milling model); the page says
// so. The price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a
// rectangular blank by the pound with a scrap allowance and a supplier minimum, one machine rate per
// operation, fallout priced on the parts started, the tool wear as a cost per part (an extra, marked up
// as a purchase), markups and a line minimum. The test
// apps/jobshop-quote/test/unit/site-tapping-example.test.ts prices both routes with the real engine and
// checks every figure to the cent. Every input is made up for illustration (labelled so on the page),
// never presented as an industry figure. The one physical constant is the density of stainless.

import { STAINLESS_LB_PER_IN3 } from "./passivation-example";
import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface TapMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface TapOperation {
  label: string;
  /** Index into TappingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface TapExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface RigidTap {
  rpm: number;
  /** The spindle comes out this many times faster than it went in. */
  retractMultiple: number;
  /** Rapid to the hole, spindle stop and reverse at the bottom, minutes a hole. */
  moveMinutesPerHole: number;
  /** Extra setup: tap holder, length offset, first hole gauged, minutes. */
  setupMinutes: number;
  /** One tap, cents (the shop's cost). */
  toolCents: number;
  /** Holes one tap threads before it is changed. */
  holesPerTool: number;
  /** Chance a tap breaks in a hole and scraps the part, as 1 in this many holes. */
  breakOneInHoles: number;
}

export interface ThreadMill {
  /** Cutting diameter of the thread mill, inches. */
  cutterIn: number;
  flutes: number;
  rpm: number;
  /** Chip load a flute at the cutting edge, inches. */
  chipLoadIn: number;
  /** Rapid to the hole, plunge to depth and back out, minutes a hole. */
  moveMinutesPerHole: number;
  /** Extra setup: load the program, prove the first hole with the gauges, set the diameter offset. */
  setupMinutes: number;
  toolCents: number;
  holesPerTool: number;
}

export interface TappingExample {
  partName: string;
  quantities: number[];
  /** What the drawing calls the thread. */
  threadLabel: string;
  majorIn: number;
  /** Pitch, inches (1 ÷ threads an inch). */
  pitchIn: number;
  threadDepthIn: number;
  holes: number;
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Both routes: mill the block, drill the ports and the tap drills, chamfer (machine 0). */
  machining: TapOperation;
  /** Both routes: deburr, gauge every thread go/no-go, pack. */
  finish: TapOperation;
  /** Index of the machine the threads are cut on. */
  threadMachine: number;
  /** Tool change in and out for the thread tool, minutes a part. */
  toolChangeMinutes: number;
  tap: RigidTap;
  mill: ThreadMill;
  machines: TapMachine[];
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface TapPlan {
  feedInPerMin: number;
  inMinutes: number;
  outMinutes: number;
  holeMinutes: number;
  minutesExact: number;
  /** Minutes a part, rounded up to the hundredth, as typed into the quote. */
  minutesPerPart: number;
  toolPerPartCents: number;
  /** Chance a part is scrapped by a broken tap. */
  partScrapChance: number;
  /** That chance as fallout, whole basis points rounded up, as typed into the quote. */
  falloutBps: number;
}

export interface MillPlan {
  orbitDiameterIn: number;
  orbitIn: number;
  helixIn: number;
  arcsIn: number;
  pathIn: number;
  edgeFeedInPerMin: number;
  centreFeedInPerMin: number;
  cutMinutes: number;
  holeMinutes: number;
  /** Orbits a single-profile mill would need over the thread depth. */
  singleProfileOrbits: number;
  minutesExact: number;
  minutesPerPart: number;
  toolPerPartCents: number;
}

export interface TapBreak {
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

export interface TapQuote {
  operations: TapOperation[];
  extras: TapExtra[];
  falloutBps: number;
  break: TapBreak;
}

export interface TappingResult {
  blankWeightLb: number;
  tap: TapPlan;
  mill: MillPlan;
  tapped: TapQuote[];
  milled: TapQuote[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function tapPlan(e: TappingExample): TapPlan {
  const t = e.tap;
  if (t.rpm <= 0 || t.retractMultiple <= 0 || e.pitchIn <= 0)
    throw new Error("the speed, the retract multiple and the pitch are above 0");
  if (t.holesPerTool <= 0 || t.breakOneInHoles < 1) throw new Error("a tap threads some holes");
  const feedInPerMin = t.rpm * e.pitchIn;
  const inMinutes = e.threadDepthIn / feedInPerMin;
  const outMinutes = inMinutes / t.retractMultiple;
  const holeMinutes = inMinutes + outMinutes + t.moveMinutesPerHole;
  const minutesExact = e.holes * holeMinutes + e.toolChangeMinutes;
  const partScrapChance = 1 - (1 - 1 / t.breakOneInHoles) ** e.holes;
  return {
    feedInPerMin,
    inMinutes,
    outMinutes,
    holeMinutes,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    toolPerPartCents: wholeAbove((t.toolCents * e.holes) / t.holesPerTool),
    partScrapChance,
    falloutBps: wholeAbove(partScrapChance * 10_000),
  };
}

export function millPlan(e: TappingExample): MillPlan {
  const m = e.mill;
  if (m.cutterIn <= 0 || m.cutterIn >= e.majorIn)
    throw new Error("the thread mill is smaller than the thread");
  if (m.rpm <= 0 || m.flutes <= 0 || m.chipLoadIn <= 0 || m.holesPerTool <= 0)
    throw new Error("the speed, flutes, chip load and tool life are above 0");
  const orbitDiameterIn = e.majorIn - m.cutterIn;
  const orbitIn = Math.PI * orbitDiameterIn;
  const helixIn = Math.hypot(orbitIn, e.pitchIn);
  const arcsIn = orbitIn / 2;
  const pathIn = helixIn + arcsIn;
  const edgeFeedInPerMin = m.chipLoadIn * m.flutes * m.rpm;
  const centreFeedInPerMin = (edgeFeedInPerMin * orbitDiameterIn) / e.majorIn;
  const cutMinutes = pathIn / centreFeedInPerMin;
  const holeMinutes = cutMinutes + m.moveMinutesPerHole;
  const minutesExact = e.holes * holeMinutes + e.toolChangeMinutes;
  return {
    orbitDiameterIn,
    orbitIn,
    helixIn,
    arcsIn,
    pathIn,
    edgeFeedInPerMin,
    centreFeedInPerMin,
    cutMinutes,
    holeMinutes,
    singleProfileOrbits: wholeAbove(e.threadDepthIn / e.pitchIn),
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    toolPerPartCents: wholeAbove((m.toolCents * e.holes) / m.holesPerTool),
  };
}

export function blankWeightLb(e: TappingExample): number {
  return e.blank.lengthIn * e.blank.widthIn * e.blank.thicknessIn * e.densityLbPerIn3;
}

/** The operations, bought items and fallout one route puts on the quote line. */
export function routeLines(
  e: TappingExample,
  milled: boolean,
): { operations: TapOperation[]; extras: TapExtra[]; falloutBps: number } {
  const operations: TapOperation[] = [e.machining];
  const holes = `${e.holes} × ${e.threadLabel}, ${e.threadDepthIn} in deep`;
  let extras: TapExtra[];
  let falloutBps: number;
  if (milled) {
    const m = millPlan(e);
    operations.push({
      label: `Thread mill ${holes}`,
      machine: e.threadMachine,
      setupMinutes: e.mill.setupMinutes,
      cycleMinutesPerPart: m.minutesPerPart,
    });
    extras = [{ label: "Thread mill wear", perPartCents: m.toolPerPartCents, lotCents: 0 }];
    falloutBps = 0;
  } else {
    const t = tapPlan(e);
    operations.push({
      label: `Rigid tap ${holes}`,
      machine: e.threadMachine,
      setupMinutes: e.tap.setupMinutes,
      cycleMinutesPerPart: t.minutesPerPart,
    });
    extras = [{ label: "Tap wear", perPartCents: t.toolPerPartCents, lotCents: 0 }];
    falloutBps = t.falloutBps;
  }
  operations.push(e.finish);
  return { operations, extras, falloutBps };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: TappingExample,
  operations: readonly TapOperation[],
  extras: readonly TapExtra[],
  falloutBps: number,
  quantity: number,
): TapBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const weight = blankWeightLb(e);
  const starts = startsFor(quantity, falloutBps);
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

export function quoteRoute(e: TappingExample, quantity: number, milled: boolean): TapQuote {
  const { operations, extras, falloutBps } = routeLines(e, milled);
  return {
    operations,
    extras,
    falloutBps,
    break: priceLines(e, operations, extras, falloutBps, quantity),
  };
}

export function priceTappingExample(e: TappingExample): TappingResult {
  return {
    blankWeightLb: blankWeightLb(e),
    tap: tapPlan(e),
    mill: millPlan(e),
    tapped: e.quantities.map((q) => quoteRoute(e, q, false)),
    milled: e.quantities.map((q) => quoteRoute(e, q, true)),
  };
}

/**
 * The same holes in a part with a different amount of other machining: the shortest machining cycle,
 * in whole minutes up to `max`, at which thread milling gives a lower line total than tapping at
 * `quantity`, or null when it never does. A part with more machining in it costs more to scrap.
 */
export function threadMillPaysFromMinutes(
  e: TappingExample,
  quantity: number,
  max = 600,
): number | null {
  for (let minutes = 1; minutes <= max; minutes++) {
    const at: TappingExample = {
      ...e,
      machining: { ...e.machining, cycleMinutesPerPart: minutes },
    };
    if (
      quoteRoute(at, quantity, true).break.totalCents <
      quoteRoute(at, quantity, false).break.totalCents
    )
      return minutes;
  }
  return null;
}

/**
 * The smallest quantity from which tapping gives a lower line total than thread milling at every
 * quantity up to `max`, or null when it does not hold up to `max`. Below it the winner can flip back
 * and forth: each whole spare part started to cover the tap fallout lands on a few quantities at once.
 */
export function tapPaysFrom(e: TappingExample, max = 1_000): number | null {
  let from: number | null = null;
  for (let q = max; q >= 1; q--) {
    if (quoteRoute(e, q, false).break.totalCents < quoteRoute(e, q, true).break.totalCents)
      from = q;
    else break;
  }
  return from;
}

/**
 * The made-up job on the page: a 17-4 stainless manifold block, milled from plate, with blind tapped
 * holes on its faces, rigid tapped or thread milled on the same machining center, then deburred,
 * gauged and packed, quoted at three quantities. Every rate, speed, feed, time, tool price, tool life
 * and breakage chance here is invented to show the arithmetic; labor markup is 0 because the shop
 * rates are taken to hold the margin already.
 */
export const EXAMPLE: TappingExample = {
  partName: "block",
  quantities: [10, 100, 500],
  threadLabel: "1/4-20 UNC-2B",
  majorIn: 0.25,
  pitchIn: 1 / 20,
  threadDepthIn: 0.5,
  holes: 24,
  blank: { lengthIn: 4.125, widthIn: 3.125, thicknessIn: 2.125 },
  materialName: "17-4 PH stainless plate (condition A)",
  densityLbPerIn3: STAINLESS_LB_PER_IN3,
  pricePerLbCents: 600,
  scrapBps: 1_000,
  materialMinimumCents: 10_000,
  machining: {
    label: "Mill the block six sides, drill the ports and the #7 tap drills, chamfer the holes",
    machine: 0,
    setupMinutes: 90,
    cycleMinutesPerPart: 40,
  },
  finish: {
    label: "Deburr, gauge every thread go/no-go, pack",
    machine: 1,
    setupMinutes: 0,
    cycleMinutesPerPart: 4,
  },
  threadMachine: 0,
  toolChangeMinutes: 0.1,
  tap: {
    rpm: 300,
    retractMultiple: 2,
    moveMinutesPerHole: 0.05,
    setupMinutes: 5,
    toolCents: 2_400,
    holesPerTool: 250,
    breakOneInHoles: 2_000,
  },
  mill: {
    cutterIn: 0.18,
    flutes: 3,
    rpm: 5_000,
    chipLoadIn: 0.0006,
    moveMinutesPerHole: 0.05,
    setupMinutes: 25,
    toolCents: 12_000,
    holesPerTool: 2_000,
  },
  machines: [
    { name: "Vertical machining center", hourlyRateCents: 11_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 25_000,
};
