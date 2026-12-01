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
