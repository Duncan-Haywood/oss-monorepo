// The marketing site's /how-to-quote-wire-edm guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/wire-edm-example.ts). This test runs the
// same made-up die insert through the real costing engine (a D2 blank by the pound with a supplier
// minimum, typed operation times, the wire EDM's setups at its own setup rate and its burn time at
// the lower hourly rate, consumables as an extra, an outside heat treat), and again with the burn
// time at the attended rate, so the page cannot drift from what the app would quote. The cut, skim
// and threading times are the estimator's own arithmetic, which the app does not compute; they are
// checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  attendedRateVariant,
  cutLengthIn,
  type EdmResult,
  EXAMPLE,
  priceWireEdmExample,
  type WireEdmExample,
} from "../../../jobshop-site/src/site/wire-edm-example";

function engine(e: WireEdmExample, site: EdmResult) {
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
        id: "d2",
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
      materialId: "d2",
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
    extras: [
      { label: "Wire, filters and resin", perPartCents: site.consumablesCents, lotCents: 0 },
    ],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's wire EDM guide example", () => {
  const e = EXAMPLE;
  const site = priceWireEdmExample(e);

  it("times the cut, the skims and the threading by the formulas the page prints", () => {
    expect(site.cutLengthIn).toBeCloseTo(5.8 + 11.4 + 2 * 0.3, 12);
    expect(cutLengthIn({ profiles: [{ label: "a", lengthIn: 4 }], leadInIn: 0.5 })).toBe(4.5);
    expect(site.cutAreaIn2).toBeCloseTo(site.cutLengthIn * e.thicknessIn, 12);
    expect(site.roughMinutesExact).toBeCloseTo((site.cutAreaIn2 / e.roughIn2PerHour) * 60, 12);
    expect(site.roughMinutes).toBeGreaterThanOrEqual(site.roughMinutesExact);
    expect(site.roughMinutes - site.roughMinutesExact).toBeLessThan(0.01);
    expect(site.skimMinutesExact).toBeCloseTo(
      (e.skimPasses * site.cutLengthIn) / e.skimInPerMin,
      12,
    );
    expect(site.skimMinutes - site.skimMinutesExact).toBeLessThan(0.01);
    expect(site.threadMinutes).toBe(e.profiles.length * e.threadMinutesPerStart);
    expect(site.consumablesCents).toBe(
      Math.round((site.burnMinutes / 60) * e.consumablesPerBurnHourCents),
    );
  });

  it("prices to the same cent as the costing engine", () => {
    const result = engine(e, site);
    expect(site.breaks).toEqual(result.breaks);
    expect(site.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("the material minimum binds at one part and not at four", () => {
    const [one, four] = site.breaks;
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(four?.materialCents).toBeGreaterThan(e.materialMinimumCents);
  });

  it("prices the attended-rate variant to the same cent as the costing engine, and higher", () => {
    const v = attendedRateVariant(e);
    const attended = priceWireEdmExample(v);
    expect(attended.breaks).toEqual(engine(v, attended).breaks);
    attended.breaks.forEach((b, i) => {
      expect(b.setupCents).toBe(site.breaks[i]?.setupCents);
      expect(b.runCents).toBeGreaterThan(site.breaks[i]?.runCents ?? 0);
    });
  });
});
