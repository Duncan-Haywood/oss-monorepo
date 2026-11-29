// The arithmetic behind the /how-to-quote-tube-bending guide. The page prints a worked example whose
// figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own geometry and times, worked out before anything is typed into a quote: the
//    tube's centerline length from the drawing's legs (measured to the intersection points) less the
//    bend gain at each bend, the cut length with the clamp grip that is trimmed off after bending, how
//    many cut lengths one stick yields, and the bender's cycle from a load time plus seconds per bend.
//    Job Shop Quote does not compute these (it reads no bend tables or tube geometry); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for tube bought by the foot in fixed sticks: whole sticks charged (and, beside it, the length used),
//    one machine rate per operation, fallout, an outside electropolish with its lot minimum, markups and
//    a line minimum.
//
// apps/jobshop-quote/test/unit/site-tube-bending-example.test.ts prices EXAMPLE with the real engine,
// both ways, and checks every figure to the cent. The inputs are made up for illustration (labelled so
// on the page), never presented as industry figures.

import { startsFor } from "./quote-example";

export interface BendMachine {
  name: string;
  hourlyRateCents: number;
}

export interface BendOperation {
  label: string;
  /** Index into TubeBendingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface Bend {
  /** Bend angle, degrees (90 for a right-angle bend). */
  angleDeg: number;
}

export interface TubeBendingExample {
  partName: string;
  quantities: number[];
  tube: { description: string; odIn: number; wallIn: number };
  materialName: string;
  /**
   * The drawing's straight legs, inches, each measured to the intersection points of the centerlines
   * (the "virtual sharp" dimensions a drawing usually gives). One more leg than there are bends.
   */
  legsIn: number[];
  bends: Bend[];
  /** Centerline radius of the die set, inches (the same for every bend: one die set). */
  clrIn: number;
  /** Straight the clamp die grips past the last bend, cut off after bending, inches. */
  gripIn: number;
  /** Saw kerf and squaring per cut, inches. */
  kerfIn: number;
  /** The stick length the tube is bought in, inches. */
  stickLengthIn: number;
  /** End of each stick that cannot become a part, inches (0 on a saw with a stop). */
  stickRemnantIn: number;
  pricePerFootCents: number;
  saw: { machine: number; setupMinutes: number; minutesPerPart: number };
  bender: {
    machine: number;
    /** Changing the die set (bend, clamp, pressure, wiper dies, mandrel) to this CLR and tube size. */
    toolingMinutes: number;
    /** Bending trial pieces and correcting each angle for springback before the first good part. */
    firstPieceMinutes: number;
    /** Loading the cut tube on the mandrel, clamping, and unloading the bent part. */
    loadMinutesPerPart: number;
    /** One bend: feed to the next bend, rotate the plane, bend, return. */
    secondsPerBend: number;
  };
  /** Operations after the bend, in quote order. */
  otherOperations: BendOperation[];
  machines: BendMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface BendBreak {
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

export interface TubeBendingResult {
  /** Bend gain per bend, inches: what the two legs to the intersection overstate the arc by. */
  gainsIn: number[];
  /** Arc length of each bend on the centerline, inches. */
  arcsIn: number[];
  /** Sum of the drawing's legs, inches (the length if every bend were a sharp corner). */
  legsTotalIn: number;
  /** Developed centerline length, exact, inches. */
  centerlineExactIn: number;
  /** The centerline rounded up to the hundredth: the blank length typed on the quote. */
  blankLengthIn: number;
  /** Grip plus kerf: the row's cut allowance. */
  cutAllowanceIn: number;
  /** Blank plus allowance: what one part takes off the stick. */
  cutLengthIn: number;
  partsPerStick: number;
  /** Sticks bought at each quantity break (on the parts started). */
  sticks: number[];
  /** Tube left over from each stick after its parts, inches. */
  dropPerStickIn: number;
  /** Bender minutes per part before rounding up to the hundredth. */
  bendMinutesExact: number;
  bendMinutes: number;
  operations: BendOperation[];
  /** Whole sticks charged (the engine with a stick length on the row). */
  breaks: BendBreak[];
  /** The length used charged (the engine with no stick length on the row). */
  lengthUsedBreaks: BendBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** The app's rule for typed times and lengths shown here: rounded UP to the hundredth. */
export const upToHundredth = (x: number) => Math.ceil(x * 100 - 1e-9) / 100;

/** Arc length of a bend on its centerline: CLR × angle in radians. */
export const arcLengthIn = (clrIn: number, angleDeg: number) => clrIn * rad(angleDeg);

/**
 * Bend gain (also called the bend deduction): the two tangent lengths to the intersection point,
 * 2 × CLR × tan(angle ÷ 2), less the arc the tube actually follows. Summed legs overstate the tube by
 * this much at every bend.
 */
export const bendGainIn = (clrIn: number, angleDeg: number) =>
  2 * clrIn * Math.tan(rad(angleDeg) / 2) - arcLengthIn(clrIn, angleDeg);

/** Parts per stick the way the app counts them: floor((stick − remnant) ÷ (blank + allowance)). */
export function partsPerStick(
  stickIn: number,
  remnantIn: number,
  blankIn: number,
  allowanceIn: number,
) {
  return Math.floor((stickIn - remnantIn) / (blankIn + allowanceIn) + 1e-9);
}

function priceBreaks(
  e: TubeBendingExample,
  operations: BendOperation[],
  material: (starts: number) => number,
): BendBreak[] {
  return e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = roundCents(material(starts));
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    const extrasCents = 0;
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps));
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

export function priceTubeBendingExample(e: TubeBendingExample): TubeBendingResult {
  if (e.legsIn.length !== e.bends.length + 1) throw new Error("one more leg than bends");
  for (const b of e.bends)
    if (b.angleDeg <= 0 || b.angleDeg >= 180)
      throw new Error("a bend is between 0 and 180 degrees");
  const gainsIn = e.bends.map((b) => bendGainIn(e.clrIn, b.angleDeg));
  const arcsIn = e.bends.map((b) => arcLengthIn(e.clrIn, b.angleDeg));
  // Each leg must be at least the tangent length the bends at its ends take from it.
  e.legsIn.forEach((leg, i) => {
    const before = i > 0 ? e.clrIn * Math.tan(rad(e.bends[i - 1]?.angleDeg ?? 0) / 2) : 0;
    const after = i < e.bends.length ? e.clrIn * Math.tan(rad(e.bends[i]?.angleDeg ?? 0) / 2) : 0;
    if (leg < before + after) throw new Error(`leg ${i + 1} is shorter than its bends' tangents`);
  });
  const legsTotalIn = e.legsIn.reduce((s, l) => s + l, 0);
  const centerlineExactIn = legsTotalIn - gainsIn.reduce((s, g) => s + g, 0);
  const blankLengthIn = upToHundredth(centerlineExactIn);
  const cutAllowanceIn = e.gripIn + e.kerfIn;
  const cutLengthIn = blankLengthIn + cutAllowanceIn;
  const perStick = partsPerStick(e.stickLengthIn, e.stickRemnantIn, blankLengthIn, cutAllowanceIn);
  if (perStick < 1) throw new Error("a part is longer than the usable stick");
  const dropPerStickIn = e.stickLengthIn - perStick * cutLengthIn;
  const bendMinutesExact =
    e.bender.loadMinutesPerPart + (e.bends.length * e.bender.secondsPerBend) / 60;
  const bendMinutes = upToHundredth(bendMinutesExact);
  const operations: BendOperation[] = [
    {
      label: "Saw to length and deburr",
      machine: e.saw.machine,
      setupMinutes: e.saw.setupMinutes,
      cycleMinutesPerPart: e.saw.minutesPerPart,
    },
    {
      label: "Bend (die set, springback trials)",
      machine: e.bender.machine,
      setupMinutes: e.bender.toolingMinutes + e.bender.firstPieceMinutes,
      cycleMinutesPerPart: bendMinutes,
    },
    ...e.otherOperations,
  ];
  const sticks = e.quantities.map((q) => Math.ceil(startsFor(q, e.falloutBps) / perStick));
  const breaks = priceBreaks(
    e,
    operations,
    (starts) => Math.ceil(starts / perStick) * (e.stickLengthIn / 12) * e.pricePerFootCents,
  );
  const lengthUsedBreaks = priceBreaks(
    e,
    operations,
    (starts) => starts * (cutLengthIn / 12) * e.pricePerFootCents,
  );
  return {
    gainsIn,
    arcsIn,
    legsTotalIn,
    centerlineExactIn,
    blankLengthIn,
    cutAllowanceIn,
    cutLengthIn,
    partsPerStick: perStick,
    sticks,
    dropPerStickIn,
    bendMinutesExact,
    bendMinutes,
    operations,
    breaks,
    lengthUsedBreaks,
  };
}

/**
 * The made-up job on the page: a stainless seat-back frame bent from 1 in OD × 0.065 in wall tube with
 * four 90° bends on one 2 in CLR die set, sawn to length, mandrel bent on a CNC rotary-draw bender,
 * trimmed, drilled, checked on a fixture and electropolished by a vendor, quoted at 1, 25 and 200.
 * Every rate, time and price here is invented to show the arithmetic; labor markup is 0 because the
 * shop rates are taken to hold the margin already.
 */
export const EXAMPLE: TubeBendingExample = {
  partName: "seat-back frame",
  quantities: [1, 25, 200],
  tube: { description: "1 in OD × 0.065 in wall, 20 ft sticks", odIn: 1, wallIn: 0.065 },
  materialName: "304 stainless round tube, 1 in OD × 0.065 in wall",
  legsIn: [10, 18, 20, 18, 10],
  bends: [{ angleDeg: 90 }, { angleDeg: 90 }, { angleDeg: 90 }, { angleDeg: 90 }],
  clrIn: 2,
  gripIn: 3,
  kerfIn: 0.125,
  stickLengthIn: 240,
  stickRemnantIn: 0,
  pricePerFootCents: 650,
  saw: { machine: 0, setupMinutes: 10, minutesPerPart: 1.25 },
  bender: {
    machine: 1,
    toolingMinutes: 45,
    firstPieceMinutes: 30,
    loadMinutesPerPart: 0.75,
    secondsPerBend: 20,
  },
  otherOperations: [
    {
      label: "Trim the grip and drill four holes",
      machine: 2,
      setupMinutes: 20,
      cycleMinutesPerPart: 2.5,
    },
    {
      label: "Check on the fixture, clean",
      machine: 3,
      setupMinutes: 15,
      cycleMinutesPerPart: 1.5,
    },
  ],
  machines: [
    { name: "Band saw", hourlyRateCents: 7_500 },
    { name: "CNC tube bender", hourlyRateCents: 12_500 },
    { name: "Drill press", hourlyRateCents: 7_000 },
    { name: "Bench", hourlyRateCents: 6_500 },
  ],
  finishingName: "Electropolish (outside vendor)",
  finishingPerPartCents: 900,
  finishingLotChargeCents: 25_000,
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
