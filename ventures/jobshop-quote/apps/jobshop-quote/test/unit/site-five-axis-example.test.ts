// The marketing site's /how-to-quote-5-axis-machining guide prints one made-up housing quoted two ways
// (a 3-axis VMC with one setup per face, and a 5-axis machine run 3+2 in one clamping), each priced
// by its own small copy of this app's arithmetic (apps/jobshop-site/src/site/five-axis-example.ts).
// This test runs both routings through the real costing engine (the blank by the pound with a scrap
// allowance and a supplier minimum, CAM programming as a setup-only operation at its own rate, the
// machines each at their rate, an outside anodize with its lot minimum, fallout, markups and a line
// minimum), so the page cannot drift from what the app would quote, and checks the crossover
// quantity the page names against the engine too.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  crossoverQuantity,
  EXAMPLE,
  type FiveAxisExample,
  priceRouting,
  type Routing,
} from "../../../jobshop-site/src/site/five-axis-example";

function engine(e: FiveAxisExample, routing: Routing, quantities = e.quantities) {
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
      setupRateCents: m.setupRateCents,
    })),
    materials: [
      {
        id: "al",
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
      materialId: "al",
      blank: { shape: "rect", ...routing.blank },
      partsPerStock: null,
    },
    operations: routing.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [{ opId: "anodize" }],
    extras: [],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's 5-axis guide example", () => {
  const e = EXAMPLE;
  const three = priceRouting(e, e.threeAxis);
  const five = priceRouting(e, e.fiveAxis);

  it("prices the 3-axis routing to the same cent as the costing engine", () => {
    const result = engine(e, e.threeAxis);
    expect(three.breaks).toEqual(result.breaks);
    expect(three.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("prices the 5-axis routing to the same cent as the costing engine", () => {
    const result = engine(e, e.fiveAxis);
    expect(five.breaks).toEqual(result.breaks);
    expect(five.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("has one 3-axis machining op per featured face, and one 5-axis clamping for all of them", () => {
    const vmcOps = e.threeAxis.operations.filter((o) => o.machine === 0);
    expect(vmcOps).toHaveLength(e.faces);
    expect(e.fiveAxis.operations.filter((o) => o.machine === 1)).toHaveLength(1);
  });

  it("the 5-axis routing costs less to set up and more to run, per part", () => {
    expect(five.setupCostCents).toBeLessThan(three.setupCostCents);
    expect(five.runCostPerPartCents).toBeGreaterThan(three.runCostPerPartCents);
    expect(five.blankWeightLb).toBeGreaterThan(three.blankWeightLb);
  });

  it("the 5-axis routing quotes lower at 1 and 10 and higher at 50", () => {
    const [t1, t10, t50] = three.breaks;
    const [f1, f10, f50] = five.breaks;
    expect(f1?.totalCents).toBeLessThan(t1?.totalCents ?? 0);
    expect(f10?.totalCents).toBeLessThan(t10?.totalCents ?? 0);
    expect(f50?.totalCents).toBeGreaterThan(t50?.totalCents ?? 0);
  });

  it("the crossover quantity on the page is where the engine's totals cross", () => {
    const q = crossoverQuantity(e);
    expect(q).not.toBeNull();
    const n = q ?? 0;
    const below = n - 1;
    const atThree = engine(e, e.threeAxis, [n]).breaks[0];
    const atFive = engine(e, e.fiveAxis, [n]).breaks[0];
    expect(atThree?.totalCents).toBeLessThan(atFive?.totalCents ?? 0);
    if (below >= 1) {
      const t = engine(e, e.threeAxis, [below]).breaks[0];
      const f = engine(e, e.fiveAxis, [below]).breaks[0];
      expect(f?.totalCents).toBeLessThanOrEqual(t?.totalCents ?? 0);
    }
    expect(n).toBeGreaterThan(10);
    expect(n).toBeLessThan(50);
  });
});
