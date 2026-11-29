// The marketing site's /how-to-quote-sinker-edm guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/sinker-edm-example.ts). This test runs the
// same made-up mold insert through the real costing engine (a P20 block by the pound with a supplier
// minimum, typed operation times, the sinker's setup at its own setup rate and its burn time at the
// lower hourly rate, graphite and consumables as extras, an outside polish), and again with the burn
// time at the attended rate, so the page cannot drift from what the app would quote. The burn,
// electrode-change and electrode-set figures are the estimator's own arithmetic, which the app does
// not compute; they are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  attendedRateVariant,
  EXAMPLE,
  priceSinkerEdmExample,
  type SinkerEdmExample,
  type SinkerResult,
} from "../../../jobshop-site/src/site/sinker-edm-example";

function engine(e: SinkerEdmExample, site: SinkerResult) {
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
        id: "p20",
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
        id: "polish",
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
      materialId: "p20",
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
    finishing: [{ opId: "polish" }],
    extras: site.extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's sinker EDM guide example", () => {
  const e = EXAMPLE;
  const site = priceSinkerEdmExample(e);

  it("times the roughing, the finishing and the electrode changes by the formulas the page prints", () => {
    expect(site.roughMinutesExact).toBeCloseTo((e.roughVolumeIn3 / e.roughIn3PerHour) * 60, 12);
    expect(site.roughMinutes).toBeGreaterThanOrEqual(site.roughMinutesExact);
    expect(site.roughMinutes - site.roughMinutesExact).toBeLessThan(0.01);
    expect(site.finishMinutesExact).toBeCloseTo((e.finishAreaIn2 / e.finishIn2PerHour) * 60, 12);
    expect(site.finishMinutes - site.finishMinutesExact).toBeLessThan(0.01);
    expect(site.changeMinutes).toBe(e.electrodesPerPart * e.changeMinutesPerElectrode);
    expect(site.burnMinutes).toBeCloseTo(
      site.roughMinutes + site.finishMinutes + site.changeMinutes,
      12,
    );
    expect(site.consumablesCents).toBe(
      Math.round((site.burnMinutes / 60) * e.consumablesPerBurnHourCents),
    );
  });

  it("splits one electrode set into a lot share and a per-part share that add up to a whole set", () => {
    expect(site.graphiteLotCents + site.graphitePerPartCents).toBe(e.graphitePerSetCents);
    expect(site.millSetupMinutes + site.millMinutesPerPart).toBeCloseTo(
      e.electrodeProgramMinutes + e.millMinutesPerSet,
      12,
    );
    // At the example's quantities the shares count exactly the sets the job burns.
    expect(site.setsCharged).toEqual(site.setsBurned);
    expect(site.setsBurned).toEqual([1, 2, 7]);
    // One part: exactly one set of graphite on the line.
    const one = site.extras.reduce((s, x) => s + x.perPartCents + x.lotCents, 0);
    expect(one - site.consumablesCents).toBe(e.graphitePerSetCents);
  });

  it("prices to the same cent as the costing engine", () => {
    const result = engine(e, site);
    expect(site.breaks).toEqual(result.breaks);
    expect(site.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("the material minimum binds at one part and not at five", () => {
    const [one, five] = site.breaks;
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(five?.materialCents).toBeGreaterThan(e.materialMinimumCents);
  });

  it("prices the attended-rate variant to the same cent as the costing engine, and higher", () => {
    const v = attendedRateVariant(e);
    const attended = priceSinkerEdmExample(v);
    expect(attended.breaks).toEqual(engine(v, attended).breaks);
    attended.breaks.forEach((b, i) => {
      expect(b.setupCents).toBe(site.breaks[i]?.setupCents);
      expect(b.runCents).toBeGreaterThan(site.breaks[i]?.runCents ?? 0);
    });
  });
});
