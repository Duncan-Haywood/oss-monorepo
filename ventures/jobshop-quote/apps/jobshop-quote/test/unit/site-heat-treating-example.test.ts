// The marketing site's /how-to-quote-heat-treating guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/heat-treating-example.ts). This test
// runs the same made-up heat treating job through the real costing engine (customer-supplied parts with
// no material line, typed furnace shares, the recipe, temper set-up and first-piece check as setups,
// the bag as an extra, re-treats as fallout, the line minimum as the lot charge), so the page cannot
// drift from what the app would quote. The weight, parts per load and furnace cycles are the
// estimator's own arithmetic, which the app does not compute; they are checked here against the
// formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  priceHeatTreatingExample,
  STEEL_LB_PER_IN3,
} from "../../../jobshop-site/src/site/heat-treating-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's heat treating guide example", () => {
  const site = priceHeatTreatingExample(e);

  it("works out the weight, loads and shares by the formulas the page prints", () => {
    const vol = Math.PI * (e.shaft.diameterIn / 2) ** 2 * e.shaft.lengthIn;
    expect(site.weightLb).toBeCloseTo(vol * STEEL_LB_PER_IN3, 12);
    for (const [f, c] of [
      [e.harden, site.harden],
      [e.temper, site.temper],
    ] as const) {
      expect(c.partsPerLoad).toBe(
        Math.min(Math.floor(f.maxLoadLb / site.weightLb), f.spotsPerLoad),
      );
      expect(c.shareMinutes).toBeGreaterThanOrEqual(c.cycleMinutes / c.partsPerLoad);
      expect(c.shareMinutes - c.cycleMinutes / c.partsPerLoad).toBeLessThan(0.01);
    }
  });

  it("prices every break to the same cent as the costing engine", () => {
    const card: RateCard = {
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
      materials: [],
      finishingOps: [],
    };
    const inputs: CostInputs = {
      quantities: e.quantities,
      // The customer's own parts: no material line, never priced as if material were forgotten.
      customerSuppliedMaterial: true,
      material: null,
      operations: site.operations.map((o) => ({
        machineId: ids[o.machine] as string,
        label: o.label,
        setupMinutes: o.setupMinutes,
        cycleMinutesPerPart: o.cycleMinutesPerPart,
      })),
      falloutBps: e.falloutBps,
      finishing: [],
      extras: [{ label: "Rust preventive and bag", perPartCents: e.bagCents, lotCents: 0 }],
    };
    const outcome = computeCost(card, inputs);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
    expect(site.breaks).toEqual(outcome.result.breaks);
    // The page says the lot charge binds at the smallest break only.
    expect(outcome.result.breaks.map((b) => b.minimumAdjustmentCents > 0)).toEqual([
      true,
      false,
      false,
    ]);
  });
});
