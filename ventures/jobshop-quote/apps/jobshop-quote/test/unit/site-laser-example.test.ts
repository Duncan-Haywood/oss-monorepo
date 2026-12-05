// The marketing site's /how-to-quote-laser-cutting guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/laser-example.ts). This test runs
// the same made-up mounting plate through the real costing engine, cut with oxygen and with nitrogen
// (the sheet share by the pound with a skeleton allowance and a supplier minimum, typed operation
// times per profile, an etch, nozzle and gas as a per-part extra, the bench work after the laser, an
// outside powder coat), so the page cannot drift from what the app would quote. It also checks the
// page's "Cut from DXF" figure against the app's own suggestion for the same DXF.
import {
  type CostInputs,
  computeCost,
  type RateCard,
  suggestCuttingOperation,
} from "@shared/costing";
import { describe, expect, it } from "vitest";
import {
  cutCostPerPartCents,
  dxfMeasures,
  dxfSuggestionMinutes,
  EXAMPLE,
  type LaserExample,
  type LaserResult,
  priceLaserExample,
} from "../../../jobshop-site/src/site/laser-example";

function engine(e: LaserExample, site: LaserResult) {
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
        id: "powder",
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
    finishing: [{ opId: "powder" }],
    extras: [{ label: "Nozzle and assist gas", perPartCents: site.consumablesCents, lotCents: 0 }],
  };
  const outcome = computeCost(card, inputs);
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.result;
}

describe("the site's laser cutting guide example", () => {
  const e = EXAMPLE;
  const oxygen = priceLaserExample(e, 0);
  const nitrogen = priceLaserExample(e, 1);

  it("times each profile, the pierces, the etch and the consumables by the formulas the page prints", () => {
    for (const r of [oxygen, nitrogen]) {
      expect(r.pierces).toBe(8);
      r.profileTimes.forEach((t, i) => {
        const p = e.profiles[i];
        if (!p) throw new Error("profile");
        expect(t.pathIn).toBeCloseTo(p.count * (p.lengthIn + e.leadInIn), 12);
        expect(t.minutesExact).toBeCloseTo(t.pathIn / t.speedInPerMin, 12);
        expect(t.minutes).toBeGreaterThanOrEqual(t.minutesExact);
        expect(t.minutes - t.minutesExact).toBeLessThan(0.01);
      });
      expect(r.pierceMinutesExact).toBeCloseTo((8 * r.gas.pierceSeconds) / 60, 12);
      expect(r.beamMinutes).toBeCloseTo(
        r.pierceMinutes + r.profileTimes.reduce((s, t) => s + t.minutes, 0),
        12,
      );
      expect(r.consumablesCents).toBe(
        Math.round(8 * e.nozzlePerPierceCents + r.beamMinutes * r.gas.gasPerBeamMinuteCents),
      );
    }
  });

  it("prices both gases to the same cent as the costing engine", () => {
    for (const r of [oxygen, nitrogen]) {
      const result = engine(e, r);
      expect(r.breaks).toEqual(result.breaks);
      expect(r.blankWeightLb).toBeCloseTo(result.blankWeightLb ?? 0, 12);
    }
  });

  it("nitrogen costs more gas a part and less in total, because of the edge work", () => {
    expect(nitrogen.consumablesCents).toBeGreaterThan(oxygen.consumablesCents);
    expect(nitrogen.laserMinutes).toBeLessThan(oxygen.laserMinutes);
    expect(cutCostPerPartCents(e, nitrogen)).toBeLessThan(cutCostPerPartCents(e, oxygen));
    nitrogen.breaks.forEach((b, i) => {
      expect(b.unitPriceCents).toBeLessThan(oxygen.breaks[i]?.unitPriceCents ?? 0);
    });
    // Even unpainted (the same bench time for both), the faster cut saves more laser time than the
    // extra gas costs at this laser rate, as the page says.
    const bench = nitrogen.gas.benchMinutesPerPart;
    expect(cutCostPerPartCents(e, nitrogen, bench)).toBeLessThan(
      cutCostPerPartCents(e, oxygen, bench),
    );
  });

  it("the material and powder coat minimums bind at one part and not at five hundred", () => {
    const [one, , many] = nitrogen.breaks;
    expect(one?.materialCents).toBe(e.materialMinimumCents);
    expect(one?.finishingCents).toBe(e.finishingLotChargeCents);
    expect(many?.materialCents).toBeGreaterThan(e.materialMinimumCents);
    expect(many?.finishingCents).toBeGreaterThan(e.finishingLotChargeCents);
  });

  it("the page's Cut from DXF minutes are the app's own suggestion for the same DXF", () => {
    for (const r of [oxygen, nitrogen]) {
      const speed = r.gas.speedsInPerMin[0] ?? 0;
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
            id: "laser",
            name: "Fiber laser",
            defaultSetupMinutes: e.laser.setupMinutes,
            cutSpeedInPerMin: speed,
            pierceSeconds: r.gas.pierceSeconds,
            secondsPerBend: null,
          },
        ],
      );
      expect(op?.cycleMinutesPerPart).toBe(dxfSuggestionMinutes(e, speed, r.gas.pierceSeconds));
      expect(op?.cycleMinutesPerPart).toBeLessThan(r.beamMinutes);
    }
  });
});
