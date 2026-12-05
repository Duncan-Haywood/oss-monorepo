// The marketing site's /how-to-quote-deburring guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/deburring-example.ts). This test runs the
// same made-up bracket through the real costing engine both ways (deburred by hand, and in a vibratory
// bowl with the first load as a setup and media as a per-part extra: a rectangular blank by the pound
// with a scrap allowance and a supplier minimum, typed operation times, an outside anodize with its lot
// minimum), so the page cannot drift from what the app would quote, including the quantity where the
// cheaper route changes. The deburring times are the estimator's own arithmetic, which the app does not
// compute; they are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type DeburringExample,
  type DeburrRoute,
  EXAMPLE,
  priceDeburringExample,
  vibratoryFrom,
} from "../../../jobshop-site/src/site/deburring-example";

function engine(e: DeburringExample, route: DeburrRoute, quantities = e.quantities) {
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: [
      {
        id: "6061",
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
    finishingOps: [
      {
        id: "anodize",
        name: e.finishingName,
        perPartCents: e.finishingPerPartCents,
        lotChargeCents: e.finishingLotChargeCents,
        outsideService: true,
      },
    ],
  };
  const inputs: CostInputs = {
    quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "6061",
      blank: { shape: "rect", ...e.blank },
      partsPerStock: null,
    },
    operations: route.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [{ opId: "anodize" }],
    extras: route.extras.map((x) => ({
      label: x.label,
      perPartCents: x.perPartCents,
      lotCents: 0,
    })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's deburring guide example", () => {
  const e = EXAMPLE;
  const r = priceDeburringExample(e);

  it("times both routes by the formulas the page prints", () => {
    // 36 in ÷ 24 in/min = 1.5; 12 hole edges × 0.15 = 1.8; + 0.4 handling = 3.7 min.
    expect(r.hand.edgeMinutes).toBe(1.5);
    expect(r.hand.holeMinutes).toBeCloseTo(1.8, 12);
    expect(r.hand.minutes).toBe(3.7);
    // 5,184 ÷ (1 + 5) = 864 cu in of parts; ÷ 8 = 108 a load; 120 ÷ 108 = 1.111 → 1.12.
    expect(r.vibratory.partsVolumeIn3).toBe(864);
    expect(r.vibratory.partsPerLoad).toBe(108);
    expect(r.vibratory.bowlMinutes).toBe(1.12);
    // 20 ÷ 108 + 0.25 + 2 × 0.15 = 0.735 → 0.74; $6.00 ÷ 108 → 6 cents.
    expect(r.vibratory.benchMinutes).toBe(0.74);
    expect(r.vibratory.mediaPerPartCents).toBe(6);
    expect(r.loads).toEqual([1, 1, 10]);
  });

  it("prices both routes to the same cent as the costing engine", () => {
    for (const route of [r.handRoute, r.vibratoryRoute]) {
      const result = engine(e, route);
      expect(route.breaks).toEqual(result.breaks);
      expect(result.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
    }
  });

  it("hand is cheaper on the short run and the bowl on the long ones, as the engine agrees", () => {
    const from = vibratoryFrom(e);
    expect(from).toBe(36);
    const at = (route: DeburrRoute, q: number) => engine(e, route, [q]).breaks[0]?.totalCents ?? 0;
    expect(at(r.vibratoryRoute, 35)).toBeGreaterThanOrEqual(at(r.handRoute, 35));
    expect(at(r.vibratoryRoute, 36)).toBeLessThan(at(r.handRoute, 36));
    const [h10, h100, h1000] = r.handRoute.breaks;
    const [v10, v100, v1000] = r.vibratoryRoute.breaks;
    expect(v10?.totalCents).toBeGreaterThan(h10?.totalCents ?? 0);
    expect(v100?.totalCents).toBeLessThan(h100?.totalCents ?? 0);
    expect(v1000?.totalCents).toBeLessThan(h1000?.totalCents ?? 0);
  });

  it("every break is a dollar or more each, so the engine prices it in whole cents", () => {
    for (const route of [r.handRoute, r.vibratoryRoute])
      for (const b of engine(e, route).breaks) expect(b.unitPriceMills).toBeUndefined();
  });
});
