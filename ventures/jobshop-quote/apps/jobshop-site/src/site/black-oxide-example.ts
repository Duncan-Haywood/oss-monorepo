// The arithmetic behind the /how-to-quote-black-oxide guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: a steel part's
//    area (outside, bore and both ends) and weight, how many parts a bulk basket takes (its weight
//    limit ÷ the part's weight: small steel parts tumble in together, so weight fills the basket),
//    the parts in one trip down the line (baskets per load × parts per basket), the line's cycle
//    (clean, rinse, an acid pickle when the parts carry scale, rinse, blacken, rinse, oil, dry), and
//    each part's share of it. Job Shop Quote does not compute these (it has no surface-area reader,
//    basket or line model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for blackening the customer's parts: customer-supplied material (no material line), one machine
//    rate per station, the bath check and the first colour check as setups, chemistry and oil per part
//    and the certificate per lot as extras (marked up at the material rate), parts re-run for uneven
//    colour as fallout, and a line minimum that plays the part of a lot charge. A break priced under a
//    dollar a part at a quantity divisible by 10 is priced each to the tenth of a cent, as the engine
//    does.
// 3. The checks the page draws its lessons from: how many trips the starts at each break need against
//    the line minutes the per-part share charges, and the price per pound each break comes to beside a
//    flat per-pound price with a lot minimum (how many black oxide price lists are written).
//
// apps/jobshop-quote/test/unit/site-black-oxide-example.test.ts prices EXAMPLE with the real engine,
// both variants, and checks every break to the cent. The inputs are made up for illustration (labelled
// so on the page), never presented as industry figures, a bath recipe, a specification's times or
// temperatures, or a finisher's prices. The only physics is a cylinder's area and volume and steel's
// density.

import { startsFor } from "./quote-example";

/** Carbon steel, pounds per cubic inch (about 0.284). */
export const STEEL_LB_PER_IN3 = 0.284;
/** Breaks priced under this many cents each, at a quantity divisible by 10, are priced in mills. */
export const MILLS_BELOW_CENTS = 100;

export interface BoMachine {
  name: string;
  hourlyRateCents: number;
}

export interface BoOperation {
  label: string;
  /** Index into BlackOxideExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface BoExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

/** One condition the same parts can arrive in: clean from machining, or scaled from heat treat. */
export interface BoVariantInput {
  label: string;
  /** Minutes the parts spend in an acid pickle to take off scale and rust (0: none needed). */
  pickleMinutes: number;
  /** Cleaner, pickle, blackening salts, oil and bath dumps per square foot blackened, cents. */
  chemistryCentsPerFt2: number;
}

export interface BlackOxideExample {
  partName: string;
  /** A turned spacer: a cylinder with a through bore, blackened on every face. */
  part: { diameterIn: number; boreIn: number; lengthIn: number };
  quantities: number[];
  /** The most weight one bulk basket takes, pounds. */
  basketMaxLb: number;
  /** Baskets the tanks take together on one trip down the line. */
  basketsPerLoad: number;
  /** Weigh the parts into the baskets (counted by weight, not by hand). */
  load: { machine: number; minutesPerPart: number };
  line: {
    machine: number;
    /** Bath concentration and temperature check before the job, once. */
    bathCheckMinutes: number;
    /** Minutes in the blackening tank, per trip (made up here). */
    blackenMinutes: number;
    /** Alkaline clean, rinses, oil dip and drain around the blackening step, per trip. */
    otherStepsMinutes: number;
  };
  /** Spread to dry, inspect the colour and bag by weight; the first colour check as its setup. */
  finish: { machine: number; colourCheckMinutes: number; minutesPerPart: number };
  machines: BoMachine[];
  /** A certificate of conformance written and signed once per lot, cents. */
  certLotCents: number;
  variants: BoVariantInput[];
  /** Parts re-run for uneven colour or red rust, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
  /** A flat price list to compare against: so much a pound, with a lot minimum, cents. */
  flatList: { centsPerLb: number; lotMinimumCents: number };
}

export interface BoBreak {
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
export interface BoLoadCheck {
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

/** A break's price per pound shipped, beside the flat list's charge for the same pounds. */
export interface BoPoundCheck {
  quantity: number;
  /** Pounds shipped (quantity × part weight), to the hundredth. */
  pounds: number;
  /** The quote's line total ÷ pounds, cents, rounded to the cent. */
  quotedCentsPerLb: number;
  /** The flat list: pounds × its price, or its lot minimum when that is more, cents. */
  flatCents: number;
  /** Quote total less the flat list's charge (positive: the flat list charges less). */
  flatShortCents: number;
}

export interface BoVariantResult {
  label: string;
  cycleMinutes: number;
  lineMinutesExact: number;
  lineMinutes: number;
  chemistryCents: number;
  extras: BoExtra[];
  /** No outside finishing in this example; kept so the engine test maps it like the other guides. */
  finishing: {
    label: string;
    perPartCents: number;
    lotChargeCents: number;
    outsideService: boolean;
  }[];
  operations: BoOperation[];
  breaks: BoBreak[];
  loads: BoLoadCheck[];
  pounds: BoPoundCheck[];
}

export interface BoResult {
  areaIn2PerPart: number;
  areaFt2PerPart: number;
  weightLbPerPart: number;
  partsPerBasket: number;
  partsPerLoad: number;
  variants: BoVariantResult[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every face of a bored cylinder: the outside, the bore and both ring-shaped ends. */
export function spacerAreaIn2(p: BlackOxideExample["part"]): number {
  const R = p.diameterIn / 2;
  const r = p.boreIn / 2;
  return (
    Math.PI * p.diameterIn * p.lengthIn +
    Math.PI * p.boreIn * p.lengthIn +
    2 * Math.PI * (R * R - r * r)
  );
}

export function spacerVolumeIn3(p: BlackOxideExample["part"]): number {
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
): BoLoadCheck {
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

export function priceBlackOxideExample(e: BlackOxideExample): BoResult {
  const { part } = e;
  if (!(part.boreIn >= 0 && part.boreIn < part.diameterIn))
    throw new Error("the bore is smaller than the outside diameter");
  if (e.basketsPerLoad < 1) throw new Error("a load holds at least one basket");
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const areaIn2PerPart = spacerAreaIn2(part);
  const areaFt2PerPart = areaIn2PerPart / 144;
  const weightLbPerPart = spacerVolumeIn3(part) * STEEL_LB_PER_IN3;
  const partsPerBasket = Math.floor(e.basketMaxLb / weightLbPerPart + 1e-9);
  if (partsPerBasket < 1) throw new Error("a basket holds at least one part");
  const partsPerLoad = partsPerBasket * e.basketsPerLoad;
  const lineRate = e.machines[e.line.machine]?.hourlyRateCents ?? 0;

  const variant = (v: BoVariantInput): BoVariantResult => {
    const cycleMinutes = e.line.otherStepsMinutes + v.pickleMinutes + e.line.blackenMinutes;
    const lineMinutesExact = cycleMinutes / partsPerLoad;
    const lineMinutes = upToHundredth(lineMinutesExact);
    const chemistryCents = roundCents(areaFt2PerPart * v.chemistryCentsPerFt2);
    const extras: BoExtra[] = [
      { label: "Chemistry and oil", perPartCents: chemistryCents, lotCents: 0 },
      { label: "Certificate of conformance", perPartCents: 0, lotCents: e.certLotCents },
    ];
    const operations: BoOperation[] = [
      {
        label: "Weigh the parts into the baskets",
        machine: e.load.machine,
        setupMinutes: 0,
        cycleMinutesPerPart: e.load.minutesPerPart,
      },
      {
        label:
          v.pickleMinutes > 0
            ? "Clean, pickle, blacken, rinse and oil (bath check as setup)"
            : "Clean, blacken, rinse and oil (bath check as setup)",
        machine: e.line.machine,
        setupMinutes: e.line.bathCheckMinutes,
        cycleMinutesPerPart: lineMinutes,
      },
      {
        label: "Dry, check the colour and bag by weight (first colour check as setup)",
        machine: e.finish.machine,
        setupMinutes: e.finish.colourCheckMinutes,
        cycleMinutesPerPart: e.finish.minutesPerPart,
      },
    ];
    const breaks = e.quantities.map((quantity): BoBreak => {
      const starts = startsFor(quantity, e.falloutBps);
      // The customer's parts: no material line, and no outside service in this job.
      const materialCents = 0;
      const finishingCents = 0;
      let setupCents = 0;
      let runCents = 0;
      for (const op of operations) {
        const rate = e.machines[op.machine]?.hourlyRateCents;
        if (rate === undefined) throw new Error(`no machine ${op.machine}`);
        setupCents += roundCents((op.setupMinutes / 60) * rate);
        runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
      }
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
    const pounds = breaks.map((b): BoPoundCheck => {
      const lb = Math.round(b.quantity * weightLbPerPart * 100) / 100;
      const flatCents = Math.max(
        roundCents(lb * e.flatList.centsPerLb),
        e.flatList.lotMinimumCents,
      );
      return {
        quantity: b.quantity,
        pounds: lb,
        quotedCentsPerLb: roundCents(b.totalCents / lb),
        flatCents,
        flatShortCents: b.totalCents - flatCents,
      };
    });
    return {
      label: v.label,
      cycleMinutes,
      lineMinutesExact,
      lineMinutes,
      chemistryCents,
      extras,
      finishing: [],
      operations,
      breaks,
      loads,
      pounds,
    };
  };

  return {
    areaIn2PerPart,
    areaFt2PerPart,
    weightLbPerPart,
    partsPerBasket,
    partsPerLoad,
    variants: e.variants.map(variant),
  };
}

/**
 * The made-up job on the page: customer-supplied turned 1018 steel spacers, 1.5 in across with a 3/4 in
 * through bore, 1 in long, hot black oxided with an oil finish at 100, 1,000 and 10,000 parts two ways:
 * arriving clean from machining, and arriving scaled from heat treat, which adds an acid pickle to every
 * trip. A flat price list (so much a pound with a lot minimum) is set beside both. Every rate, tank
 * time, basket size, price and allowance here is invented to show the arithmetic; labor markup is 0
 * because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: BlackOxideExample = {
  partName: "spacer",
  part: { diameterIn: 1.5, boreIn: 0.75, lengthIn: 1 },
  quantities: [100, 1_000, 10_000],
  basketMaxLb: 50,
  basketsPerLoad: 2,
  load: { machine: 0, minutesPerPart: 0.02 },
  line: { machine: 1, bathCheckMinutes: 15, blackenMinutes: 15, otherStepsMinutes: 30 },
  finish: { machine: 0, colourCheckMinutes: 10, minutesPerPart: 0.04 },
  machines: [
    { name: "Bench", hourlyRateCents: 5_500 },
    { name: "Black oxide line", hourlyRateCents: 8_000 },
  ],
  certLotCents: 1_500,
  variants: [
    { label: "Clean from machining", pickleMinutes: 0, chemistryCentsPerFt2: 20 },
    { label: "Scaled from heat treat, pickled first", pickleMinutes: 15, chemistryCentsPerFt2: 35 },
  ],
  falloutBps: 100,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 12_500,
  flatList: { centsPerLb: 75, lotMinimumCents: 12_500 },
};
