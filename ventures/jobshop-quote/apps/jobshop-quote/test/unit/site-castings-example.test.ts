// The marketing site's /how-to-quote-castings guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/castings-example.ts). This test runs the
// same made-up pump housing through the real costing engine three ways: customer-supplied castings with
// casting defects billed (shop fallout only), the same with expected casting rejects absorbed into the
// fallout, and machined from a 6061 plate blank the shop buys, so the page cannot drift from what the
// app would quote.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  absorbedFalloutBps,
  type CastOperation,
  EXAMPLE,
  priceCastingsExample,
} from "../../../jobshop-site/src/site/castings-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);
const site = priceCastingsExample(e);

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
      id: "plate",
      name: e.billet.name,
      pricingBasis: "per_lb",
      pricePerLbCents: e.billet.pricePerLbCents,
      densityLbPerIn3: e.billet.densityLbPerIn3,
      stockPriceCents: null,
      stockDescription: null,
      scrapBps: e.billet.scrapBps,
      minChargeCents: e.billet.minChargeCents,
    },
  ],
  finishingOps: [
    {
      id: "impreg",
      name: e.impregnation.name,
      perPartCents: e.impregnation.perPartCents,
      lotChargeCents: e.impregnation.lotChargeCents,
      outsideService: true,
    },
  ],
};

const ops = (list: CastOperation[]) =>
  list.map((o) => ({
    machineId: ids[o.machine] as string,
    label: o.label,
    setupMinutes: o.setupMinutes,
    cycleMinutesPerPart: o.cycleMinutesPerPart,
  }));

const castInputs = (falloutBps: number): CostInputs => ({
  quantities: e.quantities,
  customerSuppliedMaterial: true,
  material: null,
  operations: ops(e.operations),
  falloutBps,
  finishing: [{ opId: "impreg" }],
  extras: e.extras.map((x) => ({ label: x.label, perPartCents: 0, lotCents: x.lotCents })),
});

const billetInputs: CostInputs = {
  quantities: e.quantities,
  customerSuppliedMaterial: false,
  material: {
    materialId: "plate",
    blank: { shape: "rect", ...e.billet.blank },
    partsPerStock: null,
  },
  operations: ops(e.billetOperations),
  falloutBps: e.shopFalloutBps,
  finishing: [],
  extras: [],
};

function engine(inputs: CostInputs) {
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's castings guide example", () => {
  it("prices customer-supplied castings, defects billed, to the cent of the engine", () => {
    const r = engine(castInputs(e.shopFalloutBps));
    expect(site.billed).toEqual(r.breaks);
    expect(site.billed.every((b) => b.materialCents === 0)).toBe(true);
  });

  it("prices customer-supplied castings, rejects absorbed, to the cent of the engine", () => {
    expect(absorbedFalloutBps(e)).toBe(800);
    expect(site.absorbed).toEqual(engine(castInputs(absorbedFalloutBps(e))).breaks);
    // At 10 the rounding up of starts already gives one spare, so both policies start 11.
    expect(site.absorbed.map((b, i) => b.totalCents - (site.billed[i]?.totalCents ?? 0))).toEqual([
      0, 11_800, 57_800,
    ]);
  });

  it("prices the billet routing to the cent of the engine", () => {
    const r = engine(billetInputs);
    expect(site.billet).toEqual(r.breaks);
    expect(r.blankWeightLb).toBeCloseTo(site.billetBlankWeightLb, 12);
  });

  it("counts castings to request and the defect charge", () => {
    expect(site.castingsToRequest).toEqual([11, 55, 218]);
    expect(site.billed.map((b) => b.starts)).toEqual([11, 52, 205]);
    expect(site.expectedCastingRejects).toEqual([0, 3, 13]);
    expect(site.castingsToRequest).toEqual(site.absorbed.map((b) => b.starts));
    // Receive 1.5 min at the bench + layout (no run time) + op 1, 9 min on the VMC.
    expect(site.defectChargeCents).toBe(
      Math.round((1.5 / 60) * 5_500) + Math.round((9 / 60) * 9_500),
    );
  });

  it("absorbing rejects in fallout prices more work than a billed reject recovers", () => {
    // The page's story: fallout prices every start through the whole routing (op 2, deburr and the
    // impregnation too), while a casting rejected in op 1 never gets that far, so the absorbed quote
    // carries more than the defect charges billing would recover on the same expected rejects.
    const i = site.billed.length - 1;
    const absorbedExtra = (site.absorbed[i]?.totalCents ?? 0) - (site.billed[i]?.totalCents ?? 0);
    const billedBack = (site.expectedCastingRejects[i] ?? 0) * site.defectChargeCents;
    expect(billedBack).toBe(13 * 1_563);
    expect(absorbedExtra).toBeGreaterThan(billedBack);
  });
});
