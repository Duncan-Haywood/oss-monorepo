// The arithmetic behind the /how-to-quote-chem-film guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: an aluminum
//    plate's area (both faces and the four edges), how many parts a load holds (rack spots × the racks
//    the tanks take together: chem film draws no current, so there is no rectifier limit and count,
//    not weight, fills the load), the line's cycle (clean, rinse, deoxidize, rinse, the conversion
//    dip, rinses, dry), and each part's share of it. Job Shop Quote does not compute these (it has no
//    surface-area reader, rack or line model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for chem filming the customer's parts: customer-supplied material (no material line), one machine
//    rate per station, the bath check and the first-piece coverage check as setups, chemistry per part
//    and the certificate per lot as extras (marked up at the material rate), parts stripped and re-run
//    as fallout, and a line minimum that plays the part of a lot charge.
// 3. The checks the page draws its lessons from: how many loads the starts at each break need against
//    the line minutes the per-part share charges, what each station costs a part (racking by hand
//    against the tank), and each break beside a flat price per rack with a lot minimum (how some
//    finishers' price lists for racked work are written).
//
// apps/jobshop-quote/test/unit/site-chem-film-example.test.ts prices EXAMPLE with the real engine,
// both variants, and checks every break to the cent. The inputs are made up for illustration (labelled
// so on the page), never presented as industry figures, a bath recipe, a specification's times or
// coating weights, or a finisher's prices. The only physics is a rectangular plate's area.

import { startsFor } from "./quote-example";

/** Breaks priced under this many cents each, at a quantity divisible by 10, are priced in mills. */
export const MILLS_BELOW_CENTS = 100;

export interface CfMachine {
  name: string;
  hourlyRateCents: number;
}

export interface CfOperation {
  label: string;
  /** Index into ChemFilmExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface CfExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

/** One film the same parts can be given: a longer dip for a heavier film, or a shorter one. */
export interface CfVariantInput {
  label: string;
  /** Minutes in the conversion tank, per load (made up here). */
  dipMinutes: number;
  /** Cleaner, deoxidizer, conversion chemistry and waste treatment per square foot, cents. */
  chemistryCentsPerFt2: number;
}

export interface ChemFilmExample {
  partName: string;
  /** A machined plate, filmed on every face. */
  part: { lengthIn: number; widthIn: number; thicknessIn: number };
  quantities: number[];
  /** Parts one rack holds, one to a contact spot. */
  partsPerRack: number;
  /** Racks the tanks take together on one trip down the line. */
  racksPerLoad: number;
  /** Wire or clip each part to a rack spot. */
  rack: { machine: number; minutesPerPart: number };
  line: {
    machine: number;
    /** Bath concentration and pH check before the job, once. */
    bathCheckMinutes: number;
    /** Clean, rinse, deoxidize, rinse, and the rinses and dry after the dip, per load. */
    otherStepsMinutes: number;
  };
  /** Unrack, look over the coverage and bag; the first-piece coverage check as its setup. */
  finish: { machine: number; firstPieceMinutes: number; minutesPerPart: number };
  machines: CfMachine[];
  /** A certificate of conformance written and signed once per lot, cents. */
  certLotCents: number;
  variants: CfVariantInput[];
  /** Parts stripped and re-run for patchy or powdery film, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
  /** A flat price list to compare against: so much a rack, with a lot minimum, cents. */
  rackList: { centsPerRack: number; lotMinimumCents: number };
}

export interface CfBreak {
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
export interface CfLoadCheck {
  quantity: number;
  starts: number;
  loads: number;
  /** Parts in the last load. */
  lastLoadParts: number;
  minutesRun: number;
  chargedMinutes: number;
  /** Minutes run but not charged (negative: charged for more than ran). */
  shortMinutes: number;
  shortCents: number;
}

/** A break beside the flat per-rack list's charge for the same parts. */
export interface CfRackCheck {
  quantity: number;
  /** Racks the shipped parts fill (a part-full rack counts as one). */
  racks: number;
  /** The flat list: racks × its price, or its lot minimum when that is more, cents. */
  listCents: number;
  /** Quote total less the list's charge (positive: the list charges less). */
  listShortCents: number;
}

export interface CfVariantResult {
  label: string;
  cycleMinutes: number;
  lineMinutesExact: number;
  lineMinutes: number;
  chemistryCents: number;
  extras: CfExtra[];
  /** No outside finishing in this example; kept so the engine test maps it like the other guides. */
  finishing: {
    label: string;
    perPartCents: number;
    lotChargeCents: number;
    outsideService: boolean;
  }[];
  operations: CfOperation[];
  breaks: CfBreak[];
  loads: CfLoadCheck[];
  racks: CfRackCheck[];
}

export interface CfResult {
  areaIn2PerPart: number;
  areaFt2PerPart: number;
  partsPerLoad: number;
  /** Station cost per part started, before setups and extras, cents to the tenth (rack, line, finish). */
  rackCentsPerPart: number;
  finishCentsPerPart: number;
  variants: CfVariantResult[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every face of a rectangular plate: both faces and the four edges. */
export function plateAreaIn2(p: ChemFilmExample["part"]): number {
  const { lengthIn: l, widthIn: w, thicknessIn: t } = p;
  return 2 * (l * w + l * t + w * t);
}

function loadCheck(
  quantity: number,
  starts: number,
  perLoad: number,
  cycleMinutes: number,
  chargedPerPart: number,
  rateCents: number,
): CfLoadCheck {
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

/** Station cost of one part's typed minutes at a rate, in cents to the tenth. */
const tenthCents = (minutes: number, rateCents: number) =>
  Math.round((minutes / 60) * rateCents * 10) / 10;

export function priceChemFilmExample(e: ChemFilmExample): CfResult {
  const { part } = e;
  if (!(part.lengthIn > 0 && part.widthIn > 0 && part.thicknessIn > 0))
    throw new Error("the plate has a length, width and thickness");
  if (e.partsPerRack < 1 || e.racksPerLoad < 1)
    throw new Error("a load holds at least one rack of at least one part");
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const areaIn2PerPart = plateAreaIn2(part);
  const areaFt2PerPart = areaIn2PerPart / 144;
  const partsPerLoad = e.partsPerRack * e.racksPerLoad;
  const rateOf = (i: number) => {
    const rate = e.machines[i]?.hourlyRateCents;
    if (rate === undefined) throw new Error(`no machine ${i}`);
    return rate;
  };
  const lineRate = rateOf(e.line.machine);

  const variant = (v: CfVariantInput): CfVariantResult => {
    const cycleMinutes = e.line.otherStepsMinutes + v.dipMinutes;
    const lineMinutesExact = cycleMinutes / partsPerLoad;
    const lineMinutes = upToHundredth(lineMinutesExact);
    const chemistryCents = roundCents(areaFt2PerPart * v.chemistryCentsPerFt2);
    const extras: CfExtra[] = [
      { label: "Chemistry and waste treatment", perPartCents: chemistryCents, lotCents: 0 },
      { label: "Certificate of conformance", perPartCents: 0, lotCents: e.certLotCents },
    ];
    const operations: CfOperation[] = [
      {
        label: "Rack the parts, one to a spot",
        machine: e.rack.machine,
        setupMinutes: 0,
        cycleMinutesPerPart: e.rack.minutesPerPart,
      },
      {
        label: "Clean, deoxidize, chem film, rinse and dry (bath check as setup)",
        machine: e.line.machine,
        setupMinutes: e.line.bathCheckMinutes,
        cycleMinutesPerPart: lineMinutes,
      },
      {
        label: "Unrack, check coverage and bag (first-piece check as setup)",
        machine: e.finish.machine,
        setupMinutes: e.finish.firstPieceMinutes,
        cycleMinutesPerPart: e.finish.minutesPerPart,
      },
    ];
    const breaks = e.quantities.map((quantity): CfBreak => {
      const starts = startsFor(quantity, e.falloutBps);
      // The customer's parts: no material line, and no outside service in this job.
      const materialCents = 0;
      const finishingCents = 0;
      let setupCents = 0;
      let runCents = 0;
      for (const op of operations) {
        const rate = rateOf(op.machine);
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
    const racks = breaks.map((b): CfRackCheck => {
      const r = Math.ceil(b.quantity / e.partsPerRack);
      const listCents = Math.max(r * e.rackList.centsPerRack, e.rackList.lotMinimumCents);
      return {
        quantity: b.quantity,
        racks: r,
        listCents,
        listShortCents: b.totalCents - listCents,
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
      racks,
    };
  };

  return {
    areaIn2PerPart,
    areaFt2PerPart,
    partsPerLoad,
    rackCentsPerPart: tenthCents(e.rack.minutesPerPart, rateOf(e.rack.machine)),
    finishCentsPerPart: tenthCents(e.finish.minutesPerPart, rateOf(e.finish.machine)),
    variants: e.variants.map(variant),
  };
}

/**
 * The largest order whose starts (with the fallout allowance) fit in `loads` full loads: the quantity
 * to offer beside a break that spills a few parts into one more trip down the line.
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

/** A variant's line cost per part started, from its typed share, in cents to the tenth. */
export function lineCentsPerPart(e: ChemFilmExample, v: CfVariantResult): number {
  return tenthCents(v.lineMinutes, e.machines[e.line.machine]?.hourlyRateCents ?? 0);
}

/**
 * The made-up job on the page: customer-supplied machined 6061 aluminum plates, 4 × 3 × 1/4 in, chem
 * filmed on every face at 25, 250 and 2,500 parts two ways: a longer dip for a heavier film, and a
 * shorter dip for a lighter one. A flat price list (so much a rack with a lot minimum) is set beside
 * both. Every rate, tank time, rack size, price and allowance here is invented to show the arithmetic;
 * labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: ChemFilmExample = {
  partName: "plate",
  part: { lengthIn: 4, widthIn: 3, thicknessIn: 0.25 },
  quantities: [25, 250, 2_500],
  partsPerRack: 20,
  racksPerLoad: 3,
  rack: { machine: 0, minutesPerPart: 0.75 },
  line: { machine: 1, bathCheckMinutes: 15, otherStepsMinutes: 25 },
  finish: { machine: 0, firstPieceMinutes: 10, minutesPerPart: 0.3 },
  machines: [
    { name: "Bench", hourlyRateCents: 5_500 },
    { name: "Chem film line", hourlyRateCents: 9_000 },
  ],
  certLotCents: 1_500,
  variants: [
    { label: "Heavier film, longer dip", dipMinutes: 4, chemistryCentsPerFt2: 30 },
    { label: "Lighter film, shorter dip", dipMinutes: 1, chemistryCentsPerFt2: 25 },
  ],
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 15_000,
  rackList: { centsPerRack: 4_000, lotMinimumCents: 15_000 },
};
