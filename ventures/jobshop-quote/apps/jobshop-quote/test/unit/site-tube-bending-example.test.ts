// The marketing site's /how-to-quote-tube-bending guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/tube-bending-example.ts). This test runs the
// same made-up bent frame through the real costing engine (round tube priced by the foot, bought in
// 20 ft sticks with the clamp grip and saw kerf as the row's cut allowance, whole sticks charged; typed
// operation times; fallout; an outside electropolish), and again with the tube charged by the length
// used, so the page cannot drift from what the app would quote. The centerline length and the bender's
// cycle are the estimator's own arithmetic, which the app does not compute; they are checked here
// against the formulas the page prints.
import { barStockUse, type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  arcLengthIn,
  bendGainIn,
  EXAMPLE,
  partsPerStick,
  priceTubeBendingExample,
} from "../../../jobshop-site/src/site/tube-bending-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

function card(sticks: boolean): RateCard {
  return {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: [
      {
        id: "tube",
        name: e.materialName,
        pricingBasis: "per_ft",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: null,
        stockDescription: e.tube.description,
        pricePerFootCents: e.pricePerFootCents,
        cutAllowanceIn: e.gripIn + e.kerfIn,
        barLengthIn: sticks ? e.stickLengthIn : null,
        barRemnantIn: sticks ? e.stickRemnantIn : null,
        scrapBps: 0,
        minChargeCents: 0,
      },
    ],
    finishingOps: [
      {
        id: "electropolish",
        name: e.finishingName,
        perPartCents: e.finishingPerPartCents,
        lotChargeCents: e.finishingLotChargeCents,
        outsideService: true,
      },
    ],
  };
}

describe("the site's tube bending guide example", () => {
  const site = priceTubeBendingExample(e);
  const inputs: CostInputs = {
    quantities: e.quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "tube",
      blank: { shape: "round", diameterIn: e.tube.odIn, lengthIn: site.blankLengthIn },
      partsPerStock: null,
    },
    operations: site.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [{ opId: "electropolish" }],
    extras: [],
  };

  it("develops the centerline by the formulas the page prints", () => {
    expect(arcLengthIn(2, 90)).toBeCloseTo(Math.PI, 12);
    // 90°: 2 × CLR × tan 45° − CLR × π/2 = CLR × (2 − π/2).
    expect(bendGainIn(2, 90)).toBeCloseTo(2 * (2 - Math.PI / 2), 12);
    // 45°: much smaller, and never negative.
    expect(bendGainIn(2, 45)).toBeCloseTo(4 * Math.tan(Math.PI / 8) - Math.PI / 2, 12);
    expect(bendGainIn(2, 45)).toBeGreaterThan(0);
    const gains = site.gainsIn.reduce((s, g) => s + g, 0);
    expect(site.centerlineExactIn).toBeCloseTo(site.legsTotalIn - gains, 12);
    expect(site.blankLengthIn).toBeGreaterThanOrEqual(site.centerlineExactIn);
    expect(site.blankLengthIn - site.centerlineExactIn).toBeLessThan(0.01);
    const bendExact = e.bender.loadMinutesPerPart + (e.bends.length * e.bender.secondsPerBend) / 60;
    expect(site.bendMinutesExact).toBeCloseTo(bendExact, 12);
    expect(site.bendMinutes).toBeGreaterThanOrEqual(site.bendMinutesExact);
    expect(site.bendMinutes - site.bendMinutesExact).toBeLessThan(0.01);
  });

  it("counts parts per stick the way the engine does", () => {
    const use = barStockUse(card(true).materials[0] as never, site.blankLengthIn);
    expect(site.cutLengthIn).toBe(use.cutLengthIn);
    expect(site.partsPerStick).toBe(use.partsPerBar);
    expect(partsPerStick(240, 0, 77.875, 2.125)).toBe(3); // exact fit, no float loss
  });

  it("prices whole sticks to the same cent as the costing engine", () => {
    const outcome = computeCost(card(true), inputs);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
    expect(site.breaks).toEqual(outcome.result.breaks);
  });

  it("prices the length used to the same cent as the costing engine", () => {
    const outcome = computeCost(card(false), inputs);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
    expect(site.lengthUsedBreaks).toEqual(outcome.result.breaks);
  });
});
