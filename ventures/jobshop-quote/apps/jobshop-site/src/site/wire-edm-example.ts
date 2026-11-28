// The arithmetic behind the /how-to-quote-wire-edm guide. The page prints a worked example whose
// figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: the cut length
//    from the profiles and lead-ins, the main cut from the cut area (length × thickness) at an area
//    speed, the skim passes from the length at a linear speed, wire threading per start hole, and the
//    wire, filters and resin as a cost per hour of burn time. Job Shop Quote does not compute these
//    (it has no wire path reader); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    a tool-steel blank priced by the pound with a supplier minimum, one machine rate per operation,
//    the wire EDM's setups billed at a separate attended rate (the rate card's setup rate) while its
//    burn time bills at the lower unattended hourly rate, consumables as a per-part extra, an outside
//    heat treat with a lot minimum, markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-wire-edm-example.test.ts prices EXAMPLE (and the same job with
// burn time at the attended rate) with the real engine and checks every figure to the cent. The
// inputs are made up for illustration (labelled so on the page), never presented as industry figures.
// The one physical constant is the density of D2 tool steel.

import { startsFor } from "./quote-example";

export interface EdmMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate (the rate card's setup rate). */
  setupRateCents: number | null;
}

export interface EdmOperation {
  label: string;
  /** Index into WireEdmExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface WireEdmExample {
  partName: string;
  quantities: number[];
  /** Each closed profile the wire cuts; every profile needs its own start (an inside one a start hole). */
  profiles: { label: string; lengthIn: number }[];
  /** Lead-in and lead-out per start, inches of extra path. */
  leadInIn: number;
  /** Plate thickness the wire cuts through, inches. */
  thicknessIn: number;
  /** Main (rough) cut speed, square inches of cut area (length × thickness) per hour. */
  roughIn2PerHour: number;
  skimPasses: number;
  /** Skim speed, inches of path per minute (thin cuts for size and finish). */
  skimInPerMin: number;
  /** Threading the wire and pulling the slug, minutes per start. */
  threadMinutesPerStart: number;
  /** Wire, filters, resin and power per hour of burn time. */
  consumablesPerBurnHourCents: number;
  edm: { machine: number; setupMinutes: number };
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Operations before the wire (square, drill start holes, grind after heat treat). */
  beforeOperations: EdmOperation[];
  /** Operations after the wire (inspection). */
  afterOperations: EdmOperation[];
  machines: EdmMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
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

export interface EdmResult {
  /** Profiles plus a lead-in at each start, inches. */
  cutLengthIn: number;
  /** Cut length × thickness, square inches. */
  cutAreaIn2: number;
  roughMinutesExact: number;
  roughMinutes: number;
  skimMinutesExact: number;
  skimMinutes: number;
  threadMinutes: number;
  /** Wire minutes per part: rough, skims and threading. */
  burnMinutes: number;
  blankWeightLb: number;
  consumablesCents: number;
  operations: EdmOperation[];
  breaks: EdmBreak[];
}

/** D2 tool steel, lb per cubic inch (about 7.7 g/cm³). */
export const D2_LB_PER_IN3 = 0.278;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Cut length: every profile plus one lead-in per start (one start per closed profile). */
export const cutLengthIn = (e: Pick<WireEdmExample, "profiles" | "leadInIn">) =>
  e.profiles.reduce((s, p) => s + p.lengthIn, 0) + e.profiles.length * e.leadInIn;

export function priceWireEdmExample(e: WireEdmExample): EdmResult {
  if (e.roughIn2PerHour <= 0 || e.skimInPerMin <= 0) throw new Error("cut speeds are above 0");
  if (e.profiles.length === 0) throw new Error("the wire cuts at least one profile");
  const length = cutLengthIn(e);
  const area = length * e.thicknessIn;
  const roughMinutesExact = (area / e.roughIn2PerHour) * 60;
  const roughMinutes = upToHundredth(roughMinutesExact);
  const skimMinutesExact = (e.skimPasses * length) / e.skimInPerMin;
  const skimMinutes = upToHundredth(skimMinutesExact);
  const threadMinutes = upToHundredth(e.profiles.length * e.threadMinutesPerStart);
  const burnMinutes = roughMinutes + skimMinutes + threadMinutes;
  const consumablesCents = roundCents((burnMinutes / 60) * e.consumablesPerBurnHourCents);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  const m = e.edm.machine;
  const operations: EdmOperation[] = [
    ...e.beforeOperations,
    {
      label: "Wire EDM: thread at each start, pull the slug",
      machine: m,
      setupMinutes: e.edm.setupMinutes,
      cycleMinutesPerPart: threadMinutes,
    },
    { label: "Wire EDM: main cut", machine: m, setupMinutes: 0, cycleMinutesPerPart: roughMinutes },
    {
      label: `Wire EDM: ${e.skimPasses} skim ${e.skimPasses === 1 ? "pass" : "passes"}`,
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: skimMinutes,
    },
    ...e.afterOperations,
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(blankWeightLb * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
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
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = consumablesCents * quantity;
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
  return {
    cutLengthIn: length,
    cutAreaIn2: area,
    roughMinutesExact,
    roughMinutes,
    skimMinutesExact,
    skimMinutes,
    threadMinutes,
    burnMinutes,
    blankWeightLb,
    consumablesCents,
    operations,
    breaks,
  };
}

/** The same job with the wire EDM's burn time billed at its attended (setup) rate. */
export function attendedRateVariant(e: WireEdmExample): WireEdmExample {
  return {
    ...e,
    machines: e.machines.map((machine, i) =>
      i === e.edm.machine && machine.setupRateCents !== null
        ? { ...machine, hourlyRateCents: machine.setupRateCents }
        : machine,
    ),
  };
}

/**
 * The made-up job on the page: a D2 tool-steel die insert with a die opening and an outside profile,
 * squared and drilled for its start hole, vacuum heat treated by a vendor, ground parallel, then wire
 * cut with two skim passes and inspected, quoted at 1, 4 and 20. Every rate, speed and price here is
 * invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: WireEdmExample = {
  partName: "die insert",
  quantities: [1, 4, 20],
  profiles: [
    { label: "die opening", lengthIn: 5.8 },
    { label: "outside profile", lengthIn: 11.4 },
  ],
  leadInIn: 0.3,
  thicknessIn: 1,
  roughIn2PerHour: 7,
  skimPasses: 2,
  skimInPerMin: 1.2,
  threadMinutesPerStart: 2,
  consumablesPerBurnHourCents: 550,
  edm: { machine: 2, setupMinutes: 45 },
  blank: { lengthIn: 4.25, widthIn: 3.25, thicknessIn: 1.06 },
  materialName: "D2 tool steel plate (annealed)",
  densityLbPerIn3: D2_LB_PER_IN3,
  pricePerLbCents: 900,
  scrapBps: 500,
  materialMinimumCents: 4_000,
  beforeOperations: [
    {
      label: "Square the blank, drill the start hole",
      machine: 0,
      setupMinutes: 30,
      cycleMinutesPerPart: 18,
    },
    {
      label: "Grind top and bottom parallel after heat treat",
      machine: 1,
      setupMinutes: 20,
      cycleMinutesPerPart: 15,
    },
  ],
  afterOperations: [
    {
      label: "Inspect the profile and opening",
      machine: 3,
      setupMinutes: 0,
      cycleMinutesPerPart: 15,
    },
  ],
  machines: [
    { name: "CNC mill", hourlyRateCents: 9_000, setupRateCents: null },
    { name: "Surface grinder", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Wire EDM", hourlyRateCents: 4_500, setupRateCents: 9_500 },
    { name: "Inspection bench", hourlyRateCents: 6_500, setupRateCents: null },
  ],
  finishingName: "Vacuum heat treat (outside vendor)",
  finishingPerPartCents: 2_800,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
