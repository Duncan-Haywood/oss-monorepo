// The arithmetic behind the /how-to-quote-cnc-routing guide. The page prints a worked example whose
// figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: each profile's
//    path times the passes its depth needs at the feed it is run at, a ramp-in per contour per pass,
//    a pocket cleared at its stepover, drilled holes, and the time spent once per sheet (loading it,
//    the vacuum check, the tool changes) shared over the parts that sheet holds. Job Shop Quote does
//    not compute passes, pockets or per-sheet time (its "Cut from DXF" suggestion is one pass at one
//    speed); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    whole sheets bought (a per_stock material) at the parts per sheet the app's rectangular nest
//    gives, one machine rate per operation, the bits' wear as a per-part extra, the tabs taken off
//    and the edges cleaned on a bench, markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-router-example.test.ts prices EXAMPLE with the real engine and
// nest and checks every figure to the cent. The inputs are made up for illustration (labelled so on
// the page), never presented as industry figures.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./sheet-metal-example";

export interface RouterMachine {
  name: string;
  hourlyRateCents: number;
}

export interface RouterOperation {
  label: string;
  /** Index into RouterExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface RouterProfile {
  label: string;
  /** Closed contours of this kind on one part. */
  count: number;
  /** Path length of one, inches (the tool's centre line). */
  lengthIn: number;
  /** Depth cut, inches (the sheet's thickness for a through cut). */
  depthIn: number;
  /** Feed the profile is run at, inches per minute. */
  feedInPerMin: number;
}

export interface RouterExample {
  partName: string;
  quantities: number[];
  profiles: RouterProfile[];
  /** Deepest cut the shop takes in one pass in this material with this bit, inches. */
  maxDepthPerPassIn: number;
  /** Seconds to ramp in at the start of each contour on each pass. */
  rampSeconds: number;
  /** A shallow pocket cleared with the profile bit: its area, depth (one pass) and stepover. */
  pocket: { label: string; areaSqIn: number; stepoverIn: number; feedInPerMin: number };
  /** Holes drilled on the router (a peck cycle each). */
  holes: { label: string; count: number; diameterIn: number; secondsEach: number };
  /** Once per sheet: load, vacuum check, unload the skeleton, and each tool change. */
  perSheet: { handlingMinutes: number; toolChanges: number; secondsPerToolChange: number };
  /** Bit wear: the bits' price divided by the spindle minutes they last, per spindle minute. */
  bitWearPerSpindleMinuteCents: number;
  /** Program and nest, zero the machine, check the spoilboard: once per run. */
  setupMinutes: number;
  programMinutes: number;
  materialName: string;
  sheetDescription: string;
  sheetPriceCents: number;
  /** The sheet and the gap the rate card's material row nests on (inches). */
  sheet: { widthIn: number; lengthIn: number; gapIn: number };
  /** The part's outside size (inches). */
  part: { widthIn: number; lengthIn: number };
  /** The app's rectangular nest of the part on that sheet; the parity test checks this count. */
  partsPerSheet: number;
  /** Work after the router: break the tabs, clean the edges, inspect. */
  bench: { label: string; minutesPerPart: number };
  machines: RouterMachine[];
  routerMachine: number;
  benchMachine: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface RouterProfileTime {
  label: string;
  passes: number;
  /** count × length × passes, inches. */
  pathIn: number;
  minutesExact: number;
}

export interface RouterBreak {
  quantity: number;
  starts: number;
  sheets: number;
  materialCents: number;
  setupCents: number;
  runCents: number;
  extrasCents: number;
  costCents: number;
  markupCents: number;
  minimumAdjustmentCents: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface RouterResult {
  profileTimes: RouterProfileTime[];
  /** Contours × passes, plus the pocket's own ramp. */
  ramps: number;
  rampMinutesExact: number;
  pocketPathIn: number;
  pocketMinutesExact: number;
  holeMinutesExact: number;
  /** Spindle minutes a part on the sheet: profiles, ramps, pocket and holes, before rounding. */
  spindleMinutesExact: number;
  /** As typed into the quote, rounded up to the hundredth. */
  spindleMinutes: number;
  perSheetMinutesExact: number;
  /** The per-sheet time's share of one part, rounded up to the hundredth. */
  perSheetShareMinutes: number;
  bitWearCents: number;
  operations: RouterOperation[];
  breaks: RouterBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

/** Passes a cut of `depthIn` needs at no more than `maxIn` a pass (a hair over a whole pass is still one). */
export function passesFor(depthIn: number, maxIn: number): number {
  if (!(depthIn > 0 && maxIn > 0)) throw new Error("depth and depth per pass are above 0");
  return Math.max(1, Math.ceil(depthIn / maxIn - 1e-9));
}

export function priceRouterExample(e: RouterExample): RouterResult {
  if (e.profiles.length === 0) throw new Error("the router cuts at least one profile");
  if (e.profiles.some((p) => p.feedInPerMin <= 0 || p.count < 1 || p.lengthIn <= 0))
    throw new Error("every profile has a length, a count and a feed above 0");
  if (!Number.isInteger(e.partsPerSheet) || e.partsPerSheet < 1)
    throw new Error("parts per sheet is a whole number");
  if (e.falloutBps < 0 || e.falloutBps >= 10_000) throw new Error("fallout is below 100%");

  const profileTimes = e.profiles.map((p) => {
    const passes = passesFor(p.depthIn, e.maxDepthPerPassIn);
    const pathIn = p.count * p.lengthIn * passes;
    return { label: p.label, passes, pathIn, minutesExact: pathIn / p.feedInPerMin };
  });
  const ramps = e.profiles.reduce((s, p, i) => s + p.count * (profileTimes[i]?.passes ?? 0), 0) + 1;
  const rampMinutesExact = (ramps * e.rampSeconds) / 60;
  const pocketPathIn = e.pocket.areaSqIn / e.pocket.stepoverIn;
  const pocketMinutesExact = pocketPathIn / e.pocket.feedInPerMin;
  const holeMinutesExact = (e.holes.count * e.holes.secondsEach) / 60;
  const spindleMinutesExact =
    profileTimes.reduce((s, t) => s + t.minutesExact, 0) +
    rampMinutesExact +
    pocketMinutesExact +
    holeMinutesExact;
  const spindleMinutes = upToHundredth(spindleMinutesExact);
  const perSheetMinutesExact =
    e.perSheet.handlingMinutes + (e.perSheet.toolChanges * e.perSheet.secondsPerToolChange) / 60;
  const perSheetShareMinutes = upToHundredth(perSheetMinutesExact / e.partsPerSheet);
  const bitWearCents = roundCents(spindleMinutes * e.bitWearPerSpindleMinuteCents);

  const r = e.routerMachine;
  const operations: RouterOperation[] = [
    {
      label: "Program and nest",
      machine: r,
      setupMinutes: e.programMinutes,
      cycleMinutesPerPart: 0,
    },
    {
      label: "Route: profiles, pocket and holes",
      machine: r,
      setupMinutes: e.setupMinutes,
      cycleMinutesPerPart: spindleMinutes,
    },
    {
      label: "Load the sheet and change tools (share per part)",
      machine: r,
      setupMinutes: 0,
      cycleMinutesPerPart: perSheetShareMinutes,
    },
    {
      label: e.bench.label,
      machine: e.benchMachine,
      setupMinutes: 0,
      cycleMinutesPerPart: e.bench.minutesPerPart,
    },
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const sheets = Math.ceil(starts / e.partsPerSheet);
    const materialCents = roundCents(sheets * e.sheetPriceCents);
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = bitWearCents * quantity;
    const costCents = materialCents + setupCents + runCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(extrasCents * pct(e.materialMarkupBps));
    const priced = costCents + markupCents;
    const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
    const unitPriceCents = Math.ceil((priced + minimumAdjustmentCents) / quantity);
    return {
      quantity,
      starts,
      sheets,
      materialCents,
      setupCents,
      runCents,
      extrasCents,
      costCents,
      markupCents,
      minimumAdjustmentCents,
      unitPriceCents,
      totalCents: unitPriceCents * quantity,
    };
  });
  return {
    profileTimes,
    ramps,
    rampMinutesExact,
    pocketPathIn,
    pocketMinutesExact,
    holeMinutesExact,
    spindleMinutesExact,
    spindleMinutes,
    perSheetMinutesExact,
    perSheetShareMinutes,
    bitWearCents,
    operations,
    breaks,
  };
}

/**
 * The made-up job on the page: a 1/2 in natural HDPE access panel, 11.75 × 17.75 in with 1/2 in
 * corner radii, a 4 × 6 in window, six 0.257 in mounting holes drilled on the router and a shallow
 * label recess, cut from 48 × 96 in sheets on a CNC router with tabs holding the parts, quoted at 1,
 * one full sheet (17), one past it, and four sheets (68). Every rate, feed and price here is invented to show the
 * arithmetic; labor markup is 0 because the machine rates are taken to hold the margin already.
 */
export const EXAMPLE: RouterExample = {
  partName: "access panel",
  quantities: [1, 17, 18, 68],
  profiles: [
    // 2 × (11.75 + 17.75) less the four corners' 8 × 0.5 in, plus a full circle of 0.5 in radius.
    { label: "the outside profile", count: 1, lengthIn: 58.14, depthIn: 0.5, feedInPerMin: 200 },
    // 2 × (4 + 6) less 8 × 0.25 in, plus a circle of the bit's 0.25 in radius left in the corners.
    { label: "the 4 × 6 in window", count: 1, lengthIn: 19.57, depthIn: 0.5, feedInPerMin: 160 },
  ],
  maxDepthPerPassIn: 0.25,
  rampSeconds: 2,
  pocket: { label: "a 2 × 3.5 in label recess", areaSqIn: 7, stepoverIn: 0.15, feedInPerMin: 150 },
  holes: { label: "six 0.257 in mounting holes", count: 6, diameterIn: 0.257, secondsEach: 4 },
  perSheet: { handlingMinutes: 6, toolChanges: 2, secondsPerToolChange: 15 },
  bitWearPerSpindleMinuteCents: 9,
  setupMinutes: 20,
  programMinutes: 30,
  materialName: "1/2 in natural HDPE",
  sheetDescription: "48 × 96 in sheet",
  sheetPriceCents: 18_500,
  sheet: { widthIn: 48, lengthIn: 96, gapIn: 0.375 },
  part: { widthIn: 11.75, lengthIn: 17.75 },
  partsPerSheet: 17,
  bench: { label: "Break the tabs, clean the edges, inspect", minutesPerPart: 2 },
  machines: [
    { name: "CNC router", hourlyRateCents: 11_000 },
    { name: "Bench", hourlyRateCents: 6_000 },
  ],
  routerMachine: 0,
  benchMachine: 1,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 15_000,
};

/**
 * What a DXF of the part gives: every closed contour's length (the outside, the window, each hole;
 * the pocket is an area the app does not measure) and one pierce per contour.
 */
export function dxfMeasures(e: RouterExample): { cutLengthIn: number; pierceCount: number } {
  const holeIn = Math.PI * e.holes.diameterIn;
  return {
    cutLengthIn: e.profiles.reduce((s, p) => s + p.count * p.lengthIn, 0) + e.holes.count * holeIn,
    pierceCount: e.profiles.reduce((s, p) => s + p.count, 0) + e.holes.count,
  };
}

/**
 * The minutes Job Shop Quote's "Cut from DXF" suggestion gives for the part: the DXF's cut length in
 * one pass at one feed, plus a ramp per contour, rounded up to the hundredth
 * (suggestCuttingOperation in apps/jobshop-quote/src/shared/costing.ts; the test checks the two agree).
 */
export function dxfSuggestionMinutes(e: RouterExample, feedInPerMin: number): number {
  const d = dxfMeasures(e);
  return upToHundredth(d.cutLengthIn / feedInPerMin + (d.pierceCount * e.rampSeconds) / 60);
}
