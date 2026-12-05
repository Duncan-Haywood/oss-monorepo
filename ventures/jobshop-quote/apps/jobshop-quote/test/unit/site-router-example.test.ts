// The marketing site's /how-to-quote-cnc-routing guide prints a worked example priced by its own
// small copy of this app's arithmetic (apps/jobshop-site/src/site/router-example.ts). This test runs
// the same made-up HDPE panel through the real costing engine (whole sheets bought at the parts per
// sheet the app's nest gives, typed operation times, bit wear as an extra, a bench operation) and the
// real nest, so the page cannot drift from what the app would quote. It also checks the page's "Cut
// from DXF" figure against the app's own suggestion for the same DXF.
import {
  type CostInputs,
  computeCost,
  type RateCard,
  suggestCuttingOperation,
} from "@shared/costing";
import { nestYield } from "@shared/nest";
import { describe, expect, it } from "vitest";
import {
  dxfMeasures,
  dxfSuggestionMinutes,
  EXAMPLE,
  passesFor,
  priceRouterExample,
} from "../../../jobshop-site/src/site/router-example";

const e = EXAMPLE;
const ids = e.machines.map((_, i) => `m${i}`);

describe("the site's CNC routing guide example", () => {
  const site = priceRouterExample(e);

  it("counts passes by the depth per pass, a hair over a pass still one", () => {
    expect(passesFor(0.5, 0.25)).toBe(2);
    expect(passesFor(0.25, 0.25)).toBe(1);
    expect(passesFor(0.26, 0.25)).toBe(2);
    expect(passesFor(0.0625, 0.25)).toBe(1);
    expect(() => passesFor(0, 0.25)).toThrow();
  });

  it("times the profiles, ramps, pocket, holes and per-sheet work by the formulas the page prints", () => {
    expect(site.profileTimes.map((t) => t.passes)).toEqual([2, 2]);
    site.profileTimes.forEach((t, i) => {
      const p = e.profiles[i];
      if (!p) throw new Error("profile");
      expect(t.pathIn).toBeCloseTo(p.count * p.lengthIn * t.passes, 12);
      expect(t.minutesExact).toBeCloseTo(t.pathIn / p.feedInPerMin, 12);
    });
    expect(site.ramps).toBe(5);
    expect(site.pocketPathIn).toBeCloseTo(e.pocket.areaSqIn / e.pocket.stepoverIn, 12);
    expect(site.spindleMinutes).toBeGreaterThanOrEqual(site.spindleMinutesExact);
    expect(site.spindleMinutes - site.spindleMinutesExact).toBeLessThan(0.01);
    expect(site.perSheetShareMinutes).toBeGreaterThanOrEqual(
      site.perSheetMinutesExact / e.partsPerSheet,
    );
    expect(site.bitWearCents).toBe(
      Math.round(site.spindleMinutes * e.bitWearPerSpindleMinuteCents),
    );
  });

  it("nests the part to the parts per sheet the page prints", () => {
    expect(nestYield(e.part.widthIn, e.part.lengthIn, e.sheet)?.partsPerSheet).toBe(
      e.partsPerSheet,
    );
  });

  it("prices to the same cent as the costing engine", () => {
    const card: RateCard = {
      laborMarkupBps: e.laborMarkupBps,
      materialMarkupBps: e.materialMarkupBps,
      outsideServiceMarkupBps: 0,
      minimumLineCents: e.minimumLineCents,
      machines: e.machines.map((m, i) => ({
        id: ids[i] as string,
        name: m.name,
        hourlyRateCents: m.hourlyRateCents,
        setupRateCents: null,
      })),
      materials: [
        {
          id: "hdpe",
          name: e.materialName,
          pricingBasis: "per_stock",
          pricePerLbCents: null,
          densityLbPerIn3: null,
          stockPriceCents: e.sheetPriceCents,
          stockDescription: e.sheetDescription,
          scrapBps: 0,
          minChargeCents: 0,
        },
      ],
      finishingOps: [],
    };
    const inputs: CostInputs = {
      quantities: e.quantities,
      customerSuppliedMaterial: false,
      material: { materialId: "hdpe", blank: null, partsPerStock: e.partsPerSheet },
      operations: site.operations.map((o) => ({
        machineId: ids[o.machine] as string,
        label: o.label,
        setupMinutes: o.setupMinutes,
        cycleMinutesPerPart: o.cycleMinutesPerPart,
      })),
      falloutBps: e.falloutBps,
      finishing: [],
      extras: [{ label: "Bit wear", perPartCents: site.bitWearCents, lotCents: 0 }],
    };
    const outcome = computeCost(card, inputs);
    if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
    const { breaks } = outcome.result;
    expect(site.breaks.map(({ sheets, ...b }) => ({ ...b, finishingCents: 0 }))).toEqual(breaks);
  });

  it("one part buys a whole sheet, and one part past a full sheet buys another", () => {
    const [one, full, past] = site.breaks;
    expect(one?.sheets).toBe(1);
    expect(full?.sheets).toBe(1);
    expect(full?.quantity).toBe(e.partsPerSheet);
    expect(past?.sheets).toBe(2);
    expect(past?.unitPriceCents).toBeGreaterThan(full?.unitPriceCents ?? 0);
  });

  it("the page's Cut from DXF minutes are the app's own suggestion for the same DXF", () => {
    const feed = e.profiles[0]?.feedInPerMin ?? 0;
    const op = suggestCuttingOperation(
      {
        ...dxfMeasures(e),
        bendLineCount: 0,
        measuresConfidence: "high",
        holesConfidence: "high",
        bendsConfidence: null,
      },
      [
        {
          id: "router",
          name: "CNC router",
          defaultSetupMinutes: e.setupMinutes,
          cutSpeedInPerMin: feed,
          pierceSeconds: e.rampSeconds,
          secondsPerBend: null,
        },
      ],
    );
    expect(op?.cycleMinutesPerPart).toBe(dxfSuggestionMinutes(e, feed));
    // One pass at one feed: well under the two-pass time the guide works out.
    expect(op?.cycleMinutesPerPart).toBeLessThan(site.spindleMinutes);
  });
});
