// The marketing site's /how-to-quote-plastic-machining guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/plastic-example.ts). This test runs
// the same made-up block through the real costing engine on every route (acetal in one op; PEEK roughed,
// annealed as an in-house finishing step with a load charge, finished in a second setup, with fallout;
// and the acetal route with the PEEK plate swapped in), so the page cannot drift from what the app
// would quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type PlasticExample,
  type PlasticLines,
  type PlasticRoute,
  pricePlasticExample,
} from "../../../jobshop-site/src/site/plastic-example";

function engine(e: PlasticExample, m: PlasticRoute, lines: PlasticLines, quantity: number) {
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
    finishingOps: lines.finishing.map((f, i) => ({
      id: `f${i}`,
      name: f.label,
      perPartCents: f.perPartCents,
      lotChargeCents: f.lotChargeCents,
      outsideService: false,
    })),
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: {
      materialId: m.key,
      blank: { shape: "rect", ...e.blank },
      partsPerStock: null,
    },
    operations: lines.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: lines.falloutBps,
    finishing: lines.finishing.map((_, i) => ({ opId: `f${i}` })),
    extras: [],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's plastic machining guide example", () => {
  const e = EXAMPLE;
  const r = pricePlasticExample(e);

  it("times the milling by the formulas the page prints", () => {
    // 4 × 3 × 1 = 12 cu in; 5 cu in left, 7 removed.
    expect(r.blankVolumeIn3).toBe(12);
    expect(r.acetal.plan.removedIn3).toBe(7);
    // Acetal, one op: 7 ÷ 8 + 240 ÷ 150 + 1.5 = 3.975, typed 3.98.
    expect(r.acetal.quotes[0]?.operations[0]?.cycleMinutesPerPart).toBe(3.98);
    // PEEK: rough 7 ÷ 8 + 1.5 = 2.375, typed 2.38; finish 240 ÷ 100 + 1.5 = 3.9.
    expect(r.peek.quotes[0]?.operations[0]?.cycleMinutesPerPart).toBe(2.38);
    expect(r.peek.quotes[0]?.operations[1]?.cycleMinutesPerPart).toBe(3.9);
    expect(r.peek.plan.millMinutesPerPart).toBe(6.28);
    // 5% fallout: 6 started for 5, 53 for 50, 264 for 250.
    expect(r.peek.quotes.map((q) => q.break.starts)).toEqual([6, 53, 264]);
  });

  it("prices every route at every quantity to the same cent as the costing engine", () => {
    for (const [m, res] of [
      [e.acetal, r.acetal],
      [e.peek, r.peek],
    ] as const)
      for (const q of res.quotes) {
        const got = engine(e, m, q, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(res.blankWeightLb, 12);
      }
    for (const q of r.swapped) {
      const got = engine(e, e.peek, q, q.break.quantity);
      expect(q.break).toEqual(got.break);
      expect(got.break.unitPriceMills).toBeUndefined();
    }
  });

  it("the PEEK-to-acetal ratio rises with the quantity, and the swap is short every time", () => {
    const [a, b, c] = r.ratios;
    expect(a).toBeLessThan(b ?? 0);
    expect(b).toBeLessThan(c ?? 0);
    for (const [i, s] of r.swapped.entries())
      expect(s.break.totalCents).toBeLessThan(r.peek.quotes[i]?.break.totalCents ?? 0);
  });
});
