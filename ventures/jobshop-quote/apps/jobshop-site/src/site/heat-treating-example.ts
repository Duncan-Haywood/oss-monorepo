// The arithmetic behind the /how-to-quote-heat-treating guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: each part's weight
//    from its size and the steel's density, how many parts a furnace load holds (the lesser of the
//    furnace's weight limit and the spots the baskets or fixtures give), the soak from the thickest
//    section at the shop's own minutes per inch, the load's whole cycle, and each part's share of it.
//    Job Shop Quote does not compute these (it has no furnace or load model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for heat treating the customer's parts: customer-supplied material (no material line), one
//    machine rate per operation, the furnace recipe and atmosphere conditioning, the temper furnace's
//    set-up and the first-piece hardness check as setups, the rust preventive and bag as a per-part
//    extra (marked up at the material rate), a re-treat allowance as fallout, and a line minimum that
//    plays the part of a lot charge.
// 3. The load check: what the furnaces actually run at each break against what the per-part share
//    charges for, and what one full load costs, so the page can say where the lot charge must sit.
//
// apps/jobshop-quote/test/unit/site-heat-treating-example.test.ts prices EXAMPLE with the real engine
// and checks every break to the cent. The inputs are made up for illustration (labelled so on the
// page), never presented as industry figures or as a heat-treat recipe. The one physical constant is
// the density of carbon and alloy steel, 0.284 lb per cubic inch, shared with the welding guide.

import { startsFor } from "./quote-example";
import { STEEL_LB_PER_IN3 } from "./welding-example";

export { STEEL_LB_PER_IN3 };

export interface HeatMachine {
  name: string;
  hourlyRateCents: number;
}

export interface Furnace {
  /** Index into HeatTreatingExample.machines. */
  machine: number;
  /** Net load the furnace and its quench are rated for, pounds of parts (fixtures left out). */
  maxLoadLb: number;
  /** Parts the baskets or fixtures hold standing apart, so the heat and the quench reach every face. */
  spotsPerLoad: number;
  /** Recipe, atmosphere and quench checks, once per job. */
  setupMinutes: number;
  loadUnloadMinutes: number;
  heatUpMinutes: number;
  /** Soak at temperature from the thickest section: minutes per inch × inches. Null: a fixed hold. */
  soakMinutesPerInch: number | null;
  holdMinutes: number;
  quenchMinutes: number;
}

export interface HeatTreatingExample {
  partName: string;
  steel: string;
  /** A round bar part: its diameter is the thickest section. */
  shaft: { diameterIn: number; lengthIn: number };
  /** A heavier part through the same furnace, to show the weight limit taking over. */
  heavyShaft: { diameterIn: number; lengthIn: number };
  quantities: number[];
  harden: Furnace;
  temper: Furnace;
  /** Standing the parts in the baskets, per part. */
  basket: { machine: number; minutesPerPart: number };
  /** Hardness check on every part, clean, oil and bag; the first-piece check and the cert as setup. */
  finish: {
    machine: number;
    firstPieceAndCertMinutes: number;
    minutesPerPart: number;
  };
  /** Rust preventive and a bag, per part shipped. */
  bagCents: number;
  machines: HeatMachine[];
  /** Parts expected to miss the hardness range and be treated again, basis points of the starts. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  /** The line minimum, used as the lot charge. */
  minimumLineCents: number;
}

export interface HeatOperation {
  label: string;
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface HeatBreak {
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

export interface FurnaceCycle {
  partsPerLoad: number;
  /** Which limit set partsPerLoad. */
  limitedBy: "weight" | "spots";
  partsByWeight: number;
  soakMinutes: number;
  cycleMinutes: number;
  /** The load's cycle ÷ parts per load. */
  shareMinutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  shareMinutes: number;
}

/** What the two furnaces run at one break against what the per-part share charges for. */
export interface LoadCheck {
  quantity: number;
  starts: number;
  hardenLoads: number;
  temperLoads: number;
  /** Furnace minutes run, both furnaces. */
  runMinutesHarden: number;
  runMinutesTemper: number;
  /** Furnace minutes the per-part share charges. */
  chargedMinutesHarden: number;
  chargedMinutesTemper: number;
  /** Furnace time run but not charged, both furnaces, at their rates. */
  shortCents: number;
  /** The line priced with whole loads instead of shares (same setups, bench time and extras). */
  byLoadCostCents: number;
  /** The engine's line total less that cost: negative when the quote loses money on the furnaces. */
  marginOverLoadsCents: number;
}

export interface HeatResult {
  volumeIn3: number;
  weightLb: number;
  heavyWeightLb: number;
  harden: FurnaceCycle;
  temper: FurnaceCycle;
  heavyHarden: FurnaceCycle;
  operations: HeatOperation[];
  breaks: HeatBreak[];
  loads: LoadCheck[];
  /** Setups, one full load through each furnace, and bench time and bags for those parts, marked up. */
  oneFullLoadCents: number;
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** A round bar's volume, π × r² × length, cubic inches. */
export const shaftVolumeIn3 = (s: { diameterIn: number; lengthIn: number }) =>
  Math.PI * (s.diameterIn / 2) ** 2 * s.lengthIn;

export const shaftWeightLb = (s: { diameterIn: number; lengthIn: number }) =>
  shaftVolumeIn3(s) * STEEL_LB_PER_IN3;

/** One furnace load: parts per load from the weight limit and the spots, and the cycle's minutes. */
export function furnaceCycle(f: Furnace, partLb: number, thickestIn: number): FurnaceCycle {
  if (partLb <= 0 || f.maxLoadLb < partLb) throw new Error("a load holds at least one part");
  if (f.spotsPerLoad < 1) throw new Error("a load has at least one spot");
  const partsByWeight = Math.floor(f.maxLoadLb / partLb);
  const partsPerLoad = Math.min(partsByWeight, f.spotsPerLoad);
  const soakMinutes =
    f.soakMinutesPerInch === null ? f.holdMinutes : f.soakMinutesPerInch * thickestIn;
  const cycleMinutes = f.loadUnloadMinutes + f.heatUpMinutes + soakMinutes + f.quenchMinutes;
  const shareMinutesExact = cycleMinutes / partsPerLoad;
  return {
    partsPerLoad,
    limitedBy: partsByWeight < f.spotsPerLoad ? "weight" : "spots",
    partsByWeight,
    soakMinutes,
    cycleMinutes,
    shareMinutesExact,
    shareMinutes: upToHundredth(shareMinutesExact),
  };
}

export function priceHeatTreatingExample(e: HeatTreatingExample): HeatResult {
  if (e.falloutBps < 0 || e.falloutBps >= 10_000) throw new Error("fallout is below 100%");
  const volumeIn3 = shaftVolumeIn3(e.shaft);
  const weightLb = shaftWeightLb(e.shaft);
  const heavyWeightLb = shaftWeightLb(e.heavyShaft);
  const harden = furnaceCycle(e.harden, weightLb, e.shaft.diameterIn);
  const temper = furnaceCycle(e.temper, weightLb, e.shaft.diameterIn);
  const heavyHarden = furnaceCycle(e.harden, heavyWeightLb, e.heavyShaft.diameterIn);
  const operations: HeatOperation[] = [
    {
      label: "Stand the parts in the baskets",
      machine: e.basket.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: e.basket.minutesPerPart,
    },
    {
      label: "Harden and quench (recipe and atmosphere as setup)",
      machine: e.harden.machine,
      setupMinutes: e.harden.setupMinutes,
      cycleMinutesPerPart: harden.shareMinutes,
    },
    {
      label: "Temper",
      machine: e.temper.machine,
      setupMinutes: e.temper.setupMinutes,
      cycleMinutesPerPart: temper.shareMinutes,
    },
    {
      label: "Hardness check, clean, oil and bag (first piece and cert as setup)",
      machine: e.finish.machine,
      setupMinutes: e.finish.firstPieceAndCertMinutes,
      cycleMinutesPerPart: e.finish.minutesPerPart,
    },
  ];
  const rateOf = (i: number) => {
    const rate = e.machines[i]?.hourlyRateCents;
    if (rate === undefined) throw new Error(`no machine ${i}`);
    return rate;
  };
  const breaks = e.quantities.map((quantity): HeatBreak => {
    const starts = startsFor(quantity, e.falloutBps);
    // The customer's parts: no material line.
    const materialCents = 0;
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = rateOf(op.machine);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = 0;
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = e.bagCents * quantity;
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
  const hardenRate = rateOf(e.harden.machine);
  const temperRate = rateOf(e.temper.machine);
  const benchRate = rateOf(e.basket.machine);
  const finishRate = rateOf(e.finish.machine);
  const setupOnlyCents = operations.reduce(
    (s, op) => s + roundCents((op.setupMinutes / 60) * rateOf(op.machine)),
    0,
  );
  /** Cost with whole loads: setups, loads × cycle at each furnace's rate, bench time on the starts, bags. */
  const byLoads = (starts: number, shipped: number, hardenLoads: number, temperLoads: number) => {
    const furnaceCents =
      roundCents(((hardenLoads * harden.cycleMinutes) / 60) * hardenRate) +
      roundCents(((temperLoads * temper.cycleMinutes) / 60) * temperRate);
    const benchCents =
      roundCents((e.basket.minutesPerPart / 60) * benchRate * starts) +
      roundCents((e.finish.minutesPerPart / 60) * finishRate * starts);
    const bagsCents = e.bagCents * shipped;
    return (
      setupOnlyCents +
      furnaceCents +
      benchCents +
      roundCents((setupOnlyCents + furnaceCents + benchCents) * pct(e.laborMarkupBps)) +
      bagsCents +
      roundCents(bagsCents * pct(e.materialMarkupBps))
    );
  };
  const loads = e.quantities.map((quantity, i): LoadCheck => {
    const starts = startsFor(quantity, e.falloutBps);
    const hardenLoads = Math.ceil(starts / harden.partsPerLoad);
    const temperLoads = Math.ceil(starts / temper.partsPerLoad);
    const runMinutesHarden = hardenLoads * harden.cycleMinutes;
    const runMinutesTemper = temperLoads * temper.cycleMinutes;
    const chargedMinutesHarden = Math.round(starts * harden.shareMinutes * 100) / 100;
    const chargedMinutesTemper = Math.round(starts * temper.shareMinutes * 100) / 100;
    const shortCents =
      roundCents(((runMinutesHarden - chargedMinutesHarden) / 60) * hardenRate) +
      roundCents(((runMinutesTemper - chargedMinutesTemper) / 60) * temperRate);
    const byLoadCostCents = byLoads(starts, quantity, hardenLoads, temperLoads);
    const total = breaks[i]?.totalCents ?? 0;
    return {
      quantity,
      starts,
      hardenLoads,
      temperLoads,
      runMinutesHarden,
      runMinutesTemper,
      chargedMinutesHarden,
      chargedMinutesTemper,
      shortCents,
      byLoadCostCents,
      marginOverLoadsCents: total - byLoadCostCents,
    };
  });
  // One full hardening load, with the temper loads those parts need.
  const full = harden.partsPerLoad;
  const oneFullLoadCents = byLoads(full, full, 1, Math.ceil(full / temper.partsPerLoad));
  return {
    volumeIn3,
    weightLb,
    heavyWeightLb,
    harden,
    temper,
    heavyHarden,
    operations,
    breaks,
    loads,
    oneFullLoadCents,
  };
}

/**
 * The made-up job on the page: customer-supplied 4140 shafts, hardened and quenched in an atmosphere
 * furnace, tempered, hardness-checked every part, cleaned, oiled and bagged, quoted at 25, 60 and 235.
 * Every rate, time, limit and charge here is invented to show the arithmetic, not a recipe for 4140
 * or a typical furnace; labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: HeatTreatingExample = {
  partName: "shaft",
  steel: "4140",
  shaft: { diameterIn: 1.5, lengthIn: 10 },
  heavyShaft: { diameterIn: 3, lengthIn: 12 },
  quantities: [25, 60, 235],
  harden: {
    machine: 1,
    maxLoadLb: 400,
    spotsPerLoad: 60,
    setupMinutes: 30,
    loadUnloadMinutes: 20,
    heatUpMinutes: 60,
    soakMinutesPerInch: 60,
    holdMinutes: 0,
    quenchMinutes: 10,
  },
  temper: {
    machine: 2,
    maxLoadLb: 800,
    spotsPerLoad: 120,
    setupMinutes: 10,
    loadUnloadMinutes: 15,
    heatUpMinutes: 35,
    soakMinutesPerInch: null,
    holdMinutes: 100,
    quenchMinutes: 0,
  },
  basket: { machine: 0, minutesPerPart: 0.4 },
  finish: { machine: 0, firstPieceAndCertMinutes: 20, minutesPerPart: 1.2 },
  bagCents: 25,
  machines: [
    { name: "Bench", hourlyRateCents: 6_000 },
    { name: "Hardening furnace", hourlyRateCents: 11_000 },
    { name: "Temper furnace", hourlyRateCents: 7_000 },
  ],
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 0,
  minimumLineCents: 45_000,
};
