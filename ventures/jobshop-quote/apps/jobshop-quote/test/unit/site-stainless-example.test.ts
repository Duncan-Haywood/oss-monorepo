// The marketing site's /how-to-quote-stainless-steel-machining guide prints a worked example priced by
// its own small copy of this app's arithmetic (apps/jobshop-site/src/site/stainless-example.ts). This
// test runs the same made-up manifold block through the real costing engine in 6061, 303, 304 and 316
// (a rectangular blank by the pound with a scrap allowance and a supplier minimum; typed mill and bench
// times; passivation as an outside-service finishing op with its lot minimum; end mill wear as a cost
// per block), so the page cannot drift from what the app would quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type BlockMaterial,
  EXAMPLE,
  material,
  priceStainlessExample,
  quoteMaterial,
  type StainlessExample,
  totalRatios,
} from "../../../jobshop-site/src/site/stainless-example";

function engine(e: StainlessExample, m: BlockMaterial, quantity: number) {
  const q = quoteMaterial(e, m, quantity);
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((x, i) => ({
      id: ids[i] as string,
      name: x.name,
      hourlyRateCents: x.hourlyRateCents,
      setupRateCents: x.setupRateCents,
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
    finishingOps: [
      {
        id: "passivate",
        name: e.passivation.name,
        perPartCents: e.passivation.perPartCents,
        lotChargeCents: e.passivation.lotChargeCents,
        outsideService: true,
      },
    ],
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: { materialId: m.key, blank: { shape: "rect", ...e.blank }, partsPerStock: null },
    operations: q.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: q.finishing.map(() => ({ opId: "passivate" })),
    extras: q.extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { mine: q.break, break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's stainless machining guide example", () => {
  const e = EXAMPLE;
  const r = priceStainlessExample(e);

  it("times the cut and the end mills by the formulas the page prints", () => {
    const s304 = r.byMaterial.find((m) => m.material.key === "ss304");
    // 7.5 − 4.2 = 3.3 cu in at 0.8 = 4.125 min; 60 ÷ 12 = 5 min; + 2.5 = 11.625, typed as 11.63.
    expect(s304?.plan.removedIn3).toBeCloseTo(3.3, 12);
    expect(s304?.plan.roughMinutes).toBeCloseTo(4.125, 12);
    expect(s304?.plan.finishMinutes).toBeCloseTo(5, 12);
    expect(s304?.plan.minutesPerPart).toBe(11.63);
    // $60 × 9.125 ÷ 90 = $6.0833, up to $6.09.
    expect(s304?.plan.toolPerPartCents).toBe(609);
    const al = r.byMaterial.find((m) => m.material.key === "al6061");
    // 3.3 ÷ 4 + 60 ÷ 40 = 2.325 min cutting; $60 × 2.325 ÷ 600 = $0.2325, up to $0.24.
    expect(al?.plan.toolPerPartCents).toBe(24);
    expect(al?.plan.minutesPerPart).toBe(4.83);
  });

  it("prices every material at every quantity to the same cent as the costing engine", () => {
    for (const m of r.byMaterial)
      for (const q of m.quotes) {
        const got = engine(e, m.material, q.break.quantity);
        expect(got.mine).toEqual(q.break);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(m.blankWeightLb, 12);
      }
  });

  it("the ratio to aluminum is not one number, and 303 and 316 sit either side of 304", () => {
    const ratios = totalRatios(e, "ss304", "al6061");
    expect(new Set(ratios.map((x) => x.toFixed(2))).size).toBe(ratios.length);
    for (const q of e.quantities) {
      const t = (k: "ss303" | "ss304" | "ss316") => engine(e, material(e, k), q).break.totalCents;
      expect(t("ss303")).toBeLessThan(t("ss304"));
      expect(t("ss304")).toBeLessThan(t("ss316"));
    }
  });
});
