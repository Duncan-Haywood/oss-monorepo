/**
 * Minimal RFC 4180-ish CSV parser: handles quoted fields (with embedded
 * commas, escaped "" quotes, and embedded newlines) without a dependency.
 * Not a full CSV spec implementation — enough for POS export files, which
 * are simple flat tables.
 */
export function parseCsv(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = "";
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === "\n") {
      pushRow();
    } else if (char === "\r") {
      // swallow; \r\n line endings are handled by the following \n
    } else {
      field += char;
    }
  }

  // Trailing field/row without a final newline.
  if (field.length > 0 || row.length > 0) {
    pushRow();
  }

  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

/**
 * The delimiter of a CSV, read from its header line: comma, semicolon or tab,
 * whichever occurs most outside quotes (comma on a tie). Italian and other
 * European tills commonly export with semicolons, because the comma is the
 * decimal separator there; reading those with a comma made every row one
 * field (2026-11-19 and 11-28 quality audits).
 */
export function detectDelimiter(text: string): string {
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let inQuotes = false;
  for (const char of text) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (char === "\n" || char === "\r")) break;
    else if (!inQuotes && char in counts) counts[char] = (counts[char] ?? 0) + 1;
  }
  let best = ",";
  for (const candidate of [";", "\t"]) {
    if ((counts[candidate] ?? 0) > (counts[best] ?? 0)) best = candidate;
  }
  return best;
}

/**
 * Parses a CSV with a header row into an array of header->value records.
 * The delimiter is detected from the header line, and a leading byte-order
 * mark (Excel's "CSV UTF-8") is dropped so the first column keeps its name.
 */
export function parseCsvRecords(text: string): Record<string, string>[] {
  const clean = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const rows = parseCsv(clean, detectDelimiter(clean));
  if (rows.length === 0) {
    return [];
  }
  const [header, ...rest] = rows;
  return rest.map((cols) => {
    const record: Record<string, string> = {};
    header.forEach((key, index) => {
      record[key.trim()] = (cols[index] ?? "").trim();
    });
    return record;
  });
}
