// The arithmetic behind the /how-to-quote-saw-cutting guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up job:
// spacer blanks sawn to length from round bar on a horizontal bandsaw, and a table of the same saw at
// other bar diameters set against a flat price per cut.
//
// The saw time per piece is the estimator's own arithmetic, which Job Shop Quote does not compute:
// the bar's cross-section area ÷ a cutting rate in square inches a minute, plus the time to index the
// bar and take the piece off at each cut, plus the time to load a bar shared over the pieces it
// yields. The price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
// bar bought by the foot with a cut allowance (kerf and facing) added to every piece and a scrap
// allowance for the bar ends, a material minimum, one operation on the saw with a setup, markups and a
// line minimum. apps/jobshop-quote/test/unit/site-saw-cutting-example.test.ts prices the job with the
// real engine and checks every figure to the cent.
// Every input is made up for illustration (labelled so on the page), never presented as an industry
// figure or a typical cutting rate.

import { upToHundredth } from "./waterjet-example";

export interface SawCuttingExample {
  partName: string;
  quantities: number[];
  materialName: string;
  barDiameterIn: number;
  /** The finished blank's length, inches. */
  blankLengthIn: number;
  /** Saw kerf plus facing stock, added to every piece's length, inches. */
  cutAllowanceIn: number;
  /** The length the bar is bought in, inches. */
  barLengthIn: number;
  /** The end of each bar too short to become a piece (the vise's grip), inches. */
  barRemnantIn: number;
  pricePerFootCents: number;
  /** Bar ends and remnant, as a share of the length used, basis points. */
  scrapBps: number;
  materialMinimumCents: number;
  saw: {
    name: string;
    hourlyRateCents: number;
    /** Cutting rate through solid bar, square inches of cross-section a minute. */
    sqInPerMinute: number;
    /** Index the bar to the stop, clamp, take the piece off, per cut. */
    indexMinutesPerCut: number;
    /** Load a new bar onto the saw and square its end, per bar. */
    barLoadMinutes: number;
    /** Set the stop, cut and measure the first piece, once per job. */
    setupMinutes: number;
  };
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
  /** Other diameters for the table, same saw, rate and index time. */
  tableDiametersIn: number[];
  /** A flat price list's charge per cut, set against the timed cost in the table. */
  flatPerCutCents: number;
}

export interface SawTime {
  areaSqIn: number;
  cutMinutes: number;
  /** Whole pieces one bar yields after the remnant. */
  piecesPerBar: number;
  barLoadShareMinutes: number;
  /** Cut, index and bar-load share, rounded up to the hundredth. */
  minutes: number;
}

export interface SawBreak {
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

export interface DiameterRow {
  diameterIn: number;
  areaSqIn: number;
  /** Cut plus index, rounded up to the hundredth (no bar-load share: it depends on the piece length). */
  minutesPerCut: number;
  costPerCutCents: number;
  /** Flat charge less the timed cost: positive overcharges, negative undercharges. */
  flatMinusCostCents: number;
}

export interface SawResult {
  cutLengthIn: number;
  time: SawTime;
  operation: { label: string; setupMinutes: number; cycleMinutesPerPart: number };
  breaks: SawBreak[];
  diameters: DiameterRow[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export const roundArea = (diameterIn: number) => Math.PI * (diameterIn / 2) ** 2;

export function timeSaw(e: SawCuttingExample): SawTime {
  if (e.saw.sqInPerMinute <= 0) throw new Error("the cutting rate is above 0");
  const areaSqIn = roundArea(e.barDiameterIn);
  const cutMinutes = areaSqIn / e.saw.sqInPerMinute;
  const usable = e.barLengthIn - e.barRemnantIn;
  const piecesPerBar = Math.floor(usable / (e.blankLengthIn + e.cutAllowanceIn) + 1e-9);
  if (piecesPerBar < 1) throw new Error("a bar yields at least one piece");
  const barLoadShareMinutes = e.saw.barLoadMinutes / piecesPerBar;
  return {
    areaSqIn,
    cutMinutes,
    piecesPerBar,
    barLoadShareMinutes,
    minutes: upToHundredth(cutMinutes + e.saw.indexMinutesPerCut + barLoadShareMinutes),
  };
}

/** Prices the job at every quantity, as the costing engine does (no fallout, finishing or extras). */
export function priceSawJob(
  e: SawCuttingExample,
  quantities: readonly number[] = e.quantities,
): SawBreak[] {
  const t = timeSaw(e);
  const cutLengthIn = e.blankLengthIn + e.cutAllowanceIn;
  return quantities.map((quantity) => {
    const starts = quantity;
    const materialCents = Math.max(
      roundCents(starts * (cutLengthIn / 12) * e.pricePerFootCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    const setupCents = roundCents((e.saw.setupMinutes / 60) * e.saw.hourlyRateCents);
    const runCents = roundCents((t.minutes / 60) * e.saw.hourlyRateCents * starts);
    const costCents = materialCents + setupCents + runCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps));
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
      finishingCents: 0,
      extrasCents: 0,
      costCents,
      markupCents,
      minimumAdjustmentCents,
      unitPriceCents,
      totalCents: unitPriceCents * quantity,
    };
  });
}

export function diameterRows(e: SawCuttingExample): DiameterRow[] {
  return e.tableDiametersIn.map((diameterIn) => {
    const areaSqIn = roundArea(diameterIn);
    const minutesPerCut = upToHundredth(areaSqIn / e.saw.sqInPerMinute + e.saw.indexMinutesPerCut);
    const costPerCutCents = roundCents((minutesPerCut / 60) * e.saw.hourlyRateCents);
    return {
      diameterIn,
      areaSqIn,
      minutesPerCut,
      costPerCutCents,
      flatMinusCostCents: e.flatPerCutCents - costPerCutCents,
    };
  });
}

export function priceSawCuttingExample(e: SawCuttingExample): SawResult {
  const time = timeSaw(e);
  return {
    cutLengthIn: e.blankLengthIn + e.cutAllowanceIn,
    time,
    operation: {
      label: `Saw to length: ${e.barDiameterIn} in bar, cut, index and a share of each bar's load`,
      setupMinutes: e.saw.setupMinutes,
      cycleMinutesPerPart: time.minutes,
    },
    breaks: priceSawJob(e),
    diameters: diameterRows(e),
  };
}

/** The largest table diameter a flat per-cut charge still covers, or null when it covers none. */
export function flatCoversUpTo(e: SawCuttingExample): number | null {
  const covered = diameterRows(e).filter((r) => r.flatMinusCostCents >= 0);
  return covered.length ? Math.max(...covered.map((r) => r.diameterIn)) : null;
}

/**
 * The made-up job on the page: 1018 cold-finished round bar, 1.5 in across, sawn into 2.75 in spacer
 * blanks on a horizontal bandsaw, quoted at 10, 100 and 1,000. Every rate, time and price here is
 * invented to show the arithmetic; labor markup is 0 because the shop rate is taken to hold the margin
 * already.
 */
export const EXAMPLE: SawCuttingExample = {
  partName: "spacer blank",
  quantities: [10, 100, 1000],
  materialName: "1018 cold-finished round bar",
  barDiameterIn: 1.5,
  blankLengthIn: 2.75,
  cutAllowanceIn: 0.125,
  barLengthIn: 144,
  barRemnantIn: 4,
  pricePerFootCents: 920,
  scrapBps: 300,
  materialMinimumCents: 2_500,
  saw: {
    name: "Horizontal bandsaw",
    hourlyRateCents: 6_500,
    sqInPerMinute: 2,
    indexMinutesPerCut: 0.25,
    barLoadMinutes: 3,
    setupMinutes: 10,
  },
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 7_500,
  tableDiametersIn: [1, 1.5, 2, 4, 6, 8],
  flatPerCutCents: 300,
};
