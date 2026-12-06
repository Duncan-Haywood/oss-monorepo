// The marketing site's /how-to-quote-small-hole-edm guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/small-hole-edm-example.ts). This test runs
// the same made-up plate through the real costing engine both ways (holes burned in house on a hole
// popper with the tube electrode a bought cost a part; holes sent out to an EDM shop as an outside
// service with its lot minimum and freight; heat treat sent out on both; the plate bought cut and
// ground at a price a piece), so the page cannot drift from what the app would quote, including the
// quantity where sending the holes out becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type EdmExtra,
  type EdmFinishing,
  type EdmOperation,
  EXAMPLE,
  priceSmallHoleEdmExample,
  quoteRoute,
  type SmallHoleEdmExample,
  sendingOutPaysFrom,
} from "../../../jobshop-site/src/site/small-hole-edm-example";

function engine(
  e: SmallHoleEdmExample,
  operations: readonly EdmOperation[],
  finishing: readonly EdmFinishing[],
  extras: readonly EdmExtra[],
  quantity: number,
) {
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: e.outsideServiceMarkupBps,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: m.setupRateCents,
    })),
    materials: [
      {
        id: "d2",
        name: e.materialName,
        pricingBasis: "per_stock",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: e.stockPriceCents,
        stockDescription: "plate, cut and ground",
        scrapBps: 0,
        minChargeCents: 0,
      },
    ],
    finishingOps: finishing.map((f) => ({ ...f })),
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: { materialId: "d2", blank: null, partsPerStock: 1 },
    operations: operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: finishing.map((f) => ({ opId: f.id })),
    extras: extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return b;
}

describe("the site's small-hole EDM guide example", () => {
  const e = EXAMPLE;
  const r = priceSmallHoleEdmExample(e);

  it("times the holes and the electrode by the formulas the page prints", () => {
    // Burn 0.75 + 0.05 = 0.8 in a hole at 0.5 in/min = 1.6 min, + 0.1 to position = 1.7 min a hole.
    expect(r.popper.burnIn).toBeCloseTo(0.8, 12);
    expect(r.popper.minutesPerHole).toBeCloseTo(1.7, 12);
    // 2 + 8 × 1.7 = 15.6 min a plate.
    expect(r.popper.minutesExact).toBeCloseTo(15.6, 12);
    expect(r.popper.minutesPerPart).toBe(15.6);
    // 8 × 0.8 × 0.6 = 3.84 in of tube; $3 × 3.84 ÷ 10 = $1.152, typed as $1.16.
    expect(r.popper.tubeInPerPart).toBeCloseTo(3.84, 12);
    expect(r.popper.electrodePerPartCents).toBe(116);
    // Sent out: 8 × $1.90 = $15.20 a plate, at least the $250 lot minimum.
    expect(r.sentOut.perPartCents).toBe(1_520);
    expect(r.sentOut.lotChargeCents).toBe(25_000);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.inHouse, r.outside])
      for (const q of route) {
        const got = engine(e, q.operations, q.finishing, q.extras, q.break.quantity);
        expect(q.break).toEqual(got);
        expect(got.unitPriceMills).toBeUndefined();
      }
  });

  it("in house is cheaper below the crossover and sending out from it, as the engine agrees", () => {
    const from = sendingOutPaysFrom(e);
    expect(from).not.toBeNull();
    const n = from as number;
    const at = (q: number, inHouse: boolean) => {
      const route = quoteRoute(e, q, inHouse);
      return engine(e, route.operations, route.finishing, route.extras, q).totalCents;
    };
    expect(at(n - 1, false)).toBeGreaterThanOrEqual(at(n - 1, true));
    expect(at(n, false)).toBeLessThan(at(n, true));
    expect(n).toBe(14);
    // 5 plates: in house; 25 and 100: sent out.
    const [small, mid, large] = e.quantities.map((q) => [at(q, true), at(q, false)]);
    expect(small?.[0] ?? 0).toBeLessThan(small?.[1] ?? 0);
    expect(mid?.[1] ?? 0).toBeLessThan(mid?.[0] ?? 0);
    expect(large?.[1] ?? 0).toBeLessThan(large?.[0] ?? 0);
  });
});
