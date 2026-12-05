// The marketing site's /how-to-quote-gear-hobbing guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/gear-hobbing-example.ts). This test
// runs the same made-up spur gear through the real costing engine both ways (one blank at a time and
// stacked on the arbor: a round bar blank by the pound with a scrap allowance and a supplier minimum,
// typed operation times, an outside black oxide with its lot minimum, the hob's regrinds as an extra
// a gear), so the page cannot drift from what the app would quote, including the quantity where
// stacking becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type GearHobbingExample,
  type GearOperation,
  priceGearHobbingExample,
  quoteRoute,
  regrindPerGearCents,
  stackingFrom,
} from "../../../jobshop-site/src/site/gear-hobbing-example";

function engine(e: GearHobbingExample, operations: readonly GearOperation[], quantity: number) {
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
    finishingOps: [
      {
        id: "bo",
        name: e.finishingName,
        perPartCents: e.finishingPerPartCents,
        lotChargeCents: e.finishingLotChargeCents,
        outsideService: true,
      },
    ],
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
    finishing: [{ opId: "bo" }],
    extras: [{ label: "Hob regrinds", perPartCents: regrindPerGearCents(e), lotCents: 0 }],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's gear hobbing guide example", () => {
  const e = EXAMPLE;
  const r = priceGearHobbingExample(e);

  it("sizes the gear and times the hob by the formulas the page prints", () => {
    const s = r.sizes;
    // 12 pitch, 36 teeth: 3.000 pitch diameter, 38 ÷ 12 outside, 2.25 ÷ 12 = 0.1875 deep.
    expect(s.pitchDiaIn).toBe(3);
    expect(s.outsideDiaIn).toBeCloseTo(38 / 12, 12);
    expect(s.wholeDepthIn).toBe(0.1875);
    expect(s.approachIn).toBeCloseTo(Math.sqrt(0.1875 * 2.3125), 12);
    // 100 sfm on a 2.5 in hob; the gear turns once per 36 hob turns.
    expect(s.hobRpm).toBeCloseTo(1200 / (Math.PI * 2.5), 10);
    expect(s.axialInPerMin).toBeCloseTo((s.hobRpm / 36) * 0.04, 12);
    const one = r.single[0]?.plan;
    expect(one?.hobMinutesPerGear).toBe(8.89);
    expect(one?.cycles[0]?.hobMinutes).toBeCloseTo(
      (0.75 + s.approachIn + 0.1) / s.axialInPerMin,
      12,
    );
    const stack = r.stacked[1]?.plan;
    expect(stack?.cycles.every((c) => c.gears === 5)).toBe(true);
    expect(stack?.hobMinutesPerGear).toBe(5.32);
    // A sixth gear rides alone and pays the whole approach.
    expect(quoteRoute(e, 6, true).plan.hobMinutesPerGear).toBe(5.91);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.single, r.stacked])
      for (const q of route) {
        const got = engine(e, q.operations, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        expect(got.blankWeightLb ?? 0).toBeCloseTo(r.blankWeightLb, 12);
      }
  });

  it("one at a time is cheaper below a full stack and stacked from one, as the engine agrees", () => {
    expect(stackingFrom(e)).toBe(5);
    const at = (q: number, stacked: boolean) => {
      const route = quoteRoute(e, q, stacked);
      return engine(e, route.operations, q).break.totalCents;
    };
    expect(at(4, true)).toBeGreaterThanOrEqual(at(4, false));
    expect(at(5, true)).toBeLessThan(at(5, false));
    for (const [i, q] of e.quantities.entries())
      expect(r.stacked[i]?.break.totalCents ?? 0).toBeLessThan(at(q, false));
  });
});
