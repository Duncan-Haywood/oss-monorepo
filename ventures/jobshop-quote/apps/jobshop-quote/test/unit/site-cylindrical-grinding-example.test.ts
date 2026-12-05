// The marketing site's /how-to-quote-cylindrical-grinding guide prints a worked example priced by its
// own small copy of this app's arithmetic (apps/jobshop-site/src/site/cylindrical-grinding-example.ts).
// This test runs the same made-up pin through the real costing engine both ways (between centers, with
// its center drilling, and centerless throughfeed: a round bar blank by the pound with a scrap
// allowance and a supplier minimum, typed operation times, an outside heat treat with its lot
// minimum), so the page cannot drift from what the app would quote, including the quantity where the
// cheaper route changes. It also checks that the app's own tolerance check reads the pin's diameter
// callout as the precision band the page names.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { BAND_ADVICE, readTolerances } from "@shared/tolerance";
import { describe, expect, it } from "vitest";
import {
  type CylGrindingExample,
  type CylOperation,
  centerlessFrom,
  DIAMETER_CALLOUT,
  EXAMPLE,
  priceCylGrindingExample,
} from "../../../jobshop-site/src/site/cylindrical-grinding-example";

function engine(
  e: CylGrindingExample,
  operations: readonly CylOperation[],
  quantities = e.quantities,
) {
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
    finishingOps: [
      {
        id: "ht",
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
    finishing: [{ opId: "ht" }],
    extras: [],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's cylindrical grinding guide example", () => {
  const e = EXAMPLE;
  const r = priceCylGrindingExample(e);

  it("counts passes and times them by the formulas the page prints", () => {
    const c = r.centersTime;
    // 0.010 on the diameter = 0.005 a side: 0.004 ÷ 0.0005 = 8 rough, 0.001 ÷ 0.0001 = 10 finish.
    expect([c.roughPasses, c.finishPasses, c.sparkOutPasses]).toEqual([8, 10, 3]);
    // 100 sfm × 12 ÷ (π × 0.75) = 509.3 rpm; × 0.5 and × 0.15 in a revolution.
    expect(c.workRpm).toBeCloseTo(1200 / (Math.PI * 0.75), 10);
    expect(c.roughMinutesPerPass).toBeCloseTo(3.5 / (c.workRpm * 0.5), 12);
    expect(c.finishMinutesPerPass).toBeCloseTo(3.5 / (c.workRpm * 0.15), 12);
    expect(c.minutes).toBe(0.86);
    const l = r.centerlessTime;
    // 0.008 ÷ 0.003 → 3 rough, 0.002 ÷ 0.001 = 2 finish; π × 8 × 30 × sin 3° = 39.46 in/min.
    expect([l.roughPasses, l.finishPasses]).toEqual([3, 2]);
    expect(l.roughFeedInPerMin).toBeCloseTo(Math.PI * 240 * Math.sin(Math.PI / 60), 10);
    expect(l.minutes).toBe(0.56);
    expect(l.handlingMinutes).toBe(0.25);
  });

  it("prices both routes to the same cent as the costing engine", () => {
    for (const route of [r.centers, r.centerless]) {
      const result = engine(e, route.operations);
      expect(route.breaks).toEqual(result.breaks);
      expect(result.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
    }
  });

  it("centers is cheaper on the short run and centerless on the long ones, as the engine agrees", () => {
    const from = centerlessFrom(e);
    expect(from).toBe(18);
    const at = (ops: readonly CylOperation[], q: number) =>
      engine(e, ops, [q]).breaks[0]?.totalCents ?? 0;
    expect(at(r.centerless.operations, 17)).toBeGreaterThanOrEqual(at(r.centers.operations, 17));
    expect(at(r.centerless.operations, 18)).toBeLessThan(at(r.centers.operations, 18));
    const [c10, c100, c1000] = r.centers.breaks;
    const [l10, l100, l1000] = r.centerless.breaks;
    expect(l10?.totalCents).toBeGreaterThan(c10?.totalCents ?? 0);
    expect(l100?.totalCents).toBeLessThan(c100?.totalCents ?? 0);
    expect(l1000?.totalCents).toBeLessThan(c1000?.totalCents ?? 0);
  });

  it("every break is a dollar or more each, so the engine prices it in whole cents", () => {
    for (const route of [r.centers, r.centerless])
      for (const b of engine(e, route.operations).breaks) expect(b.unitPriceMills).toBeUndefined();
  });

  it("the app's tolerance check reads the diameter callout as precision, the grinding band", () => {
    const read = readTolerances(DIAMETER_CALLOUT);
    expect(read.tightest?.band).toBe("precision");
    expect(read.tightest?.zoneIn).toBeCloseTo(0.0004, 10);
    expect(BAND_ADVICE.precision).toMatch(/grinding/);
  });
});
