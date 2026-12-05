// The marketing site's /how-to-quote-thread-rolling guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/thread-rolling-example.ts). This
// test runs the same made-up stud through the real costing engine both ways (the thread
// single-pointed on the lathe with insert edges as a bought extra, and rolled on a thread roller with
// die wear as a bought extra: a round bar blank by the pound with a scrap allowance and a supplier
// minimum, typed operation times, an outside zinc plate with its lot minimum), so the page cannot
// drift from what the app would quote, including the quantity where the cheaper route changes.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  priceThreadRollingExample,
  rollingFrom,
  type ThreadExtra,
  type ThreadOperation,
  type ThreadRollingExample,
} from "../../../jobshop-site/src/site/thread-rolling-example";

function engine(
  e: ThreadRollingExample,
  operations: readonly ThreadOperation[],
  extras: readonly ThreadExtra[],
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
    finishingOps: [
      {
        id: "zn",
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
    finishing: [{ opId: "zn" }],
    extras: extras.map((x) => ({ label: x.label, perPartCents: x.perPartCents, lotCents: 0 })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's thread rolling guide example", () => {
  const e = EXAMPLE;
  const r = priceThreadRollingExample(e);

  it("counts passes and times both routes by the formulas the page prints", () => {
    const s = r.singlePointTime;
    // 0.0383 ÷ 0.004 → 10 infeed passes + 2 spring passes.
    expect([s.infeedPasses, s.passes]).toEqual([10, 12]);
    // 200 sfm × 12 ÷ (π × 0.375) rpm, one 1/16 in pitch a revolution.
    expect(s.rpm).toBeCloseTo(2400 / (Math.PI * 0.375), 10);
    expect(s.cutMinutesPerPass).toBeCloseTo(1.2 / (s.rpm / 16), 12);
    expect(s.minutes).toBe(0.72);
    // $14 ÷ (3 edges × 150 studs) = 3.1¢, rounded up.
    expect(s.insertPerStudCents).toBe(4);
    const t = r.rollingTime;
    // 60 rpm × 6 in ÷ 0.334 in; 15 revolutions.
    expect(t.studRpm).toBeCloseTo(360 / 0.334, 10);
    expect(t.rollMinutes).toBeCloseTo(15 / t.studRpm, 12);
    expect(t.minutes).toBe(0.19);
    expect(t.diePerStudCents).toBe(2);
  });

  it("prices both routes to the same cent as the costing engine", () => {
    for (const route of [r.singlePoint, r.rolling]) {
      const result = engine(e, route.operations, route.extras);
      expect(route.breaks).toEqual(result.breaks);
      expect(result.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
    }
  });

  it("cutting is cheaper on the short run and rolling on the long ones, as the engine agrees", () => {
    const from = rollingFrom(e);
    expect(from).toBe(71);
    const at = (route: typeof r.rolling, q: number) =>
      engine(e, route.operations, route.extras, [q]).breaks[0]?.totalCents ?? 0;
    expect(at(r.rolling, 70)).toBeGreaterThanOrEqual(at(r.singlePoint, 70));
    expect(at(r.rolling, 71)).toBeLessThan(at(r.singlePoint, 71));
    const [s25, s250, s2500] = r.singlePoint.breaks;
    const [r25, r250, r2500] = r.rolling.breaks;
    expect(r25?.totalCents).toBeGreaterThan(s25?.totalCents ?? 0);
    expect(r250?.totalCents).toBeLessThan(s250?.totalCents ?? 0);
    expect(r2500?.totalCents).toBeLessThan(s2500?.totalCents ?? 0);
  });

  it("every break is a dollar or more each, so the engine prices it in whole cents", () => {
    for (const route of [r.singlePoint, r.rolling])
      for (const b of engine(e, route.operations, route.extras).breaks)
        expect(b.unitPriceMills).toBeUndefined();
  });
});
