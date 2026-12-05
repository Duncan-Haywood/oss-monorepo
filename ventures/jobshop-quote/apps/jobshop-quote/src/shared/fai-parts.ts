// The parts on one first article sheet (shared/fai-results.ts, "several parts"): a sheet can list
// up to MAX_PARTS parts by serial number, each with its own result per characteristic. Kept apart
// from fai-results so fai-characteristics (which fai-results imports) can use it without a cycle.

/** Parts on one sheet (serial numbers), each with its own result per row. */
export const MAX_PARTS = 10;

/** What a part is called on the screen and in the CSV: its serial number, or "part N". */
export function partLabel(parts: readonly string[], i: number): string {
  const s = parts[i]?.trim();
  return s ? `S/N ${s}` : `part ${i + 1}`;
}

/** The sheet's part count: one unless two or more parts are listed. */
export const partCount = (parts: readonly string[] | undefined) =>
  parts && parts.length > 1 ? Math.min(parts.length, MAX_PARTS) : 1;

/** One part's result on a row: part 1 is `result`, part i+1 is `more[i-1]`. */
export function partResult(
  entry: { result?: string; more?: string[] } | undefined,
  i: number,
): string {
  return (i === 0 ? entry?.result : entry?.more?.[i - 1]) ?? "";
}

/**
 * One part's nonconformance number on a row: its own (`partNcr[i]`), else the row's `ncr`, which
 * stands for every part that has none of its own (how a sheet saved before per-part numbers reads).
 */
export function partNcr(
  entry: { ncr?: string; partNcr?: string[] } | undefined,
  i: number,
): string {
  return entry?.partNcr?.[i]?.trim() || entry?.ncr?.trim() || "";
}

/** Accepted, rejected and open rows for each part on the sheet (rows marked n/a left out). */
export interface PartSummary {
  label: string;
  accepted: number;
  rejected: number;
  open: number;
}

export function summariseParts(
  rows: { verdict: string; perPart?: string[] }[],
  parts: readonly string[],
): PartSummary[] {
  const n = partCount(parts);
  if (n === 1) return [];
  const out = Array.from({ length: n }, (_, i) => ({
    label: partLabel(parts, i),
    accepted: 0,
    rejected: 0,
    open: 0,
  }));
  for (const r of rows) {
    if (r.verdict === "n/a") continue;
    out.forEach((p, i) => {
      const v = r.perPart?.[i] ?? "open";
      if (v === "accept") p.accepted++;
      else if (v === "reject") p.rejected++;
      else p.open++;
    });
  }
  return out;
}
