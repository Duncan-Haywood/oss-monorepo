import { describe, expect, it } from "vitest";
import { costInputsSchema, MAX_PARTS_PER_STOCK } from "./costing";
import {
  nestLayout,
  nestLayoutForPart,
  nestSummary,
  nestYield,
  partsPerSheetFromNest,
  sheetStockOf,
} from "./nest";

const sheet = (widthIn: number, lengthIn: number, gapIn = 0) => ({ widthIn, lengthIn, gapIn });

describe("nestYield", () => {
  it("fills a sheet exactly when the part divides it", () => {
    const r = nestYield(12, 24, sheet(48, 96));
    expect(r?.partsPerSheet).toBe(16);
    expect(r?.upperBound).toBe(16);
    expect(r?.utilisation).toBeCloseTo(1, 9);
  });

  it("takes either side order of the part", () => {
    expect(nestYield(24, 12, sheet(48, 96))?.partsPerSheet).toBe(16);
  });

  it("keeps the gap between parts and from both sheet edges", () => {
    // 11.5 + 0.25 pitch: 0.25 + 4 × 11.75 = 47.25 ≤ 48 across, 0.25 + 4 × 23.75 = 95.25 ≤ 96 along.
    expect(nestYield(11.5, 23.5, sheet(48, 96, 0.25))?.partsPerSheet).toBe(16);
    // 11.75 + 0.25: four across would need 48.25 in, so a plain fill is 3 × 3; the 23.75 in left
    // along the length takes one more part turned (24 across, 12 along), so at least 10 (the
    // search may find another layout of the same count).
    const r = nestYield(11.75, 23.75, sheet(48, 96, 0.25));
    expect(r?.partsPerSheet).toBe(10);
    expect(r?.blocks.reduce((n, b) => n + b.across * b.along, 0)).toBe(10);
  });

  it("does not lose a part to floating point at an exact fit", () => {
    expect(nestYield(8, 8, sheet(48, 48))?.partsPerSheet).toBe(36);
    expect(nestYield(0.1, 0.3, sheet(0.3, 0.9))?.partsPerSheet).toBe(9);
  });

  it("mixes orientations when one block beside another fits more", () => {
    // 2 × 3 parts on a 7 × 5 sheet: one plain row of three (3 in along) and two turned in the
    // 7 × 2 strip after it make 5, the area bound; either orientation alone fits 3 or 4.
    const r = nestYield(2, 3, sheet(7, 5));
    expect(r?.partsPerSheet).toBe(5);
    expect(r?.upperBound).toBe(5);
    expect(r?.blocks.reduce((n, b) => n + b.across * b.along, 0)).toBe(5);
    expect(r?.blocks.some((b) => b.turned)).toBe(true);
    expect(r?.blocks.some((b) => !b.turned)).toBe(true);
    expect(r?.utilisation).toBeCloseTo(30 / 35, 9);
  });

  it("tries a block of a single column beside the rest", () => {
    // 2 × 3 parts on a 5 × 6 sheet: one turned column (3 in across, three along) and one plain
    // column in the 2 in strip beside it (two along) make 5; any split of two or more columns
    // leaves no room, and either orientation alone fits 4.
    const r = nestYield(2, 3, sheet(5, 6));
    expect(r?.partsPerSheet).toBe(5);
    expect(r?.blocks).toEqual([
      { across: 1, along: 3, turned: true },
      { across: 1, along: 2, turned: false },
    ]);
  });

  it("skips the split search past 400 pieces along an edge (the runtime cap)", () => {
    // 401 plain columns of 2 × 3 fit across 803 in, so only the homogeneous and row splits are
    // tried: 935. A column split would find 936; raising the cap trades that one part for a
    // search that grows with the square of the pieces along the edge.
    expect(nestYield(2, 3, sheet(803, 7))?.partsPerSheet).toBe(935);
    expect(nestYield(2, 3, sheet(7, 803))?.partsPerSheet).toBe(935);
  });

  it("is null for a part thinner than the thousandth it is counted in (never Infinity)", () => {
    // 0.0004 in rounds to 0 thousandths: with no gap the pitch was 0 and the count Infinity,
    // which priced the line's material at 0 sheets.
    expect(nestYield(0.0004, 2, sheet(48, 96))).toBeNull();
    expect(nestYield(2, 0.0004, sheet(48, 96))).toBeNull();
    expect(nestYield(0.0004, 0.0004, sheet(48, 96))).toBeNull();
    // With a gap too: a side too thin to measure leaves the count to the estimator.
    expect(nestYield(0.0004, 2, sheet(48, 96, 0.125))).toBeNull();
    expect(nestYield(0.0005, 2, sheet(48, 96, 0.125))?.partsPerSheet).toBeGreaterThan(0);
  });

  it("turns the part when only the turned way fits", () => {
    // 10 × 30 on a 40 wide × 20 long sheet: the long side must run across.
    const r = nestYield(10, 30, sheet(40, 20));
    expect(r?.partsPerSheet).toBe(2);
    expect(r?.blocks).toEqual([{ across: 1, along: 2, turned: true }]);
  });

  it("is null when nothing fits or an input is missing", () => {
    expect(nestYield(50, 60, sheet(48, 48))).toBeNull();
    expect(nestYield(48, 48, sheet(48, 48, 0.1))).toBeNull();
    expect(nestYield(0, 5, sheet(48, 96))).toBeNull();
    expect(nestYield(5, 5, sheet(48, -1))).toBeNull();
    expect(nestYield(5, 5, sheet(48, 96, -0.1))).toBeNull();
    expect(nestYield(Number.NaN, 5, sheet(48, 96))).toBeNull();
    expect(nestYield(5, 5, sheet(0.1, 96, 0.1))).toBeNull();
  });

  it("never counts more than the area bound and never less than a plain fill", () => {
    // A small deterministic generator, so a failure names its case.
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let k = 0; k < 300; k++) {
      const pw = Math.round((0.5 + rnd() * 20) * 8) / 8;
      const pl = Math.round((0.5 + rnd() * 30) * 8) / 8;
      const s = sheet(
        [36, 48, 60][k % 3] as number,
        [96, 120, 144][(k >> 1) % 3] as number,
        [0, 0.125, 0.25][k % 3] as number,
      );
      const r = nestYield(pw, pl, s);
      const pitchS = Math.min(pw, pl) + s.gapIn;
      const pitchL = Math.max(pw, pl) + s.gapIn;
      const W = s.widthIn - s.gapIn;
      const L = s.lengthIn - s.gapIn;
      const plain = Math.max(
        Math.floor(W / pitchS + 1e-9) * Math.floor(L / pitchL + 1e-9),
        Math.floor(W / pitchL + 1e-9) * Math.floor(L / pitchS + 1e-9),
      );
      if (plain === 0) {
        expect(r, `${pw}×${pl}`).toBeNull();
        continue;
      }
      expect(r?.partsPerSheet, `${pw}×${pl} on ${JSON.stringify(s)}`).toBeGreaterThanOrEqual(plain);
      expect(r?.partsPerSheet as number).toBeLessThanOrEqual(r?.upperBound as number);
      expect(r?.blocks.reduce((n, b) => n + b.across * b.along, 0)).toBe(r?.partsPerSheet);
      expect(r?.utilisation as number).toBeLessThanOrEqual(1);
    }
  });

  it("stays quick for tiny parts on a large sheet", () => {
    const t = performance.now();
    const r = nestYield(0.375, 0.5, sheet(60, 144, 0.0625));
    expect(r?.partsPerSheet).toBeGreaterThan(30_000);
    expect(performance.now() - t).toBeLessThan(2_000);
  });
});

describe("partsPerSheetFromNest", () => {
  const flat = (widthIn: number, heightIn: number) => ({
    widthIn,
    heightIn,
    confidence: "high" as const,
  });

  it("counts a flat pattern on the material's sheet, and stays out of a low-confidence read", () => {
    expect(partsPerSheetFromNest(flat(2, 3), sheet(7, 5))).toBe(5);
    expect(partsPerSheetFromNest({ ...flat(2, 3), confidence: "low" }, sheet(7, 5))).toBeNull();
    expect(partsPerSheetFromNest(null, sheet(7, 5))).toBeNull();
    expect(partsPerSheetFromNest(flat(2, 3), null)).toBeNull();
  });

  it("only gives a count the line's inputs accept, so the draft still saves", () => {
    // 0.1 in squares on a 60 × 144 sheet with no gap: 864,000, past what a line stores.
    expect(nestYield(0.1, 0.1, sheet(60, 144))?.partsPerSheet).toBeGreaterThan(MAX_PARTS_PER_STOCK);
    expect(partsPerSheetFromNest(flat(0.1, 0.1), sheet(60, 144))).toBeNull();
    expect(partsPerSheetFromNest(flat(0.0004, 2), sheet(48, 96))).toBeNull();
    const n = partsPerSheetFromNest(flat(0.5, 0.5), sheet(60, 144));
    expect(n).toBe(34_560);
    const inputs = costInputsSchema.safeParse({
      quantities: [1],
      material: { materialId: "m", partsPerStock: n },
      operations: [],
    });
    expect(inputs.success).toBe(true);
  });
});

describe("sheetStockOf", () => {
  it("needs width, length and gap, and keeps a gap of 0", () => {
    expect(sheetStockOf({ sheetWidthIn: 48, sheetLengthIn: 96, nestGapIn: 0 })).toEqual(
      sheet(48, 96, 0),
    );
    expect(sheetStockOf({ sheetWidthIn: 48, sheetLengthIn: 96, nestGapIn: null })).toBeNull();
    expect(sheetStockOf({ sheetWidthIn: null, sheetLengthIn: 96, nestGapIn: 0.1 })).toBeNull();
  });
});

describe("nestLayout", () => {
  const overlaps = (
    a: { xIn: number; yIn: number; acrossIn: number; alongIn: number },
    b: typeof a,
    gap: number,
  ) =>
    a.xIn < b.xIn + b.acrossIn + gap - 1e-9 &&
    b.xIn < a.xIn + a.acrossIn + gap - 1e-9 &&
    a.yIn < b.yIn + b.alongIn + gap - 1e-9 &&
    b.yIn < a.yIn + a.alongIn + gap - 1e-9;

  const check = (w: number, l: number, s: ReturnType<typeof sheet>) => {
    const r = nestLayout(w, l, s);
    if (!r) throw new Error("no layout");
    expect(r.parts).toHaveLength(r.partsPerSheet);
    for (const p of r.parts) {
      // Inside the sheet with the edge gap on every side.
      expect(p.xIn).toBeGreaterThanOrEqual(s.gapIn - 1e-9);
      expect(p.yIn).toBeGreaterThanOrEqual(s.gapIn - 1e-9);
      expect(p.xIn + p.acrossIn + s.gapIn).toBeLessThanOrEqual(s.widthIn + 1e-9);
      expect(p.yIn + p.alongIn + s.gapIn).toBeLessThanOrEqual(s.lengthIn + 1e-9);
      // The flat rectangle itself, in one of its two orientations.
      expect([p.acrossIn, p.alongIn].sort((a, b) => a - b)).toEqual(
        [w, l].sort((a, b) => a - b).map((v) => expect.closeTo(v, 6)),
      );
    }
    // No two parts closer than the gap.
    for (let i = 0; i < r.parts.length; i++)
      for (let j = i + 1; j < r.parts.length; j++)
        expect(overlaps(must(r.parts[i]), must(r.parts[j]), s.gapIn)).toBe(false);
    return r;
  };

  it("places every counted part on the sheet, gap kept, none overlapping", () => {
    check(12, 24, sheet(48, 96));
    check(11.75, 23.75, sheet(48, 96, 0.25));
    check(2, 3, sheet(7, 5));
    check(2, 3, sheet(5, 6));
    check(5.3, 7.9, sheet(48, 120, 0.375));
    check(10, 30, sheet(40, 20));
  });

  it("puts a mixed layout's turned block beside the plain one", () => {
    const r = check(2, 3, sheet(7, 5));
    expect(r.parts.filter((p) => p.turned).length).toBeGreaterThan(0);
    expect(r.parts.filter((p) => !p.turned).length).toBeGreaterThan(0);
    for (const p of r.parts.filter((q) => q.turned)) expect(p.acrossIn).toBe(3);
  });

  it("starts one gap in from the corner", () => {
    const r = check(11.5, 23.5, sheet(48, 96, 0.25));
    expect(Math.min(...r.parts.map((p) => p.xIn))).toBe(0.25);
    expect(Math.min(...r.parts.map((p) => p.yIn))).toBe(0.25);
  });

  it("agrees with nestYield's count and blocks", () => {
    for (const [w, l, s] of [
      [11.75, 23.75, sheet(48, 96, 0.25)],
      [2, 3, sheet(7, 5)],
      [3.1, 4.7, sheet(36, 48, 0.1)],
    ] as const) {
      const { parts, ...rest } = must(nestLayout(w, l, s));
      expect(rest).toEqual(nestYield(w, l, s));
      expect(parts).toHaveLength(rest.partsPerSheet);
    }
  });

  it("draws nothing a quote line would not count from", () => {
    const stock = sheet(48, 96, 0.25);
    const flat = { widthIn: 10, heightIn: 20, confidence: "high" as const };
    expect(nestLayoutForPart(flat, stock)?.partsPerSheet).toBe(partsPerSheetFromNest(flat, stock));
    expect(nestLayoutForPart({ ...flat, confidence: "low" }, stock)).toBeNull();
    expect(nestLayoutForPart(flat, null)).toBeNull();
    expect(nestLayoutForPart(null, stock)).toBeNull();
  });
});

const must = <T>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error("expected a value");
  return v;
};

describe("nestSummary", () => {
  it("says the count, the sheet and the share of it used", () => {
    const s = sheet(48, 96);
    expect(nestSummary(must(nestYield(12, 24, s)), s)).toBe(
      "16 parts per 48 × 96 in sheet, no gap; 100% of the sheet is parts. No rectangular layout fits more.",
    );
  });

  it("names the area bound when the layout falls short of it", () => {
    const s = sheet(48, 96, 0.25);
    const r = must(nestYield(11.75, 23.75, s));
    expect(r.upperBound).toBeGreaterThan(r.partsPerSheet);
    expect(nestSummary(r, s)).toContain(`By area at most ${r.upperBound} could fit`);
    expect(nestSummary(r, s)).toContain("0.25 in gap");
  });

  it("says one part, not one parts", () => {
    const s = sheet(40, 20);
    expect(nestSummary(must(nestYield(10, 30, s)), s)).toMatch(/^2 parts/);
    expect(nestSummary(must(nestYield(30, 18, s)), s)).toMatch(/^1 part per/);
  });
});
