// The marketing site's /how-to-quote-honing guide prints a worked example priced by its own small copy
// of this app's arithmetic (apps/jobshop-site/src/site/honing-example.ts). This test runs the same
// made-up sleeve through the real costing engine both ways (bored and honed from a generous stock;
// finish-bored on the lathe, then honed from a small one; stone wear a cost per sleeve; a round bar
// blank by the pound with a scrap allowance and a supplier minimum; typed operation times), so the
// page cannot drift from what the app would quote, including the quantity where the finish-bore pass
// becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  finishBorePaysFrom,
  type HoneExtra,
  type HoneOperation,
  type HoningExample,
  priceHoningExample,
  quoteRoute,
} from "../../../jobshop-site/src/site/honing-example";

function engine(
  e: HoningExample,
  operations: readonly HoneOperation[],
  extras: readonly HoneExtra[],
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
        id: "1045",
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
      materialId: "1045",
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

describe("the site's honing guide example", () => {
  const e = EXAMPLE;
  const r = priceHoningExample(e);

  it("times the hone, the stones and the finish-bore pass by the formulas the page prints", () => {
    // 0.75 load and gauge + 0.004 ÷ 0.001 + 0.25 spark-out = 5.00 min; $120 × 0.004 ÷ 0.8 = 60¢.
    expect(r.honeBored.minutesPerPart).toBe(5);
    expect(r.honeBored.stonePerPartCents).toBe(60);
    // 0.75 + 0.001 ÷ 0.001 + 0.25 = 2.00 min; $120 × 0.001 ÷ 0.8 = 15¢.
    expect(r.honeFinishBored.minutesPerPart).toBe(2);
    expect(r.honeFinishBored.stonePerPartCents).toBe(15);
    // (0.1 + 4) ÷ 3 + 0.1 = 1.4667, typed as 1.47.
    expect(r.finishBore.passLengthIn).toBeCloseTo(4.1, 12);
    expect(r.finishBore.minutesExact).toBeCloseTo(4.1 / 3 + 0.1, 12);
    expect(r.finishBore.minutesPerPart).toBe(1.47);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.bored, r.finishBored])
      for (const q of route) {
        const got = engine(e, q.operations, q.extras, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
      }
  });

  it("the bored route is cheaper below the crossover and the finish-bored one from it, as the engine agrees", () => {
    const from = finishBorePaysFrom(e);
    expect(from).toBe(14);
    const at = (q: number, finished: boolean) => {
      const route = quoteRoute(e, q, finished);
      return engine(e, route.operations, route.extras, q).break.totalCents;
    };
    expect(at(13, true)).toBeGreaterThanOrEqual(at(13, false));
    expect(at(14, true)).toBeLessThan(at(14, false));
    const [small, mid, large] = e.quantities.map((q) => [at(q, false), at(q, true)]);
    expect(small?.[0] ?? 0).toBeLessThan(small?.[1] ?? 0);
    expect(mid?.[1] ?? 0).toBeLessThan(mid?.[0] ?? 0);
    expect(large?.[1] ?? 0).toBeLessThan(large?.[0] ?? 0);
  });
});
