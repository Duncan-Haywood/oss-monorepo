// The marketing site's /how-to-quote-inconel-machining guide prints a worked example priced by the
// stainless guide's small copy of this app's arithmetic (apps/jobshop-site/src/site/stainless-example.ts)
// with its own inputs (apps/jobshop-site/src/site/inconel-example.ts). This test runs the same made-up
// fitting through the real costing engine in 304, Inconel 625 and Inconel 718 (a rectangular blank by
// the pound with a scrap allowance and a supplier minimum; typed mill and bench times; penetrant
// inspection as an outside-service finishing op with its lot minimum; end mill wear as a cost per
// fitting), so the page cannot drift from what the app would quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { EXAMPLE } from "../../../jobshop-site/src/site/inconel-example";
import {
  type BlockMaterial,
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
        id: "inspect",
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
    finishing: q.finishing.map(() => ({ opId: "inspect" })),
    extras: q.extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { mine: q.break, break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's Inconel machining guide example", () => {
  const e = EXAMPLE;
  const r = priceStainlessExample(e);

  it("times the cut and the end mills by the formulas the page prints", () => {
    const i718 = r.byMaterial.find((m) => m.material.key === "in718");
    // 10 − 4 = 6 cu in at 0.25 = 24 min; 80 ÷ 5 = 16 min; + 3 = 43, typed as 43.00.
    expect(i718?.plan.removedIn3).toBeCloseTo(6, 12);
    expect(i718?.plan.roughMinutes).toBeCloseTo(24, 12);
    expect(i718?.plan.finishMinutes).toBeCloseTo(16, 12);
    expect(i718?.plan.minutesPerPart).toBe(43);
    // $60 × 40 ÷ 20 = $120.00.
    expect(i718?.plan.toolPerPartCents).toBe(12_000);
    const s304 = r.byMaterial.find((m) => m.material.key === "ss304");
    // 6 ÷ 0.8 + 80 ÷ 12 = 14.1667 min cutting; $60 × 14.1667 ÷ 90 = $9.444, up to $9.45.
    expect(s304?.plan.toolPerPartCents).toBe(945);
    expect(s304?.plan.minutesPerPart).toBe(17.17);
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

  it("the ratio to 304 grows with the quantity, 718 costs more than 625, and 718's tools outcost its bar at 25", () => {
    const ratios = totalRatios(e, "in718", "ss304");
    for (let i = 1; i < ratios.length; i++)
      expect(ratios[i] as number).toBeGreaterThan(ratios[i - 1] as number);
    for (const q of e.quantities) {
      const t = (k: string) => engine(e, material(e, k), q).break.totalCents;
      expect(t("ss304")).toBeLessThan(t("in625"));
      expect(t("in625")).toBeLessThan(t("in718"));
    }
    const mid = engine(e, material(e, "in718"), 25).break;
    expect(mid.extrasCents).toBeGreaterThan(mid.materialCents);
  });
});
