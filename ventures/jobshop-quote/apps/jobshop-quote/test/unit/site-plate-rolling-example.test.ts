// The marketing site's /how-to-quote-plate-rolling guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/plate-rolling-example.ts). This
// test runs the same made-up shell through the real costing engine both ways (ends pre-bent on the
// press brake from a blank cut to the developed length; rolled with the flats left on a longer
// blank and trimmed; a rectangular plate blank by the pound with a scrap allowance and a supplier
// minimum, typed operation times, wire and gas a cost per shell), so the page cannot drift from what
// the app would quote, including the quantity where pre-bending becomes the cheaper route.
import { type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type PlateRollingExample,
  preBendPaysFrom,
  pricePlateRollingExample,
  quoteRoute,
  type RollExtra,
  type RollOperation,
} from "../../../jobshop-site/src/site/plate-rolling-example";

function engine(
  e: PlateRollingExample,
  blankLengthIn: number,
  operations: readonly RollOperation[],
  extras: readonly RollExtra[],
  quantity: number,
) {
  const ids = e.machines.map((_, i) => `m${i}`);
  const card: RateCard = {
    laborMarkupBps: e.laborMarkupBps,
    materialMarkupBps: e.materialMarkupBps,
    outsideServiceMarkupBps: 0,
    minimumLineCents: e.minimumLineCents,
    machines: e.machines.map((m, i) => ({
      id: ids[i] as string,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: m.setupRateCents,
    })),
    materials: [
      {
        id: "a36",
        name: e.materialName,
        pricingBasis: "per_lb",
        pricePerLbCents: e.pricePerLbCents,
        densityLbPerIn3: e.densityLbPerIn3,
        stockPriceCents: null,
        stockDescription: null,
        scrapBps: e.scrapBps,
        minChargeCents: e.materialMinimumCents,
      },
    ],
    finishingOps: [],
  };
  const inputs: CostInputs = {
    quantities: [quantity],
    customerSuppliedMaterial: false,
    material: {
      materialId: "a36",
      blank: {
        shape: "rect",
        lengthIn: blankLengthIn,
        widthIn: e.shellLengthIn,
        thicknessIn: e.thicknessIn,
      },
      partsPerStock: null,
    },
    operations: operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [],
    extras: extras.map((x) => ({ ...x })),
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return { break: b, blankWeightLb: outcome.result.blankWeightLb };
}

describe("the site's plate rolling guide example", () => {
  const e = EXAMPLE;
  const r = pricePlateRollingExample(e);

  it("works out the developed length, the blanks and the times by the formulas the page prints", () => {
    // π × (30 + 0.375) = 95.426 in; less the 1/16 root gap, up to the sixteenth: 95.375 in.
    expect(r.developedLengthIn).toBeCloseTo(Math.PI * 30.375, 12);
    expect(r.preBent.blankLengthIn).toBe(95.375);
    expect(r.trimmed.blankLengthIn).toBe(105.375);
    // From the inside or the outside diameter instead: π × 0.375 = 1.178 in short or long.
    expect(r.developedLengthIn - r.fromInsideIn).toBeCloseTo(Math.PI * 0.375, 12);
    expect(r.fromOutsideIn - r.developedLengthIn).toBeCloseTo(Math.PI * 0.375, 12);
    // 8 min load + 5 × (95.375 ÷ 240 + 1) = 14.987, typed 14.99.
    expect(r.preBent.minutesPerShell).toBe(14.99);
    expect(r.trimmed.minutesPerShell).toBe(15.2);
    // 36 in × 3 passes ÷ 10 in/min = 10.8 arc-on min; ÷ 0.4 + 12 min fit-up = 39 min.
    expect(r.weld.arcMinutes).toBeCloseTo(10.8, 12);
    expect(r.weld.minutesPerShell).toBe(39);
    expect(r.weld.consumablePerShellCents).toBe(486);
  });

  it("prices both routes at every quantity to the same cent as the costing engine", () => {
    for (const route of [r.preBentQuotes, r.trimmedQuotes])
      for (const q of route) {
        const got = engine(e, q.blankLengthIn, q.operations, q.extras, q.break.quantity);
        expect(q.break).toEqual(got.break);
        expect(got.break.unitPriceMills).toBeUndefined();
        const plan = q.blankLengthIn === r.preBent.blankLengthIn ? r.preBent : r.trimmed;
        expect(got.blankWeightLb ?? 0).toBeCloseTo(plan.blankWeightLb, 12);
      }
  });

  it("trimming is cheaper below the crossover and pre-bending from it, as the engine agrees", () => {
    const from = preBendPaysFrom(e);
    expect(from).toBe(5);
    const at = (q: number, preBent: boolean) => {
      const route = quoteRoute(e, q, preBent);
      return engine(e, route.blankLengthIn, route.operations, route.extras, q).break.totalCents;
    };
    expect(at(4, true)).toBeGreaterThanOrEqual(at(4, false));
    expect(at(5, true)).toBeLessThan(at(5, false));
    const [one, four, twelve] = e.quantities.map((q) => [at(q, true), at(q, false)]);
    expect(one?.[1] ?? 0).toBeLessThan(one?.[0] ?? 0);
    expect(four?.[1] ?? 0).toBeLessThan(four?.[0] ?? 0);
    expect(twelve?.[0] ?? 0).toBeLessThan(twelve?.[1] ?? 0);
  });
});
