// The CSV reader and the import limits, with no catalog: every "Import from a spreadsheet" reader
// (assets, documents, gauges, NCRs, people, suppliers, corrective actions) needs these, and most never
// match a requirement id, so importing them from csv-import.ts used to put the CMMC Level 1 and
// Level 2 catalogs into those routes' downloads
// (docs/history/cmmc-sheet-import-lazy-perf-2026-12-01.md). csv-import.ts re-exports all three.

export const IMPORT_MAX_BYTES = 1_000_000;
export const IMPORT_MAX_ROWS = 3000;

// ---- CSV ----

/** RFC 4180 with the usual spreadsheet exports: BOM, CRLF, quoted newlines, `,` `;` or tab. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/, 10).join("\n");
  let best = ",";
  let bestCount = -1;
  for (const d of [",", ";", "\t"]) {
    // Count outside quotes only, roughly: strip quoted runs first.
    const n = sample.replace(/"[^"]*"/g, "").split(d).length - 1;
    if (n > bestCount) {
      best = d;
      bestCount = n;
    }
  }
  return best;
}
