// The two pure helpers every "Import from a spreadsheet" panel needs: is this file a workbook, and the
// chosen sheet as CSV text. They live apart from sheet-import.ts so that a panel which never matches
// requirement ids (assets, documents, gauges, NCRs, people, suppliers, corrective actions) does not
// pull the CMMC catalog (csv-import.ts -> level1/level2) into its route's download
// (docs/history/cmmc-sheet-import-lazy-perf-2026-12-01.md). sheet-import.ts re-exports both.

// csv-safe: not a download. gridToCsv turns an uploaded workbook into text for this app's own import
// preview, so a cell must reach the parser exactly as typed; nothing here opens in a spreadsheet.
/** One cell as CSV: quoted when it holds a delimiter the reader might pick, a quote or a line break. */
function csvCell(v: string): string {
  return /[",;\t\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * The grid as comma-separated text, one line per spreadsheet row (blank rows kept, so line numbers
 * stay row numbers), trailing blank rows dropped. A formula cell saved without its result becomes
 * the visible marker "#UNCALCULATED" so the preview names its row rather than treating it as blank.
 */
export function gridToCsv(grid: string[][]): string {
  let end = grid.length;
  while (end > 0 && !(grid[end - 1] ?? []).some((v) => v.trim())) end--;
  return grid
    .slice(0, end)
    .map((row) => Array.from(row, (v) => csvCell(v ?? "")).join(","))
    .join("\r\n");
}

/** True when the bytes are a ZIP (an .xlsx) or an old OLE .xls, whatever the file is named. */
export function looksLikeWorkbook(bytes: Uint8Array): boolean {
  const sig =
    ((bytes[0] ?? 0) |
      ((bytes[1] ?? 0) << 8) |
      ((bytes[2] ?? 0) << 16) |
      ((bytes[3] ?? 0) << 24)) >>>
    0;
  return sig === 0x04034b50 || sig === 0xe011cfd0;
}
