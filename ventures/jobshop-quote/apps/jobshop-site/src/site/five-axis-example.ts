// The arithmetic behind the /how-to-quote-5-axis-machining guide. The page prints one made-up part
// quoted two ways, so the prose, the tables and the tests cannot disagree:
//
// 1. On a 3-axis vertical machining center: one vise setup per face the features are on, each with
//    its own program, jaws and first-piece check, and a load and indicate on every part in every op.
// 2. On a 5-axis machine run 3+2 (tilted to each face and locked, not cutting with all five axes
//    moving): a taller blank with a dovetail cut on its base, one clamping for five faces at a higher
//    hourly rate, longer CAM programming, then a short op to cut the dovetail off and face the base.
//
// Both follow Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts): the blank
// priced by the pound with a scrap allowance and a supplier minimum, one machine rate per operation
// (programming entered as a setup-only operation on its own rate), an outside anodize with a lot
// minimum, fallout, markups and a line minimum. apps/jobshop-quote/test/unit/site-five-axis-example.test.ts
// prices both routings with the real engine and checks every figure to the cent, and checks the
// crossover quantity the page names. The inputs are made up for illustration (labelled so on the
// page), never presented as industry figures. The one physical constant is the density of 6061.

import { startsFor } from "./quote-example";
import { AL6061_LB_PER_IN3 } from "./waterjet-example";

export { AL6061_LB_PER_IN3 };

export interface FiveAxisMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface FiveAxisOperation {
  label: string;
  /** Index into FiveAxisExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface Routing {
  name: string;
  /** Rectangular blank, inches; the 5-axis blank is taller for the dovetail it is held by. */
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  operations: FiveAxisOperation[];
}

export interface FiveAxisExample {
  partName: string;
  quantities: number[];
  /** How many faces of the part carry features. */
  faces: number;
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  materialMinimumCents: number;
  machines: FiveAxisMachine[];
  threeAxis: Routing;
  fiveAxis: Routing;
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface FiveAxisBreak {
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

export interface RoutingResult {
  blankWeightLb: number;
  setupMinutes: number;
  /** Minutes of machine time per part, every operation. */
  cycleMinutesPerPart: number;
  /** One run's setups at their rates (programming included), before markup. */
  setupCostCents: number;
  /** Run cost of one part at its rates, unrounded, before markup. */
  runCostPerPartCents: number;
  breaks: FiveAxisBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function priceRouting(
  e: FiveAxisExample,
  routing: Routing,
  quantities: number[] = e.quantities,
): RoutingResult {
  if (routing.operations.length === 0) throw new Error("a routing has at least one operation");
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  const b = routing.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;
  const machine = (op: FiveAxisOperation) => {
    const m = e.machines[op.machine];
    if (!m) throw new Error(`no machine ${op.machine}`);
    return m;
  };
  const setupMinutes = routing.operations.reduce((s, o) => s + o.setupMinutes, 0);
  const cycleMinutesPerPart = routing.operations.reduce((s, o) => s + o.cycleMinutesPerPart, 0);
  const setupCostCents = routing.operations.reduce((s, o) => {
    const m = machine(o);
    return s + roundCents((o.setupMinutes / 60) * (m.setupRateCents ?? m.hourlyRateCents));
  }, 0);
  const runCostPerPartCents = routing.operations.reduce(
    (s, o) => s + (o.cycleMinutesPerPart / 60) * machine(o).hourlyRateCents,
    0,
  );
  const breaks = quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(blankWeightLb * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    let setupCents = 0;
    let runCents = 0;
    for (const op of routing.operations) {
      const m = machine(op);
      setupCents += roundCents((op.setupMinutes / 60) * (m.setupRateCents ?? m.hourlyRateCents));
      runCents += roundCents((op.cycleMinutesPerPart / 60) * m.hourlyRateCents * starts);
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
  return {
    blankWeightLb,
    setupMinutes,
    cycleMinutesPerPart,
    setupCostCents,
    runCostPerPartCents,
    breaks,
  };
}

/**
 * The smallest quantity, from 1 to `upTo`, at which the 3-axis routing's line total is below the
 * 5-axis one's, or null if it never is. Below it the 5-axis routing quotes lower (or equal).
 */
export function crossoverQuantity(e: FiveAxisExample, upTo = 1_000): number | null {
  for (let q = 1; q <= upTo; q++) {
    const [three] = priceRouting(e, e.threeAxis, [q]).breaks;
    const [five] = priceRouting(e, e.fiveAxis, [q]).breaks;
    if (three && five && three.totalCents < five.totalCents) return q;
  }
  return null;
}

/**
 * The made-up job on the page: a 6061 aluminum sensor housing, 4 × 3 × 2 in finished, with pockets,
 * holes and threads on its top, two sides and both ends (five faces), anodized by a vendor and quoted
 * at 1, 10 and 50. Every rate, time and price here is invented to show the arithmetic; labor markup
 * is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: FiveAxisExample = {
  partName: "housing",
  quantities: [1, 10, 50],
  faces: 5,
  materialName: "6061-T6 aluminum plate",
  densityLbPerIn3: AL6061_LB_PER_IN3,
  pricePerLbCents: 420,
  scrapBps: 1_000,
  materialMinimumCents: 3_500,
  machines: [
    { name: "3-axis VMC", hourlyRateCents: 8_500, setupRateCents: null },
    { name: "5-axis machining center", hourlyRateCents: 15_000, setupRateCents: null },
    { name: "CAM programming", hourlyRateCents: 9_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 5_500, setupRateCents: null },
  ],
  threeAxis: {
    name: "3-axis, one setup per face",
    blank: { lengthIn: 4.25, widthIn: 3.25, thicknessIn: 2.25 },
    operations: [
      {
        label: "Program five ops and their jaws",
        machine: 2,
        setupMinutes: 150,
        cycleMinutesPerPart: 0,
      },
      {
        label: "Op 1: top, pockets and holes",
        machine: 0,
        setupMinutes: 45,
        cycleMinutesPerPart: 9,
      },
      { label: "Op 2: flip, face the base", machine: 0, setupMinutes: 35, cycleMinutesPerPart: 4 },
      { label: "Op 3: side A in soft jaws", machine: 0, setupMinutes: 40, cycleMinutesPerPart: 5 },
      {
        label: "Op 4: side B in soft jaws",
        machine: 0,
        setupMinutes: 40,
        cycleMinutesPerPart: 4.5,
      },
      { label: "Op 5: both ends on end", machine: 0, setupMinutes: 75, cycleMinutesPerPart: 7 },
      { label: "Deburr", machine: 3, setupMinutes: 0, cycleMinutesPerPart: 4 },
    ],
  },
  fiveAxis: {
    name: "5-axis 3+2, one clamping",
    blank: { lengthIn: 4.25, widthIn: 3.25, thicknessIn: 2.75 },
    operations: [
      {
        label: "Program the 3+2 op and check it in simulation",
        machine: 2,
        setupMinutes: 180,
        cycleMinutesPerPart: 0,
      },
      {
        label: "Cut the dovetail on the blank",
        machine: 0,
        setupMinutes: 20,
        cycleMinutesPerPart: 2,
      },
      {
        label: "5-axis: five faces in one clamping",
        machine: 1,
        setupMinutes: 60,
        cycleMinutesPerPart: 14,
      },
      {
        label: "Cut off the dovetail, face the base",
        machine: 0,
        setupMinutes: 30,
        cycleMinutesPerPart: 3.5,
      },
      { label: "Deburr", machine: 3, setupMinutes: 0, cycleMinutesPerPart: 3 },
    ],
  },
  finishingName: "Clear anodize (outside vendor)",
  finishingPerPartCents: 600,
  finishingLotChargeCents: 17_500,
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 15_000,
};
