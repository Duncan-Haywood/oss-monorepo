// The arithmetic behind the /how-to-quote-metal-stamping guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Four parts:
//
// 1. The strip layout, worked out before anything is typed into a quote: the pitch (the part's length
//    along the strip plus the web between parts), the strip width (the part across the strip plus the
//    carrier on each edge), the steel each part uses, the part's share of it (the yield) and the
//    skeleton left over. Two orientations of the same part are compared. Job Shop Quote does not lay
//    out a strip; the page says so, and the pitch × width goes in as the part's rectangular blank.
// 2. The press time: strokes a minute the die runs at, one part a stroke, typed as minutes a part.
// 3. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    through ./rush-example's priceLine: coil steel by the pound on the pitch × width blank, coil ends
//    as the material's scrap, the die set and first-piece approval as setup, a tumble deburr in house,
//    outside zinc plating with its lot charge, setup strips as fallout and a line minimum.
// 4. The die: priced on its own as tooling, or spread over the customer's forecast as an extra per
//    part, and what is left unpaid if the customer stops buying before the forecast is reached.
//
// apps/jobshop-quote/test/unit/site-stamping-example.test.ts prices every line with the real engine
// and checks each break to the cent. The inputs are made up for illustration (labelled so on the
// page), never presented as industry figures, press makers' speeds or a die maker's price. The one
// physical constant is the density of carbon steel, 0.284 lb per cubic inch, shared with the welding
// guide.

import { type LineBreak, type LineSpec, priceLine } from "./rush-example";
import { STEEL_LB_PER_IN3 } from "./welding-example";

export { STEEL_LB_PER_IN3 };

/** The flat part as the die cuts it: its outline's box and its net area after holes and notches. */
export interface StampedPart {
  name: string;
  /** The outline's two sides, inches. */
  lengthIn: number;
  widthIn: number;
  thicknessIn: number;
  /** The flat part's area with its holes and notches taken out, square inches (from the CAD). */
  netAreaIn2: number;
}

/** One way to run the part down the strip. */
export interface StripLayout {
  label: string;
  /** The part's side that runs along the strip (sets the pitch). */
  alongIn: number;
  /** The part's side across the strip (sets the width). */
  acrossIn: number;
  /** Steel left between one part and the next, inches. */
  webIn: number;
  /** Steel left on each edge to carry the part through the stations, inches. */
  carrierIn: number;
}

export interface LayoutResult {
  label: string;
  pitchIn: number;
  stripWidthIn: number;
  /** Pitch × width: the steel one part uses, square inches. */
  stripAreaIn2: number;
  /** Pounds of steel a part. */
  steelLb: number;
  /** Net part area ÷ strip area. */
  yieldShare: number;
  /** Skeleton (steel that is not part) per part, pounds. */
  skeletonLb: number;
  /** Steel for 1,000 parts at the coil price, before coil-end scrap, cents. */
  steelPer1000Cents: number;
}

export interface StampingExample {
  part: StampedPart;
  layouts: [StripLayout, StripLayout];
  coil: { name: string; pricePerLbCents: number; coilEndScrapBps: number; minChargeCents: number };
  /** Scrap dealer's price for the skeleton, cents a pound (not on the quote). */
  skeletonScrapCentsPerLb: number;
  press: { name: string; hourlyRateCents: number; strokesPerMinute: number; dieSetMinutes: number };
  tumbler: { name: string; hourlyRateCents: number; setupMinutes: number; minutesPerPart: number };
  plating: { name: string; perPartCents: number; lotChargeCents: number };
  quantities: number[];
  /** Setup strips and first-piece parts thrown away, basis points of the starts. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
  die: { costCents: number; forecastParts: number };
  /** What the customer actually buys before the part is dropped, to show the die left unpaid. */
  boughtBeforeDropped: number;
}

export interface DieRecovery {
  /** The die cost ÷ the forecast, rounded up to the cent, as typed on the quote. */
  perPartCents: number;
  /** The same per part after the app's material markup on extras (the app marks extras up). */
  perPartMarkedUpCents: number;
  /** The die paid back if the customer buys `bought` parts, before markup. */
  recoveredCents: number;
  /** The die cost less that: what the shop is left holding. */
  unpaidCents: number;
  bought: number;
}

export interface StampingResult {
  layouts: LayoutResult[];
  /** The layout the quote uses (the one with less steel a part). */
  chosen: LayoutResult;
  /** One part a stroke: minutes a part at the strokes a minute. */
  minutesPerPart: number;
  line: LineSpec;
  breaks: LineBreak[];
  /** The same line with the die spread over the forecast as an extra per part. */
  dieLine: LineSpec;
  dieBreaks: LineBreak[];
  die: DieRecovery;
  /** Material's share of the cost before markup at each break. */
  materialShare: number[];
  /**
   * What rounding the price each up adds to each line: the line total less the priced cost (cost,
   * markup and any minimum top-up). The app prices a part under $1 to the tenth of a cent, so it is
   * small; to the whole cent, on a part priced in cents, it was not.
   */
  roundUpCents: number[];
  /** What rounding the price each up to the whole cent would add instead (the app's rule before 2026-11-30). */
  wholeCentRoundUpCents: number[];
  /** The priced cost per 1,000 parts before that rounding, cents (to the hundredth of a cent). */
  exactPerThousandCents: number[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));

export function layOut(part: StampedPart, l: StripLayout, coilCentsPerLb: number): LayoutResult {
  if (l.webIn < 0 || l.carrierIn < 0) throw new Error("webs are not negative");
  if (part.netAreaIn2 <= 0 || part.netAreaIn2 > part.lengthIn * part.widthIn)
    throw new Error("the net area fits inside the outline");
  const pitchIn = l.alongIn + l.webIn;
  const stripWidthIn = l.acrossIn + 2 * l.carrierIn;
  const stripAreaIn2 = pitchIn * stripWidthIn;
  const steelLb = stripAreaIn2 * part.thicknessIn * STEEL_LB_PER_IN3;
  const partLb = part.netAreaIn2 * part.thicknessIn * STEEL_LB_PER_IN3;
  return {
    label: l.label,
    pitchIn,
    stripWidthIn,
    stripAreaIn2,
    steelLb,
    yieldShare: part.netAreaIn2 / stripAreaIn2,
    skeletonLb: steelLb - partLb,
    steelPer1000Cents: roundCents(steelLb * 1000 * coilCentsPerLb),
  };
}

export function priceStampingExample(e: StampingExample): StampingResult {
  const layouts = e.layouts.map((l) => layOut(e.part, l, e.coil.pricePerLbCents));
  const chosen = layouts.reduce((a, b) => (b.stripAreaIn2 < a.stripAreaIn2 ? b : a));
  if (e.press.strokesPerMinute <= 0) throw new Error("the press runs");
  const minutesPerPart = 1 / e.press.strokesPerMinute;
  const line: LineSpec = {
    quantities: e.quantities,
    blank: {
      lengthIn: chosen.pitchIn,
      widthIn: chosen.stripWidthIn,
      thicknessIn: e.part.thicknessIn,
    },
    materialName: e.coil.name,
    densityLbPerIn3: STEEL_LB_PER_IN3,
    pricePerLbCents: e.coil.pricePerLbCents,
    scrapBps: e.coil.coilEndScrapBps,
    materialMinChargeCents: e.coil.minChargeCents,
    machines: [
      { name: e.press.name, hourlyRateCents: e.press.hourlyRateCents },
      { name: e.tumbler.name, hourlyRateCents: e.tumbler.hourlyRateCents },
    ],
    operations: [
      {
        label: "Set the die, thread the coil, first-piece approval",
        machine: 0,
        setupMinutes: e.press.dieSetMinutes,
        cycleMinutesPerPart: 0,
      },
      {
        label: `Run the progressive die at ${e.press.strokesPerMinute} strokes a minute`,
        machine: 0,
        setupMinutes: 0,
        cycleMinutesPerPart: minutesPerPart,
      },
      {
        label: "Tumble deburr",
        machine: 1,
        setupMinutes: e.tumbler.setupMinutes,
        cycleMinutesPerPart: e.tumbler.minutesPerPart,
      },
    ],
    finishing: e.plating,
    extras: [],
    falloutBps: e.falloutBps,
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
  };
  const breaks = priceLine(line);
  const perPartCents = Math.ceil(e.die.costCents / e.die.forecastParts - 1e-9);
  const dieLine: LineSpec = {
    ...line,
    extras: [{ label: "Progressive die, spread over the forecast", perPartCents, lotCents: 0 }],
  };
  const dieBreaks = priceLine(dieLine);
  const recoveredCents = perPartCents * e.boughtBeforeDropped;
  const die: DieRecovery = {
    perPartCents,
    perPartMarkedUpCents: perPartCents * (1 + e.materialMarkupBps / 10_000),
    recoveredCents,
    unpaidCents: Math.max(0, e.die.costCents - recoveredCents),
    bought: e.boughtBeforeDropped,
  };
  return {
    layouts,
    chosen,
    minutesPerPart,
    line,
    breaks,
    dieLine,
    dieBreaks,
    die,
    materialShare: breaks.map((b) => b.materialCents / b.costCents),
    roundUpCents: breaks.map(
      (b) => b.totalCents - (b.costCents + b.markupCents + b.minimumAdjustmentCents),
    ),
    wholeCentRoundUpCents: breaks.map(
      (b) =>
        Math.ceil((b.costCents + b.markupCents + b.minimumAdjustmentCents) / b.quantity) *
          b.quantity -
        (b.costCents + b.markupCents + b.minimumAdjustmentCents),
    ),
    exactPerThousandCents: breaks.map(
      (b) =>
        Math.round(
          ((b.costCents + b.markupCents + b.minimumAdjustmentCents) * 100_000) / b.quantity,
        ) / 100,
    ),
  };
}

/**
 * The made-up job on the page: a 0.060 in cold-rolled steel bracket, 2 in × 3 in flat, blanked and
 * pierced in a progressive die from coil, tumbled, zinc plated outside, quoted at 1,000, 10,000 and
 * 50,000. Every price, rate, speed, web, allowance and die cost here is invented to show the
 * arithmetic, not a typical press, die, steel price or plating price; labor markup is 0 because the
 * shop rates are taken to hold the margin already.
 */
export const EXAMPLE: StampingExample = {
  part: { name: "bracket", lengthIn: 3, widthIn: 2, thicknessIn: 0.06, netAreaIn2: 4.6 },
  layouts: [
    {
      label: "Short side along the strip",
      alongIn: 2,
      acrossIn: 3,
      webIn: 0.125,
      carrierIn: 0.1875,
    },
    {
      label: "Long side along the strip",
      alongIn: 3,
      acrossIn: 2,
      webIn: 0.125,
      carrierIn: 0.1875,
    },
  ],
  coil: {
    name: "Cold-rolled steel coil, 0.060 in",
    pricePerLbCents: 55,
    coilEndScrapBps: 200,
    minChargeCents: 7_500,
  },
  skeletonScrapCentsPerLb: 8,
  press: { name: "60-ton press", hourlyRateCents: 9_500, strokesPerMinute: 50, dieSetMinutes: 90 },
  tumbler: {
    name: "Vibratory tumbler",
    hourlyRateCents: 4_000,
    setupMinutes: 10,
    minutesPerPart: 0.01,
  },
  plating: { name: "Zinc plate (outside)", perPartCents: 3, lotChargeCents: 12_500 },
  quantities: [1_000, 10_000, 50_000],
  falloutBps: 50,
  laborMarkupBps: 0,
  materialMarkupBps: 1_500,
  outsideServiceMarkupBps: 1_000,
  minimumLineCents: 25_000,
  die: { costCents: 2_400_000, forecastParts: 120_000 },
  boughtBeforeDropped: 40_000,
};
