// The arithmetic behind the /how-to-quote-powder-coating guide. The page prints a worked example whose
// figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: the coated area
//    from the part's size, the powder a part uses from the area, film thickness, specific gravity,
//    transfer efficiency and reclaim, the spray minutes from the area, and the wash-line and oven
//    minutes as each part's share of a rack and an oven batch. Job Shop Quote does not compute these
//    (it has no surface-area reader or coating model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for a coating job on the customer's parts: customer-supplied material (no material line), one
//    machine rate per operation, the colour change and the oven warm-up as setups, powder and masking
//    caps as per-part extras (marked up at the material rate), a recoat allowance as fallout, and a
//    line minimum.
//
// apps/jobshop-quote/test/unit/site-powder-coating-example.test.ts prices EXAMPLE with the real engine,
// both colours, and checks every figure to the cent. The inputs are made up for illustration (labelled
// so on the page), never presented as industry figures. The one physical constant is the coverage of a
// pound of powder of specific gravity 1 at one mil, the same constant the free powder coating job
// price calculator uses (ventures/powder-coating-job-price-calculator/calc.mjs).

import { startsFor } from "./quote-example";

/** Square feet one pound of powder of specific gravity 1 covers at 1 mil: 453.6 cm³ spread 0.00254 cm thick. */
export const COVERAGE_FT2_PER_LB_AT_1_MIL = 192.2;

export interface PowderMachine {
  name: string;
  hourlyRateCents: number;
}

export interface PowderColour {
  /** Short name used in the table heading. */
  label: string;
  /** The powder as the rate sheet names it. */
  name: string;
  pricePerLbCents: number;
  /** Share of the overspray caught and sprayed again, basis points. */
  reclaimBps: number;
  /** Booth cleanout and gun purge before this colour, once per job. */
  colourChangeMinutes: number;
}

export interface PowderOperation {
  label: string;
  /** Index into PowderCoatingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface PowderCoatingExample {
  partName: string;
  /** Flat panel with a flange folded up on all four sides; both faces are coated. */
  panel: { lengthIn: number; widthIn: number; flangeIn: number; gauge: string };
  quantities: number[];
  filmMils: number;
  specificGravity: number;
  /** Share of the powder leaving the gun that lands on the part, basis points. */
  transferEfficiencyBps: number;
  colours: PowderColour[];
  mask: { machine: number; caps: number; minutesPerCap: number; capCents: number };
  wash: {
    machine: number;
    /** Checking and heating the wash stages, once per job. */
    setupMinutes: number;
    hangMinutesPerPart: number;
    /** One rack through wash, rinse and dry-off. */
    rackCycleMinutes: number;
    partsPerRack: number;
  };
  spray: { machine: number; sqFtPerMinute: number };
  cure: {
    machine: number;
    warmUpMinutes: number;
    /** Load, ramp, time at temperature and unload, per oven batch. */
    batchCycleMinutes: number;
    partsPerBatch: number;
  };
  /** Unrack, pull the caps, inspect and pack; the first-piece film and adhesion check as its setup. */
  finish: {
    machine: number;
    firstPieceCheckMinutes: number;
    minutesPerPart: number;
  };
  machines: PowderMachine[];
  /** Parts stripped and recoated, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface PowderBreak {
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

/** What the oven actually runs at one break against what the per-part share charges for. */
export interface OvenCheck {
  quantity: number;
  starts: number;
  batches: number;
  /** Parts in the last batch. */
  lastBatchParts: number;
  ovenMinutes: number;
  chargedMinutes: number;
  /** Oven minutes run but not charged (negative: charged for more than ran). */
  shortMinutes: number;
  shortCents: number;
}

export interface PowderColourResult {
  colour: PowderColour;
  /** Pounds bought per part: applied plus the overspray that is not reclaimed. */
  powderLbPerPart: number;
  powderCentsExact: number;
  /** Powder plus masking caps per part, each rounded to the cent. */
  powderCents: number;
  operations: PowderOperation[];
  breaks: PowderBreak[];
}

export interface PowderResult {
  /** Coated area per part, square inches and square feet. */
  areaIn2: number;
  areaFt2: number;
  /** Square feet one pound covers at this film and specific gravity. */
  coverageFt2PerLb: number;
  /** Pounds that end up on the part. */
  appliedLb: number;
  /** Pounds that miss the part on the first pass. */
  oversprayLb: number;
  maskMinutes: number;
  washMinutesExact: number;
  washMinutes: number;
  sprayMinutesExact: number;
  sprayMinutes: number;
  cureMinutesExact: number;
  cureMinutes: number;
  capsCents: number;
  colours: PowderColourResult[];
  oven: OvenCheck[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Both faces of a flat panel with a flange on every side; the sheet's cut edges are left out. */
export function panelAreaIn2(p: PowderCoatingExample["panel"]): number {
  return 2 * (p.lengthIn * p.widthIn + 2 * (p.lengthIn + p.widthIn) * p.flangeIn);
}

/** Square feet a pound covers: 192.2 ÷ (specific gravity × mils). */
export const coverageFt2PerLb = (specificGravity: number, mils: number) =>
  COVERAGE_FT2_PER_LB_AT_1_MIL / (specificGravity * mils);

function priceColour(
  e: PowderCoatingExample,
  colour: PowderColour,
  shared: Omit<PowderResult, "colours" | "oven">,
): PowderColourResult {
  if (colour.reclaimBps < 0 || colour.reclaimBps > 10_000)
    throw new Error("reclaim is between 0 and 100%");
  const powderLbPerPart = shared.appliedLb + shared.oversprayLb * (1 - pct(colour.reclaimBps));
  const powderCentsExact = powderLbPerPart * colour.pricePerLbCents;
  const powderCents = roundCents(powderCentsExact);
  const operations: PowderOperation[] = [
    {
      label: "Mask threads and holes",
      machine: e.mask.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: shared.maskMinutes,
    },
    {
      label: "Hang and pretreat",
      machine: e.wash.machine,
      setupMinutes: e.wash.setupMinutes,
      cycleMinutesPerPart: shared.washMinutes,
    },
    {
      label: `Spray (colour change as setup)`,
      machine: e.spray.machine,
      setupMinutes: colour.colourChangeMinutes,
      cycleMinutesPerPart: shared.sprayMinutes,
    },
    {
      label: "Cure (oven warm-up as setup)",
      machine: e.cure.machine,
      setupMinutes: e.cure.warmUpMinutes,
      cycleMinutesPerPart: shared.cureMinutes,
    },
    {
      label: "Unrack, unmask, inspect and pack",
      machine: e.finish.machine,
      setupMinutes: e.finish.firstPieceCheckMinutes,
      cycleMinutesPerPart: e.finish.minutesPerPart,
    },
  ];
  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    // The customer's parts: no material line.
    const materialCents = 0;
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = 0;
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = powderCents * quantity + shared.capsCents * quantity;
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
  return { colour, powderLbPerPart, powderCentsExact, powderCents, operations, breaks };
}

export function pricePowderCoatingExample(e: PowderCoatingExample): PowderResult {
  if (e.transferEfficiencyBps <= 0 || e.transferEfficiencyBps > 10_000)
    throw new Error("transfer efficiency is above 0 and at most 100%");
  if (e.wash.partsPerRack < 1 || e.cure.partsPerBatch < 1)
    throw new Error("a rack and an oven batch hold at least one part");
  const areaIn2 = panelAreaIn2(e.panel);
  const areaFt2 = areaIn2 / 144;
  const coverage = coverageFt2PerLb(e.specificGravity, e.filmMils);
  const appliedLb = areaFt2 / coverage;
  const oversprayLb = appliedLb / pct(e.transferEfficiencyBps) - appliedLb;
  const maskMinutes = upToHundredth(e.mask.caps * e.mask.minutesPerCap);
  const washMinutesExact =
    e.wash.hangMinutesPerPart + e.wash.rackCycleMinutes / e.wash.partsPerRack;
  const washMinutes = upToHundredth(washMinutesExact);
  const sprayMinutesExact = areaFt2 / e.spray.sqFtPerMinute;
  const sprayMinutes = upToHundredth(sprayMinutesExact);
  const cureMinutesExact = e.cure.batchCycleMinutes / e.cure.partsPerBatch;
  const cureMinutes = upToHundredth(cureMinutesExact);
  const capsCents = roundCents(e.mask.caps * e.mask.capCents);
  const shared = {
    areaIn2,
    areaFt2,
    coverageFt2PerLb: coverage,
    appliedLb,
    oversprayLb,
    maskMinutes,
    washMinutesExact,
    washMinutes,
    sprayMinutesExact,
    sprayMinutes,
    cureMinutesExact,
    cureMinutes,
    capsCents,
  };
  const ovenRate = e.machines[e.cure.machine]?.hourlyRateCents ?? 0;
  const oven = e.quantities.map((quantity): OvenCheck => {
    const starts = startsFor(quantity, e.falloutBps);
    const batches = Math.ceil(starts / e.cure.partsPerBatch);
    const lastBatchParts = starts - (batches - 1) * e.cure.partsPerBatch;
    const ovenMinutes = batches * e.cure.batchCycleMinutes;
    const chargedMinutes = Math.round(starts * cureMinutes * 100) / 100;
    const shortMinutes = Math.round((ovenMinutes - chargedMinutes) * 100) / 100;
    return {
      quantity,
      starts,
      batches,
      lastBatchParts,
      ovenMinutes,
      chargedMinutes,
      shortMinutes,
      shortCents: roundCents((shortMinutes / 60) * ovenRate),
    };
  });
  return { ...shared, colours: e.colours.map((c) => priceColour(e, c, shared)), oven };
}

/**
 * The made-up job on the page: a steel guard panel with a flange on all four sides, the customer's
 * parts, masked, washed, sprayed, cured, inspected and packed in house, quoted at 8, 48 and 200 in a
 * custom colour (its own booth cleanout, no reclaim) and in the shop's standing black (sprayed on the
 * day the booth is already black, overspray reclaimed). Every rate, speed, price and efficiency here
 * is invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: PowderCoatingExample = {
  partName: "guard panel",
  panel: { lengthIn: 24, widthIn: 18, flangeIn: 1, gauge: "11 ga" },
  quantities: [8, 48, 200],
  filmMils: 3,
  specificGravity: 1.6,
  transferEfficiencyBps: 6_000,
  colours: [
    {
      label: "Custom colour",
      name: "Custom colour polyester (no reclaim)",
      pricePerLbCents: 1_400,
      reclaimBps: 0,
      colourChangeMinutes: 45,
    },
    {
      label: "House black",
      name: "Black polyester (reclaimed)",
      pricePerLbCents: 800,
      reclaimBps: 5_000,
      colourChangeMinutes: 0,
    },
  ],
  mask: { machine: 0, caps: 6, minutesPerCap: 0.3, capCents: 7 },
  wash: {
    machine: 1,
    setupMinutes: 20,
    hangMinutesPerPart: 1.5,
    rackCycleMinutes: 12,
    partsPerRack: 8,
  },
  spray: { machine: 2, sqFtPerMinute: 2.5 },
  cure: { machine: 3, warmUpMinutes: 30, batchCycleMinutes: 25, partsPerBatch: 16 },
  finish: { machine: 0, firstPieceCheckMinutes: 15, minutesPerPart: 2.5 },
  machines: [
    { name: "Bench", hourlyRateCents: 6_000 },
    { name: "Wash line", hourlyRateCents: 7_000 },
    { name: "Spray booth", hourlyRateCents: 8_500 },
    { name: "Cure oven", hourlyRateCents: 9_000 },
  ],
  falloutBps: 300,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 0,
  minimumLineCents: 17_500,
};
