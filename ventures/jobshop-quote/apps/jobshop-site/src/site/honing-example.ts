// The arithmetic behind the /how-to-quote-honing guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up steel
// sleeve whose bore is honed to size and finish, the bore left for the hone two ways:
//
// 1. Bored on the lathe and handed to the hone with a generous stock on diameter, so the hone takes
//    the bore to size: no extra lathe work, but minutes on the hone and stone worn on every sleeve.
// 2. Finish-bored on the lathe first (one more pass with a finish boring bar, its own setup to prove
//    the size), so the hone only takes a little off: lathe minutes added, hone minutes and stone
//    saved on every sleeve.
//
// Hone minutes = load and gauge + stock on diameter ÷ the removal rate (diameter a minute) +
// spark-out (strokes with no feed, for the finish). Stone wear a sleeve = the stone set's price × the
// stock this sleeve removes ÷ the stock a set removes before it is used up, rounded up to the cent.
// The finish-bore pass = (bore length + clearance) ÷ the feed in inches a minute + a retract.
//
// Job Shop Quote does not compute any of this (it has no honing model); the page says so. The price
// follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a round bar
// blank by the pound with a scrap allowance and a supplier minimum, one machine rate per operation,
// the stone wear as a cost per sleeve (an extra, marked up as a purchase), markups and a line minimum.
// The test apps/jobshop-quote/test/unit/site-honing-example.test.ts prices both routes with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so on
// the page), never presented as an industry figure. The one physical constant is the density of
// carbon steel.

import { CARBON_STEEL_LB_PER_IN3 } from "./broaching-example";
import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface HoneMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface HoneOperation {
  label: string;
  /** Index into HoningExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface HoneExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface Hone {
  machine: number;
  /** Diameter the hone takes off a minute, inches. */
  removalInPerMin: number;
  /** Strokes with no feed at the end, for the finish and the size, minutes. */
  sparkOutMinutes: number;
  /** Put the sleeve on the mandrel, take it off, air gauge the bore, minutes. */
  loadGaugeMinutes: number;
  /** Set the mandrel and stones, the stroke length and the size; hone and gauge a first bore. */
  setupMinutes: number;
  /** One set of stones, cents (the shop's cost). */
  stoneSetCents: number;
  /** Stock on diameter a set of stones removes, summed over every bore, before it is used up, inches. */
  stockPerStoneSetIn: number;
}

export interface FinishBore {
  machine: number;
  /** Travel before the bar cuts, inches. */
  clearanceIn: number;
  /** Feed along the bore, inches a minute. */
  feedInPerMin: number;
  /** Back out of the bore, minutes. */
  retractMinutes: number;
  /** Load the finish bar, set its size, bore and measure a first sleeve. */
  setupMinutes: number;
}

export interface HoningExample {
  partName: string;
  quantities: number[];
  boreLengthIn: number;
  boreIn: number;
  /** Total size band on the bore, inches (shown on the page only). */
  boreToleranceIn: number;
  blank: { diameterIn: number; lengthIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Both routes: face, turn, drill, rough and semi-finish bore, chamfer, part off. */
  turning: HoneOperation;
  /** Both routes: wash out the honing oil, deburr, pack. */
  wash: HoneOperation;
  finishBore: FinishBore;
  hone: Hone;
  /** Stock on diameter left for the hone after semi-finish boring only (route 1), inches. */
  boredStockIn: number;
  /** Stock on diameter left for the hone after finish boring (route 2), inches. */
  finishBoredStockIn: number;
  machines: HoneMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface HonePlan {
  stockIn: number;
  removalMinutes: number;
  minutesExact: number;
  /** Minutes a sleeve, rounded up to the hundredth, as typed into the quote. */
  minutesPerPart: number;
  /** Stone wear a sleeve, whole cents rounded up, as typed into the quote. */
  stonePerPartCents: number;
}

export interface FinishBorePlan {
  passLengthIn: number;
  minutesExact: number;
  minutesPerPart: number;
}

export interface HoneBreak {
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

export interface HoneQuote {
  operations: HoneOperation[];
  extras: HoneExtra[];
  break: HoneBreak;
}

export interface HoningResult {
  blankWeightLb: number;
  /** Route 1: the hone takes the bored stock. */
  honeBored: HonePlan;
  /** Route 2: the finish-bore pass, then the hone takes the finish-bored stock. */
  finishBore: FinishBorePlan;
  honeFinishBored: HonePlan;
  bored: HoneQuote[];
  finishBored: HoneQuote[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function honePlan(e: HoningExample, stockIn: number): HonePlan {
  const h = e.hone;
  if (stockIn <= 0) throw new Error("the stock left for the hone is above 0");
  if (h.removalInPerMin <= 0) throw new Error("the removal rate is above 0");
  if (h.stoneSetCents < 0 || h.stockPerStoneSetIn <= 0)
    throw new Error("a stone set has a price and removes some stock");
  const removalMinutes = stockIn / h.removalInPerMin;
  const minutesExact = h.loadGaugeMinutes + removalMinutes + h.sparkOutMinutes;
  return {
    stockIn,
    removalMinutes,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    stonePerPartCents: wholeAbove((h.stoneSetCents * stockIn) / h.stockPerStoneSetIn),
  };
}

export function finishBorePlan(e: HoningExample): FinishBorePlan {
  const f = e.finishBore;
  if (f.feedInPerMin <= 0) throw new Error("the finish-bore feed is above 0");
  const passLengthIn = f.clearanceIn + e.boreLengthIn;
  const minutesExact = passLengthIn / f.feedInPerMin + f.retractMinutes;
  return { passLengthIn, minutesExact, minutesPerPart: upToHundredth(minutesExact) };
}

export function blankWeightLb(e: HoningExample): number {
  return Math.PI * (e.blank.diameterIn / 2) ** 2 * e.blank.lengthIn * e.densityLbPerIn3;
}

/** The operations and bought items one route puts on the quote line. */
export function routeLines(
  e: HoningExample,
  finishBored: boolean,
): { operations: HoneOperation[]; extras: HoneExtra[] } {
  const stock = finishBored ? e.finishBoredStockIn : e.boredStockIn;
  const hone = honePlan(e, stock);
  const operations: HoneOperation[] = [e.turning];
  if (finishBored) {
    const fb = finishBorePlan(e);
    operations.push({
      label: `Finish-bore to ${stock} in under size for the hone`,
      machine: e.finishBore.machine,
      setupMinutes: e.finishBore.setupMinutes,
      cycleMinutesPerPart: fb.minutesPerPart,
    });
  }
  operations.push(
    {
      label: `Hone the bore to size, ${stock} in off the diameter`,
      machine: e.hone.machine,
      setupMinutes: e.hone.setupMinutes,
      cycleMinutesPerPart: hone.minutesPerPart,
    },
    e.wash,
  );
  return {
    operations,
    extras: [{ label: "Honing stone wear", perPartCents: hone.stonePerPartCents, lotCents: 0 }],
  };
}

/** Prices one route's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: HoningExample,
  operations: readonly HoneOperation[],
  extras: readonly HoneExtra[],
  quantity: number,
): HoneBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of sleeves");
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

export function quoteRoute(e: HoningExample, quantity: number, finishBored: boolean): HoneQuote {
  const { operations, extras } = routeLines(e, finishBored);
  return { operations, extras, break: priceLines(e, operations, extras, quantity) };
}

export function priceHoningExample(e: HoningExample): HoningResult {
  return {
    blankWeightLb: blankWeightLb(e),
    honeBored: honePlan(e, e.boredStockIn),
    finishBore: finishBorePlan(e),
    honeFinishBored: honePlan(e, e.finishBoredStockIn),
    bored: e.quantities.map((q) => quoteRoute(e, q, false)),
    finishBored: e.quantities.map((q) => quoteRoute(e, q, true)),
  };
}

/**
 * The smallest quantity, up to `max`, at which finish boring before the hone gives a lower line total
 * than leaving the hone the bored stock, or null when it never does.
 */
export function finishBorePaysFrom(e: HoningExample, max = 5_000): number | null {
  for (let q = 1; q <= max; q++)
    if (quoteRoute(e, q, true).break.totalCents < quoteRoute(e, q, false).break.totalCents)
      return q;
  return null;
}

/**
 * The made-up job on the page: a 1045 steel sleeve, 2.25 in across and 4 in long, with a 1.500 in
 * bore honed to size, turned and bored from bar, the bore left for the hone one of two ways, washed
 * and packed, quoted at 10, 50 and 250. Every rate, feed, stock, removal rate, time and price here is
 * invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: HoningExample = {
  partName: "sleeve",
  quantities: [10, 50, 250],
  boreLengthIn: 4,
  boreIn: 1.5,
  boreToleranceIn: 0.0005,
  blank: { diameterIn: 2.25, lengthIn: 4.125 },
  materialName: "1045 steel round bar",
  densityLbPerIn3: CARBON_STEEL_LB_PER_IN3,
  pricePerLbCents: 150,
  scrapBps: 1_000,
  materialMinimumCents: 6_000,
  turning: {
    label:
      "Turn the sleeve: face, turn the outside, drill, rough and semi-finish bore, chamfer, part off",
    machine: 0,
    setupMinutes: 45,
    cycleMinutesPerPart: 7,
  },
  wash: {
    label: "Wash out the honing oil, deburr the bore edges, pack",
    machine: 2,
    setupMinutes: 0,
    cycleMinutesPerPart: 1,
  },
  finishBore: {
    machine: 0,
    clearanceIn: 0.1,
    feedInPerMin: 3,
    retractMinutes: 0.1,
    setupMinutes: 15,
  },
  hone: {
    machine: 1,
    removalInPerMin: 0.001,
    sparkOutMinutes: 0.25,
    loadGaugeMinutes: 0.75,
    setupMinutes: 20,
    stoneSetCents: 12_000,
    stockPerStoneSetIn: 0.8,
  },
  boredStockIn: 0.004,
  finishBoredStockIn: 0.001,
  machines: [
    { name: "CNC lathe", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Honing machine", hourlyRateCents: 7_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 20_000,
};
