// The marketing site's /how-to-quote-chem-film guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/chem-film-example.ts). This test runs the
// same made-up chem film job through the real costing engine (customer-supplied parts with no material
// line, typed station shares per part for racking, the line and unracking, the bath check and the
// first-piece check as setups, chemistry per part and the certificate per lot as extras, parts re-run as
// fallout, the line minimum as the lot charge), with a longer and a shorter dip, so the page cannot drift
// from what the app would quote. The area, load, load count and per-rack check are the estimator's own
// arithmetic, which the app does not compute; they are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  priceChemFilmExample,
} from "../../../jobshop-site/src/site/chem-film-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's chem film guide example", () => {
  const site = priceChemFilmExample(e);

  it("works out the load by the formulas the page prints", () => {
    expect(site.partsPerLoad).toBe(e.partsPerRack * e.racksPerLoad);
    for (const v of site.variants) {
      expect(v.lineMinutes).toBeGreaterThanOrEqual(v.cycleMinutes / site.partsPerLoad);
      for (const l of v.loads) expect(l.loads).toBe(Math.ceil(l.starts / site.partsPerLoad));
      for (const k of v.racks) expect(k.racks).toBe(Math.ceil(k.quantity / e.partsPerRack));
    }
  });

  it("prices every break of both variants to the same cent as the costing engine", () => {
    expect(site.variants).toHaveLength(2);
    for (const v of site.variants) {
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
        finishingOps: v.finishing.map((f, i) => ({
          id: `f${i}`,
          name: f.label,
          perPartCents: f.perPartCents,
          lotChargeCents: f.lotChargeCents,
          outsideService: f.outsideService,
        })),
      };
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
        finishing: v.finishing.map((_, i) => ({ opId: `f${i}` })),
        extras: v.extras.map((x) => ({
          label: x.label,
          perPartCents: x.perPartCents,
          lotCents: x.lotCents,
        })),
      };
      const outcome = computeCost(card, inputs);
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
      expect(v.breaks).toEqual(outcome.result.breaks);
    }
  });
});
