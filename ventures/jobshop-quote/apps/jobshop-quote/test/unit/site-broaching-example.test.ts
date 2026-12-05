// The marketing site's /how-to-quote-broaching guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/broaching-example.ts). This test runs the
// same made-up hub through the real costing engine both ways (push broached with a broach bought for
// the job, a cost per lot; single-point broached on the lathe, with the insert's wear a cost per hub;
// a round bar blank by the pound with a scrap allowance and a supplier minimum, typed operation
// times), so the page cannot drift from what the app would quote, including the quantity where
// buying the broach becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type BroachExtra,
  type BroachingExample,
  type BroachOperation,
  broachPaysFrom,
  EXAMPLE,
  priceBroachingExample,
  quoteRoute,
} from "../../../jobshop-site/src/site/broaching-example";

function engine(
  e: BroachingExample,
  operations: readonly BroachOperation[],
  extras: readonly BroachExtra[],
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
        id: "1018",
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
      materialId: "1018",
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

describe("the site's broaching guide example", () => {
  const e = EXAMPLE;
  const r = priceBroachingExample(e);

  it("counts passes and strokes and times them by the formulas the page prints", () => {
    // 0.125 deep at 0.0625 a pass: 2 passes; 0.5 min load + 2 × 0.75 = 2.00 min.
    expect(r.push.passes).toBe(2);
    expect(r.push.minutesPerHub).toBe(2);
    // 0.125 ÷ 0.0015 = 83.3, so 84 strokes, plus 2 spring = 86.
    expect(r.singlePoint.feedStrokes).toBe(84);
    expect(r.singlePoint.strokes).toBe(86);
    // 1.7 in at 100 in/min and back at 400, plus 0.02 min: 0.04125 min a stroke.
    expect(r.singlePoint.strokeLengthIn).toBeCloseTo(1.7, 12);
    expect(r.singlePoint.strokeMinutes).toBeCloseTo(1.7 / 100 + 1.7 / 400 + 0.02, 12);
    expect(r.singlePoint.minutesPerHub).toBe(3.55);
    // $30 an edge over 150 keyways.
    expect(r.insertPerHubCents).toBe(20);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.pushed, r.lathe])
      for (const q of route) {
        const got = engine(e, q.operations, q.extras, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
      }
  });

  it("the lathe is cheaper below the crossover and the bought broach from it, as the engine agrees", () => {
    const from = broachPaysFrom(e);
    expect(from).toBe(77);
    const at = (q: number, pushed: boolean) => {
      const route = quoteRoute(e, q, pushed);
      return engine(e, route.operations, route.extras, q).break.totalCents;
    };
    expect(at(76, true)).toBeGreaterThanOrEqual(at(76, false));
    expect(at(77, true)).toBeLessThan(at(77, false));
    const [small, mid, large] = e.quantities.map((q) => [at(q, true), at(q, false)]);
    expect(small?.[1] ?? 0).toBeLessThan(small?.[0] ?? 0);
    expect(mid?.[1] ?? 0).toBeLessThan(mid?.[0] ?? 0);
    expect(large?.[0] ?? 0).toBeLessThan(large?.[1] ?? 0);
  });
});
