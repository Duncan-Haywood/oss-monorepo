import { describe, expect, it } from "vitest";
import type { GeometryFeatures } from "./geometry";
import {
  bandFor,
  formatZone,
  iso2768AtPartSizes,
  partSizesFromGeometry,
  readTolerances,
  toleranceNote,
} from "./tolerance";

const zones = (text: string) => readTolerances(text).reads.map((r) => [r.kind, r.zoneIn]);

describe("readTolerances", () => {
  it("reads bilateral tolerances in the ways drawings and emails write them", () => {
    expect(zones("+/- .005 unless noted")).toEqual([["bilateral", 0.01]]);
    expect(zones("±0.0005 on the bore")).toEqual([["bilateral", 0.001]]);
    expect(zones("+- .001")).toEqual([["bilateral", 0.002]]);
    expect(zones('± .002"')).toEqual([["bilateral", 0.004]]);
    expect(zones("+ / - 0.01 in")).toEqual([["bilateral", 0.02]]);
  });

  it("reads a title block's tolerance list in order, and finds the tightest", () => {
    const s = readTolerances("X.X ±.03  X.XX ±.01  X.XXX ±.005  angles ±0.5°");
    expect(s.reads.map((r) => r.text)).toEqual(["±.03", "±.01", "±.005"]);
    expect(s.tightest?.text).toBe("±.005");
    expect(s.tightest?.band).toBe("standard");
  });

  it("reads unequal limits as their full zone, and does not read them again as bilateral", () => {
    expect(zones("Ø.5000 +.0005/-.0000")).toEqual([["unequal", 0.0005]]);
    expect(zones("+.002/-.000")).toEqual([["unequal", 0.002]]);
    expect(zones("-0.000 +0.002")).toEqual([["unequal", 0.002]]);
    expect(zones("+0.1/-0.05 mm")).toEqual([["unequal", 0.0059055]]);
  });

  it("reads limits on one side of nominal as their difference (redteam 2026-12-02)", () => {
    // An H7 bore written as deviations: 0.021 mm zone, a tight tolerance that was not read at all.
    expect(zones("Ø20 +0.021/+0.000 mm")).toEqual([["unequal", 0.0008268]]);
    expect(zones("-0.02/-0.05 mm")).toEqual([["unequal", 0.0011811]]);
    expect(zones("10 mm +0.1/+0.05")).toEqual([["unequal", 0.0019685]]);
    // A date or a glued part number is not a pair of same-side limits.
    expect(zones("rev 2024-12-02")).toEqual([]);
    expect(zones("PN 4-12-02")).toEqual([]);
  });

  it("reads a bare zero limit as unilateral (redteam 2026-12-02)", () => {
    expect(zones("Ø20 mm +0.05/0")).toEqual([["unequal", 0.0019685]]);
    expect(zones("Ø20 mm 0/-0.05")).toEqual([["unequal", 0.0019685]]);
    expect(zones("Ø.500 +.002/0")).toEqual([["unequal", 0.002]]);
    // Not read again as a bilateral or a limit pair.
    expect(readTolerances("Ø20 mm +0.05/0").reads).toHaveLength(1);
    // A zero glued to a digit is not a bare zero ("10/-0.05").
    expect(zones("10/-0.05 mm")).toEqual([]);
  });

  it("reads millimetres and microns, with a comma decimal", () => {
    expect(zones("±0,02 mm")).toEqual([["bilateral", 0.0015748]]);
    expect(zones("±0.1mm")).toEqual([["bilateral", 0.007874]]);
    expect(zones("±5 µm")).toEqual([["bilateral", 0.0003937]]);
    // A unitless number takes the text's millimetres when the text says mm and never inches.
    expect(zones("Allgemeintoleranz ±0,1, Bohrung ±0,01 mm")).toEqual([
      ["bilateral", 0.007874],
      ["bilateral", 0.0007874],
    ]);
  });

  it("skips angles", () => {
    expect(zones("±1°")).toEqual([]);
    expect(zones("± 0.5 deg")).toEqual([]);
  });

  it("reads an ISO 2768 general class at its 6-30 mm value, flagged as a size assumption", () => {
    const s = readTolerances("General tolerances ISO 2768-mK");
    expect(s.reads).toHaveLength(1);
    expect(s.tightest).toMatchObject({ kind: "general", sizeAssumed: true, band: "standard" });
    expect(s.tightest?.zoneIn).toBe(0.015748);
    expect(readTolerances("ISO 2768 f").tightest?.band).toBe("close");
  });

  it("reads ISO 286 fits at their 18-30 mm zone, not threads, roughness grades or revisions", () => {
    const s = readTolerances("Bore H7/g6, pin h6");
    expect(s.reads.map((r) => [r.text, r.band])).toEqual([
      ["H7", "precision"],
      ["g6", "precision"],
      ["h6", "precision"],
    ]);
    expect(readTolerances("Slot H11").tightest?.band).toBe("close");
    expect(zones("M6x1 thread, M8 x 1.25, Rev H2, surface N7, 1/4-20")).toEqual([]);
    expect(zones("Bore H7.")).toHaveLength(1);
  });

  it("reads a fit at the nominal size the callout gives (ISO 286-1 table 1)", () => {
    const at = (t: string) => readTolerances(t).tightest;
    // H7: 15 µm over 6 up to 10 mm, 25 µm over 30 up to 50, 63 µm over 400 up to 500.
    expect(at("Ø8 H7")).toMatchObject({ text: "Ø8 H7", sizeMm: 8, grade: 7, sizeAssumed: false });
    expect(at("Ø8 H7")?.zoneIn).toBe(Math.round((0.015 / 25.4) * 1e7) / 1e7);
    expect(at("40H7")?.zoneIn).toBe(Math.round((0.025 / 25.4) * 1e7) / 1e7);
    expect(at("DIA 450 g6")?.zoneIn).toBe(Math.round((0.04 / 25.4) * 1e7) / 1e7);
    // A range's upper limit belongs to it: 30 mm is "over 18 up to 30".
    expect(at("Ø30 H7")?.zoneIn).toBe(at("H7")?.zoneIn);
    // A small bore is tighter than the 18-30 mm assumption: 10 µm at 3 mm for H7.
    expect(at("Ø3 H7")?.zoneIn).toBe(Math.round((0.01 / 25.4) * 1e7) / 1e7);
    // Inch sizes: marked, or written inch-style (two or more decimals) in an inch text.
    expect(at('Ø.750" H7')?.sizeMm).toBeCloseTo(19.05, 6);
    expect(at("Ø.750 H7")?.sizeMm).toBeCloseTo(19.05, 6);
    expect(at("Ø12.5 h6")?.sizeMm).toBe(12.5);
    // Past the table, not a fit; a standard's number is not a size.
    expect(at("Ø600 H7")).toBeNull();
    expect(at("ISO 286 H7")).toMatchObject({ text: "H7", sizeMm: null, sizeAssumed: true });
    // Threads and part numbers glued to letters are still not fits.
    expect(zones("M6x1 6H, BRK20H7")).toEqual([]);
  });

  it("reads limit dimensions written as two sizes", () => {
    expect(zones(".4995/.5000")).toEqual([["limits", 0.0005]]);
    expect(zones("Bore 1.2500 - 1.2510")).toEqual([["limits", 0.001]]);
    expect(zones("12.000-12.010 mm")).toEqual([["limits", 0.0003937]]);
    expect(zones("1.250 TO 1.255")).toEqual([["limits", 0.005]]);
    // Different decimals, far apart or single-decimal values are not limits.
    expect(zones(".500/.5005")).toEqual([]);
    expect(zones("2.50/7.50")).toEqual([]);
    expect(zones("1.5-1.6")).toEqual([]);
    // Unequal limits stay unequal, not read again as two sizes.
    expect(zones("+.002/-.000")).toEqual([["unequal", 0.002]]);
  });

  it("returns nothing for empty, missing or tolerance-free text", () => {
    expect(readTolerances(null)).toEqual({ reads: [], tightest: null });
    expect(readTolerances("")).toEqual({ reads: [], tightest: null });
    expect(readTolerances("per drawing")).toEqual({ reads: [], tightest: null });
    expect(readTolerances("Qty 10 - 20 pcs, 6061-T6")).toEqual({ reads: [], tightest: null });
  });
});

describe("bands", () => {
  it("puts each zone in its band at the edges", () => {
    expect(bandFor(0.01)).toBe("standard"); // ±.005
    expect(bandFor(0.0099)).toBe("close");
    expect(bandFor(0.002)).toBe("close"); // ±.001
    expect(bandFor(0.0019)).toBe("tight");
    expect(bandFor(0.001)).toBe("tight"); // ±.0005
    expect(bandFor(0.0009)).toBe("precision");
  });

  it("puts ±.0005 exactly on the tight edge despite float sums", () => {
    expect(readTolerances("±.0005").tightest?.band).toBe("tight");
    expect(readTolerances("+.0007/-.0003").tightest?.band).toBe("tight");
  });
});

describe("toleranceNote", () => {
  it("names the tightest, its zone in both units and what to check", () => {
    const note = toleranceNote("X.XX ±.01, bore ±.0005");
    expect(note?.band).toBe("tight");
    expect(note?.line).toBe("Tight: ±.0005, a 0.0010 in (0.025 mm) zone (tightest of 2 read).");
    expect(note?.advice).toMatch(/run time/);
  });

  it("says when the zone assumes a size", () => {
    expect(toleranceNote("H7")?.line).toBe(
      "Precision: H7, a 0.00083 in (0.021 mm) zone, for an 18-30 mm feature (ISO 286).",
    );
    expect(toleranceNote("ISO 2768-m")?.line).toContain("for a 6-30 mm feature (ISO 2768-1)");
  });

  it("names the size range when the callout gives the size", () => {
    expect(toleranceNote("Ø40 H7")?.line).toBe(
      "Precision: Ø40 H7, a 0.00098 in (0.025 mm) zone, IT7 for 30-50 mm (ISO 286).",
    );
    expect(toleranceNote(".4995/.5000")?.line).toBe(
      "Precision: .4995/.5000, a 0.00050 in (0.013 mm) zone.",
    );
  });

  it("is null when nothing is read", () => {
    expect(toleranceNote("see drawing")).toBeNull();
  });

  it("formats zones", () => {
    expect(formatZone(0.01)).toBe("0.0100 in (0.25 mm)");
    expect(formatZone(0.0005)).toBe("0.00050 in (0.013 mm)");
  });
});

describe("ISO 2768 at the size written with the class", () => {
  const general = (text: string) => {
    const t = readTolerances(text).reads.find((r) => r.kind === "general");
    return t
      ? {
          text: t.text,
          sizeMm: t.sizeMm,
          assumed: t.sizeAssumed,
          zoneMm: Math.round(t.zoneIn * 25.4 * 1000) / 1000,
        }
      : null;
  };

  it("reads a size before the class", () => {
    expect(general("Ø40 ISO 2768-m")).toEqual({
      text: "Ø40 ISO 2768-m",
      sizeMm: 40,
      assumed: false,
      zoneMm: 0.6,
    });
    expect(general("120 mm per ISO 2768-f")).toMatchObject({ sizeMm: 120, zoneMm: 0.3 });
    expect(general("DIA 2.5 ISO 2768-mK")).toMatchObject({ sizeMm: 2.5, zoneMm: 0.2 });
    expect(general("450: ISO 2768-c")).toMatchObject({ sizeMm: 450, zoneMm: 4 });
  });

  it("reads a size after the class", () => {
    expect(general("ISO 2768-m at 40")).toMatchObject({ sizeMm: 40, zoneMm: 0.6, assumed: false });
    expect(general("ISO 2768-v @ Ø1500 mm")).toMatchObject({ sizeMm: 1500, zoneMm: 12 });
    expect(general("ISO 2768-f for 3000 mm")).toMatchObject({
      sizeMm: null,
      assumed: true,
      zoneMm: 0.2,
    });
  });

  it("reads an inch size as inches", () => {
    expect(general('2" ISO 2768-m')).toMatchObject({ sizeMm: 50.8, zoneMm: 0.6 });
    expect(general("Ø1.500 ISO 2768-m, all dims in inches")).toMatchObject({
      zoneMm: 0.6,
      assumed: false,
    });
  });

  it("falls back to the 6-30 mm value where the table has none", () => {
    expect(general("Ø2 ISO 2768-v")).toMatchObject({ sizeMm: null, assumed: true, zoneMm: 2 });
    expect(general("0.3 ISO 2768-m")).toMatchObject({ sizeMm: null, assumed: true, zoneMm: 0.4 });
    expect(general("5000 ISO 2768-m")).toMatchObject({ sizeMm: null, assumed: true });
  });

  it("does not take another read's number, a scale, a thread or a temperature as the size", () => {
    expect(general("±0.1 ISO 2768-m")).toEqual({
      text: "ISO 2768-m",
      sizeMm: null,
      assumed: true,
      zoneMm: 0.4,
    });
    expect(zones("±0.1 ISO 2768-m")).toHaveLength(2);
    expect(general("SCALE 1:2 ISO 2768-m")).toMatchObject({ sizeMm: null, assumed: true });
    expect(general("M40 ISO 2768-m")).toMatchObject({ sizeMm: null, assumed: true });
    expect(general("ISO 2768-m at 20 °C")).toMatchObject({ sizeMm: null, assumed: true });
    expect(general("General tolerances ISO 2768-mK")).toMatchObject({
      sizeMm: null,
      assumed: true,
      zoneMm: 0.4,
    });
  });

  it("names the size range in the note", () => {
    expect(toleranceNote("Ø40 ISO 2768-f")?.line).toBe(
      "Standard: Ø40 ISO 2768-f, a 0.0118 in (0.30 mm) zone, for 30-120 mm (ISO 2768-1).",
    );
    expect(toleranceNote("ISO 2768-f at 2")?.line).toContain("for 0.5-3 mm (ISO 2768-1)");
  });
});

describe("ISO 2768 at the part's measured sizes", () => {
  // A 10 x 4 x 0.5 in plate with two 0.25 in holes, measured from its STEP file.
  const plate: GeometryFeatures = {
    format: "step",
    volumeIn3: 19.9,
    boundingBoxIn: { xIn: 10, yIn: 4, zIn: 0.5 },
    surfaceAreaIn2: null,
    holes: [{ diameterIn: 0.25, depthIn: 0.5, count: 2, threaded: false }],
    confidence: { boundingBox: "high", volume: "high", holes: "high" },
    source: "test",
  };

  it("lists the box's sides and the hole diameters in mm, without a DXF's zero thickness", () => {
    const sizes = partSizesFromGeometry(plate);
    expect(sizes.map((s) => s.label)).toEqual([
      "254 mm side (overall)",
      "101.6 mm side (overall)",
      "12.7 mm side (overall)",
      "Ø6.35 mm hole",
    ]);
    const flat = { ...plate, format: "dxf" as const, boundingBoxIn: { xIn: 10, yIn: 10, zIn: 0 } };
    expect(partSizesFromGeometry(flat).map((s) => s.label)).toEqual([
      "254 mm side (overall)",
      "Ø6.35 mm hole",
    ]);
  });

  it("gives nothing the parser rates low (a unit it assumed), and nothing for no file", () => {
    const assumed = {
      ...plate,
      confidence: { boundingBox: "low", volume: "low", holes: "low" },
    } as GeometryFeatures;
    expect(partSizesFromGeometry(assumed)).toEqual([]);
    expect(partSizesFromGeometry(null)).toEqual([]);
    const holesLow = {
      ...plate,
      confidence: { boundingBox: "high", volume: "high", holes: "low" },
    };
    expect(partSizesFromGeometry(holesLow as GeometryFeatures).map((s) => s.label)).not.toContain(
      "Ø6.35 mm hole",
    );
  });

  it("finds the tightest and loosest size by hand from ISO 2768-1 table 1", () => {
    // m: 6.35 mm (6-30) ±0.2; 12.7 (6-30) ±0.2; 101.6 (30-120) ±0.3; 254 (120-400) ±0.5.
    const at = iso2768AtPartSizes("m", partSizesFromGeometry(plate));
    expect(at?.tightest).toMatchObject({ label: "Ø6.35 mm hole", plusMinusMm: 0.2 });
    expect(at?.loosest).toMatchObject({ label: "254 mm side (overall)", plusMinusMm: 0.5 });
    // A size outside the table (0.3 mm) is skipped; none in the table gives null.
    expect(iso2768AtPartSizes("m", [{ label: "x", mm: 0.3 }])).toBeNull();
    expect(iso2768AtPartSizes("v", [{ label: "x", mm: 2 }])).toBeNull();
    // A full tie (same ± at the same size) keeps the size listed first.
    const tie = iso2768AtPartSizes("m", [
      { label: "first", mm: 10 },
      { label: "second", mm: 10 },
    ]);
    expect(tie?.tightest.label).toBe("first");
  });

  it("reads a class with no size at the part's tightest size instead of assuming 6-30 mm", () => {
    const partSizes = partSizesFromGeometry(plate);
    const r = readTolerances("UNLESS OTHERWISE SPECIFIED ISO 2768-f", { partSizes }).tightest;
    // f at 6.35 mm is ±0.1 (6-30 mm), loosest ±0.2 at 254 mm (120-400 mm).
    expect(r).toMatchObject({
      kind: "general",
      sizeAssumed: false,
      sizeMm: 6.35,
      partSize: {
        label: "Ø6.35 mm hole",
        loosest: { label: "254 mm side (overall)", plusMinusMm: 0.2 },
      },
    });
    expect(Math.round((r?.zoneIn ?? 0) * 25.4 * 1000) / 1000).toBe(0.2);
    const note = toleranceNote("ISO 2768-f", { partSizes });
    expect(note?.detail).toBe(
      "ISO 2768-f, a 0.0079 in (0.20 mm) zone, at the part's Ø6.35 mm hole from its CAD file (6-30 mm, ISO 2768-1); ±0.2 mm at its 254 mm side (overall).",
    );
  });

  it("reads a small part tighter than the old 6-30 mm assumption", () => {
    // A 5 x 3 x 2 mm pin: f at 5 mm is ±0.05 (3-6 mm), half the assumed ±0.1.
    const pin = [
      { label: "5 mm side (overall)", mm: 5 },
      { label: "3 mm side (overall)", mm: 3 },
      { label: "2 mm side (overall)", mm: 2 },
    ];
    const r = readTolerances("ISO 2768-fH", { partSizes: pin }).tightest;
    expect(r?.sizeMm).toBe(2);
    expect(r?.partSize?.loosest).toBeNull();
    expect(Math.round((r?.zoneIn ?? 0) * 25.4 * 1000) / 1000).toBe(0.1);
  });

  it("keeps a size written with the class over the part's sizes, and the assumption with none", () => {
    const partSizes = partSizesFromGeometry(plate);
    const written = readTolerances("Ø40 ISO 2768-m", { partSizes }).tightest;
    expect(written).toMatchObject({ sizeMm: 40, sizeAssumed: false });
    expect(written?.partSize).toBeUndefined();
    const none = readTolerances("ISO 2768-m").tightest;
    expect(none).toMatchObject({ sizeMm: null, sizeAssumed: true });
    expect(toleranceNote("ISO 2768-m", { partSizes: [] })?.detail).toContain(
      "for a 6-30 mm feature",
    );
  });
});
