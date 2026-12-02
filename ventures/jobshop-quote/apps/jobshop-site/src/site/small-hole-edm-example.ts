// The arithmetic behind the /how-to-quote-small-hole-edm guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up hardened
// D2 guide plate with eight small through holes, put in two ways after heat treat:
//
// 1. Burned in house on a small-hole EDM (a "hole popper"): a short setup, the shop's own machine rate,
//    and a brass tube electrode that wears as it burns, so it is a bought cost by the inch of hole.
// 2. Sent out to an EDM shop: a price a hole, the vendor's lot minimum and freight both ways, marked
//    up as an outside service, with the days it adds.
//
// Hole popper minutes a part = load and unload + holes × (position and touch off + (depth + the
// breakthrough allowance) ÷ the burn rate). Electrode a part = holes × (depth + breakthrough) × the
// wear ratio (inches of tube lost an inch burned) × the tube's price ÷ the usable inches of one tube,
// rounded up to the cent. Sent out a part = holes × the vendor's price a hole, at least its lot minimum.
//
// Job Shop Quote does not compute any of this (it has no EDM burn model); the page says so. The price
// follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a plate bought
// cut and ground at a price a piece, one machine rate per operation, heat treat and the sent-out holes
// as outside services (per part × parts, at least the lot charge), the electrode and the freight as
// bought extras, markups and a line minimum. The test
// apps/jobshop-quote/test/unit/site-small-hole-edm-example.test.ts prices both routes with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so on
// the page), never presented as an industry figure.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface EdmMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface EdmOperation {
  label: string;
  /** Index into SmallHoleEdmExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface EdmFinishing {
  id: string;
  name: string;
  perPartCents: number;
  lotChargeCents: number;
  outsideService: boolean;
}

export interface EdmExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface HolePopper {
  machine: number;
  /** Load the plate, indicate it, unload, minutes a part. */
  loadMinutes: number;
  /** Move to the hole, touch off, start the flush, minutes a hole. */
  positionMinutesPerHole: number;
  /** Burn rate through this material with this tube, inches a minute. */
  burnInPerMin: number;
  /** Extra burn past the far face so the hole is open its full size, inches. */
  breakthroughIn: number;
  /** Inches of tube lost for every inch burned. */
  wearRatio: number;
  /** One brass tube electrode, cents (the shop's cost). */
  tubeCents: number;
  /** The inches of one tube that can burn before the stub left in the chuck is thrown away. */
  usableTubeIn: number;
  /** Fit the guide and the tube, set the flush, load the hole list, burn and check a first hole. */
  setupMinutes: number;
}

export interface EdmVendor {
  /** The EDM shop's price a hole, cents. */
  perHoleCents: number;
  /** The EDM shop's minimum a lot, cents. */
  lotMinimumCents: number;
  /** Freight both ways, a lot, cents (bought, marked up as a purchase). */
  freightLotCents: number;
  /** Working days it adds to the lead time. */
  addsDays: number;
}

export interface SmallHoleEdmExample {
  partName: string;
  quantities: number[];
  holes: number;
  holeIn: number;
  depthIn: number;
  materialName: string;
  /** The plate bought cut and ground, a piece. */
  stockPriceCents: number;
  /** Both routes, before heat treat: square, mill the pockets and bolt holes, tap. */
  milling: EdmOperation;
  /** Both routes, sent out after milling. */
  heatTreat: EdmFinishing;
  /** Both routes, after heat treat: grind both faces flat and parallel. */
  grinding: EdmOperation;
  /** Both routes: deburr, check every hole with a pin gauge, pack. */
  finish: EdmOperation;
  popper: HolePopper;
  vendor: EdmVendor;
  machines: EdmMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface PopperPlan {
  /** Burn length a hole: depth + breakthrough, inches. */
  burnIn: number;
  burnMinutesPerHole: number;
  minutesPerHole: number;
  minutesExact: number;
  /** Minutes a part, rounded up to the hundredth, as typed into the quote. */
  minutesPerPart: number;
  /** Inches of tube lost a part. */
  tubeInPerPart: number;
  /** Electrode a part, whole cents rounded up, as typed into the quote. */
  electrodePerPartCents: number;
}

export interface EdmBreak {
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

export interface EdmQuote {
  operations: EdmOperation[];
  finishing: EdmFinishing[];
  extras: EdmExtra[];
  break: EdmBreak;
}

export interface SmallHoleEdmResult {
  depthToDiameter: number;
  popper: PopperPlan;
  /** The sent-out holes as a finishing op on the rate card. */
  sentOut: EdmFinishing;
  inHouse: EdmQuote[];
  outside: EdmQuote[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function popperPlan(e: SmallHoleEdmExample): PopperPlan {
  const p = e.popper;
  if (e.holes < 1 || !Number.isInteger(e.holes)) throw new Error("whole numbers of holes");
  if (p.burnInPerMin <= 0) throw new Error("the burn rate is above 0");
  if (p.usableTubeIn <= 0) throw new Error("a tube burns some length");
  const burnIn = e.depthIn + p.breakthroughIn;
  const burnMinutesPerHole = burnIn / p.burnInPerMin;
  const minutesPerHole = p.positionMinutesPerHole + burnMinutesPerHole;
  const minutesExact = p.loadMinutes + e.holes * minutesPerHole;
  const tubeInPerPart = e.holes * burnIn * p.wearRatio;
  return {
    burnIn,
    burnMinutesPerHole,
    minutesPerHole,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    tubeInPerPart,
    electrodePerPartCents: wholeAbove((p.tubeCents * tubeInPerPart) / p.usableTubeIn),
  };
}

export function sentOutOp(e: SmallHoleEdmExample): EdmFinishing {
  return {
    id: "edm-out",
    name: `Small-hole EDM, ${e.holes} holes, sent out`,
    perPartCents: e.holes * e.vendor.perHoleCents,
    lotChargeCents: e.vendor.lotMinimumCents,
    outsideService: true,
  };
}

/** The operations, outside services and bought items one route puts on the quote line. */
export function routeLines(
  e: SmallHoleEdmExample,
  inHouse: boolean,
): { operations: EdmOperation[]; finishing: EdmFinishing[]; extras: EdmExtra[] } {
  const operations: EdmOperation[] = [e.milling, e.grinding];
  const finishing: EdmFinishing[] = [e.heatTreat];
  const extras: EdmExtra[] = [];
  if (inHouse) {
    const p = popperPlan(e);
    operations.push({
      label: `EDM ${e.holes} holes, ${e.holeIn} in, through ${e.depthIn} in`,
      machine: e.popper.machine,
      setupMinutes: e.popper.setupMinutes,
      cycleMinutesPerPart: p.minutesPerPart,
    });
    extras.push({
      label: "Brass tube electrode",
      perPartCents: p.electrodePerPartCents,
      lotCents: 0,
    });
  } else {
    finishing.push(sentOutOp(e));
    extras.push({
      label: "Freight to the EDM shop and back",
      perPartCents: 0,
      lotCents: e.vendor.freightLotCents,
    });
  }
  operations.push(e.finish);
  return { operations, finishing, extras };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: SmallHoleEdmExample,
  operations: readonly EdmOperation[],
  finishing: readonly EdmFinishing[],
  extras: readonly EdmExtra[],
  quantity: number,
): EdmBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const starts = startsFor(quantity, e.falloutBps);
  const materialCents = starts * e.stockPriceCents;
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
  let outsideCents = 0;
  let inHouseFinishCents = 0;
  for (const f of finishing) {
    const c = Math.max(f.perPartCents * starts, f.lotChargeCents);
    if (f.outsideService) outsideCents += c;
    else inHouseFinishCents += c;
  }
  const finishingCents = outsideCents + inHouseFinishCents;
  const extrasCents = extras.reduce((t, x) => t + x.perPartCents * quantity + x.lotCents, 0);
  const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
  const markupCents =
    roundCents(materialCents * pct(e.materialMarkupBps)) +
    roundCents((setupCents + runCents + inHouseFinishCents) * pct(e.laborMarkupBps)) +
    roundCents(outsideCents * pct(e.outsideServiceMarkupBps)) +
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

export function quoteRoute(e: SmallHoleEdmExample, quantity: number, inHouse: boolean): EdmQuote {
  const { operations, finishing, extras } = routeLines(e, inHouse);
  return {
    operations,
    finishing,
    extras,
    break: priceLines(e, operations, finishing, extras, quantity),
  };
}

export function priceSmallHoleEdmExample(e: SmallHoleEdmExample): SmallHoleEdmResult {
  return {
    depthToDiameter: e.depthIn / e.holeIn,
    popper: popperPlan(e),
    sentOut: sentOutOp(e),
    inHouse: e.quantities.map((q) => quoteRoute(e, q, true)),
    outside: e.quantities.map((q) => quoteRoute(e, q, false)),
  };
}

/**
 * The smallest quantity, up to `max`, at which sending the holes out gives a lower line total than
 * burning them in house, or null when it never does.
 */
export function sendingOutPaysFrom(e: SmallHoleEdmExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, false).break.totalCents < quoteRoute(e, q, true).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: a D2 guide plate, bought cut and ground, milled soft, heat treated
 * (sent out), ground flat, then eight 0.04 in holes put through its 0.75 in thickness, in house on a
 * hole popper or sent to an EDM shop, deburred, pin gauged and packed, quoted at 5, 25 and 100. Every
 * rate, burn rate, wear ratio, time, tube price, vendor price and minimum here is invented to show the
 * arithmetic; labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: SmallHoleEdmExample = {
  partName: "plate",
  quantities: [5, 25, 100],
  holes: 8,
  holeIn: 0.04,
  depthIn: 0.75,
  materialName: "D2 tool steel",
  stockPriceCents: 2_800,
  milling: {
    label: "Mill the plate soft: square, pockets, bolt holes, tap",
    machine: 0,
    setupMinutes: 60,
    cycleMinutesPerPart: 18,
  },
  heatTreat: {
    id: "ht",
    name: "Harden and temper, sent out",
    perPartCents: 900,
    lotChargeCents: 15_000,
    outsideService: true,
  },
  grinding: {
    label: "Grind both faces flat and parallel after heat treat",
    machine: 1,
    setupMinutes: 20,
    cycleMinutesPerPart: 6,
  },
  finish: {
    label: "Deburr, check every hole with a pin gauge, pack",
    machine: 3,
    setupMinutes: 0,
    cycleMinutesPerPart: 3,
  },
  popper: {
    machine: 2,
    loadMinutes: 2,
    positionMinutesPerHole: 0.1,
    burnInPerMin: 0.5,
    breakthroughIn: 0.05,
    wearRatio: 0.6,
    tubeCents: 300,
    usableTubeIn: 10,
    setupMinutes: 30,
  },
  vendor: {
    perHoleCents: 190,
    lotMinimumCents: 25_000,
    freightLotCents: 6_000,
    addsDays: 4,
  },
  machines: [
    { name: "CNC mill", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Surface grinder", hourlyRateCents: 8_000, setupRateCents: null },
    { name: "Small-hole EDM", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};
