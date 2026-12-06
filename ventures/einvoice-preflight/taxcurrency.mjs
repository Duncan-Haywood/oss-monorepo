// The VAT total in the VAT accounting currency (BT-111) beside the document's (BT-110).
//
// When the VAT accounting currency is the invoice currency (every SAR invoice under
// ZATCA, which asks for BT-111 in SAR; any UBL or CII file that repeats its tax in
// its own currency), BT-111 is the same tax written twice, so the two must agree.
// ZATCA's rule sets (EN 16931 cut and KSA rules, as this tool runs them) do not
// compare them: on 2026-11-12 a seeded BT-111 that differed from BT-110 passed
// every rule in 17 of 17 seeds (README, "BT-111 in the invoice's own currency").
// A file whose two figures
// disagree is reporting two different VAT totals, and whichever one the receiver
// books is wrong for one of them.
//
// A BT-111 in another currency needs the seller's exchange rate and is not checked.

import { parseDecimal } from "./numbers.mjs";
import { isIso4217Code } from "./currencies.mjs";

function cents(value) {
  const parsed = parseDecimal(value);
  return parsed === null ? null : Math.round(parsed * 100);
}

export function inspectAccountingCurrencyTax(invoice) {
  const totals = invoice && typeof invoice.totals === "object" && invoice.totals ? invoice.totals : null;
  if (!totals || totals.tax_accounting_currency === undefined || totals.tax_accounting_currency === null) return [];
  const repeat = cents(totals.tax_accounting_currency);
  const tax = cents(totals.tax);
  if (repeat === null || tax === null || repeat === tax) return [];
  const shown = (c) => (c / 100).toFixed(2);
  return [{
    rule: "INV-059",
    message: `The VAT total in the VAT accounting currency (BT-111, ${shown(repeat)}) differs from the document VAT total (BT-110, ${shown(tax)}) although both are in ${invoice.currency || "the invoice currency"}.`,
    fix: `Set the second VAT total to ${shown(tax)}, or correct the VAT breakdown if that is the wrong figure; the repair pass does this.`,
    path: "/totals/tax_accounting_currency",
  }];
}

// INV-071 and INV-072 (2026-11-30): the VAT accounting currency (BT-6) and the VAT total in it
// (BT-111), read from UBL and CII files (`tax_currency`, `tax_amount_currencies`).
//
// EN 16931 BR-53: when BT-6 is given, the VAT total must also be given in that currency, and
// BR-CL-05: BT-6 is an ISO 4217 alpha-3 code. A German seller billing in US dollars that writes
// TaxCurrencyCode EUR and forgets the euro TaxTotalAmount fails the official rules; before this the
// built-in checks said nothing (fremdwaehrung-bench.mjs, e-rechnung-fremdwaehrung.html).
// INV-072 is a warning: a VAT total in a second currency with no BT-6 passes every official
// rule, but nothing in the file says that second figure is the VAT accounting total, so a
// receiver's software may drop it.
export function inspectTaxCurrency(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const codes = Array.isArray(invoice.tax_amount_currencies) ? invoice.tax_amount_currencies.map((c) => String(c ?? "").trim()) : [];
  const currency = typeof invoice.currency === "string" ? invoice.currency.trim() : "";
  const findings = [];
  if (typeof invoice.tax_currency === "string") {
    const bt6 = invoice.tax_currency.trim();
    if (!/^[A-Z]{3}$/.test(bt6) || !isIso4217Code(bt6)) {
      findings.push({
        rule: "INV-071",
        message: `The VAT accounting currency (BT-6) "${bt6}" is not an ISO 4217 code in capitals (EN 16931 BR-CL-05); the official rules reject it.`,
        fix: `Write it as the ISO code in capitals, for example EUR${bt6 ? ` (not "${bt6}")` : ""}, and use the same code in the currencyID of the VAT total in that currency (BT-111).`,
        path: "/tax_currency",
      });
    } else if (!codes.includes(bt6)) {
      findings.push({
        rule: "INV-071",
        message: `The file names ${bt6} as its VAT accounting currency (BT-6) but gives no VAT total in ${bt6} (BT-111, EN 16931 BR-53); the official rules reject it.`,
        fix: `Add the VAT total converted to ${bt6} with currencyID="${bt6}" next to the VAT total in ${currency || "the invoice currency"}, or remove BT-6 if no ${bt6} figure is required.`,
        path: "/tax_currency",
      });
    }
  } else if (/^[A-Z]{3}$/.test(currency) && codes.some((code) => code && code !== currency)) {
    const other = codes.find((code) => code && code !== currency);
    findings.push({
      rule: "INV-072",
      severity: "warning",
      message: `The file gives a VAT total in ${other} beside the one in ${currency}, but names no VAT accounting currency (BT-6). The official rules let it through; nothing in the file says the ${other} figure is the VAT total for tax purposes, so the receiver's software may ignore it.`,
      fix: `Add the VAT accounting currency code ${other} (BT-6: TaxCurrencyCode), or remove the second VAT total if it is not needed.`,
      path: "/tax_amount_currencies",
    });
  }
  return findings;
}
