// The arithmetic behind the /how-to-quote-waterjet-cutting guide. The page prints a worked example
// whose figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: the path length of
//    each profile plus a lead-in at its pierce, each profile at the cut speed for the edge quality it
//    needs, a pierce time per pierce, and the abrasive and wear parts as a cost per minute the jet is
//    on. Job Shop Quote does not compute these (it has no waterjet path reader); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    the part's share of the plate priced by the pound with a scrap allowance for the skeleton and a
//    supplier minimum, one machine rate per operation, the jet's consumables as a per-part extra,
//    secondary work on a mill and a bench at their own rates, an outside anodize with a lot minimum,
//    markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-waterjet-example.test.ts prices EXAMPLE (and the same job with
// every profile at the fine-edge speed) with the real engine and checks every figure to the cent. The
// inputs are made up for illustration (labelled so on the page), never presented as industry
// figures. The one physical constant is the density of 6061 aluminium.

import { startsFor } from "./quote-example";

export interface JetMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface JetOperation {
  label: string;
  /** Index into WaterjetExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface JetProfile {
  label: string;
  /** How many of this profile one part has; each is its own pierce. */
  count: number;
  /** Path length of one, inches. */
  lengthIn: number;
  /** Cut speed for the edge this profile needs, inches per minute. */
  speedInPerMin: number;
}

export interface WaterjetExample {
  partName: string;
  quantities: number[];
  profiles: JetProfile[];
  /** Lead-in and lead-out per pierce, inches of extra path at the profile's speed. */
  leadInIn: number;
  /** Seconds the jet spends piercing the plate before each profile. */
  pierceSeconds: number;
  /** Garnet fed while the jet is on, pounds per minute. */
  abrasiveLbPerMin: number;
  abrasivePerLbCents: number;
  /** Orifice, mixing tube, seals and pump wear per hour of jet-on time. */
  wearPerJetHourCents: number;
  jet: { machine: number; setupMinutes: number };
  /** The part's share of the plate: its outline plus the spacing to its neighbours in the nest. */
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  /** The skeleton and the plate's edge, on top of the part's share. */
  scrapBps: number;
  materialMinimumCents: number;
  /** Work after the jet (ream the bore, deburr). */
  afterOperations: JetOperation[];
  machines: JetMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface JetBreak {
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

export interface JetProfileTime {
  label: string;
  /** count × (length + lead-in), inches. */
  pathIn: number;
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
}

export interface JetResult {
  pierces: number;
  /** Every profile's path plus its lead-ins, inches. */
  pathIn: number;
  profileTimes: JetProfileTime[];
  pierceMinutesExact: number;
  pierceMinutes: number;
  /** Jet-on minutes per part: every profile and every pierce. */
  jetMinutes: number;
  /** Abrasive and wear parts per minute the jet is on, cents (not rounded). */
  consumablesPerMinuteCents: number;
  /** Per part, rounded to the cent. */
  consumablesCents: number;
  blankWeightLb: number;
  operations: JetOperation[];
  breaks: JetBreak[];
}

/** 6061 aluminium, lb per cubic inch (about 2.70 g/cm³). */
export const AL6061_LB_PER_IN3 = 0.0975;

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

export function priceWaterjetExample(e: WaterjetExample): JetResult {
  if (e.profiles.length === 0) throw new Error("the jet cuts at least one profile");
  if (e.profiles.some((p) => p.speedInPerMin <= 0 || p.count < 1 || p.lengthIn <= 0))
    throw new Error("every profile has a length, a count and a cut speed above 0");
  const pierces = e.profiles.reduce((s, p) => s + p.count, 0);
  const profileTimes = e.profiles.map((p) => {
    const pathIn = p.count * (p.lengthIn + e.leadInIn);
    const minutesExact = pathIn / p.speedInPerMin;
    return { label: p.label, pathIn, minutesExact, minutes: upToHundredth(minutesExact) };
  });
  const pathIn = profileTimes.reduce((s, t) => s + t.pathIn, 0);
  const pierceMinutesExact = (pierces * e.pierceSeconds) / 60;
  const pierceMinutes = upToHundredth(pierceMinutesExact);
  const jetMinutes = profileTimes.reduce((s, t) => s + t.minutes, pierceMinutes);
  const consumablesPerMinuteCents =
    e.abrasiveLbPerMin * e.abrasivePerLbCents + e.wearPerJetHourCents / 60;
  const consumablesCents = roundCents(jetMinutes * consumablesPerMinuteCents);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  const m = e.jet.machine;
  const operations: JetOperation[] = [
    {
      label: `Waterjet: load the plate, ${pierces} ${pierces === 1 ? "pierce" : "pierces"}`,
      machine: m,
      setupMinutes: e.jet.setupMinutes,
      cycleMinutesPerPart: pierceMinutes,
    },
    ...profileTimes.map((t) => ({
      label: `Waterjet: cut ${t.label}`,
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    })),
    ...e.afterOperations,
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(blankWeightLb * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const machine = e.machines[op.machine];
      if (!machine) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents(
        (op.setupMinutes / 60) * (machine.setupRateCents ?? machine.hourlyRateCents),
      );
      runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = consumablesCents * quantity;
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
    pierces,
    pathIn,
    profileTimes,
    pierceMinutesExact,
    pierceMinutes,
    jetMinutes,
    consumablesPerMinuteCents,
    consumablesCents,
    blankWeightLb,
    operations,
    breaks,
  };
}

/** The same job with every profile cut at the slowest (finest-edge) speed any profile uses. */
export function allFineVariant(e: WaterjetExample): WaterjetExample {
  const slowest = Math.min(...e.profiles.map((p) => p.speedInPerMin));
  return { ...e, profiles: e.profiles.map((p) => ({ ...p, speedInPerMin: slowest })) };
}

/**
 * The made-up job on the page: a 1 in thick 6061-T6 aluminium flange plate, 8 in square with
 * rounded corners, a 3 in centre bore and six 1/2 in bolt holes. The outside is cut at a speed for a
 * plain edge, the bore and the bolt holes at a slower one for a cleaner, straighter edge; the bore is
 * then reamed on a mill, the edges deburred, and the plates clear anodized by a vendor, quoted at 1,
 * 10 and 50. Every rate, speed and price here is invented to show the arithmetic; labor markup is 0
 * because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: WaterjetExample = {
  partName: "flange plate",
  quantities: [1, 10, 50],
  profiles: [
    { label: "the outside profile", count: 1, lengthIn: 30.3, speedInPerMin: 5 },
    { label: "the 3 in bore", count: 1, lengthIn: 9.42, speedInPerMin: 2.5 },
    { label: "six bolt holes", count: 6, lengthIn: 1.57, speedInPerMin: 2.5 },
  ],
  leadInIn: 0.25,
  pierceSeconds: 20,
  abrasiveLbPerMin: 0.9,
  abrasivePerLbCents: 30,
  wearPerJetHourCents: 1_200,
  jet: { machine: 0, setupMinutes: 30 },
  blank: { lengthIn: 8.5, widthIn: 8.5, thicknessIn: 1 },
  materialName: "6061-T6 aluminium plate",
  densityLbPerIn3: AL6061_LB_PER_IN3,
  pricePerLbCents: 450,
  scrapBps: 1_500,
  materialMinimumCents: 6_000,
  afterOperations: [
    {
      label: "Ream the bore to size, chamfer the bolt holes",
      machine: 1,
      setupMinutes: 40,
      cycleMinutesPerPart: 8,
    },
    { label: "Deburr and inspect", machine: 2, setupMinutes: 0, cycleMinutesPerPart: 6 },
  ],
  machines: [
    { name: "Waterjet", hourlyRateCents: 11_000, setupRateCents: null },
    { name: "CNC mill", hourlyRateCents: 9_000, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Clear anodize (outside vendor)",
  finishingPerPartCents: 900,
  finishingLotChargeCents: 12_500,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 15_000,
};

/** What a DXF of the part gives: the profiles' path length (no lead-ins) and one pierce per contour. */
export function dxfMeasures(e: WaterjetExample): { cutLengthIn: number; pierceCount: number } {
  return {
    cutLengthIn: e.profiles.reduce((s, p) => s + p.count * p.lengthIn, 0),
    pierceCount: e.profiles.reduce((s, p) => s + p.count, 0),
  };
}

/**
 * The minutes Job Shop Quote's "Cut from DXF" suggestion gives for the part: the DXF's cut length at
 * one speed (the shop's speed for the material) plus each pierce, rounded up to the hundredth
 * (suggestCuttingOperation in apps/jobshop-quote/src/shared/costing.ts; the test checks the two agree).
 */
export function dxfSuggestionMinutes(e: WaterjetExample, speedInPerMin: number): number {
  const d = dxfMeasures(e);
  return upToHundredth(d.cutLengthIn / speedInPerMin + (d.pierceCount * e.pierceSeconds) / 60);
}
