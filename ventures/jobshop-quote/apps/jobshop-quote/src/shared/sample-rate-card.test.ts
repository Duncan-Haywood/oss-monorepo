import { describe, expect, it } from "vitest";
import { computeCost, type RateCard } from "./costing";
import { matchFinishingOps, matchMaterial, verifyExtraction } from "./extraction";
import { readRfqByRules } from "./rule-reader";
import {
  SAMPLE_FINISHING,
  SAMPLE_MACHINES,
  SAMPLE_MATERIALS,
  SAMPLE_ROUTINGS,
  SAMPLE_TIME_WORDS,
  sampleLineDefaults,
  sampleRateNote,
} from "./sample-rate-card";
import { sampleRfqText } from "./sample-rfq";

const rows = <T extends { name: string }>(xs: readonly T[], prefix: string) =>
  xs.map((x, i) => ({ ...x, id: `${prefix}${i}` }));

describe("sample rate card", () => {
  it("has a material and a finish for every part of the sample RFQ", () => {
    const materials = rows(SAMPLE_MATERIALS, "mat");
    const finishes = rows(SAMPLE_FINISHING, "fin");
    const text = sampleRfqText("2031-03-02");
    const parts = verifyExtraction(readRfqByRules(text), text).parts;
    expect(parts).toHaveLength(2);
    for (const p of parts) {
      expect(matchMaterial(p.materialText, materials)).not.toBeNull();
      expect(matchFinishingOps(p.finishText, finishes)).toHaveLength(1);
    }
  });

  it("prices per pound with a density on every material", () => {
    for (const m of SAMPLE_MATERIALS) {
      expect(m.pricePerLbCents).toBeGreaterThan(0);
      expect(m.densityLbPerIn3).toBeGreaterThan(0.05);
    }
    expect(SAMPLE_MACHINES.map((m) => m.kind)).toEqual(["mill_3axis", "lathe"]);
  });
});

describe("sampleRateNote", () => {
  const card = {
    machines: [
      { id: "m1", name: "3-axis mill", isSample: true },
      { id: "m2", name: "Haas VF-2", isSample: false },
    ],
    materials: [{ id: "a1", name: "6061-T6 aluminum plate", isSample: true }],
    finishingOps: [{ id: "f1", name: "Passivate" }],
  };

  it("names each sample row a line uses, once", () => {
    const note = sampleRateNote(
      {
        material: { materialId: "a1" },
        operations: [{ machineId: "m1" }, { machineId: "m1" }, { machineId: "m2" }],
        finishing: [{ opId: "f1" }],
      },
      card,
    );
    expect(note).toContain("sample rates for 6061-T6 aluminum plate and 3-axis mill:");
    expect(note).toContain("not a market price");
    expect(note).toContain("Re-price");
  });

  it("is null when the line uses none (an absent flag is not a sample)", () => {
    expect(
      sampleRateNote(
        { material: null, operations: [{ machineId: "m2" }], finishing: [{ opId: "f1" }] },
        card,
      ),
    ).toBeNull();
  });
});

describe("sample routings", () => {
  const machines = rows(SAMPLE_MACHINES, "mch").map((m) => ({ ...m, isSample: true }));
  const materials = rows(SAMPLE_MATERIALS, "mat");
  const finishes = rows(SAMPLE_FINISHING, "fin");
  const card: RateCard = {
    laborMarkupBps: 0,
    materialMarkupBps: 0,
    outsideServiceMarkupBps: 0,
    minimumLineCents: 0,
    machines: machines.map((m) => ({
      id: m.id,
      name: m.name,
      hourlyRateCents: m.hourlyRateCents,
      setupRateCents: null,
    })),
    materials: materials.map((m) => ({
      id: m.id,
      name: m.name,
      pricingBasis: m.pricingBasis,
      pricePerLbCents: m.pricePerLbCents,
      densityLbPerIn3: m.densityLbPerIn3,
      stockPriceCents: null,
      stockDescription: null,
      scrapBps: m.scrapBps,
      minChargeCents: m.minChargeCents,
    })),
    finishingOps: finishes.map((f) => ({
      id: f.id,
      name: f.name,
      perPartCents: f.perPartCents,
      lotChargeCents: f.lotChargeCents,
      outsideService: f.outsideService,
    })),
  };

  it("prices every part of the sample RFQ on the sample rate card with nothing typed", () => {
    const text = sampleRfqText("2031-03-02");
    const parts = verifyExtraction(readRfqByRules(text), text).parts;
    expect(parts.map((p) => p.partNumber)).toEqual(Object.keys(SAMPLE_ROUTINGS));
    for (const p of parts) {
      const d = sampleLineDefaults(p.partNumber, machines);
      if (!d) throw new Error(`no routing for ${p.partNumber}`);
      expect(d.operations.length).toBe(SAMPLE_ROUTINGS[p.partNumber ?? ""]?.operations.length);
      for (const op of d.operations) expect(op.label).toContain(SAMPLE_TIME_WORDS);
      const materialId = matchMaterial(p.materialText, materials);
      if (!materialId) throw new Error("no material");
      const out = computeCost(card, {
        quantities: p.quantities,
        customerSuppliedMaterial: false,
        material: { materialId, blank: d.blank, partsPerStock: null },
        operations: d.operations,
        finishing: matchFinishingOps(p.finishText, finishes).map((opId) => ({ opId })),
        extras: [],
      });
      expect(out.ok).toBe(true);
      if (out.ok) {
        expect(out.result.breaks.map((b) => b.quantity)).toEqual(p.quantities);
        for (const b of out.result.breaks) expect(b.unitPriceCents).toBeGreaterThan(0);
      }
    }
  });

  it("picks a sample machine of the kind first, then any; leaves out a kind the shop lacks", () => {
    const own = [
      { id: "own-mill", kind: "mill_3axis", isSample: false },
      { id: "smp-mill", kind: "mill_3axis", isSample: true },
    ];
    const bracket = sampleLineDefaults("SMP-1001", own);
    expect(bracket?.operations.map((o) => o.machineId)).toEqual(["smp-mill", "smp-mill"]);
    const ownOnly = sampleLineDefaults("SMP-1001", [own[0] as (typeof own)[number]]);
    expect(ownOnly?.operations.map((o) => o.machineId)).toEqual(["own-mill", "own-mill"]);
    // No lathe: the spacer keeps its blank and gets no operation.
    const spacer = sampleLineDefaults("SMP-2002", own);
    expect(spacer?.operations).toEqual([]);
    expect(spacer?.blank.shape).toBe("round");
    expect(sampleLineDefaults("BRK-1", own)).toBeNull();
    expect(sampleLineDefaults(null, own)).toBeNull();
  });
});
