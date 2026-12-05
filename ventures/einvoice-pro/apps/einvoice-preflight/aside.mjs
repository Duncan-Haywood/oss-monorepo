// Built-in INV-0xx rules that step aside for an invoice whose profile is not EU
// EN 16931: Peppol PINT (Singapore, Australia/New Zealand, Japan, Malaysia, the UAE,
// Oman) and Saudi Arabia's ZATCA. The built-in checks assume EU conventions (IBANs,
// BICs, EU VAT numbers, EU exemption reasons), so on these files they fire falsely and
// give fixes that are wrong for the seller ("use DE and nine digits" on a Japanese
// T-number). Read from the invoice's own BT-24 (CustomizationID) and UBL ProfileID, so
// it applies whether or not the official rules ran (the page's default route, the
// server API, and src/einvoice_preflight/aside.py, which mirrors this table and is
// compared with it by tests/test_js_parity.py).
//
// Each rule id was measured on OpenPeppol's and ZATCA's published examples
// (eval/phive-corpus.mjs, 2026-11-11 and 2026-11-12; README, "Current PINT releases").

// Older BIS-style PINT ids and the current urn:peppol:pint: ones.
const PINT = /poacc:(?:billing|selfbilling):international:(?:sg|aunz):|^\s*urn:peppol:pint:/i;
const PINT_LOCAL = /^\s*urn:peppol:pint:[a-z]+-1@(?:jp|my|ae|om)-1\b/i;
const PINT_JP_NTR = /^\s*urn:peppol:pint:nontaxinvoice-1@jp-1\b/i;
const PINT_AE = /^\s*urn:peppol:pint:[a-z]+-1@ae-1\b/i;
const ZATCA = /^\s*(?:reporting|clearance):1\.0\s*$/i;

export const ASIDE = {
  // A local bank account (not an IBAN), an Australian BSB or Singapore bank code in
  // the BIC field, Singapore's Z01 GIRO means code, GST categories ZR/NG/OS that need
  // no EU exemption reason.
  // INV-079 (no due date or terms) is EN 16931 BR-CO-25, which PINT and ZATCA do not carry.
  pint: ["INV-024", "INV-026", "INV-044", "INV-035", "INV-079"],
  // JP T-number, MY TIN, AE TRN, OM VATIN (not EU VAT numbers); a debit note is an
  // Invoice with code 383; the branch id's country is no IBAN's.
  local: ["INV-022", "INV-027", "INV-034", "INV-079"],
  // A seller not registered for Japan's consumption tax states a rate and charges none.
  jpNtr: ["INV-018", "INV-038"],
  // The UAE states 5% on a reverse-charge (AE) or margin-scheme (N) row and charges none.
  aeZeroAtRate: ["INV-018", "INV-038"],
  // A UAE credit note for a volume discount (reason code VD, BTAE-03) names no
  // preceding invoice: ibr-055-ae requires the reference on every other credit note
  // and forbids it on a VD one, since a period discount may cover many invoices.
  aeVolumeDiscount: ["INV-033"],
  // A simplified (B2C) invoice names no buyer; notes are Invoices with 381/383; ZATCA's
  // cut of EN 16931 leaves out BR-33 (INV-052) and BR-61 (INV-045).
  zatca: ["INV-024", "INV-022", "INV-005", "INV-006", "INV-034", "INV-045", "INV-052", "INV-079"],
};

const volumeDiscount = (invoice) => (invoice?.credit_reason_codes || []).some((c) => String(c).trim() === "VD");
const zeroAtRate = (row) => ["AE", "N"].includes(String(row?.tax_category || "").toUpperCase()) && Number(row?.tax) === 0 && Number(row?.tax_percent) > 0;

export function steppedAside(invoice) {
  const spec = String(invoice?.specification_id || "");
  const profile = String(invoice?.profile_id || "");
  const out = new Set();
  const add = (ids) => ids.forEach((id) => out.add(id));
  if (PINT.test(spec)) add(ASIDE.pint);
  if (PINT_LOCAL.test(spec)) add(ASIDE.local);
  if (PINT_JP_NTR.test(spec)) add(ASIDE.jpNtr);
  if (PINT_AE.test(spec) && (invoice?.tax_breakdown || []).some(zeroAtRate)) add(ASIDE.aeZeroAtRate);
  if (PINT_AE.test(spec) && volumeDiscount(invoice)) add(ASIDE.aeVolumeDiscount);
  if (ZATCA.test(profile)) add(ASIDE.zatca);
  return out;
}
