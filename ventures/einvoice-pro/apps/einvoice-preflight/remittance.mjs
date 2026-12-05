// Offline remittance / payment-reference observations.
// Typo catch only — not a bank lookup and not a claim that a payment will match.

import { looksLikeCompleteIban } from "./iban.mjs";

const UNSTRUCTURED_MAX = 140;

function finding(rule, message, fix, path) {
  return { rule, message, fix, path };
}

export function normalizeRemittance(value) {
  if (typeof value !== "string") return null;
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return compact || null;
}

export function looksLikeStructuredRf(value) {
  const compact = normalizeRemittance(value);
  return compact !== null && classifyRf(compact) === "checksum";
}

function classifyRf(compact) {
  if (!compact.startsWith("RF") || compact.length < 5 || compact.length > 25) return "unknown";
  const check = compact.slice(2, 4);
  const body = compact.slice(4);
  if (!/^\d{2}$/.test(check) || !/^[A-Z0-9]+$/.test(body)) return "unknown";
  return "checksum";
}

function mod97Ok(compact) {
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let numeric = "";
  for (const char of rearranged) {
    numeric += parseInt(char, 36).toString(10);
  }
  let remainder = 0;
  for (const digit of numeric) {
    remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

// Belgian structured communication (gestructureerde mededeling / communication structurée,
// OGM/VCS): twelve digits written +++123/4567/89002+++ (or between ***), the last two the first
// ten modulo 97, with 97 for a remainder of 0. Belgian banking apps and bookkeeping software use
// it to match a transfer to its invoice, so wrong check digits mean a refused or unmatched
// payment. Only the written-out forms are read
// (between +++ or ***, or 3/4/5 digits with slashes): a bare run of twelve digits can be any
// reference, so it is left alone.
const OGM_DELIMITED = /^(?:\+{3}|\*{3})([\d\s/]*)(?:\+{3}|\*{3})$/;
const OGM_SLASHED = /^\d{3}\/\d{4}\/\d{5}$/;

/** The check digits a Belgian structured communication's first ten digits need ("01".."97"). */
export function belgianStructuredCheck(firstTen) {
  if (!/^\d{10}$/.test(firstTen)) return null;
  const rest = Number(BigInt(firstTen) % 97n);
  return String(rest === 0 ? 97 : rest).padStart(2, "0");
}

/** "ok", "checksum" or "length" for a written-out Belgian structured communication; null otherwise. */
export function classifyBelgianStructured(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  let digits = null;
  const delimited = OGM_DELIMITED.exec(v);
  if (delimited) digits = delimited[1].replace(/\D/g, "");
  else if (OGM_SLASHED.test(v)) digits = v.replace(/\D/g, "");
  if (digits === null) return null;
  if (digits.length !== 12) return "length";
  return belgianStructuredCheck(digits.slice(0, 10)) === digits.slice(10) ? "ok" : "checksum";
}

function checkBelgianStructured(value, path) {
  const kind = classifyBelgianStructured(value);
  if (kind === null) return null;
  if (kind === "length") {
    return [finding(
      "INV-031",
      "Payment reference is written as a Belgian structured communication (+++…+++) but does not hold twelve digits.",
      "Write twelve digits as +++123/4567/89002+++ (ten digits, then the two check digits), or use an unstructured note without the +++ signs.",
      path,
    )];
  }
  if (kind === "checksum") {
    const digits = value.replace(/\D/g, "");
    const want = belgianStructuredCheck(digits.slice(0, 10));
    return [finding(
      "INV-031",
      `Payment reference fails the Belgian structured communication check digits: the first ten digits need ${want}, not ${digits.slice(10)}.`,
      "Correct the reference in your invoicing software (often a typo or a reference typed by hand). The last two digits are the first ten modulo 97, 97 when that is 0. This is a checksum typo check, not a bank lookup.",
      path,
    )];
  }
  return [];
}

function checkExplicit(value, path) {
  if (typeof value !== "string" || !value.trim()) {
    return [finding(
      "INV-031",
      "Payment remittance reference is empty or not text.",
      "Provide the remittance as text, or omit payment.remittance.",
      path,
    )];
  }
  const stripped = value.trim();
  if (stripped.length > UNSTRUCTURED_MAX) {
    return [finding(
      "INV-031",
      "Payment remittance reference is longer than the usual 140-character transfer note.",
      "Shorten the remittance so a bank transfer can carry it, or omit payment.remittance.",
      path,
    )];
  }
  const compact = normalizeRemittance(value);
  if (compact === null) {
    return [finding(
      "INV-031",
      "Payment remittance reference is empty or not text.",
      "Provide the remittance as text, or omit payment.remittance.",
      path,
    )];
  }
  const belgian = checkBelgianStructured(stripped, path);
  if (belgian) return belgian;
  if (!compact.startsWith("RF")) return [];
  const kind = classifyRf(compact);
  if (kind === "unknown") {
    return [finding(
      "INV-031",
      "Payment remittance reference is not a structured RF creditor reference.",
      "Use RF, two check digits, and up to 21 characters, or an unstructured note that does not start with RF.",
      path,
    )];
  }
  if (kind === "checksum" && !mod97Ok(compact)) {
    return [finding(
      "INV-031",
      "Payment remittance reference fails the published RF checksum.",
      "Correct the RF check digits. This is a checksum typo check, not a bank lookup.",
      path,
    )];
  }
  return [];
}

export function inspectPaymentRemittance(invoice) {
  const payment = invoice.payment;
  if (!payment || typeof payment !== "object" || Array.isArray(payment)) return [];
  const remittance = payment.remittance;
  const missing = remittance === undefined || remittance === null || remittance === ""
    || (typeof remittance === "string" && !remittance.trim());
  if (missing) {
    if (looksLikeCompleteIban(payment.iban)) {
      return [finding(
        "INV-030",
        "Payment remittance reference is missing on an invoice that already names an IBAN.",
        "Add payment.remittance so the buyer can quote it on the transfer, or omit payment.iban.",
        "/payment/remittance",
      )].map((item) => ({ ...item, severity: "note" }));
    }
    return [];
  }
  return checkExplicit(remittance, "/payment/remittance");
}
