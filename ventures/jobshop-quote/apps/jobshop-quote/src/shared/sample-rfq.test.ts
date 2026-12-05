import { describe, expect, it } from "vitest";
import { verifyExtraction } from "./extraction";
import { readRfqByRules } from "./rule-reader";
import { SAMPLE_LEAD_DAYS, sampleRfqText } from "./sample-rfq";

describe("sample RFQ", () => {
  it("is read in full by the rule reader, with nothing left to ask and nothing dropped by verification", () => {
    const text = sampleRfqText("2026-11-30");
    const v = verifyExtraction(readRfqByRules(text), text);
    expect(v.warnings).toEqual([]);
    expect(v.customer).toEqual({
      company: "Sample Fluid Power Co.",
      contactName: "Sam Rivera",
      email: "sam.rivera@example.com",
    });
    expect(v.parts).toHaveLength(2);
    expect(v.parts[0]).toMatchObject({
      partNumber: "SMP-1001",
      revision: "A",
      description: "Valve mounting bracket",
      materialText: "6061-T6 aluminum plate",
      quantities: [10, 50, 100],
      tolerances: "+/- .005 unless noted",
      finishText: "Clear anodize Type II",
      dueDate: "2026-12-21",
    });
    expect(v.parts[1]).toMatchObject({
      partNumber: "SMP-2002",
      materialText: "303 stainless bar",
      quantities: [250],
      finishText: "Passivate",
    });
  });

  it("says it is a sample, and its address is on a reserved domain", () => {
    const text = sampleRfqText("2026-11-30");
    expect(text).toContain("The customer and the parts are invented.");
    expect(text.match(/[\w.+-]+@[\w.-]+/g)).toEqual(["sam.rivera@example.com"]);
  });

  it("dates the need-by from the shop's today, across a month and a year end", () => {
    expect(SAMPLE_LEAD_DAYS).toBe(21);
    expect(sampleRfqText("2026-12-20")).toContain("Need by 2027-01-10");
    expect(sampleRfqText("2028-02-08")).toContain("Need by 2028-02-29");
  });
});
