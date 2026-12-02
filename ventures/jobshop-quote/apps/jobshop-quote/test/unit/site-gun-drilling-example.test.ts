// The marketing site's /how-to-quote-gun-drilling guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/gun-drilling-example.ts). This test runs
// the same made-up shaft through the real costing engine both ways (peck drilled on the lathe with an
// extra-long drill; gun drilled in one pass; tool wear a cost per shaft; a round bar blank by the pound
// with a scrap allowance and a supplier minimum; typed operation times), so the page cannot drift from
// what the app would quote, including the quantity where gun drilling becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type DrillExtra,
  type DrillOperation,
  EXAMPLE,
  type GunDrillingExample,
  gunDrillPaysFrom,
  peckRapidTravelIn,
  priceGunDrillingExample,
  quoteRoute,
} from "../../../jobshop-site/src/site/gun-drilling-example";

function engine(
  e: GunDrillingExample,
  operations: readonly DrillOperation[],
  extras: readonly DrillExtra[],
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
        id: "4140",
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
      materialId: "4140",
      blank: { shape: "round", ...e.blank },
      partsPerStock: null,
    },
    operations: operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [],
    extras: extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's gun drilling guide example", () => {
  const e = EXAMPLE;
  const r = priceGunDrillingExample(e);

  it("times the peck cycle, the gun drill and the tools by the formulas the page prints", () => {
    // 8 ÷ (0.003 × 1200) = 2.2222 min cutting; 32 pecks of 0.25 in.
    expect(r.peck.pecks).toBe(32);
    expect(r.peck.cutMinutes).toBeCloseTo(8 / 3.6, 12);
    // Out: 0.25 × (1 + … + 32) = 132; back down: 0.25 × (1 + … + 31) = 124; 256 in at 200 in/min.
    expect(r.peck.rapidTravelIn).toBeCloseTo(256, 9);
    expect(r.peck.rapidMinutes).toBeCloseTo(1.28, 12);
    expect(r.peck.dwellMinutes).toBeCloseTo(0.64, 12);
    // 2.2222 + 1.28 + 0.64 = 4.1422, typed as 4.15; $60 × 8 ÷ 200 = $2.40.
    expect(r.peck.minutesPerPart).toBe(4.15);
    expect(r.peck.toolPerPartCents).toBe(240);
    // 1 + 8.25 ÷ 4 + 8 ÷ 100 = 3.1425, typed as 3.15; $400 × 8 ÷ 2000 = $1.60.
    expect(r.gun.minutesExact).toBeCloseTo(3.1425, 12);
    expect(r.gun.minutesPerPart).toBe(3.15);
    expect(r.gun.toolPerPartCents).toBe(160);
    // Twice the depth at the same peck: about four times the rapid travel.
    expect(peckRapidTravelIn(16, 0.25).travelIn).toBeCloseTo(
      (0.25 * (64 * 65)) / 2 + (0.25 * (63 * 64)) / 2,
      9,
    );
    // A depth that is not a whole number of pecks: the last peck stops at the bottom.
    expect(peckRapidTravelIn(1, 0.4)).toEqual({ pecks: 3, travelIn: 0.4 + 0.8 + 1 + 0.4 + 0.8 });
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.pecked, r.gunDrilled])
      for (const q of route) {
        const got = engine(e, q.operations, q.extras, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
      }
  });

  it("pecking is cheaper below the crossover and gun drilling from it, as the engine agrees", () => {
    const from = gunDrillPaysFrom(e);
    expect(from).toBe(50);
    const at = (q: number, gun: boolean) => {
      const route = quoteRoute(e, q, gun);
      return engine(e, route.operations, route.extras, q).break.totalCents;
    };
    expect(at(49, true)).toBeGreaterThanOrEqual(at(49, false));
    expect(at(50, true)).toBeLessThan(at(50, false));
    const [small, mid, large] = e.quantities.map((q) => [at(q, false), at(q, true)]);
    expect(small?.[0] ?? 0).toBeLessThan(small?.[1] ?? 0);
    expect(mid?.[1] ?? 0).toBeLessThan(mid?.[0] ?? 0);
    expect(large?.[1] ?? 0).toBeLessThan(large?.[0] ?? 0);
  });
});
