// The marketing site's /how-to-quote-saw-cutting guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/saw-cutting-example.ts). This test runs the
// same made-up spacer blanks through the real costing engine (bar by the foot with a cut allowance and a
// scrap allowance, a material minimum, one saw operation with a setup, a line minimum), so the page
// cannot drift from what the app would quote. The saw time is the estimator's own arithmetic, which the
// app does not compute; it is checked here against the formulas the page prints.
import { barStockUse, type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  flatCoversUpTo,
  priceSawCuttingExample,
  type SawCuttingExample,
} from "../../../jobshop-site/src/site/saw-cutting-example";

function card(e: SawCuttingExample): RateCard {
  return {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: 0,
    minimumLineCents: e.minimumLineCents,
    machines: [
      { id: "saw", name: e.saw.name, hourlyRateCents: e.saw.hourlyRateCents, setupRateCents: null },
    ],
    materials: [
      {
        id: "1018",
        name: e.materialName,
        pricingBasis: "per_ft",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: null,
        stockDescription: null,
        pricePerFootCents: e.pricePerFootCents,
        pricePerCwtCents: null,
        pricePerMetreCents: null,
        cutAllowanceIn: e.cutAllowanceIn,
        barLengthIn: null,
        barRemnantIn: null,
        scrapBps: e.scrapBps,
        minChargeCents: e.materialMinimumCents,
      },
    ],
    finishingOps: [],
  };
}

function engine(e: SawCuttingExample, quantities = e.quantities) {
  const r = priceSawCuttingExample(e);
  const inputs: CostInputs = {
    quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "1018",
      blank: { shape: "round", diameterIn: e.barDiameterIn, lengthIn: e.blankLengthIn },
      partsPerStock: null,
    },
    operations: [
      {
        machineId: "saw",
        label: r.operation.label,
        setupMinutes: r.operation.setupMinutes,
        cycleMinutesPerPart: r.operation.cycleMinutesPerPart,
      },
    ],
    falloutBps: 0,
    finishing: [],
    extras: [],
  };
  const outcome = computeCost(card(e), inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's saw cutting guide example", () => {
  const e = EXAMPLE;
  const r = priceSawCuttingExample(e);

  it("times the cut by the formulas the page prints", () => {
    // π × 0.75² = 1.767 sq in ÷ 2 sq in/min = 0.884 min; (144 − 4) ÷ 2.875 = 48 pieces a bar;
    // 3 min ÷ 48 = 0.0625; 0.884 + 0.25 + 0.0625 = 1.196 → 1.20 min.
    expect(r.time.areaSqIn).toBeCloseTo(1.76715, 5);
    expect(r.time.cutMinutes).toBeCloseTo(0.88357, 5);
    expect(r.time.piecesPerBar).toBe(48);
    expect(r.time.barLoadShareMinutes).toBe(0.0625);
    expect(r.time.minutes).toBe(1.2);
    expect(r.cutLengthIn).toBe(2.875);
    // The engine's own bar arithmetic gives the same pieces a bar for the same bar and remnant.
    expect(
      barStockUse(
        {
          cutAllowanceIn: e.cutAllowanceIn,
          barLengthIn: e.barLengthIn,
          barRemnantIn: e.barRemnantIn,
        },
        e.blankLengthIn,
      ).partsPerBar,
    ).toBe(48);
  });

  it("prices every break to the same cent as the costing engine", () => {
    const result = engine(e);
    expect(r.breaks).toEqual(result.breaks);
    for (const b of result.breaks) expect(b.unitPriceMills).toBeUndefined();
    const [small, mid, large] = r.breaks;
    expect(small?.minimumAdjustmentCents).toBeGreaterThan(0);
    expect(small?.materialCents).toBe(e.materialMinimumCents);
    expect(mid?.minimumAdjustmentCents).toBe(0);
    expect(large?.unitPriceCents).toBeLessThan(mid?.unitPriceCents ?? 0);
  });

  it("the diameter table: cut time grows with the area, and the flat charge covers only small bar", () => {
    const rows = r.diameters;
    expect(rows.map((x) => x.minutesPerCut)).toEqual([0.65, 1.14, 1.83, 6.54, 14.39, 25.39]);
    expect(rows.map((x) => x.costPerCutCents)).toEqual([70, 124, 198, 709, 1559, 2751]);
    expect(flatCoversUpTo(e)).toBe(2);
    // The 1.5 in row is the worked example without the bar-load share.
    expect(rows[1]?.minutesPerCut).toBe(upTo(r.time.cutMinutes + e.saw.indexMinutesPerCut));
  });
});

const upTo = (m: number) => Math.ceil(m * 100 - 1e-9) / 100;
