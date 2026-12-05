// Checks that tie a credit note to the invoice it reverses when both
// are in the same batch. A credit note whose original is not in the batch is
// left alone: the original may have gone out in an earlier run. INV-066 also looks at a credit
// note on its own (a single file is a batch of one).
// An observation, not a legal validity claim.

import { normalizeDocumentType } from "./document.mjs";
import { parseDecimal } from "./numbers.mjs";

function finding(rule, message, fix) {
  return { rule, message, fix, path: "/original_invoice" };
}

function ref(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function sellerOf(invoice) {
  const seller = invoice.supplier && typeof invoice.supplier === "object" ? invoice.supplier : {};
  for (const field of ["id", "vat_id", "name"]) {
    if (typeof seller[field] === "string" && seller[field].trim()) {
      return `${field}:${seller[field].trim().toLowerCase().replace(/\s+/g, " ")}`;
    }
  }
  return "";
}

function kindOf(invoice) {
  const explicit = normalizeDocumentType(invoice.document_type);
  if (explicit && explicit !== "invalid") return explicit;
  const code = normalizeDocumentType(invoice.document_code);
  return code && code !== "invalid" ? code : "invoice";
}

function cents(invoice) {
  const gross = invoice.totals && invoice.totals.gross;
  // parseDecimal, as creditlink.py's parse_decimal: Number() alone read "0x64" as 100
  // and "1e20" as an amount, so the page flagged INV-057 where the CLI saw nothing.
  const n = parseDecimal(gross);
  return typeof n === "number" && Number.isFinite(n) ? Math.round(Number((Math.abs(n) * 100).toPrecision(15))) : null;
}

/**
 * The signed gross total (BT-112), or the amount due (BT-115) when no gross is given. Gross first:
 * a credit note whose prepayments exceed its total has a negative amount due and is still a credit.
 */
function signedTotal(invoice) {
  const totals = invoice.totals && typeof invoice.totals === "object" ? invoice.totals : {};
  for (const field of ["gross", "due"]) {
    const n = parseDecimal(totals[field]);
    if (typeof n === "number" && Number.isFinite(n)) return n;
  }
  return null;
}

function currencyOf(invoice) {
  return typeof invoice.currency === "string" ? invoice.currency.trim().toUpperCase() : "";
}

/** Returns Map<file name, finding[]> for the parsed batch [{name, invoice}]. */
export function inspectCreditLinks(parsed) {
  const out = new Map();
  const add = (name, f) => out.set(name, [...(out.get(name) || []), f]);
  const docs = parsed.filter(({ invoice }) => invoice && typeof invoice === "object" && !Array.isArray(invoice));
  const invoices = docs.filter(({ invoice }) => kindOf(invoice) === "invoice" && ref(invoice.invoice_number));
  const credits = docs.filter(({ invoice }) => kindOf(invoice) === "credit_note" && ref(invoice.original_invoice));

  // INV-066 (2026-11-29, a warning): a credit note (381) whose gross total is negative. A credit
  // note's amounts are already the seller's credit, so negating them as well turns it into a
  // charge: the buyer's system books a debit. Peppol BIS allows a negative credit-note total and
  // neither the EN 16931 nor the XRechnung Schematron flags it (gutschrift-bench.mjs, case 4).
  // Left alone when the note names an invoice in the batch, from the same seller, whose own gross
  // is negative: a negative credit then reverses a negative invoice.
  for (const { name, invoice } of docs) {
    if (kindOf(invoice) !== "credit_note") continue;
    const total = signedTotal(invoice);
    if (total === null || total >= 0) continue;
    const wanted = ref(invoice.original_invoice);
    const seller = sellerOf(invoice);
    const reverses = wanted && invoices.some(({ invoice: o }) => ref(o.invoice_number) === wanted
      && sellerOf(o) === seller && (signedTotal(o) ?? 0) < 0);
    if (reverses) continue;
    out.set(name, [...(out.get(name) || []), {
      rule: "INV-066",
      severity: "warning",
      message: "This credit note's total is negative, so its amounts are negated twice and it reads as a charge to the buyer.",
      fix: "Write a credit note's amounts as positive numbers (the type code already makes them a credit), or send a corrected invoice (384) if more is owed.",
      path: "/totals/gross",
    }]);
  }

  const totals = new Map(); // original file -> credit cents so far
  const groups = new Map(); // original file -> credit entries
  for (const credit of credits) {
    const wanted = ref(credit.invoice.original_invoice);
    const seller = sellerOf(credit.invoice);
    const same = invoices.filter(({ invoice }) => ref(invoice.invoice_number) === wanted && sellerOf(invoice) === seller);
    if (same.length === 0) {
      if (invoices.some(({ invoice }) => ref(invoice.invoice_number) === wanted)) {
        add(credit.name, finding(
          "INV-058",
          "The invoice this credit note reverses is in the batch, but it was issued by a different seller.",
          "Check original_invoice and the credit note's supplier: a credit note comes from the party that issued the invoice.",
        ));
      }
      continue;
    }
    if (same.length > 1) continue; // duplicate numbers are INV-019's job
    const original = same[0];
    const have = currencyOf(original.invoice);
    const want = currencyOf(credit.invoice);
    if (have && want && have !== want) {
      add(credit.name, finding(
        "INV-056",
        "The credit note and the invoice it reverses are in different currencies.",
        "Credit in the currency of the original invoice, or name the right original in original_invoice.",
      ));
    }
    const amount = cents(credit.invoice);
    if (amount !== null && have === want) {
      totals.set(original.name, (totals.get(original.name) || 0) + amount);
      groups.set(original.name, [...(groups.get(original.name) || []), credit.name]);
    }
  }
  for (const [file, total] of totals) {
    const original = invoices.find(({ name }) => name === file);
    const gross = cents(original.invoice);
    if (gross !== null && total > gross) {
      for (const name of groups.get(file)) {
        add(name, finding(
          "INV-057",
          "Credit notes in this batch against one invoice add up to more than that invoice's gross total.",
          "Check the credit amounts and original_invoice: a credit note cannot return more than was invoiced.",
        ));
      }
    }
  }
  return out;
}
