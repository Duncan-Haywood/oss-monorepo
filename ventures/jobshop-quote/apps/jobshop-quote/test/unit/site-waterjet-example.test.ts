// The marketing site's /how-to-quote-waterjet-cutting guide prints a worked example priced by its
// own small copy of this app's arithmetic (apps/jobshop-site/src/site/waterjet-example.ts). This test
// runs the same made-up flange plate through the real costing engine (the plate share by the pound
// with a skeleton allowance and a supplier minimum, typed operation times per profile, abrasive and
// wear parts as an extra, a reamed bore and a bench, an outside anodize), and again with every
// profile at the slow speed, so the page cannot drift from what the app would quote. It also checks
// the page's "Cut from DXF" figure against the app's own suggestion for the same DXF measures.
import {
  type CostInputs,
  computeCost,
  type RateCard,
  suggestCuttingOperation,
} from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  allFineVariant,
  dxfMeasures,
  dxfSuggestionMinutes,
  EXAMPLE,
  type JetResult,
  priceWaterjetExample,
  type WaterjetExample,
} from "../../../jobshop-site/src/site/waterjet-example";

function engine(e: WaterjetExample, site: JetResult) {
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
        id: "al",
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
        id: "anod",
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
      materialId: "al",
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
    finishing: [{ opId: "anod" }],
    extras: [
      { label: "Abrasive and wear parts", perPartCents: site.consumablesCents, lotCents: 0 },
    ],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's waterjet guide example", () => {
  const e = EXAMPLE;
  const site = priceWaterjetExample(e);

  it("times each profile, the pierces and the consumables by the formulas the page prints", () => {
    expect(site.pierces).toBe(8);
    site.profileTimes.forEach((t, i) => {
      const p = e.profiles[i];
      if (!p) throw new Error("profile");
      expect(t.pathIn).toBeCloseTo(p.count * (p.lengthIn + e.leadInIn), 12);
      expect(t.minutesExact).toBeCloseTo(t.pathIn / p.speedInPerMin, 12);
      expect(t.minutes).toBeGreaterThanOrEqual(t.minutesExact);
      expect(t.minutes - t.minutesExact).toBeLessThan(0.01);
    });
    expect(site.pierceMinutesExact).toBeCloseTo((8 * e.pierceSeconds) / 60, 12);
    expect(site.jetMinutes).toBeCloseTo(
      site.pierceMinutes + site.profileTimes.reduce((s, t) => s + t.minutes, 0),
      12,
    );
    expect(site.consumablesCents).toBe(
      Math.round(
        site.jetMinutes * (e.abrasiveLbPerMin * e.abrasivePerLbCents + e.wearPerJetHourCents / 60),
      ),
    );
  });

  it("prices to the same cent as the costing engine", () => {
    const result = engine(e, site);
    expect(site.breaks).toEqual(result.breaks);
    expect(site.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
  });

  it("the material and anodize minimums bind at one part and not at ten", () => {
    const [one, ten] = site.breaks;
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(one?.finishingCents).toBe(e.finishingLotChargeCents);
    expect(ten?.materialCents).toBeGreaterThan(e.materialMinimumCents);
  });

  it("prices the all-slow variant to the same cent as the costing engine, and higher", () => {
    const v = allFineVariant(e);
    const slow = priceWaterjetExample(v);
    expect(slow.breaks).toEqual(engine(v, slow).breaks);
    expect(slow.jetMinutes).toBeGreaterThan(site.jetMinutes);
    slow.breaks.forEach((b, i) => {
      expect(b.runCents).toBeGreaterThan(site.breaks[i]?.runCents ?? 0);
      expect(b.unitPriceCents).toBeGreaterThan(site.breaks[i]?.unitPriceCents ?? 0);
    });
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
          id: "jet",
          name: "Waterjet",
          defaultSetupMinutes: e.jet.setupMinutes,
          cutSpeedInPerMin: speed,
          pierceSeconds: e.pierceSeconds,
          secondsPerBend: null,
        },
      ],
    );
    expect(op?.cycleMinutesPerPart).toBe(dxfSuggestionMinutes(e, speed));
    expect(op?.cycleMinutesPerPart).toBeLessThan(site.jetMinutes);
  });
});
