// The marketing site's /how-to-quote-anodizing guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/anodizing-example.ts). This test runs the
// same made-up anodizing job through the real costing engine (customer-supplied parts with no material
// line, typed station shares, the bath check, colour check and first-piece check as setups, plugs,
// power, chemistry and dye as extras, strip-and-redo as fallout, the line minimum as the lot charge),
// in clear and in black, so the page cannot drift from what the app would quote. The area, amps, parts
// per load and load count are the estimator's own arithmetic, which the app does not compute; they are
// checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { EXAMPLE, priceAnodizingExample } from "../../../jobshop-site/src/site/anodizing-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's anodizing guide example", () => {
  const site = priceAnodizingExample(e);

  it("works out the area, amps and parts per load by the formulas the page prints", () => {
    const { lengthIn: l, widthIn: w, heightIn: h } = e.block;
    expect(site.areaIn2).toBeCloseTo(2 * (l * w + l * h + w * h), 12);
    expect(site.ampsPerPart).toBeCloseTo((site.areaIn2 / 144) * e.currentDensityAsf, 12);
    expect(site.partsPerLoad).toBe(
      Math.min(Math.floor(e.rectifierAmps / site.ampsPerPart), e.rackSpotsPerLoad),
    );
    expect(site.lineMinutes).toBeGreaterThanOrEqual(e.line.loadCycleMinutes / site.partsPerLoad);
    for (const l of site.loads) expect(l.loads).toBe(Math.ceil(l.starts / site.partsPerLoad));
  });

  it("prices every break of both finishes to the same cent as the costing engine", () => {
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
    expect(site.finishes).toHaveLength(2);
    for (const f of site.finishes) {
      const inputs: CostInputs = {
        quantities: e.quantities,
        // The customer's own parts: no material line, never priced as if material were forgotten.
        customerSuppliedMaterial: true,
        material: null,
        operations: f.operations.map((o) => ({
          machineId: ids[o.machine] as string,
          label: o.label,
          setupMinutes: o.setupMinutes,
          cycleMinutesPerPart: o.cycleMinutesPerPart,
        })),
        falloutBps: e.falloutBps,
        finishing: [],
        extras: f.extras.map((x) => ({
          label: x.label,
          perPartCents: x.perPartCents,
          lotCents: 0,
        })),
      };
      const outcome = computeCost(card, inputs);
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
      expect(f.breaks).toEqual(outcome.result.breaks);
    }
  });
});
