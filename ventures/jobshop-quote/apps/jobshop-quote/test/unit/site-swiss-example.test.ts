// The marketing site's /how-to-quote-swiss-machining guide prints one made-up stainless pin quoted two
// ways (a Swiss-type lathe in one operation on ground bar, and a CNC lathe with a bar feeder plus a
// second lathe op and a mill op on cold-drawn bar), each priced by its own small copy of this app's
// arithmetic (apps/jobshop-site/src/site/swiss-example.ts). This test runs both routings through the
// real costing engine (round bar priced by the foot, bought in 12 ft bars with a remnant and a cut
// allowance, whole bars charged; the machines each at their rate; an outside passivation with its lot
// minimum; fallout, markups and a line minimum), so the page cannot drift from what the app would
// quote, and checks the crossover quantity the page names against the engine too. The cut times are
// the estimator's own arithmetic, which the app does not compute; they are checked against the
// formulas the page prints.
import { barStockUse, type CostInputs, computeCost, type RateCard } from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  type BarMaterial,
  crossoverQuantity,
  EXAMPLE,
  latheOperations,
  partsPerBar,
  priceRouting,
  priceSwissExample,
  rpmFor,
  type SwissCut,
  type SwissExample,
  type SwissOperation,
  swissOperations,
  timeCut,
} from "../../../jobshop-site/src/site/swiss-example";

function engine(
  e: SwissExample,
  material: BarMaterial,
  operations: SwissOperation[],
  quantities = e.quantities,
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
      setupRateCents: null,
    })),
    materials: [
      {
        id: "bar",
        name: material.name,
        pricingBasis: "per_ft",
        pricePerLbCents: null,
        densityLbPerIn3: null,
        stockPriceCents: null,
        stockDescription: material.stockDescription,
        pricePerFootCents: material.pricePerFootCents,
        cutAllowanceIn: material.cutAllowanceIn,
        barLengthIn: material.barLengthIn,
        barRemnantIn: material.barRemnantIn,
        scrapBps: 0,
        minChargeCents: 0,
      },
    ],
    finishingOps: [
      {
        id: "passivate",
        name: e.finishingName,
        perPartCents: e.finishingPerPartCents,
        lotChargeCents: e.finishingLotChargeCents,
        outsideService: true,
      },
    ],
  };
  const inputs: CostInputs = {
    quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "bar",
      blank: { shape: "round", diameterIn: e.barDiameterIn, lengthIn: e.partLengthIn },
      partsPerStock: null,
    },
    operations: operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [{ opId: "passivate" }],
    extras: [],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return { breaks: outcome.result.breaks, card };
}

describe("the site's Swiss machining guide example", () => {
  const e = EXAMPLE;
  const site = priceSwissExample(e);

  it("times each cut by the formulas the page prints, held to the speed limit", () => {
    const all = [
      ...site.swissTimes.main,
      ...site.swissTimes.sub,
      ...site.latheTimes.turn,
      ...site.latheTimes.back,
      ...site.latheTimes.cross,
    ];
    for (const c of all) {
      expect(c.rpmAsked).toBeCloseTo((c.sfm * 12) / (Math.PI * c.diameterIn), 9);
      expect(c.rpm).toBe(Math.min(c.rpmAsked, c.maxRpm));
      expect(c.limited).toBe(c.rpmAsked > c.maxRpm);
      expect(c.minutes).toBeCloseTo(c.lengthIn / (c.iprIn * c.rpm), 12);
    }
    // The page's two points about limits: the cross drill on the Swiss's live tool, and the lathe's
    // spindle on the small diameters.
    expect(site.swissTimes.main.filter((c) => c.limited).map((c) => c.label)).toEqual([
      "Cross-drill a 1/16 in hole through",
    ]);
    expect(site.latheTimes.turn.filter((c) => c.limited).length).toBe(2);
    expect(timeCut({ ...(e.swiss.mainCuts[0] as SwissCut), maxRpm: 1e9 }).rpm).toBeCloseTo(
      rpmFor(350, 0.25),
      9,
    );
  });

  it("overlaps the sub-spindle with the main side", () => {
    const t = site.swissTimes;
    const main = t.main.reduce((s, c) => s + c.minutes, 0) + e.swiss.mainHandlingMinutes;
    const sub = t.sub.reduce((s, c) => s + c.minutes, 0) + e.swiss.subHandlingMinutes;
    expect(t.mainMinutes).toBeCloseTo(main, 12);
    expect(t.subMinutes).toBeCloseTo(sub, 12);
    expect(t.subMinutes).toBeLessThan(t.mainMinutes); // the page says the main side sets the pace
    expect(t.cycleMinutesExact).toBeCloseTo(Math.max(main, sub) + e.swiss.transferMinutes, 12);
    expect(t.cycleMinutes).toBeGreaterThanOrEqual(t.cycleMinutesExact);
    expect(t.cycleMinutes - t.cycleMinutesExact).toBeLessThan(0.01);
  });

  it("counts parts per bar the way the engine does, for both bars", () => {
    for (const m of [e.swiss.material, e.lathe.material]) {
      const use = barStockUse(m, e.partLengthIn);
      expect(partsPerBar(m, e.partLengthIn)).toBe(use.partsPerBar);
    }
    expect(site.swiss.cutLengthIn).toBe(barStockUse(e.swiss.material, e.partLengthIn).cutLengthIn);
  });

  it("prices the Swiss routing to the same cent as the costing engine", () => {
    expect(site.swiss.breaks).toEqual(engine(e, e.swiss.material, site.swiss.operations).breaks);
  });

  it("prices the lathe-and-mill routing to the same cent as the costing engine", () => {
    expect(site.lathe.breaks).toEqual(engine(e, e.lathe.material, site.lathe.operations).breaks);
  });

  it("names the crossover the engine agrees with", () => {
    const q = crossoverQuantity(e);
    expect(q).not.toBeNull();
    const at = (n: number) => ({
      swiss: engine(e, e.swiss.material, swissOperations(e), [n]).breaks[0]?.totalCents ?? 0,
      lathe: engine(e, e.lathe.material, latheOperations(e), [n]).breaks[0]?.totalCents ?? 0,
    });
    const below = at((q as number) - 1);
    const from = at(q as number);
    expect(below.swiss).toBeGreaterThanOrEqual(below.lathe);
    expect(from.swiss).toBeLessThan(from.lathe);
    // The page's three quantities sit on both sides of it.
    const [small, , large] = e.quantities as [number, number, number];
    expect(small).toBeLessThan(q as number);
    expect(large).toBeGreaterThan(q as number);
    const [s0] = priceRouting(e, e.swiss.material, swissOperations(e), [small]).breaks;
    const [l0] = priceRouting(e, e.lathe.material, latheOperations(e), [small]).breaks;
    expect(s0?.totalCents ?? 0).toBeGreaterThan(l0?.totalCents ?? 0);
  });
});
