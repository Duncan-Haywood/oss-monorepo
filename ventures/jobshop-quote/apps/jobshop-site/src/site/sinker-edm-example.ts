// The arithmetic behind the /how-to-quote-sinker-edm guide. The page prints a worked example whose
// figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: the roughing burn
//    from the volume the electrode removes at a removal rate, the finishing burn from the cavity's
//    surface area at an area rate for the finish the drawing asks for, electrode changes and pick-ups
//    per part, the dielectric, filters and power as a cost per burn hour, and the electrodes
//    themselves: graphite and graphite-mill time per set, with one set burning a fixed number of
//    parts before it is worn out. Job Shop Quote does not compute these (it has no cavity or
//    electrode reader); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    a tool-steel block priced by the pound with a supplier minimum, one machine rate per operation,
//    the sinker's setup billed at a separate attended rate (the rate card's setup rate) while its burn
//    time bills at the lower unattended hourly rate, consumables and graphite as extras, an outside
//    polish with a lot minimum, markups and a line minimum.
//
// Electrode sets in a quote line. The engine has a per-lot amount and a per-part amount, so the sets
// are typed as the first set less one share on the lot, and one share (1 / parts per set) on each
// part. That counts 1 + (q − 1) / partsPerSet sets, which is exactly the whole number of sets the job
// burns, ceil(q / partsPerSet), whenever q − 1 is a multiple of partsPerSet; the example's quantities
// are chosen so it is, and the page says what happens at other quantities.
//
// apps/jobshop-quote/test/unit/site-sinker-edm-example.test.ts prices EXAMPLE (and the same job with
// burn time at the attended rate) with the real engine and checks every figure to the cent. The
// inputs are made up for illustration (labelled so on the page), never presented as industry figures.
// The one physical constant is the density of P20 mold steel.

import { startsFor } from "./quote-example";

export interface SinkerMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate (the rate card's setup rate). */
  setupRateCents: number | null;
}

export interface SinkerOperation {
  label: string;
  /** Index into SinkerEdmExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface SinkerExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface SinkerEdmExample {
  partName: string;
  quantities: number[];
  /** Steel the roughing electrode burns out after the pocket is rough milled, cubic inches. */
  roughVolumeIn3: number;
  /** Roughing removal rate, cubic inches an hour (graphite electrode, this steel, this depth). */
  roughIn3PerHour: number;
  /** Surface area of the cavity the finishing electrode burns to the drawing's finish, square inches. */
  finishAreaIn2: number;
  /** Finishing rate for that finish, square inches of cavity surface an hour. */
  finishIn2PerHour: number;
  /** Electrodes used on each part (a roughing and a finishing electrode). */
  electrodesPerPart: number;
  /** Changing to and picking up each electrode on the part, minutes. */
  changeMinutesPerElectrode: number;
  /** Dielectric filtration, filters and power per hour of burn time. */
  consumablesPerBurnHourCents: number;
  /** One electrode set: the graphite blocks for every electrode in it. */
  graphitePerSetCents: number;
  /** Graphite-mill run time to cut one electrode set. */
  millMinutesPerSet: number;
  /** Programming the electrodes and setting the graphite mill up, once per job. */
  electrodeProgramMinutes: number;
  /** Parts one set burns before it is worn past the drawing's tolerance. */
  partsPerSet: number;
  /** Index of the graphite mill in machines. */
  graphiteMill: number;
  sinker: { machine: number; setupMinutes: number };
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** Operations before the sinker (square the block, rough mill the pocket). */
  beforeOperations: SinkerOperation[];
  /** Operations after the sinker (inspection). */
  afterOperations: SinkerOperation[];
  machines: SinkerMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface SinkerBreak {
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

export interface SinkerResult {
  roughMinutesExact: number;
  roughMinutes: number;
  finishMinutesExact: number;
  finishMinutes: number;
  changeMinutes: number;
  /** Sinker minutes per part: roughing, finishing and electrode changes. */
  burnMinutes: number;
  blankWeightLb: number;
  consumablesCents: number;
  /** Graphite-mill minutes and graphite per part: one share of a set. */
  millMinutesPerPart: number;
  graphitePerPartCents: number;
  /** The first set less one share, on the lot. */
  millSetupMinutes: number;
  graphiteLotCents: number;
  /** Sets each break's line charges for (1 + (q − 1) / partsPerSet) and the sets it burns. */
  setsCharged: number[];
  setsBurned: number[];
  operations: SinkerOperation[];
  extras: SinkerExtra[];
  breaks: SinkerBreak[];
}

/** P20 mold steel, lb per cubic inch (about 7.85 g/cm³). */
export const P20_LB_PER_IN3 = 0.284;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

export function priceSinkerEdmExample(e: SinkerEdmExample): SinkerResult {
  if (e.roughIn3PerHour <= 0 || e.finishIn2PerHour <= 0) throw new Error("burn rates are above 0");
  if (!Number.isInteger(e.partsPerSet) || e.partsPerSet < 1)
    throw new Error("a set burns a whole number of parts, at least 1");
  const roughMinutesExact = (e.roughVolumeIn3 / e.roughIn3PerHour) * 60;
  const roughMinutes = upToHundredth(roughMinutesExact);
  const finishMinutesExact = (e.finishAreaIn2 / e.finishIn2PerHour) * 60;
  const finishMinutes = upToHundredth(finishMinutesExact);
  const changeMinutes = upToHundredth(e.electrodesPerPart * e.changeMinutesPerElectrode);
  const burnMinutes = roughMinutes + finishMinutes + changeMinutes;
  const consumablesCents = roundCents((burnMinutes / 60) * e.consumablesPerBurnHourCents);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  // One share of a set per part; the first set less one share on the lot.
  const millMinutesPerPart = upToHundredth(e.millMinutesPerSet / e.partsPerSet);
  const millSetupMinutes = e.electrodeProgramMinutes + e.millMinutesPerSet - millMinutesPerPart;
  const graphitePerPartCents = roundCents(e.graphitePerSetCents / e.partsPerSet);
  const graphiteLotCents = e.graphitePerSetCents - graphitePerPartCents;

  const m = e.sinker.machine;
  const g = e.graphiteMill;
  const operations: SinkerOperation[] = [
    ...e.beforeOperations,
    {
      label: "Graphite mill: program, set up and cut the first electrode set",
      machine: g,
      setupMinutes: millSetupMinutes,
      cycleMinutesPerPart: 0,
    },
    {
      label: `Graphite mill: replacement electrodes, one set per ${e.partsPerSet} parts`,
      machine: g,
      setupMinutes: 0,
      cycleMinutesPerPart: millMinutesPerPart,
    },
    {
      label: "Sinker EDM: change and pick up each electrode",
      machine: m,
      setupMinutes: e.sinker.setupMinutes,
      cycleMinutesPerPart: changeMinutes,
    },
    {
      label: "Sinker EDM: roughing burn",
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: roughMinutes,
    },
    {
      label: "Sinker EDM: finishing burn",
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: finishMinutes,
    },
    ...e.afterOperations,
  ];
  const extras: SinkerExtra[] = [
    {
      label: "Graphite for the electrodes",
      perPartCents: graphitePerPartCents,
      lotCents: graphiteLotCents,
    },
    { label: "Dielectric, filters and power", perPartCents: consumablesCents, lotCents: 0 },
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
    const extrasCents = extras.reduce((s, x) => s + x.perPartCents * quantity + x.lotCents, 0);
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
    roughMinutesExact,
    roughMinutes,
    finishMinutesExact,
    finishMinutes,
    changeMinutes,
    burnMinutes,
    blankWeightLb,
    consumablesCents,
    millMinutesPerPart,
    graphitePerPartCents,
    millSetupMinutes,
    graphiteLotCents,
    setsCharged: e.quantities.map((q) => 1 + (q - 1) / e.partsPerSet),
    setsBurned: e.quantities.map((q) => Math.ceil(q / e.partsPerSet)),
    operations,
    extras,
    breaks,
  };
}

/** The same job with the sinker's burn time billed at its attended (setup) rate. */
export function attendedRateVariant(e: SinkerEdmExample): SinkerEdmExample {
  return {
    ...e,
    machines: e.machines.map((machine, i) =>
      i === e.sinker.machine && machine.setupRateCents !== null
        ? { ...machine, hourlyRateCents: machine.setupRateCents }
        : machine,
    ),
  };
}

/**
 * The made-up job on the page: a pre-hardened P20 mold insert with a ribbed cavity. The block is
 * squared and the pocket rough milled, a roughing and a finishing graphite electrode are cut on a
 * graphite mill, the ribs are burned on a sinker EDM, the cavity is polished by a vendor and the
 * insert inspected, quoted at 1, 5 and 25. One electrode set burns 4 inserts. Every rate, speed and
 * price here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken
 * to hold the margin already.
 */
export const EXAMPLE: SinkerEdmExample = {
  partName: "mold insert",
  quantities: [1, 5, 25],
  roughVolumeIn3: 0.42,
  roughIn3PerHour: 0.5,
  finishAreaIn2: 6.2,
  finishIn2PerHour: 4,
  electrodesPerPart: 2,
  changeMinutesPerElectrode: 4,
  consumablesPerBurnHourCents: 400,
  graphitePerSetCents: 9_600,
  millMinutesPerSet: 72,
  electrodeProgramMinutes: 45,
  partsPerSet: 4,
  graphiteMill: 1,
  sinker: { machine: 2, setupMinutes: 50 },
  blank: { lengthIn: 4.5, widthIn: 3.5, thicknessIn: 2.06 },
  materialName: "P20 mold steel block (pre-hardened)",
  densityLbPerIn3: P20_LB_PER_IN3,
  pricePerLbCents: 420,
  scrapBps: 500,
  materialMinimumCents: 4_500,
  beforeOperations: [
    {
      label: "Square the block and rough mill the pocket",
      machine: 0,
      setupMinutes: 40,
      cycleMinutesPerPart: 32,
    },
  ],
  afterOperations: [
    {
      label: "Inspect the cavity depth and rib widths",
      machine: 3,
      setupMinutes: 0,
      cycleMinutesPerPart: 20,
    },
  ],
  machines: [
    { name: "CNC mill", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Graphite mill", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "Sinker EDM", hourlyRateCents: 5_000, setupRateCents: 9_500 },
    { name: "Inspection bench", hourlyRateCents: 6_500, setupRateCents: null },
  ],
  finishingName: "Cavity polish (outside vendor)",
  finishingPerPartCents: 3_500,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 30_000,
};
