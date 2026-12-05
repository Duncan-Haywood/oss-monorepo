// The marketing site's /how-to-quote-tooling-and-nre guide prices a made-up part's fixture and form
// tool three ways with its own small copy of this app's arithmetic (apps/jobshop-site/src/site/
// rush-example.ts's priceLine): as a one-time NRE line, folded into the part's lot, and spread over the
// forecast. This test runs every line through the real costing engine, so the page's figures cannot
// drift from what the app would quote for the same inputs.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { type LineSpec, priceLine } from "../../../jobshop-site/src/site/rush-example";
import {
  FORECAST,
  inLotLine,
  nreLine,
  PART,
  recovery,
  spreadLine,
  toolingQuote,
} from "../../../jobshop-site/src/site/tooling-example";

function engine(s: LineSpec, opts: { finish: boolean; customerMaterial: boolean }) {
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
    customerSuppliedMaterial: opts.customerMaterial,
    material: opts.customerMaterial
      ? null
      : { materialId: "al", blank: { shape: "rect", ...s.blank }, partsPerStock: null },
    operations: s.operations.map((o) => ({
      machineId: `m${o.machine}`,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: s.falloutBps,
    finishing: opts.finish ? [{ opId: "finish" }] : [],
    extras: s.extras,
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result.breaks;
}

const partLine = { finish: true, customerMaterial: false };

describe("the site's tooling and NRE guide example", () => {
  it("prices the part without tooling to the same cent as the engine", () => {
    expect(priceLine(PART)).toEqual(engine(PART, partLine));
  });
  it("prices the NRE line (quantity 1, no material, no finish) to the same cent as the engine", () => {
    const nre = nreLine();
    const site = priceLine(nre);
    expect(site).toEqual(engine(nre, { finish: false, customerMaterial: true }));
    // The line minimum does not set the tooling's price.
    expect(site[0]?.minimumAdjustmentCents).toBe(0);
  });
  it("prices the tooling folded into the lot to the same cent as the engine", () => {
    const line = inLotLine();
    expect(priceLine(line)).toEqual(engine(line, partLine));
  });
  it("prices the tooling spread over the forecast to the same cent as the engine", () => {
    const line = spreadLine();
    expect(priceLine(line)).toEqual(engine(line, partLine));
  });
  it("prices the lot-size line used for recovery to the same cent as the engine", () => {
    const lot = { ...PART, quantities: [FORECAST.lotSize] };
    for (const line of [lot, inLotLine(lot), spreadLine(lot)])
      expect(priceLine(line)).toEqual(engine(line, partLine));
  });

  it("tells the story the page tells", () => {
    const q = toolingQuote();
    // Folding the tooling into the lot charges all of it on every break: the in-lot line is dearer
    // than the part by more than the NRE line at every quantity (the extras' markup is the same).
    for (const r of q.rows) {
      expect(r.inLot.totalCents - r.part.totalCents).toBeGreaterThan(q.toolingCostCents);
      // Spreading adds the per-part extra and its markup only.
      expect(r.spread.unitPriceCents).toBeGreaterThan(r.part.unitPriceCents);
      expect(r.spread.unitPriceCents).toBeLessThan(r.inLot.unitPriceCents);
    }
    // The spread recovers the tooling only once the forecast ships.
    const rec = recovery();
    const lotsInForecast = FORECAST.annualParts / FORECAST.lotSize;
    const first = rec[0];
    const atForecast = rec[lotsInForecast - 1];
    if (!first || !atForecast) throw new Error("recovery rows");
    expect(first.spreadCents).toBeLessThan(q.nre.totalCents);
    expect(atForecast.spreadCents).toBeGreaterThanOrEqual(q.nre.totalCents);
    // Left on a repeat order, the in-lot tooling is charged again every time.
    expect(atForecast.inLotCents).toBeGreaterThan(3 * q.nre.totalCents);
  });
});
