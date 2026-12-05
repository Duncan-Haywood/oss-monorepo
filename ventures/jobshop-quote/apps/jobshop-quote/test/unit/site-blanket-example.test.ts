// The marketing site's /how-to-quote-a-blanket-order guide prints the CNC guide's made-up bracket
// priced as a year of releases, priced by the site's small copy of this app's arithmetic
// (apps/jobshop-site/src/site/blanket-example.ts on ./rush-example's priceLine). This test runs the
// release line, the run-once-and-hold line and the plain yearly line through the real costing engine
// (packing, carrying and storage as per-lot extras), so the page cannot drift from what the app would
// quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  BLANKET,
  compareBlanket,
  holdLine,
  releaseLine,
} from "../../../jobshop-site/src/site/blanket-example";
import { type LineSpec, normalLine, priceLine } from "../../../jobshop-site/src/site/rush-example";

function engine(s: LineSpec) {
  const ids = s.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: s.laborMarkupBps,
    materialMarkupBps: s.materialMarkupBps,
    outsideServiceMarkupBps: s.outsideServiceMarkupBps,
    minimumLineCents: s.minimumLineCents,
    machines: s.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: [
      {
        id: "al",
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
        id: "finish",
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
    material: { materialId: "al", blank: { shape: "rect", ...s.blank }, partsPerStock: null },
    operations: s.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: s.falloutBps,
    finishing: [{ opId: "finish" }],
    extras: s.extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result.breaks;
}

describe("the site's blanket order guide example", () => {
  it("prices one release to the same cent as the engine", () => {
    expect(priceLine(releaseLine())).toEqual(engine(releaseLine()));
  });

  it("prices the run-once-and-hold line to the same cent as the engine", () => {
    expect(priceLine(holdLine())).toEqual(engine(holdLine()));
  });

  it("prices the plain yearly line, and the holding cost's stock, to the same cent as the engine", () => {
    const plain = { ...normalLine(), quantities: [BLANKET.annualParts], extras: [] };
    const [e] = engine(plain);
    const c = compareBlanket();
    expect(c.mistake).toEqual(e);
    expect(c.holding.stockCostCents).toBe(e?.costCents);
  });
});
