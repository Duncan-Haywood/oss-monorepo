// Offline 0% / exemption-category tax-reason observations.
// Shape check only — not a tax-law determination.
import { parseDecimal } from "./numbers.mjs";

const EXEMPT_CATEGORIES = new Set(["E", "AE", "K", "G", "O", "Z"]);

function finding(rule, message, fix, path) {
  return { rule, message, fix, path };
}

export function normalizeTaxCategory(value) {
  if (typeof value !== "string") return null;
  const compact = value.trim().toUpperCase();
  return compact || null;
}

export function looksLikeExemptionCategory(value) {
  const category = normalizeTaxCategory(value);
  return category !== null && EXEMPT_CATEGORIES.has(category);
}

function usableReason(value) {
  return typeof value === "string" && Boolean(value.trim());
}

function usableReasonCode(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  return value.toUpperCase().replace(/[^A-Z0-9-]/g, "") !== "";
}

// numbers.mjs: the same reading as the CLI (no 0x64, no 1e400).
const parseNumber = parseDecimal;

function needsReason(line) {
  // Zero-rated goods (category Z) carry no exemption reason (BR-Z-10).
  if (normalizeTaxCategory(line.tax_category) === "Z") return false;
  if (looksLikeExemptionCategory(line.tax_category)) return true;
  const tax = parseNumber(line.tax_percent);
  return tax !== null && tax === 0;
}

function explicitEmpty(holder, key, path) {
  if (!(key in holder) || holder[key] === null || holder[key] === undefined) return [];
  const usable = key.endsWith("_code") ? usableReasonCode(holder[key]) : usableReason(holder[key]);
  if (usable) return [];
  const label = key.endsWith("_code") ? "Tax exemption reason code" : "Tax exemption reason";
  return [finding(
    "INV-036",
    `${label} is empty or not text.`,
    `Provide ${key} as text, or omit it if the line is not 0% or exempt.`,
    path,
  )];
}

export function inspectTaxExemption(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const findings = [];
  const documentOk = usableReason(invoice.tax_exemption_reason)
    || usableReasonCode(invoice.tax_exemption_reason_code);
  findings.push(...explicitEmpty(invoice, "tax_exemption_reason", "/tax_exemption_reason"));
  findings.push(...explicitEmpty(invoice, "tax_exemption_reason_code", "/tax_exemption_reason_code"));

  const lines = invoice.lines;
  if (!Array.isArray(lines)) return findings;
  lines.forEach((line, index) => {
    if (!line || typeof line !== "object" || Array.isArray(line)) return;
    const pathReason = `/lines/${index}/tax_reason`;
    const pathCode = `/lines/${index}/tax_reason_code`;
    findings.push(...explicitEmpty(line, "tax_reason", pathReason));
    findings.push(...explicitEmpty(line, "tax_reason_code", pathCode));
    if (!needsReason(line)) return;
    if (usableReason(line.tax_reason) || usableReasonCode(line.tax_reason_code) || documentOk) {
      return;
    }
    findings.push(finding(
      "INV-035",
      "A 0% or exempt line is missing the tax exemption reason networks require.",
      "Add tax_reason or tax_reason_code on the line (or tax_exemption_reason on the invoice), or correct the tax percentage.",
      pathReason,
    ));
  });
  return findings;
}

// INV-068 (2026-11-29): reverse charge (category AE, in Germany § 13b UStG) names both
// parties' tax ids. EN 16931 BR-AE-02 to -04: an invoice with an AE line, allowance or charge
// carries the seller's VAT id (BT-31), tax number (BT-32) or tax representative's VAT id
// (BT-63), and the buyer's VAT id (BT-48) or legal registration id (BT-47). The official rules
// reject a file without them; before this, the built-in checks said nothing
// (reverse-charge-bench.mjs: a German Bauleistung to a customer with no USt-IdNr.).
const present = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) return present(value.id);
  return typeof value === "string" && Boolean(value.trim());
};

export function inspectReverseChargeParties(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const rows = [
    ...(Array.isArray(invoice.lines) ? invoice.lines : []),
    ...(Array.isArray(invoice.tax_breakdown) ? invoice.tax_breakdown : []),
  ];
  const reverseCharge = rows.some((row) => row && typeof row === "object" && normalizeTaxCategory(row.tax_category) === "AE");
  if (!reverseCharge) return [];
  const findings = [];
  const party = (key) => (invoice[key] && typeof invoice[key] === "object" && !Array.isArray(invoice[key]) ? invoice[key] : {});
  const seller = party("supplier");
  const buyer = party("customer");
  const representative = party("tax_representative");
  if (!present(seller.vat_id) && !present(seller.tax_number) && !present(representative.vat_id)) {
    findings.push(finding(
      "INV-068",
      "A reverse-charge (AE) invoice is missing the seller's VAT ID or tax number (EN 16931 BR-AE-02).",
      "Add the seller's VAT ID (in Germany the USt-IdNr.) or national tax number (Steuernummer).",
      "/supplier/vat_id",
    ));
  }
  if (!present(buyer.vat_id) && !present(buyer.legal_id)) {
    findings.push(finding(
      "INV-068",
      "A reverse-charge (AE) invoice is missing the buyer's VAT ID or legal registration ID (EN 16931 BR-AE-02); the official rules reject it.",
      "Ask your customer for their VAT ID (in Germany the USt-IdNr.) and add it as the buyer's VAT ID, or add their company register number (e.g. HRB 12345) as the buyer's legal registration ID (BT-47).",
      "/customer/vat_id",
    ));
  }
  return findings;
}
