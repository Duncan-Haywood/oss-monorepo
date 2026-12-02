// The marketing site's /how-to-quote-tapping guide prints a worked example priced by its own small copy
// of this app's arithmetic (apps/jobshop-site/src/site/tapping-example.ts). This test runs the same
// made-up manifold block through the real costing engine both ways (rigid tapped with the broken-tap
// scrap typed as fallout; thread milled with a longer setup and no fallout; tool wear a cost per block;
// a rectangular plate blank by the pound with a scrap allowance and a supplier minimum; typed operation
// times), so the page cannot drift from what the app would quote, including which route wins where.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  priceTappingExample,
  quoteRoute,
  type TapExtra,
  type TapOperation,
  type TappingExample,
  tapPaysFrom,
  threadMillPaysFromMinutes,
} from "../../../jobshop-site/src/site/tapping-example";

function engine(
  e: TappingExample,
  operations: readonly TapOperation[],
  extras: readonly TapExtra[],
  falloutBps: number,
  quantity: number,
) {
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: 0,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: m.setupRateCents,
    })),
    materials: [
      {
        id: "17-4",
        name: e.materialName,
        pricingBasis: "per_lb",
        pricePerLbCents: e.pricePerLbCents,
        densityLbPerIn3: e.densityLbPerIn3,
        stockPriceCents: null,
        stockDescription: null,
        scrapBps: e.scrapBps,
        minChargeCents: e.materialMinimumCents,
      },
    ],
    finishingOps: [],
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: {
      materialId: "17-4",
      blank: { shape: "rect", ...e.blank },
      partsPerStock: null,
    },
    operations: operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps,
    finishing: [],
    extras: extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { break: b, blankWeightLb: outcome.result.blankWeightLb };
}

const total = (e: TappingExample, q: number, milled: boolean) => {
  const route = quoteRoute(e, q, milled);
  return engine(e, route.operations, route.extras, route.falloutBps, q).break.totalCents;
};

describe("the site's tapping guide example", () => {
  const e = EXAMPLE;
  const r = priceTappingExample(e);

  it("times the tap and the thread mill and prices the tools and scrap by the formulas the page prints", () => {
    // 300 rpm × 1/20 in = 15 in/min; 0.5 ÷ 15 in, half that out, + 0.05 = 0.1 min a hole.
    expect(r.tap.feedInPerMin).toBeCloseTo(15, 12);
    expect(r.tap.holeMinutes).toBeCloseTo(0.1, 12);
    // 24 × 0.1 + 0.1 = 2.5 min; $24 × 24 ÷ 250 = $2.304, up to $2.31.
    expect(r.tap.minutesPerPart).toBe(2.5);
    expect(r.tap.toolPerPartCents).toBe(231);
    // 1 − (1 − 1/2000)^24 = 1.1932…%, typed as 120 bps.
    expect(r.tap.partScrapChance).toBeCloseTo(1 - (1999 / 2000) ** 24, 15);
    expect(r.tap.falloutBps).toBe(120);
    // Orbit 0.25 − 0.18 = 0.07 in; helix √((0.07π)² + 0.05²); arcs half an orbit.
    expect(r.mill.orbitDiameterIn).toBeCloseTo(0.07, 12);
    expect(r.mill.helixIn).toBeCloseTo(Math.sqrt((0.07 * Math.PI) ** 2 + 0.05 ** 2), 12);
    expect(r.mill.pathIn).toBeCloseTo(r.mill.helixIn + 0.035 * Math.PI, 12);
    // 0.0006 × 3 × 5000 = 9 in/min at the edge, × 0.07 ÷ 0.25 = 2.52 at the centre.
    expect(r.mill.centreFeedInPerMin).toBeCloseTo(2.52, 12);
    expect(r.mill.minutesPerPart).toBe(4.5);
    expect(r.mill.singleProfileOrbits).toBe(10);
    // $120 × 24 ÷ 2000 = $1.44.
    expect(r.mill.toolPerPartCents).toBe(144);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.tapped, r.milled])
      for (const q of route) {
        const got = engine(e, q.operations, q.extras, q.falloutBps, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
      }
  });

  it("thread milling wins the short lot, tapping from the crossover on, as the engine agrees", () => {
    const from = tapPaysFrom(e);
    expect(from).toBe(97);
    expect(total(e, 96, false)).toBeGreaterThanOrEqual(total(e, 96, true));
    for (const q of [97, 98, 150, 500, 1_000])
      expect(total(e, q, false)).toBeLessThan(total(e, q, true));
    const [small, mid, large] = e.quantities;
    expect(total(e, small ?? 0, true)).toBeLessThan(total(e, small ?? 0, false));
    expect(total(e, mid ?? 0, false)).toBeLessThan(total(e, mid ?? 0, true));
    expect(total(e, large ?? 0, false)).toBeLessThan(total(e, large ?? 0, true));
  });

  it("a block with more machining in it makes thread milling pay, as the engine agrees", () => {
    for (const [q, minutes] of [
      [100, 43],
      [500, 67],
    ] as const) {
      expect(threadMillPaysFromMinutes(e, q)).toBe(minutes);
      const at = (c: number) => ({ ...e, machining: { ...e.machining, cycleMinutesPerPart: c } });
      expect(total(at(minutes), q, true)).toBeLessThan(total(at(minutes), q, false));
      expect(total(at(minutes - 1), q, true)).toBeGreaterThanOrEqual(
        total(at(minutes - 1), q, false),
      );
    }
  });
});
