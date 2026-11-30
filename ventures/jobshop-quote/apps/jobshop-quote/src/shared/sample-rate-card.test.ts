import { describe, expect, it } from "vitest";
import { matchFinishingOps, matchMaterial, verifyExtraction } from "./extraction";
import { readRfqByRules } from "./rule-reader";
import {
  SAMPLE_FINISHING,
  SAMPLE_MACHINES,
  SAMPLE_MATERIALS,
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
