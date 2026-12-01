// The marketing site's /how-to-quote-plating guide prints a worked example priced by its own small copy
// of this app's arithmetic (apps/jobshop-site/src/site/plating-example.ts). This test runs the same
// made-up barrel zinc plating job through the real costing engine (customer-supplied parts with no
// material line, typed station shares per hundred, the bath check, first-piece check and oven loading as
// setups, zinc, power, chemistry and chromate as extras, rework and loss as fallout, the line minimum as
// the lot charge), as plated and baked, so the page cannot drift from what the app would quote. The
// area, weight, barrel load, plating time and load count are the estimator's own arithmetic, which the
// app does not compute; they are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  pricePlatingExample,
  zincInchesPerMinute,
} from "../../../jobshop-site/src/site/plating-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's plating guide example", () => {
  const site = pricePlatingExample(e);

  it("works out the barrel load and plating time by the formulas the page prints", () => {
    expect(site.unitsPerLoad).toBe(
      Math.min(
        Math.floor(e.barrelLoadLb / site.weightLbPerUnit),
        Math.floor(e.rectifierAmps / (site.areaFt2PerUnit * e.currentDensityAsf)),
      ),
    );
    expect(site.plateMinutes).toBe(
      Math.ceil(e.thicknessIn / zincInchesPerMinute(e.currentDensityAsf, e.cathodeEfficiency)),
    );
    expect(site.lineMinutes).toBeGreaterThanOrEqual(site.loadCycleMinutes / site.unitsPerLoad);
    for (const l of site.loads) expect(l.loads).toBe(Math.ceil(l.starts / site.unitsPerLoad));
  });

  it("prices every break of both variants to the same cent as the costing engine", () => {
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
    expect(site.variants).toHaveLength(2);
    for (const v of site.variants) {
      const inputs: CostInputs = {
        quantities: e.quantities,
        customerSuppliedMaterial: true,
        material: null,
        operations: v.operations.map((o) => ({
          machineId: ids[o.machine] as string,
          label: o.label,
          setupMinutes: o.setupMinutes,
          cycleMinutesPerPart: o.cycleMinutesPerPart,
        })),
        falloutBps: e.falloutBps,
        finishing: [],
        extras: site.extras.map((x) => ({
          label: x.label,
          perPartCents: x.perPartCents,
          lotCents: 0,
        })),
      };
      const outcome = computeCost(card, inputs);
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
      expect(v.breaks).toEqual(outcome.result.breaks);
    }
  });
});
