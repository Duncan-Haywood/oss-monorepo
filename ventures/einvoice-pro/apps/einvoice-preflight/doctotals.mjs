// The document totals the net is built from (INV-080): EN 16931 BR-CO-10, -11, -12.
//
// BT-109 (the net, INV-014) is BT-106 - BT-107 + BT-108. INV-014 recomputes the net
// from the lines and header rows and so never read BT-106 (the sum of line nets),
// BT-107 (the sum of header allowances) or BT-108 (the sum of header charges). A file
// whose net is right but whose BT-106 is stale, or whose allowance total was left out
// beside a header discount, passed every built-in check and failed only the official
// rules (ROADMAP, "Not done" of the 2026-12-01 Skonto and NL entries). A receiver that
// books BT-106 books the wrong figure.
//
// - BT-106, when stated, must equal the stated line nets (BT-131) summed and rounded
//   to cents (BR-CO-10). A line whose net is missing or unreadable is INV-012's, and
//   BT-106 is then not judged.
// - BT-107 / BT-108, when stated, must equal the header allowance / charge amounts
//   (BT-92 / BT-99) summed (BR-CO-11 / -12). On a UBL or CII file a header allowance
//   or charge with no total is the same rule broken (the official Schematron's test is
//   "no total and no rows, or the total equals the sum"). JSON input is not required to
//   state the totals: its net is checked from the rows by INV-014 already.
//
// Not yet in the Python CLI or the free edition (ROADMAP, line-total-sums "Not done").

import { parseDecimal, roundHalfUpToCents } from "./numbers.mjs";

function money(value) {
  const parsed = parseDecimal(value);
  return parsed === null ? null : roundHalfUpToCents(parsed);
}

function stated(totals, key) {
  if (!(key in totals) || totals[key] === null || totals[key] === "") return undefined;
  return money(totals[key]);
}

function format(value) {
  return value.toFixed(2);
}

function finding(message, fix, path) {
  return { rule: "INV-080", message, fix, path };
}

export function inspectDocumentTotals(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const totals = invoice.totals && typeof invoice.totals === "object" && !Array.isArray(invoice.totals) ? invoice.totals : null;
  if (!totals) return [];
  const findings = [];
  const fromXml = invoice.source_format === "ubl" || invoice.source_format === "cii";

  const lineTotal = stated(totals, "line_total");
  if (lineTotal === null) {
    findings.push(finding(
      "Sum of line net amounts (BT-106) is not a number.",
      "Write BT-106 as a plain decimal, for example 1250.00.",
      "/totals/line_total",
    ));
  } else if (lineTotal !== undefined && Array.isArray(invoice.lines) && invoice.lines.length) {
    let sum = 0;
    let readable = true;
    for (const line of invoice.lines) {
      const net = line && typeof line === "object" ? parseDecimal(line.net) : null;
      if (net === null) { readable = false; break; }
      sum += net;
    }
    const expected = roundHalfUpToCents(sum);
    if (readable && expected !== lineTotal) {
      findings.push(finding(
        `Sum of line net amounts (BT-106) is ${format(lineTotal)}, but the lines add up to ${format(expected)} (BR-CO-10).`,
        `Set BT-106 to ${format(expected)}, or correct the line that is wrong. The net total (BT-109) is BT-106 minus header allowances plus header charges, so check it too.`,
        "/totals/line_total",
      ));
    }
  }

  const rows = Array.isArray(invoice.adjustments) ? invoice.adjustments : [];
  for (const [kind, key, bt, rule, label] of [
    ["allowance", "allowance_total", "BT-107", "BR-CO-11", "allowances"],
    ["charge", "charge_total", "BT-108", "BR-CO-12", "charges"],
  ]) {
    let sum = 0;
    let count = 0;
    let readable = true;
    for (const row of rows) {
      if (!row || typeof row !== "object" || String(row.kind ?? "").toLowerCase() !== kind) continue;
      const amount = parseDecimal(row.amount);
      if (amount === null) { readable = false; continue; }
      sum += amount;
      count += 1;
    }
    const expected = roundHalfUpToCents(sum);
    const total = stated(totals, key);
    if (total === null) {
      findings.push(finding(
        `Sum of document-level ${label} (${bt}) is not a number.`,
        `Write ${bt} as a plain decimal, for example 25.00.`,
        `/totals/${key}`,
      ));
    } else if (total === undefined) {
      // Only a converted UBL or CII file is held to stating the total. A CII file's
      // charge rows may include ZUGFeRD Extended logistics charges, which BT-108 may
      // or may not count (cii.mjs reads no BT-108 beside one), so a missing CII charge
      // total is not judged.
      const judged = fromXml && count > 0 && readable && !(kind === "charge" && invoice.source_format === "cii");
      if (judged) {
        findings.push(finding(
          `The invoice has ${count} document-level ${count === 1 ? kind : label} but no sum of ${label} (${bt}) in the totals (${rule}).`,
          `Add ${bt} with ${format(expected)} to the document totals, beside the net total.`,
          `/totals/${key}`,
        ));
      }
    } else if (readable && total !== expected) {
      findings.push(finding(
        count
          ? `Sum of document-level ${label} (${bt}) is ${format(total)}, but the ${count} ${count === 1 ? kind : label} on the invoice add up to ${format(expected)} (${rule}).`
          : `Sum of document-level ${label} (${bt}) is ${format(total)}, but the invoice has no document-level ${kind} (${rule}).`,
        count
          ? `Set ${bt} to ${format(expected)}, or correct the ${kind} amounts.`
          : `Set ${bt} to 0.00 or remove it, or add the missing ${kind}.`,
        `/totals/${key}`,
      ));
    }
  }
  return findings;
}
