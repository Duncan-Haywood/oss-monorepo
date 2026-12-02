// The arithmetic behind the /how-to-quote-titanium-machining guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// milled bracket, the same drawing quoted twice:
//
// 1. In 6061 aluminum: cheap bar by the pound, a fast roughing rate, a fast finishing feed, end mills
//    that last.
// 2. In Ti-6Al-4V: dearer bar and a denser one (more pounds in the same blank), a far slower roughing
//    rate and finishing feed, end mills that wear out in a fraction of the cutting time, a longer setup
//    (the first part run at reduced feed and checked) and a slower deburr.
//
// Cycle minutes = (blank volume − part volume) ÷ the roughing rate (cu in a minute) + the finishing
// path ÷ the finishing feed (in a minute) + the non-cutting minutes (load, tool changes, probing).
// Tool wear a part = the end mill's price × the cutting minutes ÷ the cutting minutes it lasts,
// rounded up to the cent. The page then compares the two quotes break by break, to show why a flat
// "titanium = aluminum × N" multiplier is wrong: the ratio changes with the quantity.
//
// Job Shop Quote does not compute removal rates or tool life (it has no machinability model); the page
// says so. The price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
// a rectangular blank by the pound with a scrap allowance and a supplier minimum, one machine rate per
// operation, tool wear as a cost per part (an extra, marked up as a purchase), markups and a line
// minimum. The test apps/jobshop-quote/test/unit/site-titanium-example.test.ts prices both materials
// with the real engine and checks every figure to the cent. Every input is made up for illustration
// (labelled so on the page), never presented as an industry figure. The physical constants are the
// densities of 6061 aluminum and Ti-6Al-4V.

import { startsFor } from "./quote-example";
import { AL6061_LB_PER_IN3, upToHundredth } from "./waterjet-example";

/** Ti-6Al-4V, about 4.43 g/cu cm. */
export const TI64_LB_PER_IN3 = 0.16;

export interface MillMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface MillOperation {
  label: string;
  /** Index into TitaniumExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface MillExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

/** Everything that changes with the material; the drawing, blank and machines stay the same. */
export interface MaterialRoute {
  key: "aluminum" | "titanium";
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Roughing removal rate, cubic inches a minute. */
  roughIn3PerMin: number;
  /** Finishing feed along the finishing path, inches a minute. */
  finishInPerMin: number;
  /** Program check, fixture, tools set, a first part cut and inspected, minutes. */
  setupMinutes: number;
  /** One end mill, cents (the shop's cost). */
  toolCents: number;
  /** Cutting minutes one end mill lasts before it is changed. */
  toolLifeMinutes: number;
  /** Bench deburr, break edges, wash and pack, minutes a part. */
  deburrMinutes: number;
}

export interface TitaniumExample {
  partName: string;
  quantities: number[];
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  /** The finished part's volume, cubic inches (from the CAD model). */
  partVolumeIn3: number;
  /** Length of the finishing toolpath, inches (from CAM). */
  finishPathIn: number;
  /** Load, unload, tool changes and probing, minutes a part, both materials. */
  nonCutMinutes: number;
  /** Index into machines for the mill and the bench. */
  mill: number;
  bench: number;
  aluminum: MaterialRoute;
  titanium: MaterialRoute;
  machines: MillMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface MillPlan {
  removedIn3: number;
  roughMinutes: number;
  finishMinutes: number;
  cutMinutes: number;
  minutesExact: number;
  /** Minutes a part, rounded up to the hundredth, as typed into the quote. */
  minutesPerPart: number;
  /** End mill wear a part, whole cents rounded up, as typed into the quote. */
  toolPerPartCents: number;
}

export interface MillBreak {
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

export interface MillQuote {
  operations: MillOperation[];
  extras: MillExtra[];
  break: MillBreak;
}

export interface MaterialResult {
  blankWeightLb: number;
  plan: MillPlan;
  quotes: MillQuote[];
}

export interface TitaniumResult {
  blankVolumeIn3: number;
  aluminum: MaterialResult;
  titanium: MaterialResult;
  /** Titanium's line total ÷ aluminum's, one per quantity. */
  ratios: number[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function blankVolumeIn3(e: TitaniumExample): number {
  return e.blank.lengthIn * e.blank.widthIn * e.blank.thicknessIn;
}

export function blankWeightLb(e: TitaniumExample, m: MaterialRoute): number {
  return blankVolumeIn3(e) * m.densityLbPerIn3;
}

export function millPlan(e: TitaniumExample, m: MaterialRoute): MillPlan {
  if (m.roughIn3PerMin <= 0 || m.finishInPerMin <= 0)
    throw new Error("the removal rate and finishing feed are above 0");
  if (m.toolLifeMinutes <= 0) throw new Error("an end mill lasts some minutes");
  const removedIn3 = blankVolumeIn3(e) - e.partVolumeIn3;
  if (removedIn3 <= 0) throw new Error("the part is smaller than its blank");
  const roughMinutes = removedIn3 / m.roughIn3PerMin;
  const finishMinutes = e.finishPathIn / m.finishInPerMin;
  const cutMinutes = roughMinutes + finishMinutes;
  const minutesExact = cutMinutes + e.nonCutMinutes;
  return {
    removedIn3,
    roughMinutes,
    finishMinutes,
    cutMinutes,
    minutesExact,
    minutesPerPart: upToHundredth(minutesExact),
    toolPerPartCents: wholeAbove((m.toolCents * cutMinutes) / m.toolLifeMinutes),
  };
}

/** The operations and bought items one material puts on the quote line. */
export function materialLines(
  e: TitaniumExample,
  m: MaterialRoute,
): { operations: MillOperation[]; extras: MillExtra[] } {
  const p = millPlan(e, m);
  return {
    operations: [
      {
        label: "Mill the bracket: rough, finish, drill and tap, one op in a vise",
        machine: e.mill,
        setupMinutes: m.setupMinutes,
        cycleMinutesPerPart: p.minutesPerPart,
      },
      {
        label: "Deburr, break edges, wash, pack",
        machine: e.bench,
        setupMinutes: 0,
        cycleMinutesPerPart: m.deburrMinutes,
      },
    ],
    extras: [{ label: "End mill wear", perPartCents: p.toolPerPartCents, lotCents: 0 }],
  };
}

/** Prices one material's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: TitaniumExample,
  m: MaterialRoute,
  operations: readonly MillOperation[],
  extras: readonly MillExtra[],
  quantity: number,
): MillBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const starts = startsFor(quantity, e.falloutBps);
  const materialCents = Math.max(
    roundCents(blankWeightLb(e, m) * starts * m.pricePerLbCents * (1 + pct(m.scrapBps))),
    m.materialMinimumCents,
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

export function quoteMaterial(e: TitaniumExample, m: MaterialRoute, quantity: number): MillQuote {
  const { operations, extras } = materialLines(e, m);
  return { operations, extras, break: priceLines(e, m, operations, extras, quantity) };
}

export function priceTitaniumExample(e: TitaniumExample): TitaniumResult {
  const one = (m: MaterialRoute): MaterialResult => ({
    blankWeightLb: blankWeightLb(e, m),
    plan: millPlan(e, m),
    quotes: e.quantities.map((q) => quoteMaterial(e, m, q)),
  });
  const aluminum = one(e.aluminum);
  const titanium = one(e.titanium);
  return {
    blankVolumeIn3: blankVolumeIn3(e),
    aluminum,
    titanium,
    ratios: e.quantities.map((_, i) => {
      const a = aluminum.quotes[i]?.break.totalCents ?? 0;
      const t = titanium.quotes[i]?.break.totalCents ?? 0;
      return t / a;
    }),
  };
}

/**
 * What a shop quoting "titanium = aluminum × N" would charge, with N taken from the ratio at the
 * first quantity: the aluminum line total times that ratio, rounded to the cent.
 */
export function flatMultiplierTotalCents(e: TitaniumExample, quantity: number): number {
  const r = priceTitaniumExample(e);
  const first = r.ratios[0];
  if (first === undefined) throw new Error("at least one quantity");
  return roundCents(quoteMaterial(e, e.aluminum, quantity).break.totalCents * first);
}

/**
 * The made-up job on the page: a milled bracket from a 4.25 × 2.25 × 1.25 in block, one op in a vise,
 * quoted in 6061 aluminum and in Ti-6Al-4V at 5, 50 and 250. Every rate, removal rate, feed, time,
 * tool life and price here is invented to show the arithmetic; labor markup is 0 because the shop rates
 * are taken to hold the margin already.
 */
export const EXAMPLE: TitaniumExample = {
  partName: "bracket",
  quantities: [5, 50, 250],
  blank: { lengthIn: 4.25, widthIn: 2.25, thicknessIn: 1.25 },
  partVolumeIn3: 3.6,
  finishPathIn: 300,
  nonCutMinutes: 3,
  mill: 0,
  bench: 1,
  aluminum: {
    key: "aluminum",
    materialName: "6061-T6 aluminum bar",
    densityLbPerIn3: AL6061_LB_PER_IN3,
    pricePerLbCents: 420,
    scrapBps: 1_000,
    materialMinimumCents: 3_500,
    roughIn3PerMin: 4,
    finishInPerMin: 120,
    setupMinutes: 60,
    toolCents: 9_000,
    toolLifeMinutes: 600,
    deburrMinutes: 3,
  },
  titanium: {
    key: "titanium",
    materialName: "Ti-6Al-4V bar",
    densityLbPerIn3: TI64_LB_PER_IN3,
    pricePerLbCents: 3_000,
    scrapBps: 1_000,
    materialMinimumCents: 15_000,
    roughIn3PerMin: 0.6,
    finishInPerMin: 25,
    setupMinutes: 90,
    toolCents: 14_000,
    toolLifeMinutes: 120,
    deburrMinutes: 5,
  },
  machines: [
    { name: "3-axis VMC", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 20_000,
};
