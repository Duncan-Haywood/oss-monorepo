// The marketing site's /how-to-quote-metal-stamping guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/stamping-example.ts, through
// rush-example.ts's priceLine). This test runs the same made-up stamped bracket through the real
// costing engine (coil steel by the pound on a pitch × strip-width blank, coil ends as the material's
// scrap and its minimum charge, the die set as a setup-only operation, the press run at 1 ÷ strokes a
// minute, a tumbler, outside zinc plating with its lot charge, setup strips as fallout), with the die
// left out and with it spread over the forecast as an extra per part, so the page cannot drift from
// what the app would quote. The strip layout is the estimator's own arithmetic, which the app does not
// compute; it is checked here against the formula the page prints.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import type { LineSpec } from "../../../jobshop-site/src/site/rush-example";
import {
  EXAMPLE,
  priceStampingExample,
  STEEL_LB_PER_IN3,
} from "../../../jobshop-site/src/site/stamping-example";

function engine(s: LineSpec) {
  const card: RateCard = {
    laborMarkupBps: s.laborMarkupBps,
    materialMarkupBps: s.materialMarkupBps,
    outsideServiceMarkupBps: s.outsideServiceMarkupBps,
    minimumLineCents: s.minimumLineCents,
    machines: s.machines.map((m, i) => ({
      id: `m${i}`,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: [
      {
        id: "coil",
        name: s.materialName,
        pricingBasis: "per_lb",
        pricePerLbCents: s.pricePerLbCents,
        densityLbPerIn3: s.densityLbPerIn3,
        stockPriceCents: null,
        stockDescription: null,
        scrapBps: s.scrapBps,
        minChargeCents: s.materialMinChargeCents,
      },
    ],
    finishingOps: [
      {
        id: "zinc",
        name: s.finishing.name,
        perPartCents: s.finishing.perPartCents,
        lotChargeCents: s.finishing.lotChargeCents,
        outsideService: true,
      },
    ],
  };
  const inputs: CostInputs = {
    quantities: s.quantities,
    customerSuppliedMaterial: false,
    material: { materialId: "coil", blank: { shape: "rect", ...s.blank }, partsPerStock: null },
    operations: s.operations.map((o) => ({
      machineId: `m${o.machine}`,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: s.falloutBps,
    finishing: [{ opId: "zinc" }],
    extras: s.extras,
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's metal stamping guide example", () => {
  const site = priceStampingExample(EXAMPLE);

  it("lays out the strip by the formula the page prints and uses it as the blank", () => {
    const { pitchIn, stripWidthIn } = site.chosen;
    expect(site.line.blank).toEqual({
      lengthIn: pitchIn,
      widthIn: stripWidthIn,
      thicknessIn: EXAMPLE.part.thicknessIn,
    });
    const result = engine(site.line);
    expect(result.blankWeightLb).toBeCloseTo(
      pitchIn * stripWidthIn * EXAMPLE.part.thicknessIn * STEEL_LB_PER_IN3,
      12,
    );
  });

  it("prices every break to the same cent as the costing engine, die left out", () => {
    expect(site.breaks).toEqual(engine(site.line).breaks);
  });

  it("prices every break to the same cent as the costing engine, die spread over the forecast", () => {
    expect(site.dieBreaks).toEqual(engine(site.dieLine).breaks);
  });
});
