// The arithmetic behind the /how-to-quote-hardware-insertion guide. The page prints a worked example
// whose figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own work before anything is typed into a quote: the hardware per part with an
//    insertion-loss allowance, a non-stock item bought only by the box, and the press time built up
//    one hardware type at a time (each type is its own pass: tooling set once per job, every panel
//    handled again, then each insert at its own seconds). Job Shop Quote does not compute these (it
//    does not read hardware callouts); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for what the line uses: sheets bought whole (a per_stock material), one machine rate per
//    operation, the hardware and the loose-screw kit as extras (per part shipped, plus the box as a
//    per-lot extra, marked up at the material rate), an outside conversion coat, markups and a line
//    minimum.
//
// apps/jobshop-quote/test/unit/site-hardware-example.test.ts prices EXAMPLE with the real engine and
// checks every figure to the cent. Every input is made up for illustration (labelled so on the page),
// never presented as an industry figure or a hardware maker's price.

import { startsFor } from "./quote-example";

export interface HardwareMachine {
  name: string;
  hourlyRateCents: number;
}

export interface HardwareOperation {
  label: string;
  /** Index into HardwareExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

/** One hardware item pressed into the panel. */
export interface PressedItem {
  /** As the drawing's hardware table names it, without a maker's part number. */
  description: string;
  perPart: number;
  /** Price per piece, cents (may carry a fraction: hardware is priced per hundred or per thousand). */
  pieceCents: number;
  /**
   * Bought only in a whole box of this many (a non-stock item): the box is charged once per job as a
   * lot extra instead of per piece. Null: stocked, charged per piece.
   */
  boxOf: number | null;
  boxCents: number | null;
  /** Insertion seconds per piece at the press, feeding by hand. */
  insertSeconds: number;
}

export interface HardwareExample {
  partName: string;
  quantities: number[];
  materialName: string;
  sheetDescription: string;
  sheetPriceCents: number;
  partsPerSheet: number;
  /** Cut and bend, timed as in the sheet-metal guide (typed here, not derived). */
  formingOperations: HardwareOperation[];
  pressed: PressedItem[];
  press: {
    machine: number;
    /** Tooling (anvil and punch) set and checked once per hardware type, per job. */
    toolingMinutesPerType: number;
    /** Each panel picked up, oriented and set down again on every pass, minutes. */
    handlingMinutesPerPass: number;
  };
  /** Pieces lost to drops, mis-feeds and a bad press, basis points of the pieces used. */
  insertionLossBps: number;
  /** Loose screws bagged and shipped with each panel (not pressed). */
  kit: { description: string; screwsPerPart: number; screwCents: number; bagCents: number };
  /** Operations after insertion, in quote order. */
  otherOperations: HardwareOperation[];
  machines: HardwareMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface HardwareBreak {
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

export interface PressPass {
  description: string;
  pieces: number;
  /** Handling plus the inserts, minutes per panel, exact. */
  minutes: number;
}

export interface HardwareResult {
  /** Stocked pressed hardware per part shipped with the loss allowance, rounded to the cent. */
  stockedHardwareCents: number;
  /** The same hardware with no loss allowance, unrounded (for the page's comparison). */
  stockedNoLossCents: number;
  /** Non-stock boxes, cents per job (one lot extra each). */
  boxes: { description: string; boxOf: number; boxCents: number; piecesAtLargest: number }[];
  /** The loose-screw kit per part, rounded to the cent. */
  kitCents: number;
  passes: PressPass[];
  /** Press minutes per panel: Σ passes, rounded up to the hundredth. */
  pressMinutes: number;
  pressSetupMinutes: number;
  operations: HardwareOperation[];
  /** The extras exactly as typed on the quote line. */
  extras: { label: string; perPartCents: number; lotCents: number }[];
  breaks: HardwareBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

export function priceHardwareExample(e: HardwareExample): HardwareResult {
  if (e.insertionLossBps < 0 || e.insertionLossBps >= 10_000)
    throw new Error("insertion loss is at least 0 and under 100%");
  const loss = 1 + pct(e.insertionLossBps);
  const stocked = e.pressed.filter((p) => p.boxOf === null);
  const boxed = e.pressed.filter((p) => p.boxOf !== null);
  const stockedNoLossCents = stocked.reduce((s, p) => s + p.perPart * p.pieceCents, 0);
  const stockedHardwareCents = roundCents(stockedNoLossCents * loss);
  const largest = Math.max(...e.quantities);
  const boxes = boxed.map((p) => {
    const boxOf = p.boxOf ?? 0;
    const piecesAtLargest = Math.ceil(p.perPart * startsFor(largest, e.falloutBps) * loss);
    // One box per job is a single lot extra; a job that needs a second box is quoted on its own line.
    if (piecesAtLargest > boxOf)
      throw new Error(`${p.description}: ${piecesAtLargest} pieces need more than one box`);
    return { description: p.description, boxOf, boxCents: p.boxCents ?? 0, piecesAtLargest };
  });
  const kitCents = roundCents(e.kit.screwsPerPart * e.kit.screwCents + e.kit.bagCents);

  const passes: PressPass[] = e.pressed.map((p) => ({
    description: p.description,
    pieces: p.perPart,
    minutes: e.press.handlingMinutesPerPass + (p.perPart * p.insertSeconds) / 60,
  }));
  const pressMinutes = upToHundredth(passes.reduce((s, p) => s + p.minutes, 0));
  const pressSetupMinutes = e.press.toolingMinutesPerType * e.pressed.length;

  const operations: HardwareOperation[] = [
    ...e.formingOperations,
    {
      label: "Press in hardware",
      machine: e.press.machine,
      setupMinutes: pressSetupMinutes,
      cycleMinutesPerPart: pressMinutes,
    },
    ...e.otherOperations,
  ];
  const extras = [
    { label: "Pressed hardware (stocked)", perPartCents: stockedHardwareCents, lotCents: 0 },
    ...boxes.map((b) => ({
      label: `${b.description}, box of ${b.boxOf}`,
      perPartCents: 0,
      lotCents: b.boxCents,
    })),
    { label: "Loose screw kit", perPartCents: kitCents, lotCents: 0 },
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.ceil(starts / e.partsPerSheet) * e.sheetPriceCents;
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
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
    stockedHardwareCents,
    stockedNoLossCents,
    boxes,
    kitCents,
    passes,
    pressMinutes,
    pressSetupMinutes,
    operations,
    extras,
    breaks,
  };
}

/**
 * The made-up job on the page: a bent aluminum chassis panel with three kinds of self-clinching
 * hardware pressed in after an outside conversion coat, and a bag of loose screws shipped with it,
 * quoted at 10, 50 and 200. Every rate, time and price is invented to show the arithmetic; labor
 * markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: HardwareExample = {
  partName: "chassis panel",
  quantities: [10, 50, 200],
  materialName: "5052-H32 aluminum sheet, 0.063 in",
  sheetDescription: "48 × 120 in sheet",
  sheetPriceCents: 18_000,
  partsPerSheet: 18,
  formingOperations: [
    { label: "Laser cut", machine: 0, setupMinutes: 15, cycleMinutesPerPart: 2.4 },
    { label: "Press brake, 4 bends", machine: 1, setupMinutes: 20, cycleMinutesPerPart: 1.2 },
  ],
  pressed: [
    {
      description: "M4 self-clinching nut",
      perPart: 8,
      pieceCents: 12,
      boxOf: null,
      boxCents: null,
      insertSeconds: 6,
    },
    {
      description: "M4 × 10 self-clinching stud",
      perPart: 4,
      pieceCents: 18,
      boxOf: null,
      boxCents: null,
      insertSeconds: 7,
    },
    {
      description: "M3 × 12 self-clinching standoff",
      perPart: 2,
      pieceCents: 65,
      boxOf: 500,
      boxCents: 32_500,
      insertSeconds: 8,
    },
  ],
  press: { machine: 2, toolingMinutesPerType: 10, handlingMinutesPerPass: 0.25 },
  insertionLossBps: 300,
  kit: {
    description: "four M4 pan-head screws in a labelled bag",
    screwsPerPart: 4,
    screwCents: 5,
    bagCents: 8,
  },
  otherOperations: [
    { label: "Kit and bag the screws", machine: 3, setupMinutes: 0, cycleMinutesPerPart: 0.5 },
    {
      label: "First piece: thread and push-out check",
      machine: 3,
      setupMinutes: 20,
      cycleMinutesPerPart: 0,
    },
  ],
  machines: [
    { name: "Fiber laser", hourlyRateCents: 15_000 },
    { name: "Press brake", hourlyRateCents: 9_500 },
    { name: "Hardware insertion press", hourlyRateCents: 7_500 },
    { name: "Bench", hourlyRateCents: 6_000 },
  ],
  finishingName: "Clear chromate conversion coat (outside vendor)",
  finishingPerPartCents: 180,
  finishingLotChargeCents: 15_000,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
};
