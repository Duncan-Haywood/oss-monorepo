// The marketing site's /how-to-quote-plasma-cutting guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/plasma-example.ts). This test runs
// the same made-up base plate through the real costing engine (the plate share by the pound with a
// skeleton allowance and a supplier minimum, typed operation times per profile, consumables per start
// and per arc minute as an extra, grinding the dross on a bench, an outside galvanize), and again
// with the bolt holes drilled instead of cut, so the page cannot drift from what the app would quote.
// It also checks the page's "Cut from DXF" figure against the app's own suggestion for the same DXF.
import {
  type CostInputs,
  computeCost,
  type RateCard,
  suggestCuttingOperation,
} from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  dxfMeasures,
  dxfSuggestionMinutes,
  EXAMPLE,
  type PlasmaExample,
  type PlasmaResult,
  priceDrilledVariant,
  pricePlasmaExample,
} from "../../../jobshop-site/src/site/plasma-example";

function engine(e: PlasmaExample, site: PlasmaResult) {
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
        id: "steel",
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
    finishingOps: [
      {
        id: "galv",
        name: e.finishingName,
        perPartCents: e.finishingPerPartCents,
        lotChargeCents: e.finishingLotChargeCents,
        outsideService: true,
      },
    ],
  };
  const inputs: CostInputs = {
    quantities: e.quantities,
    customerSuppliedMaterial: false,
    material: {
      materialId: "steel",
      blank: { shape: "rect", ...e.blank },
      partsPerStock: null,
    },
    operations: site.operations.map((o) => ({
      machineId: ids[o.machine] as string,
      label: o.label,
      setupMinutes: o.setupMinutes,
      cycleMinutesPerPart: o.cycleMinutesPerPart,
    })),
    falloutBps: e.falloutBps,
    finishing: [{ opId: "galv" }],
    extras: [
      { label: "Consumables", perPartCents: site.consumablesCents, lotCents: 0 },
    ],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's plasma guide example", () => {
  const e = EXAMPLE;
  const site = pricePlasmaExample(e);

  it("times each profile, the pierces and the consumables by the formulas the page prints", () => {
    expect(site.pierces).toBe(5);
    site.profileTimes.forEach((t, i) => {
      const p = e.profiles[i];
      if (!p) throw new Error("profile");
      expect(t.pathIn).toBeCloseTo(p.count * (p.lengthIn + e.leadInIn), 12);
      expect(t.minutesExact).toBeCloseTo(t.pathIn / p.speedInPerMin, 12);
      expect(t.minutes).toBeGreaterThanOrEqual(t.minutesExact);
      expect(t.minutes - t.minutesExact).toBeLessThan(0.01);
    });
    expect(site.pierceMinutesExact).toBeCloseTo((5 * e.pierceSeconds) / 60, 12);
    expect(site.arcMinutes).toBeCloseTo(
      site.pierceMinutes + site.profileTimes.reduce((s, t) => s + t.minutes, 0),
      12,
    );
    expect(site.consumablesCents).toBe(
      Math.round(5 * e.consumablesPerStartCents + site.arcMinutes * e.consumablesPerArcMinuteCents),
    );
  });

  it("prices to the same cent as the costing engine", () => {
    const result = engine(e, site);
    expect(site.breaks).toEqual(result.breaks);
    expect(site.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("the material and galvanize minimums bind at one part and not at a hundred", () => {
    const [one, , hundred] = site.breaks;
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(one?.finishingCents).toBe(e.finishingLotChargeCents);
    expect(hundred?.materialCents).toBeGreaterThan(e.materialMinimumCents);
    expect(hundred?.finishingCents).toBeGreaterThan(e.finishingLotChargeCents);
  });

  it("prices the drilled variant to the same cent as the costing engine", () => {
    const drilled = priceDrilledVariant(e);
    expect(drilled.breaks).toEqual(engine(drilled.variant.example, drilled).breaks);
    expect(drilled.pierces).toBe(1);
    expect(drilled.variant.drilledHoles).toBe(4);
    expect(drilled.arcMinutes).toBeLessThan(site.arcMinutes);
    expect(drilled.consumablesCents).toBeLessThan(site.consumablesCents);
    // The drill's setup makes the one-off dearer; at volume the price each is what the page says.
    const [one] = drilled.breaks;
    expect(one?.setupCents).toBeGreaterThan(site.breaks[0]?.setupCents ?? 0);
  });

  it("the page's Cut from DXF minutes are the app's own suggestion for the same DXF", () => {
    const speed = e.profiles[0]?.speedInPerMin ?? 0;
    const d = dxfMeasures(e);
    const op = suggestCuttingOperation(
      {
        ...d,
        bendLineCount: 0,
        measuresConfidence: "high",
        holesConfidence: "high",
        bendsConfidence: null,
      },
      [
        {
          id: "plasma",
          name: "Plasma table",
          defaultSetupMinutes: e.table.setupMinutes,
          cutSpeedInPerMin: speed,
          pierceSeconds: e.pierceSeconds,
          secondsPerBend: null,
        },
      ],
    );
    expect(op?.cycleMinutesPerPart).toBe(dxfSuggestionMinutes(e, speed));
    expect(op?.cycleMinutesPerPart).toBeLessThan(site.arcMinutes);
  });
});
