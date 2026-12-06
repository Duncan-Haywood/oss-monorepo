// The arithmetic behind the /how-to-quote-inconel-machining guide. The page prints a worked example
// whose figures come from here, so the prose, the tables and the tests cannot disagree. One made-up
// milled fitting, the same drawing quoted in three materials:
//
// 1. 304 stainless, the baseline many shops reach for when they price a "hard" part.
// 2. Inconel 625, solution annealed: gummy, work-hardening and slow to cut, with end mills that last a
//    fraction as long as in 304, and a bar that costs several times as much a pound.
// 3. Inconel 718, aged: harder again, a slower roughing rate and finishing feed and the shortest tool
//    life on the page.
//
// The nickel-alloy routes go out for fluorescent penetrant inspection (a per-part price with a lot
// minimum, marked up at the outside-service rate), as the made-up drawing calls for; the 304 route
// ships as machined.
//
// The arithmetic is the stainless guide's (./stainless-example): cycle minutes = (blank volume − part
// volume) ÷ the roughing rate + the finishing path ÷ the finishing feed + the non-cutting minutes; tool
// wear a part = the end mill's price × the cutting minutes ÷ the cutting minutes it lasts, rounded up
// to the cent; the price follows Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/
// costing.ts). The test apps/jobshop-quote/test/unit/site-inconel-example.test.ts prices every material
// with the real engine and checks every figure to the cent. Every input is made up for illustration
// (labelled so on the page), never presented as an industry figure. The physical constants are the
// densities, the alloys' published nominal values rounded to the thousandth.

import { STAINLESS_300_LB_PER_IN3, type StainlessExample } from "./stainless-example";

/** Inconel 625, 8.44 g/cu cm nominal. */
export const IN625_LB_PER_IN3 = 0.305;
/** Inconel 718, 8.19 g/cu cm nominal. */
export const IN718_LB_PER_IN3 = 0.296;

/**
 * The made-up job on the page: a fitting milled from a 4 × 2.5 × 1 in blank, drilled and tapped,
 * deburred, washed and packed, quoted at 5, 25 and 100 in 304, 625 and 718. Every price, rate, removal
 * rate, feed, tool life and time here is invented to show the arithmetic; labor markup is 0 because the
 * shop rates are taken to hold the margin already. The finishing op the stainless module calls
 * `passivation` is the penetrant inspection here, and `passivated` marks the routes that get it.
 */
export const EXAMPLE: StainlessExample = {
  partName: "fitting",
  quantities: [5, 25, 100],
  blank: { lengthIn: 4, widthIn: 2.5, thicknessIn: 1 },
  partVolumeIn3: 4,
  finishPathIn: 80,
  nonCutMinutes: 3,
  mill: 0,
  bench: 1,
  materials: [
    {
      key: "ss304",
      short: "304",
      materialName: "304 stainless bar",
      densityLbPerIn3: STAINLESS_300_LB_PER_IN3,
      pricePerLbCents: 450,
      scrapBps: 1_000,
      materialMinimumCents: 7_500,
      roughIn3PerMin: 0.8,
      finishInPerMin: 12,
      setupMinutes: 60,
      toolCents: 6_000,
      toolLifeMinutes: 90,
      deburrMinutes: 2,
      passivated: false,
    },
    {
      key: "in625",
      short: "625",
      materialName: "Inconel 625 bar, annealed",
      densityLbPerIn3: IN625_LB_PER_IN3,
      pricePerLbCents: 2_800,
      scrapBps: 1_000,
      materialMinimumCents: 15_000,
      roughIn3PerMin: 0.3,
      finishInPerMin: 6,
      setupMinutes: 90,
      toolCents: 6_000,
      toolLifeMinutes: 30,
      deburrMinutes: 3,
      passivated: true,
    },
    {
      key: "in718",
      short: "718",
      materialName: "Inconel 718 bar, aged",
      densityLbPerIn3: IN718_LB_PER_IN3,
      pricePerLbCents: 3_200,
      scrapBps: 1_000,
      materialMinimumCents: 15_000,
      roughIn3PerMin: 0.25,
      finishInPerMin: 5,
      setupMinutes: 90,
      toolCents: 6_000,
      toolLifeMinutes: 20,
      deburrMinutes: 3,
      passivated: true,
    },
  ],
  passivation: {
    name: "Fluorescent penetrant inspection (sent out)",
    perPartCents: 400,
    lotChargeCents: 25_000,
  },
  machines: [
    { name: "3-axis vertical mill", hourlyRateCents: 9_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 20_000,
};
