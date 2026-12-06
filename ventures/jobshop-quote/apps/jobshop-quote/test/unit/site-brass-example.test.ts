// The marketing site's /how-to-quote-brass-machining guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/brass-example.ts, on top of
// turning-example.ts). This test runs the same made-up turned fitting through the real costing engine
// in both materials (round bar priced by the foot, bought in 12 ft bars with a remnant and a cut
// allowance, whole bars charged; typed lathe and bench times; fallout; zinc plating sent out on the
// steel part only), at every quantity on the page and either side of the quantity where brass stops
// being the cheaper quote, so the page cannot drift from what the app would quote. The chip weight is
// the estimator's own arithmetic (the app does not net scrap value off a quote) and is checked against
// the volumes here.
import { barStockUse, type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  BRASS_LB_PER_IN3,
  type BrassMaterialKey,
  brassChips,
  brassDearerFrom,
  brassToSteel,
  EXAMPLE,
  fittingMaterial,
  priceFitting,
} from "../../../jobshop-site/src/site/brass-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

function card(key: BrassMaterialKey): RateCard {
  const m = fittingMaterial(e, key);
  return {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((x, i) => ({
      id: ids[i] as string,
      name: x.name,
      hourlyRateCents: x.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: [
      {
        id: "bar",
        name: m.materialName,
        pricingBasis: "per_ft",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: null,
        stockDescription: m.stockDescription,
        pricePerFootCents: m.pricePerFootCents,
        cutAllowanceIn: e.cutAllowanceIn,
        barLengthIn: e.barLengthIn,
        barRemnantIn: e.barRemnantIn,
        scrapBps: 0,
        minChargeCents: 0,
      },
    ],
    finishingOps: m.plating
      ? [
          {
            id: "plate",
            name: m.plating.name,
            perPartCents: m.plating.perPartCents,
            lotChargeCents: m.plating.lotChargeCents,
            outsideService: true,
          },
        ]
      : [],
  };
}

function engine(key: BrassMaterialKey, quantities: number[]) {
  const site = priceFitting(e, key, quantities).turning;
  const inputs: CostInputs = {
    quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "bar",
      blank: { shape: "round", diameterIn: e.barDiameterIn, lengthIn: e.partLengthIn },
      partsPerStock: null,
    },
    operations: site.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: fittingMaterial(e, key).plating ? [{ opId: "plate" }] : [],
    extras: [],
  };
  const outcome = computeCost(card(key), inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return { site, breaks: outcome.result.breaks };
}

describe("the site's brass machining guide example", () => {
  it("counts parts per bar the way the engine does", () => {
    for (const key of ["steel12l14", "brassC360"] as const) {
      const use = barStockUse(card(key).materials[0] as never, e.partLengthIn);
      const site = priceFitting(e, key).turning;
      expect(site.partsPerBar).toBe(use.partsPerBar);
      expect(site.cutLengthIn).toBe(use.cutLengthIn);
    }
  });

  it("prices both materials at every quantity on the page to the same cent as the costing engine", () => {
    for (const key of ["steel12l14", "brassC360"] as const) {
      const { site, breaks } = engine(key, e.quantities);
      expect(site.breaks).toEqual(breaks);
    }
  });

  it("finds the quantity where brass stops being cheaper, checked either side with the engine", () => {
    const from = brassDearerFrom(e);
    expect(from).not.toBeNull();
    const q = from as number;
    expect(q).toBeGreaterThan(1);
    const steel = engine("steel12l14", [q - 1, q]).breaks;
    const brass = engine("brassC360", [q - 1, q]).breaks;
    expect(brass[0]?.totalCents).toBeLessThanOrEqual(steel[0]?.totalCents ?? 0);
    expect(brass[1]?.totalCents).toBeGreaterThan(steel[1]?.totalCents ?? 0);
    // The ratios the page prints are the engine's line totals divided.
    const s = engine("steel12l14", e.quantities).breaks;
    const b = engine("brassC360", e.quantities).breaks;
    expect(brassToSteel(e)).toEqual(b.map((x, i) => x.totalCents / (s[i]?.totalCents ?? 1)));
  });

  it("weighs the chips from the bar taken and the part left", () => {
    const c = brassChips(e);
    const bar = (Math.PI / 4) * 0.75 ** 2 * (1.75 + 0.125);
    const part = (Math.PI / 4) * (0.5 ** 2 * 1.25 + 0.75 ** 2 * 0.5);
    expect(c.chipLbPerPart).toBeCloseTo((bar - part) * BRASS_LB_PER_IN3, 12);
    expect(c.starts).toEqual(engine("brassC360", e.quantities).breaks.map((x) => x.starts));
    c.chipLb.forEach((lb, i) => {
      expect(c.chipValueCents[i]).toBe(Math.round(lb * e.chipPricePerLbCents));
    });
  });
});
