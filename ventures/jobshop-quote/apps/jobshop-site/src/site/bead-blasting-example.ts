// The arithmetic behind the /how-to-quote-bead-blasting guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: the area of a
//    block's faces that are blasted, the minutes at the nozzle (that area ÷ how many square inches a
//    minute the operator covers), the minutes to get each part into and out of the cabinet, and, when
//    the drawing asks for bores and threads to stay bright, the minutes to plug and tape them. Job Shop
//    Quote does not compute these (it has no surface-area reader or blast model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for blasting the customer's parts: customer-supplied material (no material line), one operation per
//    station at its rate, the masking setup, the media check and the first-part look as setups, media
//    per part, masking plugs per part and the certificate per lot as extras (marked up at the material
//    rate), parts re-blasted for a patchy finish as fallout, and a line minimum that plays the part of a
//    lot charge. A break priced under a dollar a part at a quantity divisible by 10 is priced each to the
//    tenth of a cent, as the engine does.
// 3. The checks the page draws its lessons from: how much of the cabinet's time is the nozzle and how
//    much is handling, and each break's price per square inch beside a flat per-square-inch price list
//    with a lot minimum (how many blasting price lists are written), which charges masked and unmasked
//    parts the same.
//
// apps/jobshop-quote/test/unit/site-bead-blasting-example.test.ts prices EXAMPLE with the real engine,
// both variants, and checks every break to the cent. The inputs are made up for illustration (labelled
// so on the page), never presented as industry figures, a specification's media or pressures, or a
// finisher's prices. The only geometry is a rectangular block's faces.

import { startsFor } from "./quote-example";

/** Breaks priced under this many cents each, at a quantity divisible by 10, are priced in mills. */
export const MILLS_BELOW_CENTS = 100;

export interface BbMachine {
  name: string;
  hourlyRateCents: number;
}

export interface BbOperation {
  label: string;
  /** Index into BeadBlastingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface BbExtra {
  label: string;
  perPartCents: number;
  lotCents: number;
}

/** One way the same parts can be ordered: blasted all over, or with bores and threads kept bright. */
export interface BbVariantInput {
  label: string;
  /** Plugs and caps pushed into the features kept bright, per part (0: no masking). */
  plugsPerPart: number;
  /** Minutes to plug, tape and later pull the masking, per part. */
  maskMinutesPerPart: number;
  /** Minutes to cut tape and set up the first masked part, once per job. */
  maskSetupMinutes: number;
  /** Square inches covered by the masking, which the nozzle no longer has to cover. */
  maskedAreaIn2: number;
}

export interface BeadBlastingExample {
  partName: string;
  /** A machined block, blasted on all six faces. */
  part: { lengthIn: number; widthIn: number; heightIn: number };
  quantities: number[];
  /** How many square inches a minute the operator covers to an even finish (made up here). */
  coverageIn2PerMin: number;
  /** Minutes to put one part into the cabinet, turn it and take it out. */
  handlingMinutesPerPart: number;
  /** Media level, pressure and a test coupon before the job, once. */
  mediaCheckMinutes: number;
  /** Degrease and wipe before blasting (bench). */
  prep: { machine: number; minutesPerPart: number };
  blast: { machine: number };
  /** Blow off, look over and bag; the first-part look as its setup. */
  finish: { machine: number; firstPartMinutes: number; minutesPerPart: number };
  machines: BbMachine[];
  /** Glass bead used up and dust collector filters per square foot blasted, cents. */
  mediaCentsPerFt2: number;
  /** One masking plug or cap, cents. */
  plugCents: number;
  /** A certificate of conformance written and signed once per lot, cents. */
  certLotCents: number;
  variants: BbVariantInput[];
  /** Parts re-blasted for a patchy finish or a missed edge, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
  /** A flat price list to compare against: so much a square inch, with a lot minimum, cents. */
  flatList: { centsPerIn2: number; lotMinimumCents: number };
}

export interface BbBreak {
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

/** A break's price per square inch shipped, beside the flat list's charge for the same area. */
export interface BbAreaCheck {
  quantity: number;
  /** Square inches shipped (quantity × the part's whole area), to the whole inch. */
  areaIn2: number;
  /** The quote's line total ÷ that area, in hundredths of a cent, rounded. */
  quotedHundredthsCentPerIn2: number;
  /** The flat list: area × its price, or its lot minimum when that is more, cents. */
  flatCents: number;
  /** Quote total less the flat list's charge (positive: the flat list charges less). */
  flatShortCents: number;
}

export interface BbVariantResult {
  label: string;
  /** Square inches the nozzle covers (the whole area less what is masked). */
  blastedAreaIn2: number;
  nozzleMinutesExact: number;
  /** Nozzle plus handling, rounded up to the hundredth: the cabinet's typed share per part. */
  cabinetMinutes: number;
  /** Share of the cabinet time that is handling, not the nozzle, in basis points. */
  handlingShareBps: number;
  mediaCents: number;
  extras: BbExtra[];
  /** No outside finishing in this example; kept so the engine test maps it like the other guides. */
  finishing: {
    label: string;
    perPartCents: number;
    lotChargeCents: number;
    outsideService: boolean;
  }[];
  operations: BbOperation[];
  breaks: BbBreak[];
  areas: BbAreaCheck[];
}

export interface BbResult {
  areaIn2PerPart: number;
  variants: BbVariantResult[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every face of a rectangular block. */
export function blockAreaIn2(p: BeadBlastingExample["part"]): number {
  return 2 * (p.lengthIn * p.widthIn + p.lengthIn * p.heightIn + p.widthIn * p.heightIn);
}

export function priceBeadBlastingExample(e: BeadBlastingExample): BbResult {
  const { part } = e;
  if (!(part.lengthIn > 0 && part.widthIn > 0 && part.heightIn > 0))
    throw new Error("a block has a length, a width and a height");
  if (!(e.coverageIn2PerMin > 0)) throw new Error("the nozzle covers some area a minute");
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const areaIn2PerPart = blockAreaIn2(part);

  const variant = (v: BbVariantInput): BbVariantResult => {
    if (!(v.maskedAreaIn2 >= 0 && v.maskedAreaIn2 < areaIn2PerPart))
      throw new Error("the masking covers less than the whole part");
    const blastedAreaIn2 = areaIn2PerPart - v.maskedAreaIn2;
    const nozzleMinutesExact = blastedAreaIn2 / e.coverageIn2PerMin;
    const cabinetMinutes = upToHundredth(nozzleMinutesExact + e.handlingMinutesPerPart);
    const handlingShareBps = Math.round(
      (e.handlingMinutesPerPart / (nozzleMinutesExact + e.handlingMinutesPerPart)) * 10_000,
    );
    const mediaCents = roundCents((blastedAreaIn2 / 144) * e.mediaCentsPerFt2);
    const extras: BbExtra[] = [
      { label: "Glass bead and filters", perPartCents: mediaCents, lotCents: 0 },
      ...(v.plugsPerPart > 0
        ? [{ label: "Masking plugs", perPartCents: v.plugsPerPart * e.plugCents, lotCents: 0 }]
        : []),
      { label: "Certificate of conformance", perPartCents: 0, lotCents: e.certLotCents },
    ];
    const masked = v.maskMinutesPerPart > 0 || v.plugsPerPart > 0;
    const operations: BbOperation[] = [
      {
        label: masked
          ? "Degrease, plug and tape the bores and threads (masking setup)"
          : "Degrease and wipe",
        machine: e.prep.machine,
        setupMinutes: v.maskSetupMinutes,
        cycleMinutesPerPart: upToHundredth(e.prep.minutesPerPart + v.maskMinutesPerPart),
      },
      {
        label: "Bead blast in the cabinet (media check and test coupon as setup)",
        machine: e.blast.machine,
        setupMinutes: e.mediaCheckMinutes,
        cycleMinutesPerPart: cabinetMinutes,
      },
      {
        label: masked
          ? "Blow off, pull the masking, look over and bag (first part as setup)"
          : "Blow off, look over and bag (first part as setup)",
        machine: e.finish.machine,
        setupMinutes: e.finish.firstPartMinutes,
        cycleMinutesPerPart: e.finish.minutesPerPart,
      },
    ];
    const breaks = e.quantities.map((quantity): BbBreak => {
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
    const areas = breaks.map((b): BbAreaCheck => {
      // A per-square-inch list is quoted on the part's size, masked or not.
      const areaIn2 = Math.round(b.quantity * areaIn2PerPart);
      const flatCents = Math.max(
        roundCents(areaIn2 * e.flatList.centsPerIn2),
        e.flatList.lotMinimumCents,
      );
      return {
        quantity: b.quantity,
        areaIn2,
        quotedHundredthsCentPerIn2: Math.round((b.totalCents * 100) / areaIn2),
        flatCents,
        flatShortCents: b.totalCents - flatCents,
      };
    });
    return {
      label: v.label,
      blastedAreaIn2,
      nozzleMinutesExact,
      cabinetMinutes,
      handlingShareBps,
      mediaCents,
      extras,
      finishing: [],
      operations,
      breaks,
      areas,
    };
  };

  return { areaIn2PerPart, variants: e.variants.map(variant) };
}

/**
 * The made-up job on the page: customer-supplied machined 6061 aluminium blocks, 4 × 3 × 1.5 in, glass
 * bead blasted to a satin finish on every face at 10, 100 and 500 parts two ways: blasted all over, and
 * with four tapped holes and a bore plugged so they stay bright. A flat price list (so much a square inch
 * with a lot minimum) is set beside both. Every rate, coverage, handling time, media cost, price and
 * allowance here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken
 * to hold the margin already.
 */
export const EXAMPLE: BeadBlastingExample = {
  partName: "block",
  part: { lengthIn: 4, widthIn: 3, heightIn: 1.5 },
  quantities: [10, 100, 500],
  coverageIn2PerMin: 30,
  handlingMinutesPerPart: 0.5,
  mediaCheckMinutes: 10,
  prep: { machine: 0, minutesPerPart: 0.3 },
  blast: { machine: 1 },
  finish: { machine: 0, firstPartMinutes: 5, minutesPerPart: 0.4 },
  machines: [
    { name: "Bench", hourlyRateCents: 5_500 },
    { name: "Blast cabinet", hourlyRateCents: 6_500 },
  ],
  mediaCentsPerFt2: 30,
  plugCents: 12,
  certLotCents: 1_500,
  variants: [
    {
      label: "Blasted all over",
      plugsPerPart: 0,
      maskMinutesPerPart: 0,
      maskSetupMinutes: 0,
      maskedAreaIn2: 0,
    },
    {
      label: "Four tapped holes and a bore plugged",
      plugsPerPart: 5,
      maskMinutesPerPart: 1.5,
      maskSetupMinutes: 15,
      maskedAreaIn2: 1.5,
    },
  ],
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 9_500,
  flatList: { centsPerIn2: 7, lotMinimumCents: 9_500 },
};
