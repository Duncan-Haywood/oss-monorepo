// The arithmetic behind the /how-to-quote-brass-machining guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// turned fitting, the same drawing quoted in two materials on the same CNC lathe:
//
// 1. 12L14 leaded steel round bar, cheap by the foot, turned at a lower surface speed, then sent out
//    for zinc plating (a per-part price with a lot minimum, marked up at the outside-service rate).
// 2. C360 free-machining brass round bar, several times the price a foot, turned faster with a
//    heavier feed, deburred faster, and shipped as machined (no plating).
//
// The lathe minutes are worked out the way the CNC turning guide does (./turning-example: rpm from
// the surface speed and the diameter, minutes a pass = length ÷ (feed a rev × rpm), roughing passes
// from the radial stock ÷ the depth of cut, plus a typed handling allowance). The price follows Job
// Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts) for a turned part: round bar
// priced by the foot, bought in fixed bars with a remnant, each part taking its length plus a cut
// allowance, whole bars charged; one machine rate per operation, fallout, the outside plating with its
// lot charge, markups and a line minimum.
//
// The page then shows where brass stops being the cheaper quote (the plating lot minimum is a fixed
// cost the steel part carries at every quantity; the dearer bar is a per-part cost brass carries), the
// bar's share of each brass quote, and the chips: brass turnings are sold back as scrap, which the app
// does not net off a quote. The chip weight uses the density of brass, the one physical constant here.
//
// apps/jobshop-quote/test/unit/site-brass-example.test.ts prices both materials with the real engine
// at every quantity on the page and either side of the crossover, to the cent. Every price, speed,
// feed, time and rate is made up for illustration (labelled so on the page), never presented as an
// industry figure.

import { startsFor } from "./quote-example";
import {
  priceTurningExample,
  type TurnBreak,
  type TurningExample,
  type TurnResult,
} from "./turning-example";

/** C360 brass, about 8.5 g/cu cm. */
export const BRASS_LB_PER_IN3 = 0.307;

export type BrassMaterialKey = "steel12l14" | "brassC360";

/** Everything that changes with the material; the drawing, bar size and machines stay the same. */
export interface FittingMaterial {
  key: BrassMaterialKey;
  /** Short name used in tables ("C360"). */
  short: string;
  materialName: string;
  stockDescription: string;
  pricePerFootCents: number;
  roughSfm: number;
  roughIprIn: number;
  finishSfm: number;
  finishIprIn: number;
  faceSfm: number;
  faceIprIn: number;
  partOffSfm: number;
  partOffIprIn: number;
  latheSetupMinutes: number;
  /** Deburr, inspect and bag, minutes a part. */
  deburrMinutes: number;
  /** Null: ships as machined. */
  plating: { name: string; perPartCents: number; lotChargeCents: number } | null;
}

export interface BrassExample {
  partName: string;
  quantities: number[];
  barDiameterIn: number;
  finishDiameterIn: number;
  turnLengthIn: number;
  partLengthIn: number;
  finishStockIn: number;
  roughDepthIn: number;
  handlingMinutesPerPart: number;
  cutAllowanceIn: number;
  barLengthIn: number;
  barRemnantIn: number;
  machines: { name: string; hourlyRateCents: number }[];
  lathe: number;
  bench: number;
  materials: FittingMaterial[];
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
  /** A made-up price a pound a scrap dealer pays for clean brass turnings. */
  chipPricePerLbCents: number;
}

export interface FittingResult {
  material: FittingMaterial;
  turning: TurnResult;
}

export function fittingMaterial(e: BrassExample, key: BrassMaterialKey): FittingMaterial {
  const m = e.materials.find((x) => x.key === key);
  if (!m) throw new Error(`no material ${key}`);
  return m;
}

/** The same fitting as a CNC turning job in one material, at the given quantities. */
export function asTurningJob(
  e: BrassExample,
  m: FittingMaterial,
  quantities: number[] = e.quantities,
): TurningExample {
  return {
    partName: e.partName,
    quantities,
    barDiameterIn: e.barDiameterIn,
    finishDiameterIn: e.finishDiameterIn,
    turnLengthIn: e.turnLengthIn,
    partLengthIn: e.partLengthIn,
    finishStockIn: e.finishStockIn,
    roughDepthIn: e.roughDepthIn,
    roughSfm: m.roughSfm,
    roughIprIn: m.roughIprIn,
    finishSfm: m.finishSfm,
    finishIprIn: m.finishIprIn,
    faceSfm: m.faceSfm,
    faceIprIn: m.faceIprIn,
    partOffSfm: m.partOffSfm,
    partOffIprIn: m.partOffIprIn,
    handlingMinutesPerPart: e.handlingMinutesPerPart,
    lathe: { machine: e.lathe, setupMinutes: m.latheSetupMinutes },
    otherOperations: [
      {
        label: "Deburr, inspect and bag",
        machine: e.bench,
        setupMinutes: 0,
        cycleMinutesPerPart: m.deburrMinutes,
      },
    ],
    machines: e.machines,
    materialName: m.materialName,
    stockDescription: m.stockDescription,
    pricePerFootCents: m.pricePerFootCents,
    cutAllowanceIn: e.cutAllowanceIn,
    barLengthIn: e.barLengthIn,
    barRemnantIn: e.barRemnantIn,
    finishingName: m.plating?.name ?? "",
    finishingPerPartCents: m.plating?.perPartCents ?? 0,
    finishingLotChargeCents: m.plating?.lotChargeCents ?? 0,
    falloutBps: e.falloutBps,
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
  };
}

export function priceFitting(
  e: BrassExample,
  key: BrassMaterialKey,
  quantities: number[] = e.quantities,
): FittingResult {
  const material = fittingMaterial(e, key);
  return { material, turning: priceTurningExample(asTurningJob(e, material, quantities)) };
}

export function priceBrassExample(e: BrassExample): FittingResult[] {
  return e.materials.map((m) => priceFitting(e, m.key));
}

/** Brass line total ÷ steel line total at each quantity on the page. */
export function brassToSteel(e: BrassExample, quantities: number[] = e.quantities): number[] {
  const steel = priceFitting(e, "steel12l14", quantities).turning.breaks;
  const brass = priceFitting(e, "brassC360", quantities).turning.breaks;
  return brass.map((b, i) => b.totalCents / (steel[i] as TurnBreak).totalCents);
}

/**
 * The smallest quantity, up to `limit`, at which the brass line total is above the steel one, or null
 * if brass stays cheaper (or equal) all the way. Every quantity is priced in full, as the app would.
 */
export function brassDearerFrom(e: BrassExample, limit = 5_000): number | null {
  for (let q = 1; q <= limit; q++) {
    const [ratio] = brassToSteel(e, [q]);
    if ((ratio ?? 0) > 1) return q;
  }
  return null;
}

/** Bar volume one part takes off the bar (its length plus the cut allowance), cubic inches. */
export function barVolumePerPartIn3(e: BrassExample): number {
  return (Math.PI / 4) * e.barDiameterIn ** 2 * (e.partLengthIn + e.cutAllowanceIn);
}

/** The finished part's volume: the turned diameter over its length, the bar diameter for the rest. */
export function partVolumeIn3(e: BrassExample): number {
  return (
    (Math.PI / 4) *
    (e.finishDiameterIn ** 2 * e.turnLengthIn +
      e.barDiameterIn ** 2 * (e.partLengthIn - e.turnLengthIn))
  );
}

export interface ChipFigures {
  /** Chips a part (turned off plus the part-off and facing allowance), pounds. */
  chipLbPerPart: number;
  /** Parts started at each quantity (fallout included). */
  starts: number[];
  /** Pounds of chips at each quantity. */
  chipLb: number[];
  /** What those chips would fetch at the example's scrap price, cents, rounded to the cent. */
  chipValueCents: number[];
}

/** Brass chips at each quantity: what the app does not net off the quote. */
export function brassChips(e: BrassExample): ChipFigures {
  const chipLbPerPart = (barVolumePerPartIn3(e) - partVolumeIn3(e)) * BRASS_LB_PER_IN3;
  const starts = e.quantities.map((q) => startsFor(q, e.falloutBps));
  const chipLb = starts.map((s) => s * chipLbPerPart);
  return {
    chipLbPerPart,
    starts,
    chipLb,
    chipValueCents: chipLb.map((lb) => Math.round(lb * e.chipPricePerLbCents)),
  };
}

/**
 * The made-up job on the page: a fitting body turned from 3/4 in round bar on a CNC lathe with a bar
 * feeder, faced, roughed and finished to 1/2 in over 1-1/4 in, parted off at 1-3/4 in, deburred,
 * inspected and bagged, quoted at 25, 250 and 2,500 in 12L14 (zinc plated by a vendor) and C360 brass
 * (as machined). Every price, speed, feed, time and rate here is invented to show the arithmetic;
 * labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: BrassExample = {
  partName: "fitting",
  quantities: [25, 250, 2_500],
  barDiameterIn: 0.75,
  finishDiameterIn: 0.5,
  turnLengthIn: 1.25,
  partLengthIn: 1.75,
  finishStockIn: 0.01,
  roughDepthIn: 0.05,
  handlingMinutesPerPart: 0.4,
  cutAllowanceIn: 0.125,
  barLengthIn: 144,
  barRemnantIn: 6,
  machines: [
    { name: "CNC lathe with bar feeder", hourlyRateCents: 8_500 },
    { name: "Bench", hourlyRateCents: 5_500 },
  ],
  lathe: 0,
  bench: 1,
  materials: [
    {
      key: "steel12l14",
      short: "12L14",
      materialName: "12L14 steel round bar, 3/4 in",
      stockDescription: "3/4 in round bar, 12 ft",
      pricePerFootCents: 160,
      roughSfm: 450,
      roughIprIn: 0.008,
      finishSfm: 550,
      finishIprIn: 0.004,
      faceSfm: 450,
      faceIprIn: 0.006,
      partOffSfm: 300,
      partOffIprIn: 0.002,
      latheSetupMinutes: 60,
      deburrMinutes: 0.5,
      plating: { name: "Zinc plating, clear (sent out)", perPartCents: 18, lotChargeCents: 12_500 },
    },
    {
      key: "brassC360",
      short: "C360",
      materialName: "C360 brass round bar, 3/4 in",
      stockDescription: "3/4 in round bar, 12 ft",
      pricePerFootCents: 650,
      roughSfm: 800,
      roughIprIn: 0.01,
      finishSfm: 900,
      finishIprIn: 0.005,
      faceSfm: 800,
      faceIprIn: 0.008,
      partOffSfm: 500,
      partOffIprIn: 0.003,
      latheSetupMinutes: 60,
      deburrMinutes: 0.25,
      plating: null,
    },
  ],
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 25_000,
  chipPricePerLbCents: 250,
};
