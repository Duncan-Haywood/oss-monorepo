// The marketing site's /how-to-quote-hardware-insertion guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/hardware-example.ts). This test runs
// the same made-up chassis panel through the real costing engine (sheets bought whole, typed operation
// times, the pressed hardware, a box of non-stock standoffs and a screw kit as extras, an outside
// conversion coat), so the page cannot drift from what the app would quote. The hardware allowance and
// the press time per pass are the estimator's own arithmetic, which the app does not compute; they are
// checked here against the formulas the page prints.
import { type CostInputs, computeCost, costInputsSchema, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type HardwareExample,
  priceHardwareExample,
} from "../../../jobshop-site/src/site/hardware-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's hardware insertion guide example", () => {
  const site = priceHardwareExample(e);

  it("works out the hardware and the press time by the formulas the page prints", () => {
    // Stocked items: Σ count × price, plus the loss allowance, rounded to the cent.
    expect(site.stockedNoLossCents).toBe(8 * 12 + 4 * 18);
    expect(site.stockedHardwareCents).toBe(Math.round((8 * 12 + 4 * 18) * 1.03));
    expect(site.kitCents).toBe(4 * 5 + 8);
    // The standoff box covers the largest quantity with its allowance.
    expect(site.boxes).toEqual([
      {
        description: "M3 × 12 self-clinching standoff",
        boxOf: 500,
        boxCents: 32_500,
        piecesAtLargest: Math.ceil(2 * 200 * 1.03),
      },
    ]);
    // One pass per hardware type: handling, then each insert.
    const exact = site.passes.reduce((s, p) => s + p.minutes, 0);
    expect(exact).toBeCloseTo(3 * 0.25 + (8 * 6 + 4 * 7 + 2 * 8) / 60, 12);
    expect(site.pressMinutes).toBeGreaterThanOrEqual(exact);
    expect(site.pressMinutes - exact).toBeLessThan(0.01);
    expect(site.pressSetupMinutes).toBe(3 * e.press.toolingMinutesPerType);
    // Every extra is a whole number of cents, as the quote line stores it.
    for (const x of site.extras) {
      expect(Number.isInteger(x.perPartCents)).toBe(true);
      expect(Number.isInteger(x.lotCents)).toBe(true);
    }
  });

  it("refuses a job that needs a second box rather than pricing one", () => {
    const big: HardwareExample = { ...e, quantities: [10, 300] };
    expect(() => priceHardwareExample(big)).toThrow(/more than one box/);
  });

  it("prices to the same cent as the costing engine", () => {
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
      materials: [
        {
          id: "al5052",
          name: e.materialName,
          pricingBasis: "per_stock",
          pricePerLbCents: null,
          densityLbPerIn3: null,
          stockPriceCents: e.sheetPriceCents,
          stockDescription: e.sheetDescription,
          scrapBps: 0,
          minChargeCents: 0,
        },
      ],
      finishingOps: [
        {
          id: "chromate",
          name: e.finishingName,
          perPartCents: e.finishingPerPartCents,
          lotChargeCents: e.finishingLotChargeCents,
          outsideService: true,
        },
      ],
    };
    const inputs: CostInputs = costInputsSchema.parse({
      quantities: e.quantities,
      customerSuppliedMaterial: false,
      material: { materialId: "al5052", blank: null, partsPerStock: e.partsPerSheet },
      operations: site.operations.map((o) => ({
        machineId: ids[o.machine] as string,
        label: o.label,
        setupMinutes: o.setupMinutes,
        cycleMinutesPerPart: o.cycleMinutesPerPart,
      })),
      falloutBps: e.falloutBps,
      finishing: [{ opId: "chromate" }],
      extras: site.extras,
    });
    const outcome = computeCost(card, inputs);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
    expect(site.breaks).toEqual(outcome.result.breaks);
  });
});
