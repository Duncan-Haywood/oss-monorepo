// Tolerance reader: finds the tolerances written in a part's "Tolerances" text (as extracted from the
// RFQ email or drawing, or typed by the estimator) and says how tight the tightest one is, so the
// estimator checks the run time, the process and the gauging before pricing the line.
//
// It reads, never prices: nothing here changes a cost (docs/ARCHITECTURE.md, "No invented prices").
// The tolerance zone (the full width a dimension may vary) is the measure throughout: ±0.001 in is a
// 0.002 in zone, +.002/-.000 is a 0.002 in zone too.
//
// Read forms:
//   bilateral   ±.005, +/- 0.005, +- .01", ± 0,02 mm, ±5 µm            zone = 2 × value
//   unequal     +.002/-.000, +0.1/-0.05 mm, -0.000 +0.002              zone = upper + lower
//               +0.021/+0.000, -0.02/-0.05 mm (one side of nominal)    zone = the difference
//               +0.05/0, 0/-0.05 (a bare zero limit)                   zone = the other limit
//   general     ISO 2768-f / -m / -c / -v (with or without the K/H/L geometry class): the class's
//               linear value (ISO 2768-1, table 1) at the size written with it (Ø40 ISO 2768-m,
//               "120 mm per ISO 2768-f", "ISO 2768-m at 40"); with no size written, at the sizes the
//               caller passes, read at the one whose ± is smallest: the untoleranced dimensions in
//               the drawing's text (drawing-sizes.ts) or, without them, the part's sizes measured
//               from its CAD file (partSizesFromGeometry: the box's sides and the hole diameters);
//               else for a 6-30 mm feature
//   fits        H7, g6, H7/g6, js6 (ISO 286): the IT grade's zone at the feature's nominal size when
//               the callout gives it (Ø20 H7, 50g6, DIA 8 H7: millimetres, ISO 286-1 table 1 to
//               500 mm), else for an 18-30 mm feature
//   limits      .4995/.5000, 12.000-12.010, 1.250 TO 1.255: two sizes with the same decimals (at
//               least two), close together (zone = the difference)
// Angles (±0.5°, ±1 deg) are skipped. A number with no unit takes the text's unit: millimetres when
// the text says "mm" (or "µm") and never "in" or ", inches otherwise (the shop's own default).

import type { GeometryFeatures } from "./geometry";

export type ToleranceBand = "standard" | "close" | "tight" | "precision";

export type ToleranceKind = "bilateral" | "unequal" | "general" | "fit" | "limits";

export interface ToleranceRead {
  /** The text as written in the field, trimmed. */
  text: string;
  kind: ToleranceKind;
  /** Full tolerance zone, inches (rounded to 0.1 µin so ±0.0005 is exactly 0.001). */
  zoneIn: number;
  /** True when the zone is the typical value for an assumed size (general classes and fits). */
  sizeAssumed: boolean;
  band: ToleranceBand;
  /** Fits and general classes: the nominal size read from the callout, mm ("Ø20 H7" is 20); null when assumed. */
  sizeMm?: number | null;
  /** Fits: the ISO 286 grade (7 for H7). */
  grade?: number;
  /** General classes: the ISO 2768 class letter, lowercase ("m"). */
  iso2768Class?: string;
  /**
   * General classes read at the part's measured sizes (no size written with the class): the size the
   * read is at (the one with the smallest ±) and, when the part has a size where the class allows
   * more, that size and its ± in mm.
   */
  partSize?: {
    label: string;
    loosest: { label: string; plusMinusMm: number } | null;
    /** Where the sizes came from: the CAD file (the default) or the drawing's own dimensions. */
    from?: "cad" | "drawing";
    /** The size is a radius or chamfer height, read on ISO 2768-1 table 2. */
    feature?: "edge";
  };
}

/**
 * A size on the part, in mm, with how to name it to the estimator ("Ø6.6 mm hole"): measured from its
 * CAD file (partSizesFromGeometry), or an untoleranced dimension in its drawing's text
 * (shared/drawing-sizes.ts, `from: "drawing"`).
 */
export interface PartSize {
  label: string;
  mm: number;
  from?: "cad" | "drawing";
  /** A radius or chamfer height (ISO 2768-1 table 2); a linear size (table 1) when absent. */
  feature?: "edge";
}

const fmtMm = (mm: number) => String(Number(mm.toFixed(mm < 10 ? 2 : 1)));

/**
 * The part's own sizes from its measured CAD file, for reading a general tolerance class at them: the
 * bounding box's sides and each distinct hole diameter. Only what the parser rates medium or high (a
 * file whose unit was assumed rates everything low, so it gives nothing); a DXF's zero thickness is
 * not a size. These are the part's real sizes, not a claim that each one is untoleranced on the print.
 */
export function partSizesFromGeometry(g: GeometryFeatures | null | undefined): PartSize[] {
  if (!g) return [];
  const ok = (c: string | undefined) => c !== "low";
  const out: PartSize[] = [];
  const seen = new Set<string>();
  const add = (label: string, inches: number) => {
    const mm = inches * MM_PER_IN;
    if (!(mm > 0) || !Number.isFinite(mm)) return;
    const key = `${label}:${fmtMm(mm)}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ label: label.replace("#", fmtMm(mm)), mm });
  };
  if (ok(g.confidence?.boundingBox)) {
    const box = g.boundingBoxIn;
    for (const side of [box.xIn, box.yIn, box.zIn]) add("# mm side (overall)", side);
  }
  if (ok(g.confidence?.holes)) for (const h of g.holes) add("Ø# mm hole", h.diameterIn);
  return out.slice(0, 50);
}

/**
 * A general class at the part's measured sizes: the size with the smallest ± (smaller size first on a
 * tie) and the one with the largest, or null when the table has a value at none of them.
 */
export function iso2768AtPartSizes(
  cls: string,
  sizes: readonly PartSize[],
): {
  tightest: PartSize & { plusMinusMm: number };
  loosest: PartSize & { plusMinusMm: number };
} | null {
  let tightest: (PartSize & { plusMinusMm: number }) | null = null;
  let loosest: (PartSize & { plusMinusMm: number }) | null = null;
  for (const s of sizes) {
    const pm =
      s.feature === "edge" ? iso2768EdgePlusMinusMm(cls, s.mm) : iso2768PlusMinusMm(cls, s.mm);
    if (pm == null) continue;
    const at = { ...s, plusMinusMm: pm };
    if (
      !tightest ||
      pm < tightest.plusMinusMm ||
      (pm === tightest.plusMinusMm && s.mm < tightest.mm)
    )
      tightest = at;
    if (!loosest || pm > loosest.plusMinusMm || (pm === loosest.plusMinusMm && s.mm > loosest.mm))
      loosest = at;
  }
  return tightest && loosest ? { tightest, loosest } : null;
}

export interface ToleranceSummary {
  reads: ToleranceRead[];
  /** The read with the smallest zone; null when nothing was read. */
  tightest: ToleranceRead | null;
}

export const MM_PER_IN = 25.4;

/**
 * Zone limits in inches, smallest first. Shop-floor rules of thumb, not a standard:
 * ±0.005 in and looser is standard machining; ±0.001 up to ±0.005 is close; ±0.0005 up to ±0.001
 * is tight; tighter than ±0.0005 is precision (often grinding, honing or a CMM check).
 */
export const BAND_LIMITS_IN: { band: ToleranceBand; belowIn: number }[] = [
  { band: "precision", belowIn: 0.001 },
  { band: "tight", belowIn: 0.002 },
  { band: "close", belowIn: 0.01 },
];

export const BAND_LABEL: Record<ToleranceBand, string> = {
  standard: "Standard",
  close: "Close",
  tight: "Tight",
  precision: "Precision",
};

export const BAND_ADVICE: Record<ToleranceBand, string> = {
  standard: "Standard machining tolerance.",
  close: "Holdable on most CNC mills and lathes; check the setup and the gauges the feature needs.",
  tight:
    "Usually means finish passes, a slower cycle and in-process gauging; check the run time on this line.",
  precision:
    "Often means grinding, honing, a temperature-stable check or a CMM; confirm the shop can hold and measure it before quoting.",
};

/**
 * ISO 2768-1 table 1, permissible deviations for linear dimensions: the class's ± value in mm for each
 * nominal size range, "over" the previous limit "up to and including" this one (the first range is
 * over 0.5 mm). null where the standard gives no value (fine over 2000 mm, very coarse up to 3 mm).
 */
export const ISO2768_SIZE_LIMITS_MM = [3, 6, 30, 120, 400, 1000, 2000, 4000] as const;
export const ISO2768_LINEAR_MM: Record<string, readonly (number | null)[]> = {
  f: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, null],
  m: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  v: [null, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};
/** The 6-30 mm column, used when the callout gives no size. */
const ISO2768_ASSUMED_RANGE = 2;

/** "30-120 mm": the ISO 2768-1 size range a nominal size falls in, or null outside 0.5-4000 mm. */
export function iso2768RangeLabel(sizeMm: number): string | null {
  if (!(sizeMm > 0.5)) return null;
  const i = ISO2768_SIZE_LIMITS_MM.findIndex((hi) => sizeMm <= hi);
  if (i < 0) return null;
  return `${i === 0 ? 0.5 : ISO2768_SIZE_LIMITS_MM[i - 1]}-${ISO2768_SIZE_LIMITS_MM[i]} mm`;
}

/**
 * The class's ± value in mm at a nominal size (null: no size, the 6-30 mm value), or null when the
 * class is unknown, the size is outside the table, or the standard gives no value there.
 */
export function iso2768PlusMinusMm(cls: string, sizeMm: number | null): number | null {
  const row = ISO2768_LINEAR_MM[cls.toLowerCase()];
  if (!row) return null;
  if (sizeMm == null) return row[ISO2768_ASSUMED_RANGE] ?? null;
  if (!(sizeMm > 0.5)) return null;
  const i = ISO2768_SIZE_LIMITS_MM.findIndex((hi) => sizeMm <= hi);
  return i < 0 ? null : (row[i] ?? null);
}

/**
 * ISO 2768-1 table 2, permissible deviations for broken edges (external radii and chamfer heights):
 * the class's ± value in mm for 0.5-3 mm, over 3-6 mm and over 6 mm. Fine and medium share a row, as
 * do coarse and very coarse. Looser than table 1 at the same size (R2 under m is ±0.2, a 2 mm length
 * ±0.1), so a radius is the tightest size on a drawing only when its lengths are all large.
 */
export const ISO2768_EDGE_LIMITS_MM = [3, 6] as const;
export const ISO2768_EDGE_MM: Record<string, readonly number[]> = {
  f: [0.2, 0.5, 1],
  m: [0.2, 0.5, 1],
  c: [0.4, 1, 2],
  v: [0.4, 1, 2],
};

/** "over 6 mm": the ISO 2768-1 table 2 range a radius or chamfer height falls in, or null below 0.5 mm. */
export function iso2768EdgeRangeLabel(sizeMm: number): string | null {
  if (!(sizeMm >= 0.5)) return null;
  if (sizeMm <= 3) return "0.5-3 mm";
  if (sizeMm <= 6) return "3-6 mm";
  return "over 6 mm";
}

/** The class's ± in mm at a radius or chamfer height, or null for an unknown class or below 0.5 mm. */
export function iso2768EdgePlusMinusMm(cls: string, sizeMm: number): number | null {
  const row = ISO2768_EDGE_MM[cls.toLowerCase()];
  if (!row || !(sizeMm >= 0.5)) return null;
  const i = ISO2768_EDGE_LIMITS_MM.findIndex((hi) => sizeMm <= hi);
  return row[i < 0 ? ISO2768_EDGE_LIMITS_MM.length : i] ?? null;
}

/**
 * ISO 286-1 table 1, standard tolerance grades IT5 to IT11: the zone in µm for each nominal size
 * range, "over" the previous limit "up to and including" this one (the first range is up to 3 mm).
 */
export const IT_SIZE_LIMITS_MM = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500] as const;
export const IT_GRADES_UM: Record<number, readonly number[]> = {
  5: [4, 5, 6, 8, 9, 11, 13, 15, 18, 20, 23, 25, 27],
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40],
  7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63],
  8: [14, 18, 22, 27, 33, 39, 46, 54, 63, 72, 81, 89, 97],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155],
  10: [40, 48, 58, 70, 84, 100, 120, 140, 160, 185, 210, 230, 250],
  11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400],
};
/** The 18-30 mm column, used when the callout gives no size. */
const ASSUMED_RANGE = 4;

/** "18-30 mm": the ISO 286 size range a nominal size falls in. */
export function itRangeLabel(sizeMm: number): string | null {
  const i = IT_SIZE_LIMITS_MM.findIndex((hi) => sizeMm <= hi);
  if (i < 0 || !(sizeMm > 0)) return null;
  return `${i === 0 ? 0 : IT_SIZE_LIMITS_MM[i - 1]}-${IT_SIZE_LIMITS_MM[i]} mm`;
}

/** The IT grade's zone in µm at a nominal size (null: no size, the 18-30 mm value), or null. */
export function itZoneUm(grade: number, sizeMm: number | null): number | null {
  const row = IT_GRADES_UM[grade];
  if (!row) return null;
  if (sizeMm == null) return row[ASSUMED_RANGE] ?? null;
  const i = IT_SIZE_LIMITS_MM.findIndex((hi) => sizeMm <= hi);
  return i < 0 || !(sizeMm > 0) ? null : (row[i] ?? null);
}

export function bandFor(zoneIn: number): ToleranceBand {
  for (const { band, belowIn } of BAND_LIMITS_IN) {
    if (zoneIn < belowIn) return band;
  }
  return "standard";
}

function roundZone(zoneIn: number): number {
  return Math.round(zoneIn * 1e7) / 1e7;
}

const NUM = String.raw`(\d+(?:[.,]\d+)?|[.,]\d+)`;
const UNIT = String.raw`\s*(mm|µm|μm|um|in\b|inch(?:es)?\b|"|°|deg\b)?`;

type Unit = "in" | "mm" | "um" | "angle";

function decimalsOf(raw: string): number {
  const i = raw.search(/[.,]/);
  return i < 0 ? 0 : raw.length - i - 1;
}

function toNumber(raw: string): number {
  return Number(raw.replace(",", "."));
}

function unitOf(raw: string | undefined, fallback: "in" | "mm"): Unit {
  if (!raw) return fallback;
  const u = raw.toLowerCase();
  if (u === "°" || u === "deg") return "angle";
  if (u === "mm") return "mm";
  if (u === "µm" || u === "μm" || u === "um") return "um";
  return "in";
}

function toInches(value: number, unit: Exclude<Unit, "angle">): number {
  if (unit === "mm") return value / MM_PER_IN;
  if (unit === "um") return value / 1000 / MM_PER_IN;
  return value;
}

function defaultUnit(text: string): "in" | "mm" {
  const saysMm = /\d\s*(mm|µm|μm|um)\b|\bmm\b|\bmillimet/i.test(text);
  const saysIn = /\d\s*(in\b|inch|")|\binch/i.test(text);
  return saysMm && !saysIn ? "mm" : "in";
}

function read(
  text: string,
  kind: ToleranceKind,
  zoneIn: number,
  sizeAssumed: boolean,
): ToleranceRead {
  const zone = roundZone(zoneIn);
  return { text: text.trim(), kind, zoneIn: zone, sizeAssumed, band: bandFor(zone) };
}

/** Reads every tolerance in the text, in the order written. */
export function readTolerances(
  text: string | null | undefined,
  opts: { partSizes?: readonly PartSize[] } = {},
): ToleranceSummary {
  const src = (text ?? "").slice(0, 2_000);
  const fallback = defaultUnit(src);
  const found: { at: number; read: ToleranceRead }[] = [];
  // Spans already read, so "+.002/-.000" is not read again as a bilateral "-.000".
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);

  // Unequal limits: +a/-b or -b/+a (the slash optional, units on either value).
  const unequal = new RegExp(
    String.raw`([+-])\s*${NUM}${UNIT}\s*/?\s*([+-])\s*${NUM}${UNIT}`,
    "giu",
  );
  for (const m of src.matchAll(unequal)) {
    const [whole, s1, n1, u1, s2, n2, u2] = m;
    const at = m.index ?? 0;
    // "+/-" or "+-" followed by a number is bilateral, not "+<nothing>/-n".
    if (!n1 || !n2) continue;
    // Both limits on one side of the nominal (+0.021/+0.000, -0.02/-0.05) only when the first sign
    // stands on its own, so a date or part number ("2024-12-02", "PN 4-12-02") is not read as one.
    if (s1 === s2 && at > 0 && /[\p{L}\p{N}.,_]/u.test(src[at - 1] ?? "")) continue;
    const unitA = unitOf(u1 ?? u2, fallback);
    const unitB = unitOf(u2 ?? u1, fallback);
    if (unitA === "angle" || unitB === "angle") continue;
    const a = toInches(toNumber(n1), unitA);
    const b = toInches(toNumber(n2), unitB);
    const zone = s1 === s2 ? Math.abs(a - b) : a + b;
    if (!(zone > 0)) continue;
    taken.push([at, at + whole.length]);
    found.push({ at, read: read(whole, "unequal", zone, false) });
  }

  // One limit written as a bare zero (+0.05/0, 0/-0.05, common on metric drawings): the zone is the
  // other limit. Only with the slash, and a zero no digit is glued to ("10/-0.05" is not one).
  const zeroLimit = new RegExp(
    String.raw`([+-])\s*${NUM}${UNIT}\s*/\s*(?<![\d.,])(?:0(?:[.,]0+)?|[.,]0+)(?![\d.,])|(?<![\w.,+\-±/])(?:0(?:[.,]0+)?|[.,]0+)\s*/\s*([+-])\s*${NUM}${UNIT}`,
    "giu",
  );
  for (const m of src.matchAll(zeroLimit)) {
    const [whole, , nA, uA, , nB, uB] = m;
    const at = m.index ?? 0;
    const n = nA ?? nB;
    if (!n || !free(at, at + whole.length)) continue;
    const unit = unitOf(uA ?? uB, fallback);
    if (unit === "angle") continue;
    const zone = toInches(toNumber(n), unit);
    if (!(zone > 0)) continue;
    taken.push([at, at + whole.length]);
    found.push({ at, read: read(whole, "unequal", zone, false) });
  }

  const bilateral = new RegExp(
    String.raw`(?:±|\+\s*/\s*-|\+\s*-(?=\s*[\d.,]))\s*${NUM}${UNIT}`,
    "giu",
  );
  for (const m of src.matchAll(bilateral)) {
    const [whole, n, u] = m;
    const at = m.index ?? 0;
    if (!n || !free(at, at + whole.length)) continue;
    const unit = unitOf(u, fallback);
    if (unit === "angle") continue;
    const zone = 2 * toInches(toNumber(n), unit);
    if (!(zone > 0)) continue;
    taken.push([at, at + whole.length]);
    found.push({ at, read: read(whole, "bilateral", zone, false) });
  }

  // ISO 2768 general classes. A size written with the class is its nominal size: before it ("Ø40 ISO
  // 2768-m", "120 mm per ISO 2768-f", "40: ISO 2768-c") or after it ("ISO 2768-m at 40", "@ Ø120 mm").
  // The size is read as for a fit: millimetres unless marked in inches, or written inch-style (two or
  // more decimals) in an inch text. A number that is part of another read (±.01) is not a size. Where
  // the table has no value at that size (fine over 2000 mm, very coarse up to 3 mm, outside 0.5-4000
  // mm), the class is read at the 6-30 mm value as before, flagged as assumed.
  const sizeToMm = (raw: string | undefined, unit: string | undefined): number | null => {
    if (!raw) return null;
    const n = toNumber(raw);
    const inches =
      unit === "in" ||
      unit === "inch" ||
      unit === "inches" ||
      unit === '"' ||
      (!unit && fallback === "in" && decimalsOf(raw) >= 2);
    const mm = inches ? n * MM_PER_IN : n;
    return mm > 0 ? mm : null;
  };
  const general = new RegExp(
    String.raw`(?:(?<![\w.,:+\-±/×])((?:[Øø⌀]|\bDIA\.?)\s*)?(\d+(?:[.,]\d+)?|[.,]\d+)\s*(mm|in\b|inch(?:es)?\b|")?\s*(?:[:,]\s*|\b(?:per|to)\s+)?)?` +
      String.raw`ISO\s*2768\s*[-–]?\s*([fmcv])(?:[KHL])?(?![a-z])` +
      String.raw`(?:\s*(?:\bat\b|@|\bfor\b)\s*(?:[Øø⌀]\s*|\bDIA\.?\s*)?(\d+(?:[.,]\d+)?|[.,]\d+)(?![\d.,]|\s*(?:°|deg\b))\s*(mm|in\b|inch(?:es)?\b|")?)?`,
    "giu",
  );
  for (const m of src.matchAll(general)) {
    const [whole, , rawBefore, unitBefore, cls, rawAfter, unitAfter] = m;
    let at = m.index ?? 0;
    let text = whole;
    let sizeMm: number | null = null;
    const isoAt = whole.search(/ISO\s*2768/i);
    if (rawBefore && free(at, at + isoAt)) {
      sizeMm = sizeToMm(rawBefore, unitBefore?.toLowerCase());
    } else if (rawBefore) {
      // The number before belongs to another read: start at "ISO".
      at += isoAt;
      text = whole.slice(isoAt);
    }
    if (sizeMm == null && rawAfter) sizeMm = sizeToMm(rawAfter, unitAfter?.toLowerCase());
    const letter = (cls ?? "").toLowerCase();
    let half = iso2768PlusMinusMm(letter, sizeMm);
    if (half == null) sizeMm = null;
    // No size written with the class: the part's own measured sizes, when the caller has them.
    const atPart = sizeMm == null ? iso2768AtPartSizes(letter, opts.partSizes ?? []) : null;
    if (atPart) {
      half = atPart.tightest.plusMinusMm;
      const zone = (2 * half) / MM_PER_IN;
      const r = read(text, "general", zone, false);
      const { loosest } = atPart;
      found.push({
        at,
        read: {
          ...r,
          sizeMm: atPart.tightest.mm,
          iso2768Class: letter,
          partSize: {
            label: atPart.tightest.label,
            from: atPart.tightest.from ?? "cad",
            ...(atPart.tightest.feature ? { feature: atPart.tightest.feature } : {}),
            loosest:
              loosest.plusMinusMm > half
                ? { label: loosest.label, plusMinusMm: loosest.plusMinusMm }
                : null,
          },
        },
      });
      continue;
    }
    if (half == null) half = iso2768PlusMinusMm(letter, null);
    if (!half) continue;
    const zone = (2 * half) / MM_PER_IN;
    const r = read(text, "general", zone, sizeMm == null);
    found.push({ at, read: { ...r, sizeMm, iso2768Class: letter } });
  }

  // ISO 286 fits. Case matters: lowercase is a shaft, uppercase a hole; only the deviations common on
  // job-shop drawings, so a thread (M6), a roughness grade (N7) or a revision letter is not a fit. A
  // size right before the fit ("Ø20 H7", "20H7", "DIA 8 g6") is its nominal size. ISO 286 is a metric
  // table, so the size is in millimetres unless it is marked in inches, or the text is in inches and
  // the size is written inch-style with two or more decimals (Ø.750 H7, 1.000 g6). A size over 500 mm
  // is outside the table and the fit is not read; "ISO 286 H7" is a standard's number, not a size.
  for (const m of src.matchAll(
    /(?:(?:[Øø⌀]|\bDIA\.?)\s*)?(?:(\d+(?:[.,]\d+)?|[.,]\d+)\s*(mm|in\b|")?\s*)?(?<![A-Za-z.])(H|G|F|JS|K|P|h|g|f|js|k|m|n|p|s)(\d{1,2})(?![\dxX]|[.,]\d|\s*[xX]\s*\d)/g,
  )) {
    const [matched, rawSizeRead, sizeUnit, letter, rawGrade] = m;
    let at = m.index ?? 0;
    let whole = matched;
    let rawSize = rawSizeRead;
    if (rawSize && /ISO\s*$/i.test(src.slice(Math.max(0, at - 6), at))) {
      at += matched.length - (letter ?? "").length - (rawGrade ?? "").length;
      whole = `${letter}${rawGrade}`;
      rawSize = undefined;
    }
    // "M6" style threads and part numbers: a size glued to letters before it is not a nominal size.
    const before = at > 0 ? src[at - 1] : "";
    if (before && /[A-Za-z0-9.]/.test(before)) continue;
    const grade = Number(rawGrade);
    let sizeMm: number | null = null;
    if (rawSize) {
      const n = toNumber(rawSize);
      const inches =
        sizeUnit === "in" ||
        sizeUnit === '"' ||
        (!sizeUnit && fallback === "in" && decimalsOf(rawSize) >= 2);
      sizeMm = inches ? n * MM_PER_IN : n;
      if (!(sizeMm > 0)) sizeMm = null;
    }
    const um = itZoneUm(grade, sizeMm);
    if (!um) continue;
    const zone = um / 1000 / MM_PER_IN;
    const r = read(whole, "fit", zone, sizeMm == null);
    found.push({ at, read: { ...r, sizeMm, grade } });
  }

  // Limit dimensions: the two sizes a feature may be, smaller or larger first. Same decimals (at
  // least two) on both and close together, so a date, a part number or a thread is not read as one.
  const limits = new RegExp(
    String.raw`(?<![\d.,+\-±/])(\d*[.,]\d{2,})\s*(?:/|-|\bTO\b)\s*(\d*[.,]\d{2,})${UNIT}(?![\d/])`,
    "giu",
  );
  for (const m of src.matchAll(limits)) {
    const [whole, ra, rb, u] = m;
    const at = m.index ?? 0;
    if (!ra || !rb || !free(at, at + whole.length)) continue;
    if (decimalsOf(ra) !== decimalsOf(rb)) continue;
    const unit = unitOf(u, fallback);
    if (unit === "angle") continue;
    const a = toNumber(ra);
    const b = toNumber(rb);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    if (!(hi > lo) || hi - lo > Math.max(hi * 0.05, 0.1)) continue;
    const zone = toInches(Number((hi - lo).toFixed(decimalsOf(ra))), unit);
    taken.push([at, at + whole.length]);
    found.push({ at, read: read(whole, "limits", zone, false) });
  }

  found.sort((a, b) => a.at - b.at);
  const reads = found.map((f) => f.read);
  let tightest: ToleranceRead | null = null;
  for (const r of reads) if (!tightest || r.zoneIn < tightest.zoneIn) tightest = r;
  return { reads, tightest };
}

/** "0.0010 in (0.025 mm)": a zone printed in both units, to four decimals of an inch. */
export function formatZone(zoneIn: number): string {
  const inches = zoneIn < 0.001 ? zoneIn.toFixed(5) : zoneIn.toFixed(4);
  const mm = zoneIn * MM_PER_IN;
  return `${inches} in (${mm < 0.1 ? mm.toFixed(3) : mm.toFixed(2)} mm)`;
}

/** One line for the estimator, or null when the text holds no tolerance the reader knows. */
export function toleranceNote(
  text: string | null | undefined,
  opts: { partSizes?: readonly PartSize[] } = {},
): {
  band: ToleranceBand;
  /** "Tight" */
  label: string;
  /** "±.0005, a 0.0010 in (0.025 mm) zone." */
  detail: string;
  /** label and detail as one line. */
  line: string;
  advice: string;
} | null {
  const { tightest, reads } = readTolerances(text, opts);
  if (!tightest) return null;
  const ps = tightest.partSize;
  const assumed =
    tightest.kind === "general"
      ? ps && tightest.sizeMm != null
        ? `${
            ps.from === "drawing"
              ? `, at the drawing's ${ps.label}`
              : `, at the part's ${ps.label} from its CAD file`
          } (${
            ps.feature === "edge"
              ? `${iso2768EdgeRangeLabel(tightest.sizeMm)}, ISO 2768-1 table 2`
              : `${iso2768RangeLabel(tightest.sizeMm)}, ISO 2768-1`
          })${ps.loosest ? `; ±${ps.loosest.plusMinusMm} mm at its ${ps.loosest.label}` : ""}`
        : tightest.sizeMm != null
          ? `, for ${iso2768RangeLabel(tightest.sizeMm)} (ISO 2768-1)`
          : ", for a 6-30 mm feature (ISO 2768-1)"
      : tightest.kind === "fit"
        ? tightest.sizeMm != null
          ? `, IT${tightest.grade} for ${itRangeLabel(tightest.sizeMm)} (ISO 286)`
          : ", for an 18-30 mm feature (ISO 286)"
        : "";
  const more = reads.length > 1 ? ` (tightest of ${reads.length} read)` : "";
  const label = BAND_LABEL[tightest.band];
  const detail = `${tightest.text}, a ${formatZone(tightest.zoneIn)} zone${assumed}${more}.`;
  return {
    band: tightest.band,
    label,
    detail,
    line: `${label}: ${detail}`,
    advice: BAND_ADVICE[tightest.band],
  };
}
