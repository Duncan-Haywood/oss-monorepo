// The marketing site's /how-to-quote-titanium-machining guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/titanium-example.ts). This test runs
// the same made-up bracket through the real costing engine in both materials (6061 aluminum and
// Ti-6Al-4V: a rectangular blank by the pound at each alloy's density with a scrap allowance and a
// supplier minimum; typed mill and bench times; end mill wear a cost per part), so the page cannot
// drift from what the app would quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type MaterialRoute,
  type MillExtra,
  type MillOperation,
  priceTitaniumExample,
  type TitaniumExample,
} from "../../../jobshop-site/src/site/titanium-example";

function engine(
  e: TitaniumExample,
  m: MaterialRoute,
  operations: readonly MillOperation[],
  extras: readonly MillExtra[],
  quantity: number,
) {
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: 0,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((mc, i) => ({
      id: ids[i] as string,
      name: mc.name,
      hourlyRateCents: mc.hourlyRateCents,
      setupRateCents: mc.setupRateCents,
    })),
    materials: [
      {
        id: m.key,
        name: m.materialName,
        pricingBasis: "per_lb",
        pricePerLbCents: m.pricePerLbCents,
        densityLbPerIn3: m.densityLbPerIn3,
        stockPriceCents: null,
        stockDescription: null,
        scrapBps: m.scrapBps,
        minChargeCents: m.materialMinimumCents,
      },
    ],
    finishingOps: [],
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: {
      materialId: m.key,
      blank: { shape: "rect", ...e.blank },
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

describe("the site's titanium machining guide example", () => {
  const e = EXAMPLE;
  const r = priceTitaniumExample(e);

  it("times the milling and the cutters by the formulas the page prints", () => {
    // 4.25 × 2.25 × 1.25 = 11.953125 cu in; 3.6 cu in left, 8.353125 removed.
    expect(r.blankVolumeIn3).toBeCloseTo(11.953125, 12);
    expect(r.aluminum.plan.removedIn3).toBeCloseTo(8.353125, 12);
    // Aluminum: 8.353125 ÷ 4 + 300 ÷ 120 + 3 = 7.5883, typed 7.59; $90 × 4.5883 ÷ 600 = $0.69.
    expect(r.aluminum.plan.minutesPerPart).toBe(7.59);
    expect(r.aluminum.plan.toolPerPartCents).toBe(69);
    // Titanium: 8.353125 ÷ 0.6 + 300 ÷ 25 + 3 = 28.9219, typed 28.93; $140 × 25.9219 ÷ 120 = $30.25.
    expect(r.titanium.plan.minutesExact).toBeCloseTo(28.921875, 9);
    expect(r.titanium.plan.minutesPerPart).toBe(28.93);
    expect(r.titanium.plan.toolPerPartCents).toBe(3025);
  });

  it("prices both materials at every quantity to the same cent as the costing engine", () => {
    for (const [m, res] of [
      [e.aluminum, r.aluminum],
      [e.titanium, r.titanium],
    ] as const)
      for (const q of res.quotes) {
        const got = engine(e, m, q.operations, q.extras, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(res.blankWeightLb, 12);
      }
  });

  it("the titanium-to-aluminum ratio rises with the quantity", () => {
    const [a, b, c] = r.ratios;
    expect(a).toBeLessThan(b ?? 0);
    expect(b).toBeLessThan(c ?? 0);
  });
});
