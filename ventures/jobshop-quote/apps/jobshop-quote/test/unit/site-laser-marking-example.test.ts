// The marketing site's /how-to-quote-laser-marking guide prints a worked example priced by its own small
// copy of this app's arithmetic (apps/jobshop-site/src/site/laser-marking-example.ts). This test runs the
// same made-up housings through the real costing engine, marked one at a time, on a new fixture plate
// and on a fixture plate kept from an earlier order, so the page cannot drift from what the app would
// quote. The mark time and the plate plan are the estimator's own arithmetic, which the app does not
// compute; they are checked here against the formulas the page prints, crossovers included.
import { type CostInputs, computeCost, costInputsSchema, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  EXAMPLE,
  type LaserMarkingExample,
  type MarkingQuote,
  type MarkingRoute,
  planMarking,
  plateFrom,
  priceLaserMarkingExample,
  quoteRoute,
} from "../../../jobshop-site/src/site/laser-marking-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

const card: RateCard = {
  laborMarkupBps: e.laborMarkupBps,
  materialMarkupBps: 0,
  outsideServiceMarkupBps: 0,
  minimumLineCents: e.minimumLineCents,
  machines: e.machines.map((m, i) => ({
    id: ids[i] as string,
    name: m.name,
    hourlyRateCents: m.hourlyRateCents,
    setupRateCents: null,
  })),
  materials: [],
  finishingOps: [],
};

function engine(q: MarkingQuote) {
  const inputs: CostInputs = costInputsSchema.parse({
    quantities: [q.break.quantity],
    customerSuppliedMaterial: true,
    material: null,
    operations: q.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [],
    extras: [],
  });
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  const [b] = outcome.result.breaks;
  if (!b) throw new Error("no break");
  return b;
}

describe("the site's laser marking guide example", () => {
  const r = priceLaserMarkingExample(e);

  it("times the mark and the plate by the formulas the page prints", () => {
    expect(r.markSeconds).toBeCloseTo(16 * 0.45 + 8 * 0.45 + 5.5, 12);
    const one = planMarking(e, 1, "single");
    expect(one.markerMinutesExact).toBeCloseTo(0.4 + r.markSeconds / 60, 12);
    // A full plate: one door cycle, every part loaded and marked, a jump between each pair.
    const full = planMarking(e, 12, "plate");
    expect(full.plates).toBe(1);
    expect(full.markerMinutesExact).toBeCloseTo(
      0.6 + 12 * (0.12 + r.markSeconds / 60) + (11 * 0.4) / 60,
      12,
    );
    // One part past a full plate pays a second door cycle on its own.
    const odd = planMarking(e, 13, "plate");
    expect(odd.plates).toBe(2);
    expect(odd.markerMinutesPerPart).toBeGreaterThan(full.markerMinutesPerPart);
    for (const route of ["single", "plate", "plateRepeat"] as MarkingRoute[])
      for (const q of r[route]) {
        const exact = q.plan.markerMinutesExact / q.plan.starts;
        expect(q.plan.markerMinutesPerPart).toBeGreaterThanOrEqual(exact);
        expect(q.plan.markerMinutesPerPart - exact).toBeLessThan(0.01);
      }
  });

  it("charges the fixture plate on a new order only", () => {
    expect(r.plate[0]?.operations.some((o) => o.label.startsWith("Make the fixture plate"))).toBe(
      true,
    );
    expect(r.plateRepeat[0]?.operations.some((o) => o.label.startsWith("Make the fixture"))).toBe(
      false,
    );
  });

  it("refuses a plate of one part", () => {
    const bad: LaserMarkingExample = { ...e, marker: { ...e.marker, pockets: 1 } };
    expect(() => planMarking(bad, 10, "plate")).toThrow(/2 or more/);
  });

  it("prices every route and quantity to the same cent as the costing engine", () => {
    for (const route of ["single", "plate", "plateRepeat"] as MarkingRoute[])
      for (const q of r[route]) {
        const b = engine(q);
        expect(b.unitPriceMills, `${route} ${q.break.quantity}`).toBeUndefined();
        expect(q.break, `${route} ${q.break.quantity}`).toEqual(b);
      }
  });

  it("finds the crossovers the page prints, checked against the engine either side", () => {
    for (const route of ["plate", "plateRepeat"] as const) {
      const from = plateFrom(e, route);
      expect(from, route).not.toBeNull();
      if (from === null) return;
      const before = engine(quoteRoute(e, from - 1, route)).totalCents;
      const beforeSingle = engine(quoteRoute(e, from - 1, "single")).totalCents;
      const at = engine(quoteRoute(e, from, route)).totalCents;
      const atSingle = engine(quoteRoute(e, from, "single")).totalCents;
      expect(before, route).toBeGreaterThanOrEqual(beforeSingle);
      expect(at, route).toBeLessThan(atSingle);
    }
    // A kept plate pays sooner than a new one.
    expect(plateFrom(e, "plateRepeat") ?? 0).toBeLessThan(plateFrom(e, "plate") ?? 0);
  });
});
