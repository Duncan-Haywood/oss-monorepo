// The arithmetic behind the /how-to-quote-assembly guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Two parts:
//
// 1. The estimator's own work before anything is typed into a quote: the bill of materials split into
//    parts the shop makes and parts it buys, the bought parts per assembly with a loss allowance, the
//    quantity of each made part at every assembly quantity (quantity per assembly × assemblies), and
//    the build time added up from a list of timed elements. Job Shop Quote does not compute these (it
//    has no bill of materials and no parent line); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    each made part is its own quote line (a per_stock material, one machine rate per operation, an
//    outside finish with its lot minimum), and the assembly is one more line with no material of its
//    own, the bought parts and the packaging as extras per assembly, and the kitting, build and
//    inspection as bench operations. Markups and the line minimum apply to every line.
//
// apps/jobshop-quote/test/unit/site-assembly-example.test.ts prices every line of EXAMPLE with the
// real engine and checks every figure to the cent. Every input is made up for illustration (labelled
// so on the page), never presented as an industry figure or a supplier's price.

import { startsFor } from "./quote-example";

export interface AssemblyMachine {
  name: string;
  hourlyRateCents: number;
}

export interface AssemblyOperation {
  label: string;
  /** Index into AssemblyExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface AssemblyFinish {
  name: string;
  perPartCents: number;
  lotChargeCents: number;
}

/** A part the shop makes, quoted on its own line. */
export interface MadePart {
  name: string;
  perAssembly: number;
  materialName: string;
  stockDescription: string;
  /** One precut blank per part (a per_stock material, one part per stock piece). */
  stockPriceCents: number;
  operations: AssemblyOperation[];
  finish: AssemblyFinish;
}

/** A part the shop buys and puts into each assembly. */
export interface BoughtPart {
  /** Generic, as a bill of materials names it, without a maker's part number. */
  description: string;
  perAssembly: number;
  /** Price per piece, cents. */
  pieceCents: number;
}

/** One timed step of the build, from the shop's own time standards. */
export interface BuildElement {
  description: string;
  count: number;
  secondsEach: number;
}

export interface AssemblyExample {
  assemblyName: string;
  /** Assemblies quoted. Each made part's line is quoted at perAssembly × each of these. */
  quantities: number[];
  made: MadePart[];
  bought: BoughtPart[];
  /** Bought pieces lost, dropped or damaged in the build, basis points of the pieces used. */
  boughtLossBps: number;
  build: BuildElement[];
  /** Pulling and counting the kit for the lot, then a few minutes per assembly to stage it. */
  kit: AssemblyOperation;
  /** The first unit built slowly against the drawing, with the work instruction and its photos. */
  firstBuildMinutes: number;
  buildMachine: number;
  /** Final inspection, the label and the box, per assembly. */
  inspectPack: AssemblyOperation;
  packagingCents: number;
  machines: AssemblyMachine[];
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface LineBreak {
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

/** A quote line as the app would hold it. */
export interface PricedLine {
  name: string;
  perAssembly: number;
  /** Null: the line has no rate-card material (the assembly line). */
  material: { name: string; description: string; stockPriceCents: number } | null;
  operations: AssemblyOperation[];
  finish: AssemblyFinish | null;
  extras: { label: string; perPartCents: number; lotCents: number }[];
  quantities: number[];
  breaks: LineBreak[];
}

export interface RollUp {
  assemblies: number;
  /** Σ each line's price each × its quantity per assembly. */
  perAssemblyCents: number;
  /** Σ every line's total. */
  totalCents: number;
  /** Line-minimum top-ups across the lines at this quantity. */
  minimumAdjustmentCents: number;
}

export interface AssemblyResult {
  /** Bought parts per assembly with no allowance, cents (exact). */
  boughtNoLossCents: number;
  /** With the loss allowance, rounded to the cent: the per-assembly extra. */
  boughtCents: number;
  /** Build minutes per assembly, exact and rounded up to the hundredth as typed. */
  buildSecondsTotal: number;
  buildMinutes: number;
  lines: PricedLine[];
  rollUps: RollUp[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

function priceLine(e: AssemblyExample, line: Omit<PricedLine, "breaks">): LineBreak[] {
  return line.quantities.map((quantity) => {
    const starts = startsFor(quantity, 0);
    const materialCents = line.material ? starts * line.material.stockPriceCents : 0;
    let setupCents = 0;
    let runCents = 0;
    for (const op of line.operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = line.finish
      ? Math.max(line.finish.perPartCents * starts, line.finish.lotChargeCents)
      : 0;
    const extrasCents = line.extras.reduce((s, x) => s + x.perPartCents * quantity + x.lotCents, 0);
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps)) +
      roundCents(extrasCents * pct(e.materialMarkupBps));
    const priced = costCents + markupCents;
    const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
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

export function priceAssemblyExample(e: AssemblyExample): AssemblyResult {
  if (e.boughtLossBps < 0 || e.boughtLossBps >= 10_000)
    throw new Error("the loss allowance is at least 0 and under 100%");
  for (const m of e.made)
    if (!Number.isInteger(m.perAssembly) || m.perAssembly < 1)
      throw new Error(`${m.name}: a whole number per assembly`);
  const boughtNoLossCents = e.bought.reduce((s, b) => s + b.perAssembly * b.pieceCents, 0);
  const boughtCents = roundCents(boughtNoLossCents * (1 + pct(e.boughtLossBps)));
  const buildSecondsTotal = e.build.reduce((s, b) => s + b.count * b.secondsEach, 0);
  const buildMinutes = upToHundredth(buildSecondsTotal / 60);

  const madeLines: Omit<PricedLine, "breaks">[] = e.made.map((m) => ({
    name: m.name,
    perAssembly: m.perAssembly,
    material: {
      name: m.materialName,
      description: m.stockDescription,
      stockPriceCents: m.stockPriceCents,
    },
    operations: m.operations,
    finish: m.finish,
    extras: [],
    quantities: e.quantities.map((q) => q * m.perAssembly),
  }));
  const assemblyLine: Omit<PricedLine, "breaks"> = {
    name: `${e.assemblyName}, assemble`,
    perAssembly: 1,
    material: null,
    operations: [
      e.kit,
      {
        label: "Build, test and torque-mark",
        machine: e.buildMachine,
        setupMinutes: e.firstBuildMinutes,
        cycleMinutesPerPart: buildMinutes,
      },
      e.inspectPack,
    ],
    finish: null,
    extras: [
      { label: "Bought parts, with loss allowance", perPartCents: boughtCents, lotCents: 0 },
      { label: "Box, foam and label", perPartCents: e.packagingCents, lotCents: 0 },
    ],
    quantities: e.quantities,
  };
  const lines: PricedLine[] = [...madeLines, assemblyLine].map((l) => ({
    ...l,
    breaks: priceLine(e, l),
  }));
  const rollUps: RollUp[] = e.quantities.map((assemblies, i) => {
    let perAssemblyCents = 0;
    let totalCents = 0;
    let minimumAdjustmentCents = 0;
    for (const l of lines) {
      const b = l.breaks[i];
      if (!b) throw new Error("a break per quantity");
      perAssemblyCents += b.unitPriceCents * l.perAssembly;
      totalCents += b.totalCents;
      minimumAdjustmentCents += b.minimumAdjustmentCents;
    }
    return { assemblies, perAssemblyCents, totalCents, minimumAdjustmentCents };
  });
  return { boughtNoLossCents, boughtCents, buildSecondsTotal, buildMinutes, lines, rollUps };
}

/**
 * The made-up job on the page: a conveyor idler assembly of two machined, anodized aluminum end
 * brackets and one turned, black-oxided steel shaft (both made in the shop) with bought bearings,
 * retaining rings and screws, built, tested and boxed, quoted at 5, 25 and 100 assemblies. Every
 * rate, time and price is invented to show the arithmetic; labor markup is 0 because the shop rates
 * are taken to hold the margin already.
 */
export const EXAMPLE: AssemblyExample = {
  assemblyName: "Idler assembly",
  quantities: [5, 25, 100],
  made: [
    {
      name: "End bracket",
      perAssembly: 2,
      materialName: "6061-T6 aluminum, precut blank",
      stockDescription: "3 × 4 × 0.75 in precut blank",
      stockPriceCents: 340,
      operations: [
        { label: "Mill, op 1", machine: 0, setupMinutes: 40, cycleMinutesPerPart: 4.5 },
        { label: "Mill, op 2", machine: 0, setupMinutes: 25, cycleMinutesPerPart: 2 },
        { label: "Deburr", machine: 2, setupMinutes: 0, cycleMinutesPerPart: 1 },
      ],
      finish: { name: "Clear anodize (outside vendor)", perPartCents: 150, lotChargeCents: 12_500 },
    },
    {
      name: "Shaft",
      perAssembly: 1,
      materialName: "1045 steel, precut bar",
      stockDescription: "0.75 in round × 7 in precut",
      stockPriceCents: 210,
      operations: [
        {
          label: "Turn, groove and chamfer",
          machine: 1,
          setupMinutes: 35,
          cycleMinutesPerPart: 3.2,
        },
      ],
      finish: { name: "Black oxide (outside vendor)", perPartCents: 60, lotChargeCents: 9_500 },
    },
  ],
  bought: [
    { description: "flanged ball bearing, 0.75 in bore", perAssembly: 2, pieceCents: 420 },
    { description: "external retaining ring, 0.75 in", perAssembly: 2, pieceCents: 18 },
    { description: "socket head cap screw, 1/4-20 × 3/4", perAssembly: 4, pieceCents: 22 },
    { description: "flat washer, 1/4 in", perAssembly: 4, pieceCents: 4 },
  ],
  boughtLossBps: 200,
  build: [
    { description: "Press a bearing into a bracket", count: 2, secondsEach: 45 },
    { description: "Slide the shaft through, fit a retaining ring", count: 2, secondsEach: 20 },
    { description: "Screw, threadlocker, torque and mark", count: 4, secondsEach: 25 },
    { description: "Spin by hand, check end play", count: 1, secondsEach: 60 },
    { description: "Pick up and set down the assembly", count: 1, secondsEach: 30 },
  ],
  kit: { label: "Kit the lot", machine: 2, setupMinutes: 20, cycleMinutesPerPart: 0.5 },
  firstBuildMinutes: 45,
  buildMachine: 2,
  inspectPack: {
    label: "Final inspection and pack",
    machine: 2,
    setupMinutes: 0,
    cycleMinutesPerPart: 1.5,
  },
  packagingCents: 185,
  machines: [
    { name: "3-axis mill", hourlyRateCents: 11_000 },
    { name: "CNC lathe", hourlyRateCents: 9_500 },
    { name: "Assembly bench", hourlyRateCents: 6_000 },
  ],
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
