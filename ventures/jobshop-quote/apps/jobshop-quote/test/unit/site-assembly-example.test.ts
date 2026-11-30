// The marketing site's /how-to-quote-assembly guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/assembly-example.ts). This test runs every
// line of the same made-up idler assembly through the real costing engine (each made part on its own
// line at quantity per assembly × assemblies, with a precut per_stock blank and an outside finish; the
// assembly line with no material of its own, the bought parts and packaging as extras, bench
// operations), so the page cannot drift from what the app would quote. The bought-parts allowance and
// the build time are the estimator's own arithmetic, which the app does not compute; they are checked
// here against the formulas the page prints.
import { type CostInputs, computeCost, costInputsSchema, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { EXAMPLE, priceAssemblyExample } from "../../../jobshop-site/src/site/assembly-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's assembly guide example", () => {
  const site = priceAssemblyExample(e);

  it("works out the bought parts and the build time by the formulas the page prints", () => {
    const exact = e.bought.reduce((s, b) => s + b.perAssembly * b.pieceCents, 0);
    expect(site.boughtNoLossCents).toBe(exact);
    expect(site.boughtCents).toBe(Math.round(exact * (1 + e.boughtLossBps / 10_000)));
    const seconds = e.build.reduce((s, b) => s + b.count * b.secondsEach, 0);
    expect(site.buildSecondsTotal).toBe(seconds);
    expect(site.buildMinutes).toBeGreaterThanOrEqual(seconds / 60);
    expect(site.buildMinutes - seconds / 60).toBeLessThan(0.01);
    // Each made part is quoted at its quantity per assembly × the assemblies.
    for (const [i, m] of e.made.entries())
      expect(site.lines[i]?.quantities).toEqual(e.quantities.map((q) => q * m.perAssembly));
  });

  it("rolls the lines up to the same totals it prints", () => {
    for (const [i, r] of site.rollUps.entries()) {
      const total = site.lines.reduce((s, l) => s + (l.breaks[i]?.totalCents ?? 0), 0);
      expect(r.totalCents).toBe(total);
      // The lines' totals are each price × its quantity, so the per-assembly price times the
      // assemblies is the order total.
      expect(r.perAssemblyCents * r.assemblies).toBe(r.totalCents);
    }
  });

  it("prices every line to the same cent as the costing engine", () => {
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
      materials: e.made.map((m, i) => ({
        id: `mat${i}`,
        name: m.materialName,
        pricingBasis: "per_stock",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: m.stockPriceCents,
        stockDescription: m.stockDescription,
        scrapBps: 0,
        minChargeCents: 0,
      })),
      finishingOps: e.made.map((m, i) => ({
        id: `fin${i}`,
        name: m.finish.name,
        perPartCents: m.finish.perPartCents,
        lotChargeCents: m.finish.lotChargeCents,
        outsideService: true,
      })),
    };
    expect(site.lines).toHaveLength(e.made.length + 1);
    for (const [i, line] of site.lines.entries()) {
      const isMade = i < e.made.length;
      const inputs: CostInputs = costInputsSchema.parse({
        quantities: line.quantities,
        // The assembly line has no stock of its own: the app's no-material choice.
        customerSuppliedMaterial: !isMade,
        material: isMade ? { materialId: `mat${i}`, blank: null, partsPerStock: 1 } : null,
        operations: line.operations.map((o) => ({
          machineId: ids[o.machine] as string,
          label: o.label,
          setupMinutes: o.setupMinutes,
          cycleMinutesPerPart: o.cycleMinutesPerPart,
        })),
        falloutBps: 0,
        finishing: isMade ? [{ opId: `fin${i}` }] : [],
        extras: line.extras,
      });
      const outcome = computeCost(card, inputs);
      if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
      expect(line.breaks).toEqual(outcome.result.breaks);
    }
  });
});
