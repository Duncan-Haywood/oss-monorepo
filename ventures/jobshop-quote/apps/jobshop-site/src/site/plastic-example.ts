// The arithmetic behind the /how-to-quote-plastic-machining guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// milled insulator block, the same drawing quoted twice:
//
// 1. In acetal (POM): cheap bar by the pound, roughed and finished in one op in a vise.
// 2. In PEEK: far dearer bar, and a tighter-tolerance route: rough leaving stock, anneal in the shop's
//    oven to relieve the stress the roughing left, then a second setup to finish, a slower finishing
//    feed, a slower deburr, and a fallout allowance for parts that move out of tolerance.
//
// Cycle minutes = (blank volume − part volume) ÷ the roughing rate (cu in a minute) + the finishing
// path ÷ the finishing feed (in a minute) + the non-cutting minutes (load, tool changes, probing), split
// across the ops that do the cutting. The anneal is an in-house finishing step priced as the engine
// prices one: max(a charge a part × the parts started, a charge for one oven load). The page compares
// the two quotes break by break, and prices the PEEK part a third way, the acetal route with the PEEK
// bar swapped in, to show what a "change the material and requote" estimate leaves out.
//
// Job Shop Quote does not compute removal rates, anneal cycles or how far a plastic moves (it has no
// machinability or stability model); the page says so. The price follows Job Shop Quote's costing
// engine (apps/jobshop-quote/src/shared/costing.ts): a rectangular blank by the pound with a scrap
// allowance and a supplier minimum, one machine rate per operation, an in-house finishing step with a
// lot charge, fallout, markups and a line minimum. The test
// apps/jobshop-quote/test/unit/site-plastic-example.test.ts prices every route with the real engine and
// checks every figure to the cent. Every input is made up for illustration (labelled so on the page),
// never presented as an industry figure. The physical constants are the densities of acetal
// homopolymer (about 1.41 g/cu cm) and unfilled PEEK (about 1.31 g/cu cm).

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

/** Acetal homopolymer, about 1.41 g/cu cm. */
export const ACETAL_LB_PER_IN3 = 0.051;
/** Unfilled PEEK, about 1.31 g/cu cm. */
export const PEEK_LB_PER_IN3 = 0.0473;

export interface PlasticMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface PlasticOperation {
  label: string;
  /** Index into PlasticExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

/** An in-house step priced as max(per part × starts, one load's charge), like an oven cycle. */
export interface PlasticFinishing {
  label: string;
  perPartCents: number;
  lotChargeCents: number;
}

/** The stress-relief anneal between roughing and finishing. */
export interface Anneal {
  label: string;
  /** Oven time, power and handling for one part's share of a full load, cents. */
  perPartCents: number;
  /** One oven load, run however few parts are in it, cents. */
  loadCents: number;
  /** Second setup after the anneal: re-fixture, re-indicate, minutes. */
  finishSetupMinutes: number;
}

/** Everything that changes with the material; the drawing, blank and machines stay the same. */
export interface PlasticRoute {
  key: "acetal" | "peek";
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Roughing removal rate, cubic inches a minute. */
  roughIn3PerMin: number;
  /** Finishing feed along the finishing path, inches a minute. */
  finishInPerMin: number;
  /** Program check, fixture, tools set, a first part cut and inspected, minutes (the first setup). */
  setupMinutes: number;
  /** Bench deburr, wash and pack, minutes a part. */
  deburrMinutes: number;
  /** Parts expected to move out of tolerance, basis points. */
  falloutBps: number;
  /** Null: rough and finish in one op. */
  anneal: Anneal | null;
}

export interface PlasticExample {
  partName: string;
  quantities: number[];
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  /** The finished part's volume, cubic inches (from the CAD model). */
  partVolumeIn3: number;
  /** Length of the finishing toolpath, inches (from CAM). */
  finishPathIn: number;
  /** Load, unload, tool changes and probing, minutes a part for each mill op. */
  nonCutMinutesPerOp: number;
  /** Index into machines for the mill and the bench. */
  mill: number;
  bench: number;
  acetal: PlasticRoute;
  peek: PlasticRoute;
  machines: PlasticMachine[];
  laborMarkupBps: number;
  materialMarkupBps: number;
  minimumLineCents: number;
}

export interface PlasticPlan {
  removedIn3: number;
  roughMinutes: number;
  finishMinutes: number;
  /** Mill minutes a part across every mill op, as typed (each op rounded up to the hundredth). */
  millMinutesPerPart: number;
}

export interface PlasticBreak {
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

export interface PlasticLines {
  operations: PlasticOperation[];
  finishing: PlasticFinishing[];
  falloutBps: number;
}

export interface PlasticQuote extends PlasticLines {
  break: PlasticBreak;
}

export interface PlasticMaterialResult {
  blankWeightLb: number;
  plan: PlasticPlan;
  quotes: PlasticQuote[];
}

export interface PlasticResult {
  blankVolumeIn3: number;
  acetal: PlasticMaterialResult;
  peek: PlasticMaterialResult;
  /** The acetal route with the PEEK bar swapped in, one per quantity. */
  swapped: PlasticQuote[];
  /** PEEK's line total ÷ acetal's, one per quantity. */
  ratios: number[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function blankVolumeIn3(e: PlasticExample): number {
  return e.blank.lengthIn * e.blank.widthIn * e.blank.thicknessIn;
}

export function blankWeightLb(e: PlasticExample, m: PlasticRoute): number {
  return blankVolumeIn3(e) * m.densityLbPerIn3;
}

/** The operations, the in-house anneal and the fallout one route puts on the quote line. */
export function routeLines(e: PlasticExample, m: PlasticRoute): PlasticLines {
  if (m.roughIn3PerMin <= 0 || m.finishInPerMin <= 0)
    throw new Error("the removal rate and finishing feed are above 0");
  if (m.falloutBps < 0 || m.falloutBps >= 10_000) throw new Error("fallout is below 100%");
  const removedIn3 = blankVolumeIn3(e) - e.partVolumeIn3;
  if (removedIn3 <= 0) throw new Error("the part is smaller than its blank");
  const rough = removedIn3 / m.roughIn3PerMin;
  const finish = e.finishPathIn / m.finishInPerMin;
  const deburr: PlasticOperation = {
    label: "Deburr, wash, pack",
    machine: e.bench,
    setupMinutes: 0,
    cycleMinutesPerPart: m.deburrMinutes,
  };
  if (!m.anneal)
    return {
      operations: [
        {
          label: `Mill the ${e.partName}: rough and finish, one op in a vise`,
          machine: e.mill,
          setupMinutes: m.setupMinutes,
          cycleMinutesPerPart: upToHundredth(rough + finish + e.nonCutMinutesPerOp),
        },
        deburr,
      ],
      finishing: [],
      falloutBps: m.falloutBps,
    };
  return {
    operations: [
      {
        label: `Rough the ${e.partName}, leaving stock to finish`,
        machine: e.mill,
        setupMinutes: m.setupMinutes,
        cycleMinutesPerPart: upToHundredth(rough + e.nonCutMinutesPerOp),
      },
      {
        label: `Finish the ${e.partName} after the anneal`,
        machine: e.mill,
        setupMinutes: m.anneal.finishSetupMinutes,
        cycleMinutesPerPart: upToHundredth(finish + e.nonCutMinutesPerOp),
      },
      deburr,
    ],
    finishing: [
      {
        label: m.anneal.label,
        perPartCents: m.anneal.perPartCents,
        lotChargeCents: m.anneal.loadCents,
      },
    ],
    falloutBps: m.falloutBps,
  };
}

export function routePlan(e: PlasticExample, m: PlasticRoute): PlasticPlan {
  const lines = routeLines(e, m);
  const removedIn3 = blankVolumeIn3(e) - e.partVolumeIn3;
  return {
    removedIn3,
    roughMinutes: removedIn3 / m.roughIn3PerMin,
    finishMinutes: e.finishPathIn / m.finishInPerMin,
    millMinutesPerPart:
      Math.round(
        lines.operations
          .filter((o) => o.machine === e.mill)
          .reduce((t, o) => t + o.cycleMinutesPerPart, 0) * 100,
      ) / 100,
  };
}

/** Prices one set of lines in one material at one quantity, as the costing engine does. */
export function priceLines(
  e: PlasticExample,
  m: PlasticRoute,
  lines: PlasticLines,
  quantity: number,
): PlasticBreak {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const starts = startsFor(quantity, lines.falloutBps);
  const materialCents = Math.max(
    roundCents(blankWeightLb(e, m) * starts * m.pricePerLbCents * (1 + pct(m.scrapBps))),
    m.materialMinimumCents,
  );
  let setupCents = 0;
  let runCents = 0;
  for (const op of lines.operations) {
    const machine = e.machines[op.machine];
    if (!machine) throw new Error(`no machine ${op.machine}`);
    setupCents += roundCents(
      (op.setupMinutes / 60) * (machine.setupRateCents ?? machine.hourlyRateCents),
    );
    runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
  }
  // In-house finishing is marked up at the labor rate, like setup and run time.
  const finishingCents = lines.finishing.reduce(
    (t, f) => t + Math.max(f.perPartCents * starts, f.lotChargeCents),
    0,
  );
  const extrasCents = 0;
  const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
  const markupCents =
    roundCents(materialCents * pct(e.materialMarkupBps)) +
    roundCents((setupCents + runCents + finishingCents) * pct(e.laborMarkupBps));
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

export function quoteRoute(e: PlasticExample, m: PlasticRoute, quantity: number): PlasticQuote {
  const lines = routeLines(e, m);
  return { ...lines, break: priceLines(e, m, lines, quantity) };
}

/** The acetal route's ops and fallout, priced with the PEEK bar: a material swap and nothing else. */
export function swappedQuote(e: PlasticExample, quantity: number): PlasticQuote {
  const lines = routeLines(e, e.acetal);
  return { ...lines, break: priceLines(e, e.peek, lines, quantity) };
}

export function pricePlasticExample(e: PlasticExample): PlasticResult {
  const one = (m: PlasticRoute): PlasticMaterialResult => ({
    blankWeightLb: blankWeightLb(e, m),
    plan: routePlan(e, m),
    quotes: e.quantities.map((q) => quoteRoute(e, m, q)),
  });
  const acetal = one(e.acetal);
  const peek = one(e.peek);
  return {
    blankVolumeIn3: blankVolumeIn3(e),
    acetal,
    peek,
    swapped: e.quantities.map((q) => swappedQuote(e, q)),
    ratios: e.quantities.map((_, i) => {
      const a = acetal.quotes[i]?.break.totalCents ?? 0;
      const p = peek.quotes[i]?.break.totalCents ?? 0;
      return p / a;
    }),
  };
}

/**
 * The made-up job on the page: an insulator block milled from a 4 × 3 × 1 in blank, quoted in acetal
 * and in PEEK at 5, 50 and 250. Every rate, removal rate, feed, time, oven charge, fallout and price
 * here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold
 * the margin already.
 */
export const EXAMPLE: PlasticExample = {
  partName: "block",
  quantities: [5, 50, 250],
  blank: { lengthIn: 4, widthIn: 3, thicknessIn: 1 },
  partVolumeIn3: 5,
  finishPathIn: 240,
  nonCutMinutesPerOp: 1.5,
  mill: 0,
  bench: 1,
  acetal: {
    key: "acetal",
    materialName: "acetal (POM) plate",
    densityLbPerIn3: ACETAL_LB_PER_IN3,
    pricePerLbCents: 600,
    scrapBps: 1_000,
    materialMinimumCents: 2_500,
    roughIn3PerMin: 8,
    finishInPerMin: 150,
    setupMinutes: 45,
    deburrMinutes: 3,
    falloutBps: 0,
    anneal: null,
  },
  peek: {
    key: "peek",
    materialName: "PEEK plate (unfilled)",
    densityLbPerIn3: PEEK_LB_PER_IN3,
    pricePerLbCents: 12_000,
    scrapBps: 1_000,
    materialMinimumCents: 15_000,
    roughIn3PerMin: 8,
    finishInPerMin: 100,
    setupMinutes: 45,
    deburrMinutes: 4,
    falloutBps: 500,
    anneal: {
      label: "Anneal after roughing (in-house oven)",
      perPartCents: 150,
      loadCents: 7_500,
      finishSetupMinutes: 40,
    },
  },
  machines: [
    { name: "3-axis VMC", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  minimumLineCents: 20_000,
};
