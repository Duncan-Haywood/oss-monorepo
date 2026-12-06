// The marketing site's /how-to-quote-passivation guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/passivation-example.ts). This test runs the
// same made-up stainless passivation job through the real costing engine (customer-supplied parts with no
// material line, typed station shares per part, the bath check and the verification test as setups,
// chemistry per part and the certificate per lot as extras, the lab test as an outside finishing
// operation with its lot charge, parts that come back as fallout, the line minimum as the lot charge),
// in citric and in nitric, so the page cannot drift from what the app would quote. The area, weight,
// basket, trip and trip count are the estimator's own arithmetic, which the app does not compute; they
// are checked here against the formulas the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  pricePassivationExample,
} from "../../../jobshop-site/src/site/passivation-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's passivation guide example", () => {
  const site = pricePassivationExample(e);

  it("works out the basket and trip by the formulas the page prints", () => {
    expect(site.partsPerBasket).toBe(
      Math.min(Math.floor(e.basket.maxLb / site.weightLbPerPart), e.basket.spots),
    );
    expect(site.partsPerLoad).toBe(site.partsPerBasket * e.basketsPerLoad);
    for (const v of site.variants) {
      expect(v.lineMinutes).toBeGreaterThanOrEqual(v.cycleMinutes / site.partsPerLoad);
      for (const l of v.loads) expect(l.loads).toBe(Math.ceil(l.starts / site.partsPerLoad));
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
