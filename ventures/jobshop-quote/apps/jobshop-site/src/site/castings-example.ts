// The arithmetic behind the /how-to-quote-castings guide (machining castings, forgings and other
// material the customer supplies). The page prints a worked example whose figures come from here, so
// the prose, the tables and the tests cannot disagree.
//
// It follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts) for one
// machined housing priced three ways:
// - "billed": the castings are the customer's (no material line, no material markup), fallout covers
//   only the shop's own scrap, and a casting found bad during machining is returned and the machining
//   done on it so far is billed at a fixed charge the quote states;
// - "absorbed": the same, but the expected casting rejects are folded into the fallout, so the machine
//   time spent on castings that turn out bad is inside the price;
// - "billet": the shop buys 6061 plate and machines the housing from solid instead (longer roughing,
//   no receiving inspection, no layout, no impregnation, a material line with its markup).
// Each operation is one machine rate × minutes; fallout prices parts started; an outside service is
// max(per-part × starts, lot minimum) marked up at the outside-service rate; extras per lot are marked
// up at the material rate; a line minimum.
//
// Two figures the page needs and the engine does not compute:
// - castingsToRequest: how many castings the customer must ship so each quantity ships good, at the
//   shop's fallout plus the expected casting reject rate (the same count under either policy).
// - defectChargeCents: the stated charge per casting rejected for a casting defect under "billed",
//   the run cost of the operations before the defect usually shows, with the labor markup.
//
// apps/jobshop-quote/test/unit/site-castings-example.test.ts prices all three with the real engine
// and checks every figure to the cent. The inputs are made up for illustration (labelled so on the
// page), never presented as industry prices or reject rates.

import { startsFor } from "./quote-example";

export interface CastMachine {
  name: string;
  hourlyRateCents: number;
}

export interface CastOperation {
  label: string;
  /** Index into CastingsExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface CastService {
  name: string;
  perPartCents: number;
  lotChargeCents: number;
}

export interface CastExtra {
  label: string;
  lotCents: number;
}

export interface BilletMaterial {
  name: string;
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  densityLbPerIn3: number;
  pricePerLbCents: number;
  scrapBps: number;
  minChargeCents: number;
}

export interface CastingsExample {
  partName: string;
  castingName: string;
  quantities: number[];
  machines: CastMachine[];
  /** The casting routing, in order. */
  operations: CastOperation[];
  /** How many of `operations`, from the first, are done before a casting defect usually shows. */
  opsBeforeDefect: number;
  impregnation: CastService;
  /** Lot charges for handling the customer's castings. */
  extras: CastExtra[];
  /** The shop's own scrap, basis points of parts started. */
  shopFalloutBps: number;
  /** Castings expected to show porosity, shrink or short stock in machining, basis points. */
  castingRejectBps: number;
  billet: BilletMaterial;
  billetOperations: CastOperation[];
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface CastBreak {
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

export interface CastingsResult {
  billed: CastBreak[];
  absorbed: CastBreak[];
  billet: CastBreak[];
  /** Per break: castings the customer ships so the quantity ships good. */
  castingsToRequest: number[];
  /** Per break: castings expected to be rejected for casting defects (requested − shop starts). */
  expectedCastingRejects: number[];
  /** Under "billed": the charge per casting rejected for a casting defect. */
  defectChargeCents: number;
  billetBlankWeightLb: number;
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

interface Routing {
  operations: CastOperation[];
  falloutBps: number;
  services: CastService[];
  extras: CastExtra[];
  /** Null: customer-supplied, no material line. */
  material: BilletMaterial | null;
}

function priceRouting(e: CastingsExample, r: Routing): CastBreak[] {
  return e.quantities.map((quantity) => {
    const starts = startsFor(quantity, r.falloutBps);
    let materialCents = 0;
    if (r.material) {
      const { lengthIn, widthIn, thicknessIn } = r.material.blank;
      const weightLb = lengthIn * widthIn * thicknessIn * r.material.densityLbPerIn3;
      materialCents = Math.max(
        roundCents(weightLb * starts * r.material.pricePerLbCents * (1 + pct(r.material.scrapBps))),
        r.material.minChargeCents,
      );
    }
    let setupCents = 0;
    let runCents = 0;
    for (const op of r.operations) {
      const rate = e.machines[op.machine]?.hourlyRateCents;
      if (rate === undefined) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents((op.setupMinutes / 60) * rate);
      runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
    }
    const finishingCents = r.services.reduce(
      (s, v) => s + Math.max(v.perPartCents * starts, v.lotChargeCents),
      0,
    );
    const extrasCents = r.extras.reduce((s, x) => s + x.lotCents, 0);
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
}

/** The combined fallout when casting rejects come on top of the shop's own scrap. */
export const absorbedFalloutBps = (e: CastingsExample) => e.shopFalloutBps + e.castingRejectBps;

/** Run cost of the first `opsBeforeDefect` operations for one part, with the labor markup. */
export function defectCharge(e: CastingsExample): number {
  let run = 0;
  for (const op of e.operations.slice(0, e.opsBeforeDefect)) {
    const rate = e.machines[op.machine]?.hourlyRateCents ?? 0;
    run += roundCents((op.cycleMinutesPerPart / 60) * rate);
  }
  return run + roundCents(run * pct(e.laborMarkupBps));
}

export function priceCastingsExample(e: CastingsExample): CastingsResult {
  if (e.quantities.some((q) => !Number.isInteger(q) || q < 1))
    throw new Error("quantities are whole numbers of parts");
  if (e.opsBeforeDefect < 1 || e.opsBeforeDefect > e.operations.length)
    throw new Error("opsBeforeDefect counts operations in the routing");
  const cast = { operations: e.operations, services: [e.impregnation], extras: e.extras };
  const billed = priceRouting(e, { ...cast, falloutBps: e.shopFalloutBps, material: null });
  const absorbed = priceRouting(e, { ...cast, falloutBps: absorbedFalloutBps(e), material: null });
  const billet = priceRouting(e, {
    operations: e.billetOperations,
    falloutBps: e.shopFalloutBps,
    services: [],
    extras: [],
    material: e.billet,
  });
  const castingsToRequest = e.quantities.map((q) => startsFor(q, absorbedFalloutBps(e)));
  const expectedCastingRejects = castingsToRequest.map((c, i) => c - (billed[i]?.starts ?? 0));
  const { lengthIn, widthIn, thicknessIn } = e.billet.blank;
  return {
    billed,
    absorbed,
    billet,
    castingsToRequest,
    expectedCastingRejects,
    defectChargeCents: defectCharge(e),
    billetBlankWeightLb: lengthIn * widthIn * thicknessIn * e.billet.densityLbPerIn3,
  };
}

/**
 * The made-up job on the page: an aluminum pump housing from a customer-supplied A356 sand casting,
 * received and checked, laid out from the cast datums, machined in two VMC setups, deburred and
 * washed, then vacuum impregnated by a vendor to seal porosity, quoted at 10, 50 and 200. The billet
 * routing machines the same housing from a 6061 plate blank. Every rate, time, price and reject rate
 * here is invented to show the arithmetic; labor markup is 0 because the shop rates are taken to hold
 * the margin already.
 */
export const EXAMPLE: CastingsExample = {
  partName: "aluminum pump housing",
  castingName: "A356 sand casting (customer-supplied)",
  quantities: [10, 50, 200],
  machines: [
    { name: "Vertical machining center", hourlyRateCents: 9_500 },
    { name: "Bench", hourlyRateCents: 5_500 },
  ],
  operations: [
    {
      label: "Receive, count and check castings",
      machine: 1,
      setupMinutes: 20,
      cycleMinutesPerPart: 1.5,
    },
    {
      label: "Lay out first casting, set datums",
      machine: 1,
      setupMinutes: 45,
      cycleMinutesPerPart: 0,
    },
    {
      label: "Op 1: face and bore from cast datums",
      machine: 0,
      setupMinutes: 120,
      cycleMinutesPerPart: 9,
    },
    {
      label: "Op 2: mill flange, drill and tap",
      machine: 0,
      setupMinutes: 60,
      cycleMinutesPerPart: 12,
    },
    { label: "Deburr, wash and inspect", machine: 1, setupMinutes: 0, cycleMinutesPerPart: 5 },
  ],
  opsBeforeDefect: 3,
  impregnation: {
    name: "Vacuum impregnation (outside vendor)",
    perPartCents: 450,
    lotChargeCents: 25_000,
  },
  extras: [
    { label: "Customer material: store, track, return rejects with a report", lotCents: 7_500 },
  ],
  shopFalloutBps: 200,
  castingRejectBps: 600,
  billet: {
    name: "6061-T6 plate",
    blank: { lengthIn: 6, widthIn: 5, thicknessIn: 3.5 },
    densityLbPerIn3: 0.0975,
    pricePerLbCents: 420,
    scrapBps: 1_000,
    minChargeCents: 5_000,
  },
  billetOperations: [
    { label: "Saw blank", machine: 1, setupMinutes: 10, cycleMinutesPerPart: 3 },
    {
      label: "Op 1: rough and finish bore side",
      machine: 0,
      setupMinutes: 75,
      cycleMinutesPerPart: 28,
    },
    {
      label: "Op 2: rough flange side, drill and tap",
      machine: 0,
      setupMinutes: 60,
      cycleMinutesPerPart: 22,
    },
    { label: "Deburr and inspect", machine: 1, setupMinutes: 0, cycleMinutesPerPart: 4 },
  ],
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 30_000,
};
