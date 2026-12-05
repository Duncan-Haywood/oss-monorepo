// The marketing site's /how-to-quote-surface-grinding guide prints a worked example priced by its
// own small copy of this app's arithmetic (apps/jobshop-site/src/site/grinding-example.ts). This
// test runs the same made-up die plate through the real costing engine (a sawn blank by the pound
// with a scrap allowance and a supplier minimum, typed operation times for the saw, the mill, each
// ground face and the edges, an outside heat treat with its lot minimum), and again with twice the
// grind stock, so the page cannot drift from what the app would quote. It also checks that the app's
// own tolerance check reads the plate's thickness callout as the precision band the page names.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { BAND_ADVICE, readTolerances } from "@shared/tolerance";
import { describe, expect, it } from "vitest";
import {
  doubleStockVariant,
  EXAMPLE,
  type GrindingExample,
  type GrindResult,
  priceGrindingExample,
  THICKNESS_CALLOUT,
} from "../../../jobshop-site/src/site/grinding-example";

function engine(e: GrindingExample, site: GrindResult) {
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
        id: "a2",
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
    quantities: e.quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "a2",
      blank: { shape: "rect", ...e.blank },
      partsPerStock: null,
    },
    operations: site.operations.map((o) => ({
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

describe("the site's surface grinding guide example", () => {
  const e = EXAMPLE;
  const site = priceGrindingExample(e);

  it("splits the stock into passes and the passes into strokes by the formulas the page prints", () => {
    for (const t of site.faceTimes) {
      expect(t.roughPasses).toBe(8);
      expect(t.finishPasses).toBe(10);
      expect(t.roughStrokesPerPass).toBe(16);
      expect(t.finishStrokesPerPass).toBe(40);
      expect(t.minutesPerStroke).toBeCloseTo(7 / 600, 12);
      expect(t.roughMinutes).toBeCloseTo(8 * 16 * (7 / 600), 12);
      expect(t.finishMinutes).toBeCloseTo((10 + 2) * 40 * (7 / 600), 12);
      expect(t.minutesExact).toBeCloseTo(
        t.roughMinutes + t.finishMinutes + e.dressMinutesPerFace,
        12,
      );
      expect(t.minutes).toBeGreaterThanOrEqual(t.minutesExact);
      expect(t.minutes - t.minutesExact).toBeLessThan(0.01);
    }
    expect(site.grinderMinutes).toBeCloseTo(
      e.handlingMinutesPerPart + site.faceTimes.reduce((s, t) => s + t.minutes, 0),
      12,
    );
  });

  it("finishing, not roughing, is most of the time on each face", () => {
    for (const t of site.faceTimes) expect(t.finishMinutes).toBeGreaterThan(t.roughMinutes * 2);
  });

  it("prices to the same cent as the costing engine", () => {
    const result = engine(e, site);
    expect(site.breaks).toEqual(result.breaks);
    expect(site.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("the heat treat minimum binds at one and five parts and not at twenty-five", () => {
    const [one, five, many] = site.breaks;
    expect(one?.finishingCents).toBe(e.finishingLotChargeCents);
    expect(five?.finishingCents).toBe(e.finishingLotChargeCents);
    expect(many?.finishingCents).toBe(e.finishingPerPartCents * 25);
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(many?.materialCents).toBeGreaterThan(e.materialMinimumCents);
  });

  it("prices twice the grind stock to the same cent as the costing engine, and higher", () => {
    const v = doubleStockVariant(e);
    const thick = priceGrindingExample(v);
    expect(thick.breaks).toEqual(engine(v, thick).breaks);
    for (const t of thick.faceTimes) {
      expect(t.roughPasses).toBe(18);
      expect(t.finishPasses).toBe(10);
    }
    expect(thick.grinderMinutes).toBeGreaterThan(site.grinderMinutes);
    thick.breaks.forEach((b, i) => {
      expect(b.runCents).toBeGreaterThan(site.breaks[i]?.runCents ?? 0);
      expect(b.unitPriceCents).toBeGreaterThan(site.breaks[i]?.unitPriceCents ?? 0);
    });
  });

  it("the app's tolerance check reads the thickness callout as precision, the grinding band", () => {
    const read = readTolerances(THICKNESS_CALLOUT);
    expect(read.tightest?.band).toBe("precision");
    expect(read.tightest?.zoneIn).toBeCloseTo(0.0004, 10);
    expect(BAND_ADVICE.precision).toMatch(/grinding/);
  });
});
