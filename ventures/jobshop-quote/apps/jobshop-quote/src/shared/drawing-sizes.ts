// Drawing sizes: the untoleranced linear dimensions written in a metric drawing's text, so a general
// tolerance class with no size written beside it (the title block's "ISO 2768-m") is read at each
// dimension the class actually governs (shared/tolerance.ts, `partSizes`), not at the 6-30 mm range
// or the CAD file's overall sizes.
//
// Why: a title block's ISO 2768 class covers every dimension the print leaves without its own
// tolerance, and the class allows less on a small dimension than on a large one (m is ±0.1 mm up to
// 6 mm and ±0.5 mm at 120-400 mm). The CAD file's box and holes are the part's sizes, not the
// print's dimensions; the drawing text, where a PDF has one, names the dimensions themselves.
//
// It reads, never prices, and it is conservative: a number counts only on a line that holds nothing
// but dimensions (after the characteristics the first article reader finds, which carry their own
// tolerance, are taken out), so a title block, a note, a date, a scale or a part number is never a
// size. Left out, and said so rather than guessed:
//   - inch drawings (ISO 2768 is a metric standard; a class on an inch print is not read here);
//   - spherical radii (SR10) and angles (30°): ISO 2768-1 table 3 reads an angle at the length of its
//     shorter leg, which the text does not give;
//   - reference dimensions in brackets ((40)), repeats (4X 10) and lines with words;
//   - a border's zone numbers (three or more small whole numbers counting up or down by one);
//   - bare whole numbers below 3 (sheet and item numbers), and 1900-2100 (years), and over 4000 mm;
//   - basic dimensions, whose box a text layer cannot show: a print full of them overstates the
//     count, so every size is named with its text line for the estimator to check.
// Radii (R5, CR2) and chamfers written by their height ("1 x 45°", "45° x 1") are read too, as
// `feature: "edge"` sizes: ISO 2768-1 gives broken edges their own table (table 2, shared/tolerance.ts
// `iso2768EdgePlusMinusMm`), which allows more than table 1 at the same size. A text layer cannot
// tell an external radius from an internal one, so the label names the radius for the estimator.
import { normalize } from "./extraction";
import {
  drawingUnit,
  GENERAL,
  MATERIAL,
  NOTE_ITEM,
  NOTES_HEAD,
  normalise,
  readLine,
} from "./fai-characteristics";
import type { PartSize } from "./tolerance";

export const MAX_DRAWING_SIZES = 50;
const MAX_TEXT = 200_000;

/** Words a dimension-only line may still carry. */
const ALLOWED_WORDS = /\b(?:THRU|TYP\.?|MM)\b/gi;

/** A chamfer by its height and 45°: "1 x 45°", "0,5X45°", "45° x 1.5". */
const CHAMFER =
  /(?<![\w.,/:#+\-±(])(?:(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?[xX×]\s*45\s*°|45\s*°\s*[xX×]\s*(\d+(?:[.,]\d+)?)(?:\s*mm\b)?)(?![\w.,°%)\-±])/g;

const TOKEN =
  /(?<![\w.,/:#+\-±(])((?:[Øø⌀]|SR|CR|R|DIA\.?)\s*)?(\d+(?:[.,]\d+)?)(?:\s*mm\b)?(?![\w.,/:°%)\-±]|\s*[xX×]\s*\d|\s*°)/g;

function fmt(mm: number): string {
  return String(Number(mm.toFixed(3)));
}

/** True for a border's zone row: three or more small whole numbers counting up or down by one. */
function isZoneRow(nums: { raw: string; value: number }[]): boolean {
  if (nums.length < 3) return false;
  if (!nums.every((n) => /^\d{1,2}$/.test(n.raw) && n.value <= 24)) return false;
  const step = (nums[1]?.value ?? 0) - (nums[0]?.value ?? 0);
  if (Math.abs(step) !== 1) return false;
  return nums.every((n, i) => i === 0 || n.value - (nums[i - 1]?.value ?? 0) === step);
}

/**
 * The untoleranced linear dimensions in a metric drawing's text, in mm, smallest first, each named
 * with its text line ("Ø12 mm dimension (text line 14)"). Empty for an inch drawing or no text.
 */
export function drawingSizesFromText(text: string | null | undefined): PartSize[] {
  const src = (text ?? "").slice(0, MAX_TEXT);
  if (!src.trim() || drawingUnit(src) !== "mm") return [];
  const lines = src.split(/\r?\n/);
  const byMm = new Map<string, PartSize>();
  let inNotes = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    const line = normalise(raw);
    if (!line) continue;
    if (GENERAL.test(line)) continue;
    if (NOTES_HEAD.test(line)) {
      inNotes = true;
      continue;
    }
    if (inNotes && (NOTE_ITEM.test(line) || /^\s{2,}\S/.test(raw))) continue;
    inNotes = false;
    if (MATERIAL.test(line)) continue;

    // Take out what carries its own tolerance (or is a thread, a GD&T frame or a finish).
    let rest = line;
    for (const f of readLine(line, "mm").sort((a, b) => b.at - a.at)) {
      rest = `${rest.slice(0, f.at)} ${rest.slice(f.end)}`;
    }
    const chamfers = [...rest.matchAll(CHAMFER)].map((m) => m[1] ?? m[2] ?? "");
    rest = rest.replace(CHAMFER, " ");
    const tokens = [...rest.matchAll(TOKEN)];
    if (tokens.length === 0 && chamfers.length === 0) continue;
    // Nothing but dimensions, separators and a few words may be left on the line.
    const leftover = rest.replace(TOKEN, " ").replace(ALLOWED_WORDS, " ");
    if (!/^[\s,;|]*$/.test(leftover)) continue;
    const nums = tokens.map((m) => ({
      prefix: (m[1] ?? "").trim(),
      raw: m[2] ?? "",
      value: Number((m[2] ?? "").replace(",", ".")),
    }));
    if (isZoneRow(nums)) continue;
    const addEdge = (rawMm: string, what: string) => {
      const mm = Number(rawMm.replace(",", "."));
      // Table 2 starts at 0.5 mm; a larger "radius" than a broken edge is not plausible past 4000.
      if (!(mm >= 0.5) || mm > 4000) return;
      const key = `edge:${fmt(mm)}`;
      if (byMm.has(key)) return;
      byMm.set(key, {
        label: `${what.replace("#", fmt(mm))} (text line ${i + 1})`,
        mm,
        from: "drawing",
        feature: "edge",
      });
    };
    for (const c of chamfers) addEdge(c, "# mm chamfer");
    for (const n of nums) {
      if (/^SR$/i.test(n.prefix)) continue;
      if (/^C?R$/i.test(n.prefix)) {
        addEdge(n.raw, `${n.prefix.toUpperCase()}# mm radius`);
        continue;
      }
      const whole = /^\d+$/.test(n.raw);
      if (!(n.value > 0.5) || n.value > 4000) continue;
      if (!n.prefix && whole && (n.value < 3 || (n.value >= 1900 && n.value <= 2100))) continue;
      const key = fmt(n.value);
      if (byMm.has(key)) continue;
      const dia = n.prefix ? "Ø" : "";
      byMm.set(key, {
        label: `${dia}${key} mm dimension (text line ${i + 1})`,
        mm: n.value,
        from: "drawing",
      });
    }
  }
  return [...byMm.values()].sort((a, b) => a.mm - b.mm).slice(0, MAX_DRAWING_SIZES);
}

/**
 * The drawing a part's general class is read against: the drawing whose file name holds the part
 * number, else the only drawing with sizes when the RFQ has one part (the rule CAD files follow,
 * services/rfq `geometryFileFor`). Empty when no drawing can be told apart.
 */
export function drawingSizesForPart(
  partNumber: string | null | undefined,
  files: readonly { fileName: string; drawingSizes?: PartSize[] | null }[],
  partCount: number,
): PartSize[] {
  const drawings = files.filter((f) => (f.drawingSizes?.length ?? 0) > 0);
  const pn = partNumber?.trim() ? normalize(partNumber) : "";
  const named = pn ? drawings.find((f) => normalize(f.fileName).includes(pn)) : undefined;
  const file = named ?? (partCount === 1 && drawings.length === 1 ? drawings[0] : undefined);
  return file?.drawingSizes ?? [];
}
