// The arithmetic behind the /how-to-quote-laser-marking guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. One made-up batch of
// customer-supplied anodized housings, each marked with a part number, a unique serial number and a
// 2D Data Matrix code, marked two ways:
//
// 1. One part at a time in a single nest: open the door, load, close, mark, unload, for every part.
// 2. A fixture plate with a pocket for each of `pockets` parts: load every pocket, close the door once,
//    mark the whole plate with a short galvo jump between parts, unload the plate. The plate is made
//    once on the mill (a setup-only operation on the first order) and the marker's setup is longer
//    (locate the plate, set the offset for every pocket). A last plate that is not full still pays the
//    whole door cycle, so the minutes a part depend on the quantity.
//
// Mark time = characters × seconds a character for each text line + seconds for each code, all taken
// from a test mark of the made-up job (the laser software reports a mark time; nothing here is a
// general rate). Job Shop Quote does not compute marking times or plan fixtures; the page says so. The
// price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
// customer-supplied parts (no material), one machine rate per operation, markups and a line minimum.
// apps/jobshop-quote/test/unit/site-laser-marking-example.test.ts prices both routes with the real
// engine and checks every figure to the cent. Every input is made up for illustration (labelled so on
// the page), never presented as an industry figure.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";

export interface MarkingMachine {
  name: string;
  hourlyRateCents: number;
}

export interface MarkingOperation {
  label: string;
  /** Index into LaserMarkingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

/** One element of the mark, timed from a test mark. */
export interface MarkElement {
  label: string;
  /** What is marked, for the page (made up). */
  sample: string;
  /** Text: the characters marked; null for a code. */
  characters: number | null;
  /** Text: seconds a character at this height and fill; a code: seconds for the code. */
  seconds: number;
}

export interface LaserMarkingExample {
  partName: string;
  partDescription: string;
  quantities: number[];
  elements: MarkElement[];
  marker: {
    machine: number;
    /** One at a time: load the job file, set the focus height, test mark, first part checked. */
    singleSetupMinutes: number;
    /** One at a time: open the door, load the part in the nest, close, unload. */
    singleHandlingMinutes: number;
    /** Parts on the fixture plate. */
    pockets: number;
    /** On the plate: locate it, set and check the offset for every pocket, first plate checked. */
    plateSetupMinutes: number;
    /** On the plate: put one part in its pocket and take it out again. */
    plateLoadMinutesPerPart: number;
    /** On the plate: open the door, swap the plate, close; once per plate, full or not. */
    plateCycleMinutes: number;
    /** On the plate: the galvo's jump and settle from one pocket to the next, seconds. */
    jumpSeconds: number;
  };
  /** The fixture plate, made on the mill once; reused on a repeat order. */
  fixture: { machine: number; minutes: number };
  /** After marking, every part: scan and grade the code, check the serial against the log. */
  verify: { label: string; machine: number; setupMinutes: number; minutesPerPart: number };
  machines: MarkingMachine[];
  /** Customer-supplied parts cannot be remade, so the example plans no fallout (see the page). */
  falloutBps: number;
  laborMarkupBps: number;
  minimumLineCents: number;
}

export type MarkingRoute = "single" | "plate" | "plateRepeat";

export interface MarkingPlan {
  quantity: number;
  starts: number;
  /** Plates run (plate routes), else 0. */
  plates: number;
  /** Marker minutes for the whole job, exact. */
  markerMinutesExact: number;
  /** Marker minutes a part, rounded up to the hundredth, as typed into the quote. */
  markerMinutesPerPart: number;
}

export interface MarkingBreak {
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

export interface MarkingQuote {
  route: MarkingRoute;
  plan: MarkingPlan;
  operations: MarkingOperation[];
  break: MarkingBreak;
}

export interface LaserMarkingResult {
  /** Seconds to mark one part, from the elements. */
  markSeconds: number;
  single: MarkingQuote[];
  plate: MarkingQuote[];
  plateRepeat: MarkingQuote[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function elementSeconds(el: MarkElement): number {
  return el.characters === null ? el.seconds : el.characters * el.seconds;
}

export function markSeconds(e: LaserMarkingExample): number {
  if (e.elements.length === 0) throw new Error("a mark has at least one element");
  for (const el of e.elements)
    if (el.seconds <= 0 || (el.characters !== null && el.characters < 1))
      throw new Error(`${el.label}: seconds above 0 and at least one character`);
  return e.elements.reduce((s, el) => s + elementSeconds(el), 0);
}

/** The marker's minutes to mark `quantity` good parts by one route. */
export function planMarking(
  e: LaserMarkingExample,
  quantity: number,
  route: MarkingRoute,
): MarkingPlan {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error("whole numbers of parts");
  const m = e.marker;
  if (!Number.isInteger(m.pockets) || m.pockets < 2)
    throw new Error("a plate holds 2 or more parts");
  const starts = startsFor(quantity, e.falloutBps);
  const markMin = markSeconds(e) / 60;
  if (route === "single") {
    const markerMinutesExact = starts * (m.singleHandlingMinutes + markMin);
    return {
      quantity,
      starts,
      plates: 0,
      markerMinutesExact,
      markerMinutesPerPart: upToHundredth(markerMinutesExact / starts),
    };
  }
  const plates = Math.ceil(starts / m.pockets);
  // A jump between parts on a plate: one fewer than the parts on it.
  const jumps = starts - plates;
  const markerMinutesExact =
    plates * m.plateCycleMinutes +
    starts * (m.plateLoadMinutesPerPart + markMin) +
    (jumps * m.jumpSeconds) / 60;
  return {
    quantity,
    starts,
    plates,
    markerMinutesExact,
    markerMinutesPerPart: upToHundredth(markerMinutesExact / starts),
  };
}

export function markingOperations(
  e: LaserMarkingExample,
  plan: MarkingPlan,
  route: MarkingRoute,
): MarkingOperation[] {
  const m = e.marker;
  const ops: MarkingOperation[] = [];
  if (route === "plate")
    ops.push({
      label: `Make the fixture plate, ${m.pockets} pockets`,
      machine: e.fixture.machine,
      setupMinutes: e.fixture.minutes,
      cycleMinutesPerPart: 0,
    });
  ops.push({
    label:
      route === "single"
        ? "Laser mark one at a time: job file, focus, test mark, first part; load, mark, unload"
        : `Laser mark on the plate, ${m.pockets} at a time: locate, pocket offsets, first plate; load, mark, unload`,
    machine: m.machine,
    setupMinutes: route === "single" ? m.singleSetupMinutes : m.plateSetupMinutes,
    cycleMinutesPerPart: plan.markerMinutesPerPart,
  });
  ops.push({
    label: e.verify.label,
    machine: e.verify.machine,
    setupMinutes: e.verify.setupMinutes,
    cycleMinutesPerPart: e.verify.minutesPerPart,
  });
  return ops;
}

/** Prices one route's operations at one quantity, as the costing engine does for customer-supplied parts. */
export function priceOperations(
  e: LaserMarkingExample,
  operations: readonly MarkingOperation[],
  quantity: number,
): MarkingBreak {
  const starts = startsFor(quantity, e.falloutBps);
  let setupCents = 0;
  let runCents = 0;
  for (const op of operations) {
    const machine = e.machines[op.machine];
    if (!machine) throw new Error(`no machine ${op.machine}`);
    setupCents += roundCents((op.setupMinutes / 60) * machine.hourlyRateCents);
    runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
  }
  const costCents = setupCents + runCents;
  const markupCents = roundCents(costCents * pct(e.laborMarkupBps));
  const priced = costCents + markupCents;
  const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
  const lineCents = priced + minimumAdjustmentCents;
  // The engine prices a part under a dollar to the tenth of a cent; the example stays above that.
  if (lineCents < 100 * quantity)
    throw new Error("the example is priced at a dollar or more a part");
  const unitPriceCents = Math.ceil(lineCents / quantity);
  return {
    quantity,
    starts,
    materialCents: 0,
    setupCents,
    runCents,
    finishingCents: 0,
    extrasCents: 0,
    costCents,
    markupCents,
    minimumAdjustmentCents,
    unitPriceCents,
    totalCents: unitPriceCents * quantity,
  };
}

export function quoteRoute(
  e: LaserMarkingExample,
  quantity: number,
  route: MarkingRoute,
): MarkingQuote {
  const plan = planMarking(e, quantity, route);
  const operations = markingOperations(e, plan, route);
  return { route, plan, operations, break: priceOperations(e, operations, quantity) };
}

export function priceLaserMarkingExample(e: LaserMarkingExample): LaserMarkingResult {
  return {
    markSeconds: markSeconds(e),
    single: e.quantities.map((q) => quoteRoute(e, q, "single")),
    plate: e.quantities.map((q) => quoteRoute(e, q, "plate")),
    plateRepeat: e.quantities.map((q) => quoteRoute(e, q, "plateRepeat")),
  };
}

/**
 * The smallest quantity, up to `max`, from which the plate route's line total stays below the
 * one-at-a-time one for every larger quantity up to `max`, or null when it never does. (A last plate
 * that is not full can make a single quantity just past the crossover dearer again, so "from" means
 * from here on, not the first quantity that happens to be cheaper.)
 */
export function plateFrom(
  e: LaserMarkingExample,
  route: "plate" | "plateRepeat",
  max = 2_000,
): number | null {
  let from: number | null = null;
  for (let q = 1; q <= max; q++) {
    const cheaper =
      quoteRoute(e, q, route).break.totalCents < quoteRoute(e, q, "single").break.totalCents;
    if (cheaper && from === null) from = q;
    if (!cheaper) from = null;
  }
  return from;
}

/**
 * The made-up job on the page: 6061 housings, anodized black by the customer and sent in to be laser
 * marked with a part number and revision, a unique serial number and a Data Matrix code, each code
 * scanned and graded and each serial logged, quoted at 25, 250 and 1,000. Every rate, time and count is
 * invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold the
 * margin already.
 */
export const EXAMPLE: LaserMarkingExample = {
  partName: "housing",
  partDescription: "6061 housing about 3 × 2 in, anodized black",
  quantities: [25, 250, 1_000],
  elements: [
    {
      label: "Part number and revision",
      sample: "PN 40-1182-03 REV C",
      characters: 16,
      seconds: 0.45,
    },
    { label: "Serial number", sample: "SN 000417", characters: 8, seconds: 0.45 },
    {
      label: "Data Matrix code",
      sample: "the part number and serial, encoded",
      characters: null,
      seconds: 5.5,
    },
  ],
  marker: {
    machine: 0,
    singleSetupMinutes: 20,
    singleHandlingMinutes: 0.4,
    pockets: 12,
    plateSetupMinutes: 35,
    plateLoadMinutesPerPart: 0.12,
    plateCycleMinutes: 0.6,
    jumpSeconds: 0.4,
  },
  fixture: { machine: 1, minutes: 75 },
  verify: {
    label: "Scan and grade each code, check each serial against the log",
    machine: 2,
    setupMinutes: 10,
    minutesPerPart: 0.4,
  },
  machines: [
    { name: "Fiber laser marker", hourlyRateCents: 9_500 },
    { name: "Vertical machining center", hourlyRateCents: 11_000 },
    { name: "Inspection bench", hourlyRateCents: 6_500 },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  minimumLineCents: 15_000,
};
