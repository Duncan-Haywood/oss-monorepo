import { describe, expect, it } from "vitest";
import {
  type ControlledSource,
  hasStopMark,
  scanControlledData,
  stopSources,
} from "./controlled-data";

const body = (text: string): ControlledSource => ({ kind: "body", name: "Email text", text });
const file = (fileId: string, text: string): ControlledSource => ({
  kind: "file",
  fileId,
  name: `${fileId}.pdf`,
  text,
});
const rules = (text: string) => scanControlledData([body(text)]).map((m) => [m.rule, m.severity]);

describe("scanControlledData", () => {
  it("finds a CUI banner and its category on a drawing", () => {
    const marks = scanControlledData([
      file("f1", "CUI//SP-CTI\nBRACKET, MOUNTING\nPART NO BRK-1001 REV B\nCUI"),
    ]);
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({
      rule: "cui-banner",
      kind: "cui",
      severity: "stop",
      label: "CUI//SP-CTI marking",
      count: 2,
      negated: false,
      source: { kind: "file", fileId: "f1", name: "f1.pdf" },
      excerpt: "CUI//SP-CTI",
    });
    expect(hasStopMark(marks)).toBe(true);
  });

  it("finds the usual ITAR legend and the distribution statement", () => {
    const legend =
      "WARNING - This document contains technical data whose export is restricted by the Arms " +
      "Export Control Act (Title 22, U.S.C., Sec 2751, et seq.) or the Export Administration Act. " +
      "DISTRIBUTION STATEMENT D. Distribution authorized to DoD and U.S. DoD contractors only.";
    expect(rules(legend)).toEqual([
      ["itar", "stop"],
      ["export-controlled", "stop"],
      ["distribution", "stop"],
    ]);
    const dist = scanControlledData([body(legend)]).find((m) => m.rule === "distribution");
    expect(dist?.label).toBe("Distribution Statement D");
  });

  it("reads EAR citations and an ECCN, and treats EAR99 as a check", () => {
    expect(rules("Subject to the Export Administration Regulations, 15 CFR 730-774")).toEqual([
      ["ear", "stop"],
    ]);
    const eccn = scanControlledData([body("ECCN: 9A610.x")]);
    expect(eccn[0]).toMatchObject({ rule: "ear", label: "ECCN 9A610.x", severity: "stop" });
    expect(rules("Classification EAR99")).toEqual([["ear99", "check"]]);
  });

  it("does not stop on text that says the opposite", () => {
    for (const t of [
      "This drawing contains no ITAR data.",
      "NON-ITAR",
      "Does not contain CUI",
      "ITAR: No",
      "CUI: none",
    ]) {
      const marks = scanControlledData([body(t)]);
      expect(marks, t).toHaveLength(1);
      expect(marks[0]?.severity, t).toBe("check");
      expect(marks[0]?.negated, t).toBe(true);
    }
    // Distribution Statement A is approved for public release: nothing to report.
    expect(rules("DISTRIBUTION STATEMENT A. Approved for public release.")).toEqual([]);
  });

  it("still stops when one line negates and another marks", () => {
    const marks = scanControlledData([body("No ITAR on the bracket.\nHousing: ITAR controlled")]);
    expect(marks[0]).toMatchObject({ rule: "itar", severity: "stop", negated: false, count: 2 });
    expect(marks[0]?.excerpt).toBe("Housing: ITAR controlled");
  });

  it("ignores lower-case acronyms and words that only contain them", () => {
    expect(rules("Per cui hanno chiesto. Itar Street. CUISINE. fouo")).toEqual([]);
    expect(rules("Material 6061-T6, ACUITY gauge")).toEqual([]);
  });

  it("lists DoD cybersecurity clauses as checks, with the CMMC level", () => {
    const t =
      "Flow-downs: DFARS 252.204-7012, 252.204-7019, 252.204-7020 and 252.204-7021 apply. " +
      "Supplier must hold CMMC Level 2. Controls per NIST SP 800-171.";
    const marks = scanControlledData([body(t)]);
    expect(marks.map((m) => [m.label, m.severity])).toEqual([
      ["DFARS 252.204-7012", "check"],
      ["DFARS 252.204-7019", "check"],
      ["DFARS 252.204-7021 (CMMC)", "check"],
      ["CMMC Level 2", "check"],
      ["NIST SP 800-171", "check"],
    ]);
    // -7019 and -7020 are one rule: counted together.
    expect(marks[1]?.count).toBe(2);
    expect(hasStopMark(marks)).toBe(false);
  });

  it("names the sources to remove, once each", () => {
    const marks = scanControlledData([
      { kind: "subject", name: "Subject", text: "RFQ 4471" },
      body("CUI\nSee attached. ITAR controlled."),
      file("f1", "FOR OFFICIAL USE ONLY"),
      file("f2", "DFARS 252.204-7012 applies"),
    ]);
    expect(stopSources(marks)).toEqual([
      { kind: "body", name: "Email text" },
      { kind: "file", fileId: "f1", name: "f1.pdf" },
    ]);
  });

  it("cuts long lines to an excerpt around the match", () => {
    const long = `${"x ".repeat(200)}CUI${" y".repeat(200)}`;
    const [m] = scanControlledData([body(long)]);
    expect(m?.excerpt.length).toBeLessThanOrEqual(142);
    expect(m?.excerpt).toContain("CUI");
  });

  it("handles empty and missing text", () => {
    expect(scanControlledData([body(""), file("f", null as unknown as string)])).toEqual([]);
  });
});
