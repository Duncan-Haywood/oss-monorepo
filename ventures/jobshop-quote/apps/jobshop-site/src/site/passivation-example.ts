// The arithmetic behind the /how-to-quote-passivation guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: a stainless part's
//    wetted area (outside, bore and both ends) and weight, how many parts a basket takes (the lesser of
//    its weight limit and the spots that keep parts from nesting or trapping acid), the parts in one trip
//    down the line (baskets per load × parts per basket), the line's cycle (clean, rinse, acid, rinses,
//    dry), and each part's share of it. Job Shop Quote does not compute these (it has no surface-area
//    reader, basket or line model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for passivating the customer's parts: customer-supplied material (no material line), one machine
//    rate per station, the bath check and the verification test as setups, chemistry per part and the
//    certificate per lot as extras (marked up at the material rate), an outside lab test as a finishing
//    operation with its lot charge (marked up at the outside-service rate), re-passivated and rejected
//    parts as fallout, and a line minimum that plays the part of a lot charge. A break priced under a
//    dollar a part at a quantity divisible by 10 is priced each to the tenth of a cent, as the engine
//    does.
// 3. The load check: how many trips down the line the starts at each break need, and the line minutes
//    run against the minutes the per-part share charges.
//
// apps/jobshop-quote/test/unit/site-passivation-example.test.ts prices EXAMPLE with the real engine,
// both variants, and checks every break to the cent. The inputs are made up for illustration (labelled so
// on the page), never presented as industry figures, a bath recipe, a specification's times or
// temperatures, or a lab's prices. The only physics is a cylinder's area and volume and stainless
// steel's density.

import { startsFor } from "./quote-example";

/** 300-series stainless steel, pounds per cubic inch (about 0.29). */
export const STAINLESS_LB_PER_IN3 = 0.29;
/** Breaks priced under this many cents each, at a quantity divisible by 10, are priced in mills. */
export const MILLS_BELOW_CENTS = 100;

export interface PassMachine {
  name: string;
  hourlyRateCents: number;
}

export interface PassOperation {
  label: string;
  /** Index into PassivationExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface PassExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

export interface PassFinishing {
  label: string;
  perPartCents: number;
  lotChargeCents: number;
  outsideService: boolean;
}

/** One way of passivating the same parts: the acid, its tank time and chemistry, any lab test. */
export interface PassVariantInput {
  label: string;
  /** Minutes in the acid tank, as the purchase order's method calls for (made up here). */
  acidMinutes: number;
  /** Cleaner and acid used and bath dumps, per square foot passivated, cents. */
  chemistryCentsPerFt2: number;
  /** A test sent to an outside lab once per lot (salt spray, humidity...), or none. */
  labTest: { label: string; lotChargeCents: number } | null;
}

export interface PassivationExample {
  partName: string;
  /** A turned fitting: a cylinder with a through bore, wetted on every face. */
  part: { diameterIn: number; boreIn: number; lengthIn: number };
  quantities: number[];
  basket: {
    /** The most weight one basket takes, pounds. */
    maxLb: number;
    /** Spots that hold parts apart, so they do not nest, touch or trap acid. */
    spots: number;
  };
  /** Baskets the tanks take together on one trip down the line. */
  basketsPerLoad: number;
  load: { machine: number; minutesPerPart: number };
  line: {
    machine: number;
    /** Bath concentration check before the job, once. */
    bathCheckMinutes: number;
    /** Alkaline clean, rinses and dry around the acid step, per trip. */
    otherStepsMinutes: number;
  };
  /** Unload, inspect and bag; the in-house verification test on sample parts as its setup. */
  finish: { machine: number; verificationTestMinutes: number; minutesPerPart: number };
  machines: PassMachine[];
  /** A certificate of conformance written and signed once per lot, cents. */
  certLotCents: number;
  variants: PassVariantInput[];
  /** Parts re-passivated or rejected, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface PassBreak {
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
  unitPriceMills?: number;
  totalCents: number;
}

/** What the line actually runs at one break against what the per-part share charges for. */
export interface PassLoadCheck {
  quantity: number;
  starts: number;
  loads: number;
  /** Parts in the last trip. */
  lastLoadParts: number;
  minutesRun: number;
  chargedMinutes: number;
  /** Minutes run but not charged (negative: charged for more than ran). */
  shortMinutes: number;
  shortCents: number;
}

export interface PassVariantResult {
  label: string;
  cycleMinutes: number;
  lineMinutesExact: number;
  lineMinutes: number;
  chemistryCents: number;
  extras: PassExtra[];
  finishing: PassFinishing[];
  operations: PassOperation[];
  breaks: PassBreak[];
  loads: PassLoadCheck[];
}

export interface PassResult {
  areaIn2PerPart: number;
  areaFt2PerPart: number;
  weightLbPerPart: number;
  partsByWeight: number;
  partsBySpots: number;
  partsPerBasket: number;
  /** "weight" when the basket's weight limit sets it, "spots" when the spots do. */
  basketLimit: "weight" | "spots";
  partsPerLoad: number;
  variants: PassVariantResult[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every wetted face of a bored cylinder: the outside, the bore and both ring-shaped ends. */
export function fittingAreaIn2(p: PassivationExample["part"]): number {
  const R = p.diameterIn / 2;
  const r = p.boreIn / 2;
  return (
    Math.PI * p.diameterIn * p.lengthIn +
    Math.PI * p.boreIn * p.lengthIn +
    2 * Math.PI * (R * R - r * r)
  );
}

export function fittingVolumeIn3(p: PassivationExample["part"]): number {
  const R = p.diameterIn / 2;
  const r = p.boreIn / 2;
  return Math.PI * (R * R - r * r) * p.lengthIn;
}

function loadCheck(
  quantity: number,
  starts: number,
  perLoad: number,
  cycleMinutes: number,
  chargedPerPart: number,
  rateCents: number,
): PassLoadCheck {
  const loads = Math.ceil(starts / perLoad);
  const lastLoadParts = starts - (loads - 1) * perLoad;
  const minutesRun = loads * cycleMinutes;
  const chargedMinutes = Math.round(starts * chargedPerPart * 100) / 100;
  const shortMinutes = Math.round((minutesRun - chargedMinutes) * 100) / 100;
  return {
    quantity,
    starts,
    loads,
    lastLoadParts,
    minutesRun,
    chargedMinutes,
    shortMinutes,
    shortCents: roundCents((shortMinutes / 60) * rateCents),
  };
}

/**
 * The largest order whose starts (with the fallout allowance) fit in `loads` full trips down the line:
 * the quantity to offer beside a break that spills a few parts into one more trip.
 */
export function largestQuantityInLoads(
  loads: number,
  partsPerLoad: number,
  falloutBps: number,
): number {
  let q = loads * partsPerLoad;
  while (q > 0 && startsFor(q, falloutBps) > loads * partsPerLoad) q -= 1;
  return q;
}

export function pricePassivationExample(e: PassivationExample): PassResult {
  const { part } = e;
  if (!(part.boreIn >= 0 && part.boreIn < part.diameterIn))
    throw new Error("the bore is smaller than the outside diameter");
  if (e.basket.spots < 1 || e.basketsPerLoad < 1)
    throw new Error("a load holds at least one basket with one spot");
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const areaIn2PerPart = fittingAreaIn2(part);
  const areaFt2PerPart = areaIn2PerPart / 144;
  const weightLbPerPart = fittingVolumeIn3(part) * STAINLESS_LB_PER_IN3;
  const partsByWeight = Math.floor(e.basket.maxLb / weightLbPerPart + 1e-9);
  const partsBySpots = e.basket.spots;
  const partsPerBasket = Math.min(partsByWeight, partsBySpots);
  if (partsPerBasket < 1) throw new Error("a basket holds at least one part");
  const basketLimit = partsByWeight < partsBySpots ? "weight" : "spots";
  const partsPerLoad = partsPerBasket * e.basketsPerLoad;
  const lineRate = e.machines[e.line.machine]?.hourlyRateCents ?? 0;

  const variant = (v: PassVariantInput): PassVariantResult => {
    const cycleMinutes = v.acidMinutes + e.line.otherStepsMinutes;
    const lineMinutesExact = cycleMinutes / partsPerLoad;
    const lineMinutes = upToHundredth(lineMinutesExact);
    const chemistryCents = roundCents(areaFt2PerPart * v.chemistryCentsPerFt2);
    const extras: PassExtra[] = [
      { label: "Chemistry", perPartCents: chemistryCents, lotCents: 0 },
      { label: "Certificate of conformance", perPartCents: 0, lotCents: e.certLotCents },
    ];
    const finishing: PassFinishing[] = v.labTest
      ? [
          {
            label: v.labTest.label,
            perPartCents: 0,
            lotChargeCents: v.labTest.lotChargeCents,
            outsideService: true,
          },
        ]
      : [];
    const operations: PassOperation[] = [
      {
        label: "Load the baskets, one part to a spot",
        machine: e.load.machine,
        setupMinutes: 0,
        cycleMinutesPerPart: e.load.minutesPerPart,
      },
      {
        label: `Clean, rinse, ${v.label.split(",")[0]?.toLowerCase()} acid, rinse and dry (bath check as setup)`,
        machine: e.line.machine,
        setupMinutes: e.line.bathCheckMinutes,
        cycleMinutesPerPart: lineMinutes,
      },
      {
        label: "Unload, inspect and bag (verification test as setup)",
        machine: e.finish.machine,
        setupMinutes: e.finish.verificationTestMinutes,
        cycleMinutesPerPart: e.finish.minutesPerPart,
      },
    ];
    const breaks = e.quantities.map((quantity): PassBreak => {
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
      let outsideCents = 0;
      for (const f of finishing)
        outsideCents += Math.max(f.perPartCents * starts, f.lotChargeCents);
      const finishingCents = outsideCents;
      // The engine charges an extra per part shipped (the quantity), not per part started.
      const extrasCents = extras.reduce((s, x) => s + x.perPartCents * quantity + x.lotCents, 0);
      const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
      const markupCents =
        roundCents(materialCents * pct(e.materialMarkupBps)) +
        roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
        roundCents(outsideCents * pct(e.outsideServiceMarkupBps)) +
        roundCents(extrasCents * pct(e.materialMarkupBps));
      const priced = costCents + markupCents;
      const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
      const lineCents = priced + minimumAdjustmentCents;
      const inMills = lineCents < MILLS_BELOW_CENTS * quantity && quantity % 10 === 0;
      const unitPriceMills = inMills ? Math.ceil((lineCents * 10) / quantity) : undefined;
      const unitPriceCents =
        unitPriceMills !== undefined
          ? Math.ceil(unitPriceMills / 10)
          : Math.ceil(lineCents / quantity);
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
        ...(unitPriceMills !== undefined ? { unitPriceMills } : {}),
        totalCents:
          unitPriceMills !== undefined
            ? (unitPriceMills * quantity) / 10
            : unitPriceCents * quantity,
      };
    });
    const loads = e.quantities.map((q, i) =>
      loadCheck(q, breaks[i]?.starts ?? q, partsPerLoad, cycleMinutes, lineMinutes, lineRate),
    );
    return {
      label: v.label,
      cycleMinutes,
      lineMinutesExact,
      lineMinutes,
      chemistryCents,
      extras,
      finishing,
      operations,
      breaks,
      loads,
    };
  };

  return {
    areaIn2PerPart,
    areaFt2PerPart,
    weightLbPerPart,
    partsByWeight,
    partsBySpots,
    partsPerBasket,
    basketLimit,
    partsPerLoad,
    variants: e.variants.map(variant),
  };
}

/**
 * The made-up job on the page: customer-supplied turned 303 stainless fittings, 1 in across with a 1/2 in
 * through bore, 2 in long, passivated at 50, 500 and 5,000 parts two ways: in citric acid with a
 * certificate of conformance, and in nitric acid with a lab test sent out once per lot. Every rate, tank
 * time, basket size, price and allowance here is invented to show the arithmetic; labor markup is 0
 * because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: PassivationExample = {
  partName: "fitting",
  part: { diameterIn: 1, boreIn: 0.5, lengthIn: 2 },
  quantities: [50, 500, 5_000],
  basket: { maxLb: 60, spots: 120 },
  basketsPerLoad: 2,
  load: { machine: 0, minutesPerPart: 0.1 },
  line: { machine: 1, bathCheckMinutes: 15, otherStepsMinutes: 40 },
  finish: { machine: 0, verificationTestMinutes: 20, minutesPerPart: 0.15 },
  machines: [
    { name: "Bench", hourlyRateCents: 5_500 },
    { name: "Passivation line", hourlyRateCents: 7_500 },
  ],
  certLotCents: 1_500,
  variants: [
    {
      label: "Citric, with a certificate",
      acidMinutes: 20,
      chemistryCentsPerFt2: 15,
      labTest: null,
    },
    {
      label: "Nitric, with a lab test per lot",
      acidMinutes: 30,
      chemistryCentsPerFt2: 30,
      labTest: { label: "Salt spray test at an outside lab", lotChargeCents: 18_500 },
    },
  ],
  falloutBps: 100,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 15_000,
};
