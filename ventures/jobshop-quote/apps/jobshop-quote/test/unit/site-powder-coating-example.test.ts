// The marketing site's /how-to-quote-powder-coating guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/powder-coating-example.ts). This test
// runs the same made-up coating job through the real costing engine, in both colours (customer-supplied
// parts with no material line, typed operation times, the colour change and oven warm-up as setups,
// powder and caps as extras, recoats as fallout), so the page cannot drift from what the app would
// quote. The area, powder and station times are the estimator's own arithmetic, which the app does not
// compute; they are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  COVERAGE_FT2_PER_LB_AT_1_MIL,
  EXAMPLE,
  panelAreaIn2,
  pricePowderCoatingExample,
} from "../../../jobshop-site/src/site/powder-coating-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's powder coating guide example", () => {
  const site = pricePowderCoatingExample(e);

  it("works out the area, powder and times by the formulas the page prints", () => {
    expect(site.areaIn2).toBe(panelAreaIn2(e.panel));
    expect(site.coverageFt2PerLb).toBeCloseTo(
      COVERAGE_FT2_PER_LB_AT_1_MIL / (e.specificGravity * e.filmMils),
      12,
    );
    expect(site.appliedLb).toBeCloseTo(site.areaFt2 / site.coverageFt2PerLb, 12);
    for (const c of site.colours) {
      const reclaimed = site.oversprayLb * (c.colour.reclaimBps / 10_000);
      expect(c.powderLbPerPart).toBeCloseTo(site.appliedLb + site.oversprayLb - reclaimed, 12);
      expect(c.powderCents).toBe(Math.round(c.powderCentsExact));
    }
    for (const [exact, typed] of [
      [site.sprayMinutesExact, site.sprayMinutes],
      [site.cureMinutesExact, site.cureMinutes],
      [site.washMinutesExact, site.washMinutes],
    ] as const) {
      expect(typed).toBeGreaterThanOrEqual(exact);
      expect(typed - exact).toBeLessThan(0.01);
    }
  });

  it("prices both colours to the same cent as the costing engine", () => {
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
    expect(site.colours).toHaveLength(2);
    for (const c of site.colours) {
      const inputs: CostInputs = {
        quantities: e.quantities,
        // The customer's own parts: no material line, never priced as if material were forgotten.
        customerSuppliedMaterial: true,
        material: null,
        operations: c.operations.map((o) => ({
          machineId: ids[o.machine] as string,
          label: o.label,
          setupMinutes: o.setupMinutes,
          cycleMinutesPerPart: o.cycleMinutesPerPart,
        })),
        falloutBps: e.falloutBps,
        finishing: [],
        extras: [
          { label: "Powder", perPartCents: c.powderCents, lotCents: 0 },
          { label: "Masking caps", perPartCents: site.capsCents, lotCents: 0 },
        ],
      };
      const outcome = computeCost(card, inputs);
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
      expect(c.breaks).toEqual(outcome.result.breaks);
    }
  });
});
