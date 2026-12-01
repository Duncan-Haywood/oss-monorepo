// The arithmetic behind the /how-to-quote-deburring guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up machined
// part, its burrs taken off two ways:
//
// 1. By hand at the bench: the edge length to break at a deburring speed in inches a minute, a time
//    for each hole edge (countersink or hole tool), and the handling of each part.
// 2. In a vibratory bowl: the parts that fit in a load from the bowl's working volume, the media to
//    parts ratio and the part's envelope; the bowl cycle and the handling of each load (load, separate
//    the parts from the media) shared over the parts in a load; rinse, dry and look per part; media
//    wear and compound per load shared the same way; a hand touch-up of the edges the media cannot
//    reach; and, because a lot smaller than a load still runs a whole cycle, the first load's cycle
//    and handling typed as setups.
//
// Job Shop Quote does not compute either (it has no edge-length reader or batch model); the page says
// so. The price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): a
// rectangular blank by the pound with a scrap allowance and a supplier minimum, one machine rate per
// operation, media and compound as a per-part extra (marked up at the material rate), an outside
// anodize with a lot minimum, markups and a line minimum.
// apps/jobshop-quote/test/unit/site-deburring-example.test.ts prices both routes with the real engine
// and checks every figure to the cent, and the quantity where the bowl becomes the cheaper quote.
// Every input is made up for illustration (labelled so on the page), never presented as an industry
// figure. The one physical constant is the density of 6061 aluminium.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface DeburrMachine {
  name: string;
  hourlyRateCents: number;
}

export interface DeburrOperation {
  label: string;
  /** Index into DeburringExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface DeburringExample {
  partName: string;
  quantities: number[];
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  /** The machining both routes share. */
  machining: DeburrOperation;
  /** What the drawing asks of the edges, as printed on it. */
  edgeCallout: string;
  /** Edges to break per part, from the drawing: outer profile both faces, the pocket rim. */
  edgeLengthIn: number;
  /** Hole edges per part (each end of each hole counts once). */
  holeEdges: number;
  /** Hole edges a vibratory bowl's media cannot reach (a cross hole meeting a bore). */
  hiddenHoleEdges: number;
  hand: {
    machine: number;
    inchesPerMinute: number;
    minutesPerHoleEdge: number;
    handlingMinutesPerPart: number;
  };
  vibratory: {
    /** The bowl. */
    machine: number;
    /** The bench that loads, separates, rinses and touches up. */
    benchMachine: number;
    /** Working volume of the bowl, cubic inches. */
    workingVolumeIn3: number;
    /** Media volume per volume of parts. */
    mediaToPartRatio: number;
    /** The part's envelope, cubic inches: what one part takes up in the load. */
    partEnvelopeIn3: number;
    cycleMinutes: number;
    /** Loading the bowl, then separating the parts from the media, per load. */
    loadHandlingMinutes: number;
    /** Choosing the media and running test parts, once per job. */
    trialMinutes: number;
    rinseDryInspectMinutesPerPart: number;
    /** Media worn away and compound used, per load. */
    mediaAndCompoundPerLoadCents: number;
  };
  machines: DeburrMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface DeburrExtra {
  label: string;
  perPartCents: number;
}

export interface DeburrBreak {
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

export interface HandTime {
  edgeMinutes: number;
  holeMinutes: number;
  /** Edge, holes and handling, rounded up to the hundredth. */
  minutes: number;
}

export interface VibratoryTime {
  /** Parts volume a load holds: working volume ÷ (1 + media ratio). */
  partsVolumeIn3: number;
  partsPerLoad: number;
  /** Bowl minutes per part: cycle ÷ parts per load, rounded up to the hundredth. */
  bowlMinutes: number;
  /** Bench minutes per part: load handling ÷ parts per load, rinse, dry, look and the hidden hole edges. */
  benchMinutes: number;
  touchUpMinutes: number;
  /** Media and compound per part, rounded up to the cent. */
  mediaPerPartCents: number;
}

export interface DeburrRoute {
  operations: DeburrOperation[];
  extras: DeburrExtra[];
  breaks: DeburrBreak[];
}

export interface DeburrResult {
  blankWeightLb: number;
  hand: HandTime;
  vibratory: VibratoryTime;
  handRoute: DeburrRoute;
  vibratoryRoute: DeburrRoute;
  /** Bowl loads each quantity needs, for the page's note on partial loads. */
  loads: number[];
}

/** 6061 aluminium, lb per cubic inch. */
export const ALUMINIUM_6061_LB_PER_IN3 = 0.0975;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function blankWeightLb(e: DeburringExample): number {
  return e.blank.lengthIn * e.blank.widthIn * e.blank.thicknessIn * e.densityLbPerIn3;
}

export function timeHand(e: DeburringExample): HandTime {
  const h = e.hand;
  if (h.inchesPerMinute <= 0) throw new Error("the deburring speed is above 0");
  const edgeMinutes = e.edgeLengthIn / h.inchesPerMinute;
  const holeMinutes = e.holeEdges * h.minutesPerHoleEdge;
  return {
    edgeMinutes,
    holeMinutes,
    minutes: upToHundredth(edgeMinutes + holeMinutes + h.handlingMinutesPerPart),
  };
}

export function timeVibratory(e: DeburringExample): VibratoryTime {
  const v = e.vibratory;
  const partsVolumeIn3 = v.workingVolumeIn3 / (1 + v.mediaToPartRatio);
  const partsPerLoad = Math.floor(partsVolumeIn3 / v.partEnvelopeIn3);
  if (partsPerLoad < 1) throw new Error("a load holds at least one part");
  const touchUpMinutes = e.hiddenHoleEdges * e.hand.minutesPerHoleEdge;
  return {
    partsVolumeIn3,
    partsPerLoad,
    bowlMinutes: upToHundredth(v.cycleMinutes / partsPerLoad),
    benchMinutes: upToHundredth(
      v.loadHandlingMinutes / partsPerLoad + v.rinseDryInspectMinutesPerPart + touchUpMinutes,
    ),
    touchUpMinutes,
    mediaPerPartCents: Math.ceil(v.mediaAndCompoundPerLoadCents / partsPerLoad),
  };
}

export function handOperations(e: DeburringExample, t: HandTime): DeburrOperation[] {
  return [
    e.machining,
    {
      label: `Deburr by hand: ${e.edgeLengthIn} in of edge, ${e.holeEdges} hole edges, handling`,
      machine: e.hand.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    },
  ];
}

export function vibratoryOperations(e: DeburringExample, t: VibratoryTime): DeburrOperation[] {
  const v = e.vibratory;
  return [
    e.machining,
    {
      label: `Vibratory bowl: the first load's cycle as setup, then a share of a ${t.partsPerLoad}-part load`,
      machine: v.machine,
      setupMinutes: v.cycleMinutes,
      cycleMinutesPerPart: t.bowlMinutes,
    },
    {
      label:
        "Trial run and first load's handling; load share, separate, rinse, dry, look, touch up",
      machine: v.benchMachine,
      setupMinutes: v.trialMinutes + v.loadHandlingMinutes,
      cycleMinutesPerPart: t.benchMinutes,
    },
  ];
}

/** Prices one route at every quantity, as the costing engine does. */
export function priceOperations(
  e: DeburringExample,
  operations: readonly DeburrOperation[],
  extras: readonly DeburrExtra[],
  quantities: readonly number[] = e.quantities,
): DeburrBreak[] {
  const weight = blankWeightLb(e);
  return quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(weight * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const machine = e.machines[op.machine];
      if (!machine) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * machine.hourlyRateCents);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = extras.reduce((s, x) => s + x.perPartCents * quantity, 0);
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps)) +
      roundCents(extrasCents * pct(e.materialMarkupBps));
    const priced = costCents + markupCents;
    const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
    // Every break on the page is a dollar or more each, so the engine prices it in whole cents.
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

export function priceDeburringExample(e: DeburringExample): DeburrResult {
  const hand = timeHand(e);
  const vibratory = timeVibratory(e);
  const hOps = handOperations(e, hand);
  const vOps = vibratoryOperations(e, vibratory);
  const vExtras: DeburrExtra[] = [
    { label: "Media wear and compound", perPartCents: vibratory.mediaPerPartCents },
  ];
  return {
    blankWeightLb: blankWeightLb(e),
    hand,
    vibratory,
    handRoute: { operations: hOps, extras: [], breaks: priceOperations(e, hOps, []) },
    vibratoryRoute: {
      operations: vOps,
      extras: vExtras,
      breaks: priceOperations(e, vOps, vExtras),
    },
    loads: e.quantities.map((q) => Math.ceil(startsFor(q, e.falloutBps) / vibratory.partsPerLoad)),
  };
}

/** The smallest quantity, up to `max`, at which the bowl's line total is below the hand one, or null. */
export function vibratoryFrom(e: DeburringExample, max = 5_000): number | null {
  const r = priceDeburringExample(e);
  for (let q = 1; q <= max; q++) {
    const [a] = priceOperations(e, r.handRoute.operations, r.handRoute.extras, [q]);
    const [b] = priceOperations(e, r.vibratoryRoute.operations, r.vibratoryRoute.extras, [q]);
    if (a && b && b.totalCents < a.totalCents) return q;
  }
  return null;
}

/**
 * The made-up job on the page: a 6061 aluminium bracket milled from plate, every edge broken, six
 * through holes (twelve hole edges, two of them where a cross hole meets a bore), clear anodized by a
 * vendor, quoted at 10, 100 and 1,000 deburred by hand and in a vibratory bowl. Every rate, speed,
 * time and price here is invented to show the arithmetic; labor markup is 0 because the shop rates
 * are taken to hold the margin already.
 */
export const EXAMPLE: DeburringExample = {
  partName: "bracket",
  quantities: [10, 100, 1000],
  blank: { lengthIn: 4.25, widthIn: 2.25, thicknessIn: 1.125 },
  materialName: "6061-T6 aluminium plate",
  densityLbPerIn3: ALUMINIUM_6061_LB_PER_IN3,
  pricePerLbCents: 450,
  scrapBps: 1_000,
  materialMinimumCents: 5_000,
  machining: {
    label: "Mill the bracket: two setups on the VMC",
    machine: 0,
    setupMinutes: 60,
    cycleMinutesPerPart: 6,
  },
  edgeCallout: "Break all sharp edges 0.005–0.015",
  edgeLengthIn: 36,
  holeEdges: 12,
  hiddenHoleEdges: 2,
  hand: {
    machine: 1,
    inchesPerMinute: 24,
    minutesPerHoleEdge: 0.15,
    handlingMinutesPerPart: 0.4,
  },
  vibratory: {
    machine: 2,
    benchMachine: 1,
    workingVolumeIn3: 5_184,
    mediaToPartRatio: 5,
    partEnvelopeIn3: 8,
    cycleMinutes: 120,
    loadHandlingMinutes: 20,
    trialMinutes: 15,
    rinseDryInspectMinutesPerPart: 0.25,
    mediaAndCompoundPerLoadCents: 600,
  },
  machines: [
    { name: "VMC", hourlyRateCents: 11_000 },
    { name: "Bench", hourlyRateCents: 6_000 },
    { name: "Vibratory bowl", hourlyRateCents: 2_500 },
  ],
  finishingName: "Clear anodize (outside vendor)",
  finishingPerPartCents: 150,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
