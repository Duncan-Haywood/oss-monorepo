// INV-067 (2026-11-29, a warning): a ZUGFeRD / Factur-X file in the MINIMUM or BASIC WL profile
// between two businesses in Germany. Both profiles are valid Factur-X and pass their own XSD, but
// the German tax administration does not count them as an E-Rechnung: UStAE Abschnitt 14.1
// Abs. 14 Satz 4, as amended by the BMF letter of 15 October 2025 ("ZUGFeRD ab der Version 2.0.1
// – ausgenommen die Profile MINIMUM und BASIC-WL"), and the BMF's own FAQ on the E-Rechnung,
// question 7, both read 2026-11-29. Such a file is then a "sonstige Rechnung" (Abschnitt 14.1
// Abs. 2 Satz 4 Nr. 2 UStAE), which German businesses may send each other only in the transition
// (§ 27 Abs. 38 UStG): supplies up to 31 December 2026, or 2027 for an issuer whose prior-year
// turnover was at most 800,000 euro, and in an electronic format only with the buyer's consent.
//
// Raised when the seller is in Germany (country DE, or no country and a DE VAT number) and the
// buyer is not shown outside it (country DE, or no country and no foreign VAT number); MINIMUM
// does not carry the buyer's address, so an absent buyer country is read as "not stated". A
// warning, not a failure: the file is still a valid Factur-X, and before 2027 it may still be a
// lawful invoice. An observation about the file's profile, not a legal determination.

const PROFILE = /[:#](minimum|basicwl)$/i;

const NAMES = { minimum: "MINIMUM", basicwl: "BASIC WL" };

function profileOf(invoice) {
  const m = PROFILE.exec(String(invoice.specification_id || "").trim());
  return m ? m[1].toLowerCase() : "";
}

function text(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function vatCountry(party) {
  for (const field of ["vat_id", "tax_id"]) {
    const v = text(party[field]).replace(/[^A-Z0-9]/g, "");
    if (/^[A-Z]{2}/.test(v)) return v.slice(0, 2);
  }
  return "";
}

/** "DE", another two-letter code, or "" when the file states neither a country nor a VAT prefix. */
function countryOf(party) {
  if (!party || typeof party !== "object") return "";
  return text(party.country) || vatCountry(party);
}

export function inspectGermanEInvoiceProfile(invoice) {
  const profile = profileOf(invoice);
  if (!profile) return [];
  if (countryOf(invoice.supplier) !== "DE") return [];
  const buyer = countryOf(invoice.customer);
  if (buyer && buyer !== "DE") return [];
  return [{
    rule: "INV-067",
    severity: "warning",
    message: `This file is ZUGFeRD / Factur-X ${NAMES[profile]}. Between businesses in Germany the tax administration does not count the MINIMUM and BASIC WL profiles as an E-Rechnung (UStAE 14.1 (14), BMF letter of 15 October 2025): it is a "sonstige Rechnung", allowed only in the transition (supplies to 31 December 2026, or 2027 for an issuer with prior-year turnover up to 800,000 euro) and, as a file, only with the buyer's consent.`,
    fix: "Send the invoice as ZUGFeRD EN 16931 (COMFORT), EXTENDED or XRECHNUNG, or as an XRechnung; the same invoice software usually offers these profiles. The file is still a valid Factur-X.",
    path: "/specification_id",
  }];
}
