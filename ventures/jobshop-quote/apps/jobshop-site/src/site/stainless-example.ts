// The arithmetic behind the /how-to-quote-stainless-steel-machining guide. The page prints a worked
// example whose figures come from here, so the prose, the tables and the tests cannot disagree. One
// made-up milled manifold block, the same drawing quoted in four materials:
//
// 1. 6061 aluminum, as the baseline most shops price from.
// 2. 303 stainless, the free-machining grade: the sulfur breaks the chip, so it cuts faster and wears
//    end mills slower than the other two stainless grades.
// 3. 304 stainless: gummy and work-hardening, a slower roughing rate and finishing feed, end mills that
//    last a fraction as long, a longer setup and a slower deburr.
// 4. 316 stainless: cuts about like 304 here, but the bar costs more (it carries molybdenum).
//
// Every stainless route is passivated by an outside vendor (a per-part price with a lot minimum,
// marked up at the outside-service rate); the aluminum route ships as machined.
//
// Cycle minutes = (blank volume − part volume) ÷ the roughing rate (cu in a minute) + the finishing
// path ÷ the finishing feed (in a minute) + the non-cutting minutes (load, tool changes, probing).
// Tool wear a part = the end mill's price × the cutting minutes ÷ the cutting minutes it lasts,
// rounded up to the cent. The page then compares the quotes break by break, to show why a flat
// "stainless = aluminum × N" multiplier is wrong (the ratio changes with the quantity) and what a
// drawing that allows 303 instead of 304 is worth at each break.
//
// Job Shop Quote does not compute removal rates or tool life (it has no machinability model); the page
// says so. The price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
// a rectangular blank by the pound with a scrap allowance and a supplier minimum, one machine rate per
// operation, an outside-service finishing op with its lot charge, tool wear as a cost per part (an
// extra, marked up as a purchase), markups and a line minimum. The test
// apps/jobshop-quote/test/unit/site-stainless-example.test.ts prices every material with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so on
// the page), never presented as an industry figure. The physical constants are the densities.

import { startsFor } from "./quote-example";
import { AL6061_LB_PER_IN3, upToHundredth } from "./waterjet-example";

/** 300-series stainless (303, 304, 316), about 8.0 g/cu cm, rounded as the passivation guide does. */
export const STAINLESS_300_LB_PER_IN3 = 0.29;

/** The stainless guide quotes al6061, ss303, ss304 and ss316; the Inconel guide (./inconel-example) reuses
 * this arithmetic with its own keys. */
export type MaterialKey = string;

export interface BlockMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface BlockOperation {
  label: string;
  /** Index into StainlessExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface BlockExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

/** An outside finishing op as the rate card holds it. */
export interface BlockFinish {
  name: string;
  perPartCents: number;
  lotChargeCents: number;
}

/** Everything that changes with the material; the drawing, blank and machines stay the same. */
export interface BlockMaterial {
  key: MaterialKey;
  /** Short name used in tables ("304"). */
  short: string;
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
  /** Sent out for passivation after machining. */
  passivated: boolean;
}

export interface StainlessExample {
  partName: string;
  quantities: number[];
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  /** The finished part's volume, cubic inches (from the CAD model). */
  partVolumeIn3: number;
  /** Length of the finishing toolpath, inches (from CAM). */
  finishPathIn: number;
  /** Load, unload, tool changes and probing, minutes a part, every material. */
  nonCutMinutes: number;
  /** Index into machines for the mill and the bench. */
  mill: number;
  bench: number;
  materials: BlockMaterial[];
  passivation: BlockFinish;
  machines: BlockMachine[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface BlockPlan {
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

export interface BlockBreak {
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

export interface BlockQuote {
  operations: BlockOperation[];
  finishing: BlockFinish[];
  extras: BlockExtra[];
  break: BlockBreak;
}

export interface MaterialResult {
  material: BlockMaterial;
  blankWeightLb: number;
  plan: BlockPlan;
  quotes: BlockQuote[];
}

export interface StainlessResult {
  blankVolumeIn3: number;
  byMaterial: MaterialResult[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const wholeAbove = (x: number) => Math.ceil(x - 1e-9);

export function blankVolumeIn3(e: StainlessExample): number {
  return e.blank.lengthIn * e.blank.widthIn * e.blank.thicknessIn;
}

export function blankWeightLb(e: StainlessExample, m: BlockMaterial): number {
  return blankVolumeIn3(e) * m.densityLbPerIn3;
}

export function material(e: StainlessExample, key: MaterialKey): BlockMaterial {
  const m = e.materials.find((x) => x.key === key);
  if (!m) throw new Error(`no material ${key}`);
  return m;
}

export function blockPlan(e: StainlessExample, m: BlockMaterial): BlockPlan {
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

/** The operations, outside finishing and bought items one material puts on the quote line. */
export function materialLines(
  e: StainlessExample,
  m: BlockMaterial,
): { operations: BlockOperation[]; finishing: BlockFinish[]; extras: BlockExtra[] } {
  const p = blockPlan(e, m);
  return {
    operations: [
      {
        label: "Mill the block: rough, finish, drill and tap the ports, one op in a vise",
        machine: e.mill,
        setupMinutes: m.setupMinutes,
        cycleMinutesPerPart: p.minutesPerPart,
      },
      {
        label: "Deburr the port edges, break edges, wash, pack",
        machine: e.bench,
        setupMinutes: 0,
        cycleMinutesPerPart: m.deburrMinutes,
      },
    ],
    finishing: m.passivated ? [e.passivation] : [],
    extras: [{ label: "End mill wear", perPartCents: p.toolPerPartCents, lotCents: 0 }],
  };
}

/** Prices one material's lines at one quantity, as the costing engine does. */
export function priceLines(
  e: StainlessExample,
  m: BlockMaterial,
  operations: readonly BlockOperation[],
  finishing: readonly BlockFinish[],
  extras: readonly BlockExtra[],
  quantity: number,
): BlockBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const weight = blankWeightLb(e, m);
  const starts = startsFor(quantity, e.falloutBps);
  const materialCents = Math.max(
    roundCents(weight * starts * m.pricePerLbCents * (1 + pct(m.scrapBps))),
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
  // Every finish on this page is sent out, so all of it is marked up at the outside-service rate.
  const finishingCents = finishing.reduce(
    (t, f) => t + Math.max(f.perPartCents * starts, f.lotChargeCents),
    0,
  );
  const extrasCents = extras.reduce((t, x) => t + x.perPartCents * quantity + x.lotCents, 0);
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
}

export function quoteMaterial(e: StainlessExample, m: BlockMaterial, quantity: number): BlockQuote {
  const { operations, finishing, extras } = materialLines(e, m);
  return {
    operations,
    finishing,
    extras,
    break: priceLines(e, m, operations, finishing, extras, quantity),
  };
}

export function priceStainlessExample(e: StainlessExample): StainlessResult {
  return {
    blankVolumeIn3: blankVolumeIn3(e),
    byMaterial: e.materials.map((m) => ({
      material: m,
      blankWeightLb: blankWeightLb(e, m),
      plan: blockPlan(e, m),
      quotes: e.quantities.map((q) => quoteMaterial(e, m, q)),
    })),
  };
}

/** One material's line total ÷ another's at each quantity on the page. */
export function totalRatios(e: StainlessExample, top: MaterialKey, bottom: MaterialKey): number[] {
  const a = material(e, top);
  const b = material(e, bottom);
  return e.quantities.map(
    (q) => quoteMaterial(e, a, q).break.totalCents / quoteMaterial(e, b, q).break.totalCents,
  );
}

/**
 * The made-up job on the page: a manifold block milled from a 3 × 2 × 1.25 in blank, drilled and
 * tapped for its ports, deburred, washed and packed, quoted at 10, 100 and 500 in four materials.
 * Every price, rate, removal rate, feed, tool life and time here is invented to show the arithmetic;
 * labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: StainlessExample = {
  partName: "block",
  quantities: [10, 100, 500],
  blank: { lengthIn: 3, widthIn: 2, thicknessIn: 1.25 },
  partVolumeIn3: 4.2,
  finishPathIn: 60,
  nonCutMinutes: 2.5,
  mill: 0,
  bench: 1,
  materials: [
    {
      key: "al6061",
      short: "6061",
      materialName: "6061-T6 aluminum plate",
      densityLbPerIn3: AL6061_LB_PER_IN3,
      pricePerLbCents: 450,
      scrapBps: 1_000,
      materialMinimumCents: 5_000,
      roughIn3PerMin: 4,
      finishInPerMin: 40,
      setupMinutes: 45,
      toolCents: 6_000,
      toolLifeMinutes: 600,
      deburrMinutes: 1,
      passivated: false,
    },
    {
      key: "ss303",
      short: "303",
      materialName: "303 stainless bar",
      densityLbPerIn3: STAINLESS_300_LB_PER_IN3,
      pricePerLbCents: 500,
      scrapBps: 1_000,
      materialMinimumCents: 7_500,
      roughIn3PerMin: 1.2,
      finishInPerMin: 18,
      setupMinutes: 50,
      toolCents: 6_000,
      toolLifeMinutes: 180,
      deburrMinutes: 1.5,
      passivated: true,
    },
    {
      key: "ss304",
      short: "304",
      materialName: "304 stainless bar",
      densityLbPerIn3: STAINLESS_300_LB_PER_IN3,
      pricePerLbCents: 450,
      scrapBps: 1_000,
      materialMinimumCents: 7_500,
      roughIn3PerMin: 0.8,
      finishInPerMin: 12,
      setupMinutes: 60,
      toolCents: 6_000,
      toolLifeMinutes: 90,
      deburrMinutes: 2,
      passivated: true,
    },
    {
      key: "ss316",
      short: "316",
      materialName: "316 stainless bar",
      densityLbPerIn3: STAINLESS_300_LB_PER_IN3,
      pricePerLbCents: 650,
      scrapBps: 1_000,
      materialMinimumCents: 7_500,
      roughIn3PerMin: 0.7,
      finishInPerMin: 11,
      setupMinutes: 60,
      toolCents: 6_000,
      toolLifeMinutes: 80,
      deburrMinutes: 2,
      passivated: true,
    },
  ],
  passivation: { name: "Passivation (sent out)", perPartCents: 150, lotChargeCents: 15_000 },
  machines: [
    { name: "3-axis vertical mill", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};
