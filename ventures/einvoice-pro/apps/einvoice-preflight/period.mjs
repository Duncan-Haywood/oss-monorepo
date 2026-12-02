// Offline invoice-period (BT-73 / BT-74) observations.
// Date-shape check only — not a Peppol profile or contract match.

// Strict YYYY-MM-DD (ASCII digits only), mirroring Python's date.fromisoformat
// on 10-character input: Number() alone reads "+7", " 7" and "-001" as numbers.
// Shared by checks.mjs and terms.mjs so the three date checks cannot drift.
export function parseIsoDate(value) {
  if (typeof value !== "string" || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return null;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1) return null;
  // setUTCFullYear, not Date.UTC, which maps years 0-99 to 1900-1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function finding(rule, message, fix, path, severity) {
  return severity ? { rule, message, fix, path, severity } : { rule, message, fix, path };
}

export function inspectInvoicePeriod(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice) || !("period" in invoice)) {
    return [];
  }
  const period = invoice.period;
  if (period === null || period === "") return [];
  if (typeof period !== "object" || Array.isArray(period)) {
    return [finding(
      "INV-042",
      "Invoice period is not an object with start and end dates.",
      "Use period.start and period.end as YYYY-MM-DD, or omit period.",
      "/period",
    )];
  }

  const startRaw = period.start;
  const endRaw = period.end;
  const startMissing = startRaw === undefined || startRaw === null || startRaw === "";
  const endMissing = endRaw === undefined || endRaw === null || endRaw === "";
  if (startMissing && endMissing) {
    return [finding(
      "INV-042",
      "Invoice period is missing both start and end dates.",
      "Add period.start and period.end as YYYY-MM-DD, or omit period.",
      "/period",
    )];
  }

  const findings = [];
  const start = startMissing ? null : parseIsoDate(startRaw);
  const end = endMissing ? null : parseIsoDate(endRaw);
  if (startMissing) {
    findings.push(finding(
      "INV-042",
      "Invoice period has an end date and no start date. EN 16931 allows one date alone (BR-CO-19), so this is a warning.",
      "Add period.start as YYYY-MM-DD if the period has a known first day.",
      "/period/start",
      "warning",
    ));
  } else if (start === null) {
    findings.push(finding(
      "INV-042",
      "Invoice period start is not an ISO date.",
      "Use YYYY-MM-DD, for example 2026-07-01.",
      "/period/start",
    ));
  }
  if (endMissing) {
    findings.push(finding(
      "INV-042",
      "Invoice period has a start date and no end date. EN 16931 allows one date alone (BR-CO-19), as an open-ended Dauerrechnung uses it, so this is a warning.",
      "Add period.end as YYYY-MM-DD if the period has a known last day.",
      "/period/end",
      "warning",
    ));
  } else if (end === null) {
    findings.push(finding(
      "INV-042",
      "Invoice period end is not an ISO date.",
      "Use YYYY-MM-DD, for example 2026-07-31.",
      "/period/end",
    ));
  }
  if (start !== null && end !== null && end < start) {
    findings.push(finding(
      "INV-043",
      "Invoice period end is earlier than the start.",
      "Set period.end to period.start or a later date.",
      "/period/end",
    ));
  }
  return findings;
}

// The time of supply's other dates (2026-12-01, leistungsdatum-bench.mjs): the delivery date
// BT-72 and the line periods BG-26. The official rules refuse a malformed date (CII-DT-097,
// or the UBL schema's xs:date), a line period ending before it starts (BR-30) and a line
// period with neither date (BR-CO-20); before this the built-in checks read none of them.
const blank = (value) => value === undefined || value === null || value === "";

export function inspectSupplyDates(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const findings = [];
  const delivery = invoice.delivery_date;
  if (!blank(delivery) && parseIsoDate(delivery) === null) {
    findings.push(finding(
      "INV-076",
      "Delivery date (BT-72) is not a real date in the form the syntax asks for.",
      "Write it as YYYY-MM-DD in JSON, YYYYMMDD with format=\"102\" in CII, or YYYY-MM-DD in UBL.",
      "/delivery_date",
    ));
  }
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  lines.forEach((line, index) => {
    if (!line || typeof line !== "object" || !("period" in line)) return;
    const period = line.period;
    if (period === null || period === "" || typeof period !== "object" || Array.isArray(period)) return;
    const path = `/lines/${index}/period`;
    if (blank(period.start) && blank(period.end)) {
      findings.push(finding(
        "INV-042",
        `Line ${index + 1} has an invoicing period with neither a start nor an end date (BR-CO-20).`,
        "Add the line period's start and end dates, or remove the empty line period.",
        path,
      ));
      return;
    }
    const start = blank(period.start) ? null : parseIsoDate(period.start);
    const end = blank(period.end) ? null : parseIsoDate(period.end);
    for (const [key, raw, parsed] of [["start", period.start, start], ["end", period.end, end]]) {
      if (!blank(raw) && parsed === null) {
        findings.push(finding(
          "INV-076",
          `Line ${index + 1} period ${key} is not a real date in the form the syntax asks for.`,
          "Write it as YYYY-MM-DD in JSON, YYYYMMDD with format=\"102\" in CII, or YYYY-MM-DD in UBL.",
          `${path}/${key}`,
        ));
      }
    }
    if (start !== null && end !== null && end < start) {
      findings.push(finding(
        "INV-043",
        `Line ${index + 1} period ends before it starts (BR-30).`,
        "Set the line period's end to its start or a later date.",
        `${path}/end`,
      ));
    }
  });
  return findings;
}
