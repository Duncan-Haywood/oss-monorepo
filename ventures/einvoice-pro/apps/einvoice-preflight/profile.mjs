// Opt-in country profile: the German XRechnung business rules (BR-DE-*) that
// sit on top of EN 16931. The core checks answer "is this invoice
// arithmetically and structurally sound"; this answers "will a German public
// buyer's portal accept it". Rule ids are XR-nnn and name the BR-DE rule they
// mirror. Findings never repeat a typed reference or address. This is an
// offline observation, not the KoSIT validator and not a legal opinion.

const XRECHNUNG_TYPE_CODES = new Set(["326", "380", "381", "384", "389", "875", "876", "877"]);
const XRECHNUNG_SPEC = /^urn:cen\.eu:en16931:2017#(?:compliant|conformant)#urn:xeinkauf\.de:kosit:(?:xrechnung_3\.\d+|extension:xrechnung_3\.\d+)/i;

// BT-24 of an XRechnung extension file (KoSIT's $isExtension: the CIUS id, then
// #conformant#urn:xeinkauf.de:kosit:extension:xrechnung_<major.minor>).
export const XRECHNUNG_EXTENSION = /^urn:cen\.eu:en16931:2017#compliant#urn:xeinkauf\.de:kosit:xrechnung_3\.\d+#conformant#urn:xeinkauf\.de:kosit:extension:xrechnung_3\.\d+$/i;

const PEPPOL_SPEC = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
const PEPPOL_PROCESS = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
// The business processes PEPPOL-EN16931-R007 admits since Peppol BIS Billing 3.0.21
// (mandatory 2026-08-17; 3.0.22 hotfix 2026-11-04): profile 01, France's two temporary
// profiles and profile 02, billing with response (which needs its own SMP registration).
// Before 3.0.21 the rule took any urn:fdc:peppol.eu:2017:poacc:billing:NN:1.0.
export const PEPPOL_PROCESSES = [
  PEPPOL_PROCESS,
  "urn:peppol:france:billing:regulated",
  "urn:peppol:france:billing:non-regulated",
  "urn:peppol:bis:billing_with_response",
];
// PEPPOL-EN16931-R004 since 3.0.21: BT-24 starts with the Peppol id and carries no
// version suffix after a double colon (e.g. "...billing:3.0::2.1" is refused).
export function isPeppolSpecification(value) {
  const spec = typeof value === "string" ? value.trim() : "";
  return (spec.startsWith(PEPPOL_SPEC) || isPeppolSelfBilling(spec)) && !spec.includes("::");
}
// Peppol BIS Self-Billing 3.0 (the buyer issues the invoice): its own BT-24 and its one
// business process, which Self-Billing's R004 and R007 check in place of Billing's (2026-11-18).
const PEPPOL_SB_SPEC = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:selfbilling:3.0";
export const PEPPOL_SB_PROCESS = "urn:fdc:peppol.eu:2017:poacc:selfbilling:01:1.0";
export function isPeppolSelfBilling(value) {
  return (typeof value === "string" ? value.trim() : "").startsWith(PEPPOL_SB_SPEC);
}

function finding(rule, message, fix, path) {
  return { rule, message, fix, path };
}

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

/** Leitweg-ID: coarse address (2-12 digits), optional fine address (up to 30
 *  letters/digits), two check digits, joined by hyphens. */
const LEITWEG_SHAPE = /^\d{2,12}(?:-[A-Za-z0-9]{1,30})?-\d{2}$/;

/** ISO 7064 MOD 97-10 over the whole id with hyphens removed and letters
 *  mapped A=10..Z=35 (the same scheme as an IBAN); a valid id leaves 1.
 *  Verified against the published samples 991-12345-73 and 09-12345-15. */
export function leitwegCheckDigitsValid(id) {
  const compact = str(id).replace(/-/g, "").toUpperCase();
  if (!compact) return false;
  let digits = "";
  for (const ch of compact) {
    digits += /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
  }
  let remainder = 0;
  for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}

export function looksLikeLeitwegId(value) {
  return LEITWEG_SHAPE.test(str(value));
}

function emailOk(value) {
  const parts = value.split("@");
  return value === value.trim() && !/\s/.test(value) && parts.length === 2
    && Boolean(parts[0]) && parts[1].includes(".") && !parts[1].startsWith(".") && !parts[1].endsWith(".");
}

export const XRECHNUNG_RULES = {
  "XR-001": "Buyer reference (BR-DE-15) is missing.",
  "XR-002": "Buyer reference looks like a Leitweg-ID but its check digits are wrong.",
  "XR-003": "Payment instructions (BR-DE-1) are missing.",
  "XR-004": "Seller contact (BR-DE-2, -5, -6, -7) is incomplete.",
  "XR-005": "Seller city or postal code (BR-DE-3, -4) is missing.",
  "XR-006": "Buyer city or postal code (BR-DE-8, -9) is missing.",
  "XR-007": "Invoice type code is not one XRechnung allows (BR-DE-17).",
  "XR-008": "Specification identifier is not an XRechnung one (BR-DE-21).",
  "XR-009": "Seller has no VAT identifier or tax number (BR-DE-16).",
  "XR-010": "A third-party payment (BG-DEX-09) is missing its type, amount or description (BR-DEX-10, -11, -12).",
  "XR-011": "A third-party payment amount has more than two decimals or another currency than the invoice (BR-DEX-13, -14).",
  "XR-012": "Buyer reference is a Leitweg-ID written in a non-standard form (warning).",
  "XR-013": "Skonto in the payment terms (BT-20) is written in a form no buyer system reads (warning).",
  "XR-014": "No time of supply: no delivery date (BT-72), invoicing period (BG-14) or period on every line (BG-26) (warning).",
  "XR-015": "Seller has a tax number but no VAT ID, seller identifier or legal registration (BR-CO-26).",
  "XR-016": "Seller or buyer address has no street or PO box line (BT-35, BT-50) (warning).",
  "XR-017": "Deliver-to address (BG-15) has no city or postal code (BR-DE-10, -11).",
  "XR-018": "Deliver-to address (BG-15) has no country, or a country that is not a 2-letter ISO code (BR-57, BR-CL-14).",
};

/** A buyer reference that is a valid Leitweg-ID once a label is dropped or its separators
 *  are made hyphens, or a run of digits whose MOD 97-10 check passes (a Leitweg-ID with
 *  its hyphens dropped, or a number that happens to pass: 1 in 97). Neither the EN 16931
 *  nor the KoSIT XRechnung rules look at the id's form (leitweg-id-bench.mjs), so this is
 *  the only check that sees it; a warning, since a free-text reference is allowed. */
function leitwegFormIssue(value) {
  const unlabelled = value.replace(/^leitweg[\s-]*(?:id|nr\.?|nummer)?\s*[:.#]?\s*/i, "");
  const hyphenated = unlabelled.replace(/[\s._/]+/g, "-");
  if (hyphenated !== value && looksLikeLeitwegId(hyphenated)) {
    if (!leitwegCheckDigitsValid(hyphenated)) return "XR-002";
    return unlabelled !== value ? "label" : "separators";
  }
  if (/^\d{5,46}$/.test(value) && leitwegCheckDigitsValid(value)) return "no-hyphens";
  return "";
}

// Skonto (a cash discount for early payment) in the payment terms (BT-20), the XRechnung way:
// one line per discount, #SKONTO#TAGE=n#PROZENT=n.nn#, optionally #BASISBETRAG=n.nn#, each line
// ended by a line break (KoSIT rule BR-DE-18, in plain/xrechnung-ubl.json and -cii.json). It tests
// only lines that begin with "#", so Skonto written in words, or a line whose leading "#" is
// missing, passes the official rules and no buyer's system can read it (skonto-bench.mjs).
export const SKONTO_LINE = /^#SKONTO#TAGE=[0-9]+#PROZENT=[0-9]+\.[0-9]{2}(?:#BASISBETRAG=-?[0-9]+\.[0-9]{2})?#$/;

/** BT-20 text as it should be written into a file: trimmed, and, when any line begins with "#",
 *  each line trimmed and the text ended by a line break, which BR-DE-18 requires after the last
 *  Skonto entry. A trim of the whole text alone drops that break and fails a correct line. */
export function paymentTermsText(raw) {
  const t = String(raw ?? "").replace(/\r\n?/g, "\n").trim();
  if (!t) return "";
  const lines = t.split("\n");
  if (!lines.some((line) => line.trim().startsWith("#"))) return t;
  return `${lines.map((line) => line.trim()).join("\n")}\n`;
}

const decimal2 = (value) => {
  const v = value.replace(",", ".");
  const [whole, frac = ""] = v.split(".");
  return `${whole}.${frac.padEnd(2, "0")}`;
};
const SKONTO_LOOSE = /^#?\s*SKONTO\s*#\s*TAGE\s*=\s*(\d+)\s*#\s*PROZENT\s*=\s*(\d+(?:[.,]\d{1,2})?)\s*%?\s*(?:#\s*BASISBETRAG\s*=\s*(-?\d+(?:[.,]\d{1,2})?)\s*)?#?$/i;

/** One Skonto entry in a form that differs from the XRechnung one only in writing (case,
 *  spaces, a decimal comma, one or no decimals, a "%" sign, a missing "#" at either end),
 *  rewritten; "" when the entry is not such a slip (its meaning would have to be guessed). */
export function skontoEntryFixed(entry) {
  const m = SKONTO_LOOSE.exec(String(entry).trim());
  if (!m) return "";
  const base = m[3] === undefined ? "" : `#BASISBETRAG=${decimal2(m[3])}`;
  return `#SKONTO#TAGE=${Number(m[1])}#PROZENT=${decimal2(m[2])}${base}#`;
}

/** The whole BT-20 text with every Skonto slip rewritten and the closing line break added;
 *  null when a line that names Skonto in the structured form cannot be rewritten safely. */
export function skontoTermsFixed(note) {
  const lines = String(note ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  for (const line of lines) {
    const t = line.trim();
    if (!/^#?\s*SKONTO\s*#/i.test(t)) {
      out.push(line);
      continue;
    }
    const entries = t.split(/(?=#\s*SKONTO\s*#)/i).map((e) => e.trim()).filter((e) => e && e !== "#");
    const fixed = entries.map(skontoEntryFixed);
    if (fixed.some((e) => !e)) return null;
    out.push(...fixed);
  }
  return paymentTermsText(out.join("\n"));
}

/** What XR-013 reports about BT-20, or null: "no-hash" when a structured Skonto line lacks its
 *  leading "#" (BR-DE-18 skips it), "words" when Skonto is written only in words with a
 *  percentage (no valid line anywhere). `line` is the suggested XRechnung line when the words
 *  hold exactly one percentage and one number of days. */
export function skontoTermsIssue(note) {
  const text = String(note ?? "");
  if (!/skonto/i.test(text)) return null;
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const bare = lines.find((l) => /^SKONTO\s*#/i.test(l));
  if (bare) return { kind: "no-hash", line: skontoEntryFixed(bare) };
  if (lines.some((l) => l.startsWith("#"))) return null; // BR-DE-18's own ground
  const words = lines.find((l) => /skonto/i.test(l) && /\d+(?:[.,]\d+)?\s*%/.test(l));
  if (!words) return null;
  const pct = [...words.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*%/g)];
  const days = [...words.matchAll(/(\d+)\s*(?:Kalender)?tage?n?\b/gi)];
  const line = pct.length === 1 && days.length === 1 ? `#SKONTO#TAGE=${Number(days[0][1])}#PROZENT=${decimal2(pct[0][1])}#` : "";
  return { kind: "words", line };
}

const LEITWEG_FORM = {
  label: [
    "Buyer reference holds a Leitweg-ID with a label in front of it; the field should hold the id alone.",
    "Remove the words before the id (such as \"Leitweg-ID:\") so BT-10 is exactly the id the public body gave you.",
  ],
  separators: [
    "Buyer reference is a Leitweg-ID with spaces, dots or slashes where the hyphens belong.",
    "Write the id with hyphens between its parts, exactly as the public body gave it to you.",
  ],
  "no-hyphens": [
    "Buyer reference is a run of digits that passes the Leitweg-ID check digits: possibly a Leitweg-ID with its hyphens left out.",
    "If it is a Leitweg-ID, copy it again with its hyphens; if it is your customer's own reference, ignore this note.",
  ],
};

/** Whether the invoice says when the supply took place: BT-72, BG-14, a period (BG-26) on every
 *  line (the three BR-DE-TMP-32 accepts), or a note naming the Leistungsdatum or -zeitraum. */
export function timeOfSupplyGiven(invoice) {
  if (str(invoice.delivery_date)) return true;
  const period = isObject(invoice.period) ? invoice.period : {};
  if (str(period.start) || str(period.end)) return true;
  if (invoice.line_periods) return true;
  if (Array.isArray(invoice.lines) && invoice.lines.length && invoice.lines.every((l) => isObject(l) && isObject(l.period) && (str(l.period.start) || str(l.period.end)))) return true;
  const notes = Array.isArray(invoice.notes) ? invoice.notes : [];
  return notes.some((n) => /leistungs(?:datum|zeitraum|zeitpunkt)|liefer(?:datum|zeitpunkt)/i.test(String(n ?? "")));
}

export function inspectXrechnungProfile(invoice) {
  if (!isObject(invoice)) return [];
  const findings = [];
  const supplier = isObject(invoice.supplier) ? invoice.supplier : {};
  const customer = isObject(invoice.customer) ? invoice.customer : {};

  const buyerRef = str(invoice.buyer_reference);
  if (!buyerRef) {
    findings.push(finding(
      "XR-001",
      "Buyer reference (BT-10) is missing; XRechnung requires it (BR-DE-15).",
      "Add buyer_reference: the Leitweg-ID the public body gave you, or the customer's own routing reference.",
      "/buyer_reference",
    ));
  } else if (looksLikeLeitwegId(buyerRef) && !leitwegCheckDigitsValid(buyerRef)) {
    findings.push(finding(
      "XR-002",
      "Buyer reference is shaped like a Leitweg-ID but its two check digits do not match.",
      "Copy the Leitweg-ID again from the buyer's request; a single mistyped character fails the check digits.",
      "/buyer_reference",
    ));
  } else if (!looksLikeLeitwegId(buyerRef)) {
    const issue = leitwegFormIssue(buyerRef);
    if (issue === "XR-002") {
      findings.push(finding(
        "XR-002",
        "Buyer reference holds what looks like a Leitweg-ID, but its two check digits do not match.",
        "Copy the Leitweg-ID again from the buyer's request, with hyphens and nothing in front of it.",
        "/buyer_reference",
      ));
    } else if (issue) {
      findings.push({ ...finding("XR-012", ...LEITWEG_FORM[issue], "/buyer_reference"), severity: "warning" });
    }
  }

  const payment = isObject(invoice.payment) ? invoice.payment : null;
  if (!payment || (!str(payment.means) && !str(payment.iban))) {
    findings.push(finding(
      "XR-003",
      "No payment instructions; XRechnung requires a payment means code (BR-DE-1).",
      "Add payment.means (for example 58 for SEPA credit transfer) and payment.iban.",
      "/payment",
    ));
  }

  const contact = isObject(supplier.contact) ? supplier.contact : {};
  const missing = ["name", "phone", "email"].filter((key) => !str(contact[key]));
  if (missing.length) {
    findings.push(finding(
      "XR-004",
      `Seller contact is missing its ${missing.join(", ")}.`,
      "Add supplier.contact with a name, a telephone number and an e-mail address.",
      "/supplier/contact",
    ));
  } else if (!emailOk(str(contact.email))) {
    findings.push(finding(
      "XR-004",
      "Seller contact e-mail is not shaped like an address.",
      "Use one plain address such as billing@example.com.",
      "/supplier/contact/email",
    ));
  }

  for (const [rule, role, party, code] of [["XR-005", "Seller", supplier, "3, -4"], ["XR-006", "Buyer", customer, "8, -9"]]) {
    const gaps = ["city", "postal_code"].filter((key) => !str(party[key]));
    if (gaps.length) {
      findings.push(finding(
        rule,
        `${role} ${gaps.map((g) => g.replace("_", " ")).join(" and ")} missing (BR-DE-${code}).`,
        `Add the ${role.toLowerCase()}'s city and postal code to the ${role === "Seller" ? "supplier" : "customer"} address.`,
        `/${role === "Seller" ? "supplier" : "customer"}`,
      ));
    }
  }

  const code = str(invoice.document_code);
  if (code && !XRECHNUNG_TYPE_CODES.has(code)) {
    findings.push(finding(
      "XR-007",
      `Invoice type code ${code} is not accepted by XRechnung.`,
      "Use 380 (invoice) or 381 (credit note); 326, 384, 389, 875, 876 and 877 are the other allowed codes.",
      "/document_code",
    ));
  }

  const spec = str(invoice.specification_id);
  if (spec && !XRECHNUNG_SPEC.test(spec)) {
    findings.push(finding(
      "XR-008",
      "Specification identifier (BT-24) does not name an XRechnung version.",
      "Set it to urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0. The older xoev-de identifier belongs to XRechnung 2.x.",
      "/specification_id",
    ));
  }

  if (!str(supplier.vat_id) && !str(supplier.tax_number)) {
    findings.push(finding(
      "XR-009",
      "Seller has neither a VAT identifier nor a tax number (BR-DE-16).",
      "Add supplier.vat_id (DE + 9 digits) or supplier.tax_number.",
      "/supplier/vat_id",
    ));
  }

  // BG-DEX-09 third-party payments: KoSIT checks them only in an extension file
  // (XRechnung-UBL-validation.sch, ubl-extension-pattern), so this does too.
  const thirdParty = Array.isArray(invoice.third_party_payments) ? invoice.third_party_payments : [];
  if (XRECHNUNG_EXTENSION.test(spec)) {
    const currency = str(invoice.currency).toUpperCase();
    thirdParty.forEach((row, index) => {
      if (!isObject(row)) return;
      const path = `/third_party_payments/${index}`;
      const gaps = [["type", "type (BT-DEX-001)"], ["amount_text", "amount (BT-DEX-002)"], ["description", "description (BT-DEX-003)"]]
        .filter(([key]) => !(key === "amount_text" ? str(row.amount_text) || typeof row.amount === "number" : str(row[key])))
        .map(([, label]) => label);
      if (gaps.length) {
        findings.push(finding(
          "XR-010",
          `Third-party payment ${index + 1} is missing its ${gaps.join(", ")} (BR-DEX-10, -11, -12).`,
          "Give each cac:PrepaidPayment a cbc:ID (the kind of payment), a cbc:PaidAmount and a cbc:InstructionID that says what it was for.",
          path,
        ));
      }
      const text = str(row.amount_text);
      const decimals = text.includes(".") ? text.split(".").pop().length : 0;
      if (text && (decimals > 2 || row.amount === null)) {
        findings.push(finding(
          "XR-011",
          row.amount === null
            ? `Third-party payment ${index + 1}'s amount "${text.slice(0, 40)}" is not a number.`
            : `Third-party payment ${index + 1}'s amount ${text} has more than two decimals (BR-DEX-13).`,
          "Write the amount as a plain number with at most two decimals, for example 19.96.",
          `${path}/amount`,
        ));
      }
      const rowCurrency = str(row.currency).toUpperCase();
      if (currency && rowCurrency !== currency) {
        findings.push(finding(
          "XR-011",
          rowCurrency
            ? `Third-party payment ${index + 1} is in ${rowCurrency}, the invoice in ${currency} (BR-DEX-14).`
            : `Third-party payment ${index + 1}'s amount has no currency; it must be the invoice's, ${currency} (BR-DEX-14).`,
          `Set currencyID="${currency}" on its cbc:PaidAmount.`,
          `${path}/amount`,
        ));
      }
    });
  }

  // BR-CO-26: a tax number (BT-32) alone does not identify the seller in EN 16931, though § 14
  // Abs. 4 Satz 1 Nr. 2 UStG accepts it. The official rules refuse the file; before 2026-11-30 the
  // built-in rules let it through (pflichtangaben-bench.mjs). XR-009 covers the file with neither.
  if (str(supplier.tax_number) && !str(supplier.vat_id) && !supplier.has_party_id
    && !(isObject(supplier.legal_id) ? str(supplier.legal_id.id) : str(supplier.legal_id)) && !str(supplier.company_id)) {
    findings.push(finding(
      "XR-015",
      "Seller has a tax number (BT-32) but no VAT ID (BT-31), seller identifier (BT-29) or legal registration (BT-30); EN 16931 refuses the file (BR-CO-26). German law accepts the tax number on the invoice, the e-invoice standard does not count it as an identifier.",
      "Add the seller's legal registration (BT-30, e.g. the Handelsregister number) or a seller identifier (BT-29, e.g. the supplier number the buyer gave you), keeping the tax number.",
      "/supplier",
    ));
  }

  // § 14 Abs. 4 Satz 1 Nr. 1 UStG asks for the full address of both parties; EN 16931 and XRechnung
  // ask only for city, post code and country (BR-DE-3, -4, -8, -9), so a file with no street passes
  // every official rule (pflichtangaben-bench.mjs). A PO box line is enough for the address.
  for (const [role, party] of [["Seller", supplier], ["Buyer", customer]]) {
    if ((str(party.city) || str(party.postal_code)) && !str(party.street)) {
      findings.push({
        ...finding(
          "XR-016",
          `${role} address has no street or PO box line (${role === "Seller" ? "BT-35" : "BT-50"}). The official rules let it pass; German law asks for the full address of both parties (§ 14 Abs. 4 Satz 1 Nr. 1 UStG).`,
          `Add the ${role.toLowerCase()}'s street and house number, or a PO box, in the first address line.`,
          `/${role === "Seller" ? "supplier" : "customer"}/street`,
        ),
        severity: "warning",
      });
    }
  }

  // BG-15, the deliver-to address, e.g. a building site. KoSIT's Schematron refuses one with no city
  // or post code (BR-DE-10, BR-DE-11) and EN 16931 one with no country or a country that is not an
  // ISO 3166 code (BR-57, BR-CL-14); before 2026-12-05 none of the six forms of that mistake measured
  // by lieferadresse-bench.mjs got a finding from the built-in rules.
  const deliverTo = isObject(invoice.delivery_address) ? invoice.delivery_address : null;
  if (deliverTo) {
    const gaps = ["city", "postal_code"].filter((key) => !str(deliverTo[key]));
    if (gaps.length) {
      findings.push(finding(
        "XR-017",
        `Deliver-to address has no ${gaps.map((g) => g.replace("_", " ")).join(" and ")} (BR-DE-${gaps.length === 2 ? "10, -11" : gaps[0] === "city" ? "10" : "11"}).`,
        "Give the deliver-to city (BT-77) and post code (BT-78) in separate fields, e.g. 21335 and Lüneburg, not \"21335 Lüneburg\" in the city.",
        "/delivery_address",
      ));
    }
    const country = str(deliverTo.country);
    if (!/^[A-Z]{2}$/.test(country)) {
      findings.push(finding(
        "XR-018",
        country ? `Deliver-to country "${country}" is not a 2-letter ISO 3166 code (BR-CL-14).` : "Deliver-to address has no country code (BR-57).",
        "Give the deliver-to country (BT-80) as its 2-letter ISO code, e.g. DE, AT or FR.",
        "/delivery_address/country",
      ));
    }
  }

  const payTerms = payment ? str(payment.terms_note) || str(payment.terms) : "";
  const skonto = skontoTermsIssue(payTerms);
  if (skonto) {
    const example = skonto.line || "#SKONTO#TAGE=10#PROZENT=2.00#";
    findings.push({
      ...finding(
        "XR-013",
        skonto.kind === "no-hash"
          ? "Payment terms (BT-20) hold a Skonto line without its leading \"#\"; the XRechnung rules skip it and no buyer system reads it as a discount."
          : "Payment terms (BT-20) give Skonto only in words; the XRechnung rules do not check words, so the file passes, but no buyer system can apply the discount.",
        skonto.kind === "no-hash"
          ? `Start the line with "#": ${example}, then a line break.`
          : `Add the machine-readable line ${example} on its own line, ended by a line break; your own wording may stay above it.${skonto.line ? "" : " Put in your own days and percentage."}`,
        "/payment/terms_note",
      ),
      severity: "warning",
    });
  }

  // § 14 Abs. 4 Satz 1 Nr. 6 UStG asks for the time of supply. EN 16931 makes BT-72, BG-14 and
  // BG-26 optional and XRechnung 3.0 asks for them only at "information" level (BR-DE-TMP-32), so a
  // file with none of them passes every official rule and the preflight's blocking count shows
  // nothing (e-rechnung-pflichtangaben.html, pflichtangaben-bench.mjs). A warning, not an error: a
  // note can state it ("Leistungsdatum entspricht Rechnungsdatum"), and a
  // prepayment invoice (386) bills money received, not a supply.
  if (!timeOfSupplyGiven(invoice) && str(invoice.document_code) !== "386") {
    findings.push({
      ...finding(
        "XR-014",
        "No time of supply: the file has no delivery date (BT-72), no invoicing period (BG-14) and no period on every line (BG-26). The official rules pass it with an information note (BR-DE-TMP-32); German law asks for the time of supply on the invoice (§ 14 Abs. 4 Satz 1 Nr. 6 UStG).",
        "Add the delivery date (BT-72) or the invoicing period (BG-14). If the supply was on the issue date, a note such as \"Leistungsdatum entspricht Rechnungsdatum\" is the usual way to say so.",
        "/delivery_date",
      ),
      severity: "warning",
    });
  }

  return findings;
}

export const PEPPOL_RULES = {
  "PP-001": "Business process (BT-23) is missing or is not the Peppol billing process (PEPPOL-EN16931-R001).",
  "PP-002": "Specification identifier is not Peppol BIS Billing 3.0 (PEPPOL-EN16931-R004).",
  "PP-003": "Seller electronic address (BT-34) is missing (PEPPOL-EN16931-R020).",
  "PP-004": "Buyer electronic address (BT-49) is missing (PEPPOL-EN16931-R010).",
  "PP-005": "Neither a buyer reference nor an order reference is present (PEPPOL-EN16931-R003).",
};

function hasEndpoint(party) {
  return isObject(party) && isObject(party.endpoint) && Boolean(str(party.endpoint.id));
}

/** Peppol BIS Billing 3.0 rules on top of EN 16931: what a Peppol access point
 *  rejects even when the invoice is arithmetically sound. Ids are PP-nnn and
 *  name the PEPPOL-EN16931-R rule they mirror. Offline observation only. */
export function inspectPeppolProfile(invoice) {
  if (!isObject(invoice)) return [];
  const findings = [];

  const process = str(invoice.profile_id);
  const selfBilling = isPeppolSelfBilling(str(invoice.specification_id));
  if (selfBilling ? process !== PEPPOL_SB_PROCESS : !PEPPOL_PROCESSES.includes(process)) {
    findings.push(finding(
      "PP-001",
      process ? "Business process (BT-23) is not a Peppol billing process." : "Business process (BT-23) is missing.",
      selfBilling ? `A Peppol BIS Self-Billing document takes the business process ${PEPPOL_SB_PROCESS} (UBL cbc:ProfileID).`
        : `Set the business process to ${PEPPOL_PROCESS} (UBL cbc:ProfileID, CII BusinessProcessSpecifiedDocumentContextParameter). Since Peppol BIS 3.0.21 the only others accepted are France's urn:peppol:france:billing:regulated and :non-regulated and urn:peppol:bis:billing_with_response.`,
      "/profile_id",
    ));
  }

  const spec = str(invoice.specification_id);
  if (!isPeppolSpecification(spec)) {
    findings.push(finding(
      "PP-002",
      !spec ? "Specification identifier (BT-24) is missing."
        : spec.startsWith(PEPPOL_SPEC) ? "Specification identifier (BT-24) carries a version suffix after '::', which Peppol BIS 3.0.21 refuses."
        : "Specification identifier (BT-24) does not name Peppol BIS Billing 3.0.",
      `Set it to ${PEPPOL_SPEC}. An XRechnung identifier is only right for German buyers.`,
      "/specification_id",
    ));
  }

  if (!hasEndpoint(invoice.supplier)) {
    findings.push(finding(
      "PP-003",
      "Seller electronic address (BT-34) is missing.",
      "Add supplier.endpoint with the scheme and the id registered on the Peppol network, e.g. scheme 0088 (GLN) or 0192.",
      "/supplier/endpoint",
    ));
  }
  if (!hasEndpoint(invoice.customer)) {
    findings.push(finding(
      "PP-004",
      "Buyer electronic address (BT-49) is missing.",
      "Add customer.endpoint with the buyer's Peppol scheme and id; the access point routes on it.",
      "/customer/endpoint",
    ));
  }

  if (!str(invoice.buyer_reference) && !str(invoice.order_reference)) {
    findings.push(finding(
      "PP-005",
      "Neither a buyer reference (BT-10) nor an order reference (BT-13) is present.",
      "Add buyer_reference (the buyer's routing reference) or order_reference (their purchase-order number).",
      "/buyer_reference",
    ));
  }

  return findings;
}

// ---------------------------------------------------------------------------
// French profile (FR-nnn): the identifier and mention rules behind France's
// e-invoicing reform (mandatory reception from 1 September 2026, issuing
// phased in after) and the Code de commerce payment mentions that a French
// B2B invoice has always carried. Offline observation of what a platform or a
// French buyer's accounts-payable would bounce; not a Plateforme Agréée's
// validator and not legal advice. Findings never repeat a typed identifier.

export const FRENCH_RULES = {
  "FR-001": "French seller has no SIREN or SIRET on the invoice.",
  "FR-002": "A SIREN or SIRET is the wrong length or fails its Luhn check digit.",
  "FR-003": "The SIREN inside the seller's French VAT number differs from the seller's SIREN or SIRET.",
  "FR-004": "French buyer has no SIREN or SIRET, so the invoice cannot be routed to them.",
  "FR-005": "Late-payment penalty rate mention is missing (Code de commerce L441-10).",
  "FR-006": "Fixed 40 euro recovery indemnity mention is missing (Code de commerce D441-5).",
  "FR-007": "Early-payment discount (escompte) mention is missing (Code de commerce L441-9).",
  "FR-008": "Category of the operation (goods, services or mixed) is not stated; the reform adds it to the mandatory invoice data.",
  "FR-009": "A 14-digit SIRET is given as the legal registration id (scheme 0002), where FNFE-MPE's BR-FR-32 accepts only the 9-digit SIREN.",
  "FR-010": "The document type code (BT-3) is not on the French list; FNFE-MPE's BR-FR-04 rejects it.",
  "FR-011": "A credit note names the invoice it corrects (BT-25) without that invoice's date (BT-26), which FNFE-MPE's BR-FR-CO-05 requires.",
  "FR-012": "A corrective invoice (384, 471, 472, 473) names no prior invoice (BT-25), which FNFE-MPE's BR-FR-CO-04 requires.",
};

// BR-FR-04: the 16 type codes France accepts. 326 and the construction codes 875-877, which XRechnung
// allows, are rejected (facture-acompte-bench.mjs, 2026-11-29).
const FR_TYPE_CODES = new Set(["380", "389", "393", "501", "386", "500", "384", "471", "472", "473", "261", "262", "381", "396", "502", "503"]);

// BR-FR-CO-05 and BR-FR-CO-04's type code lists (plain/cius-fr-cii.json, 2026-11-29).
const FR_CREDIT_CODES = new Set(["261", "381", "396", "502", "503"]);
const FR_CORRECTIVE_CODES = new Set(["384", "471", "472", "473"]);

function digitsOnly(value) {
  return String(value ?? "").replace(/[\s.\-]/g, "");
}

function luhnValid(digits) {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** SIREN: 9 digits, Luhn. SIRET: 14 digits, Luhn, except La Poste's SIREN
 *  356000000, whose establishments only need a digit sum divisible by 5. */
export function sirenValid(value) {
  const d = digitsOnly(value);
  return d.length === 9 && luhnValid(d);
}

export function siretValid(value) {
  const d = digitsOnly(value);
  if (d.length !== 14 || !/^\d+$/.test(d)) return false;
  if (d.startsWith("356000000")) return [...d].reduce((s, c) => s + Number(c), 0) % 5 === 0;
  return luhnValid(d);
}

function legalIdOf(party) {
  if (!isObject(party)) return "";
  const raw = party.legal_id;
  const id = isObject(raw) ? raw.id : raw;
  return digitsOnly(typeof id === "string" || typeof id === "number" ? id : "");
}

function isFrench(party) {
  if (!isObject(party)) return false;
  return str(party.country).toUpperCase() === "FR" || /^FR/i.test(str(party.vat_id));
}

function noteText(invoice) {
  const notes = Array.isArray(invoice.notes) ? invoice.notes : [];
  const payment = isObject(invoice.payment) ? invoice.payment : {};
  return [...notes, payment.terms_text].filter((n) => typeof n === "string").join("\n");
}

export function inspectFrenchProfile(invoice) {
  if (!isObject(invoice)) return [];
  const findings = [];
  const supplier = isObject(invoice.supplier) ? invoice.supplier : {};
  const customer = isObject(invoice.customer) ? invoice.customer : {};

  const sellerId = legalIdOf(supplier);
  const buyerId = legalIdOf(customer);
  const sellerFrench = isFrench(supplier);

  if (sellerFrench && !sellerId) {
    findings.push(finding(
      "FR-001",
      "French seller has no SIREN or SIRET (legal registration identifier, BT-30).",
      "Add supplier.legal_id with the 9-digit SIREN (scheme 0002; the French rules refuse a SIRET there, BR-FR-32). The reform's directory routes on it.",
      "/supplier/legal_id",
    ));
  }
  if (isFrench(customer) && !buyerId) {
    findings.push(finding(
      "FR-004",
      "French buyer has no SIREN or SIRET (BT-47), so a platform cannot route the invoice to them.",
      "Add customer.legal_id with the buyer's 9-digit SIREN (scheme 0002); ask them for it, it is on their Kbis.",
      "/customer/legal_id",
    ));
  }

  for (const [role, id, path] of [["Seller", sellerId, "/supplier/legal_id"], ["Buyer", buyerId, "/customer/legal_id"]]) {
    if (id && !(sirenValid(id) || siretValid(id))) {
      findings.push(finding(
        "FR-002",
        `${role} SIREN/SIRET is not 9 or 14 digits or fails its Luhn check digit.`,
        "Copy the number again from the Kbis or the INSEE avis de situation; one wrong digit fails the check.",
        path,
      ));
    }
  }

  // BR-FR-32: an id with scheme 0002 is the 9-digit SIREN. A SIRET there passes FR-002 (it is a
  // real number) but the platforms' rules refuse it; the SIREN is its first 9 digits.
  // Measured by mentions-2026-bench.mjs (2026-11-28).
  for (const [role, party, id, path] of [["Seller", supplier, sellerId, "/supplier/legal_id"], ["Buyer", customer, buyerId, "/customer/legal_id"]]) {
    const raw = party.legal_id;
    const scheme = isObject(raw) ? str(raw.scheme || raw.scheme_id || raw.schemeID) : "";
    if (id.length === 14 && siretValid(id) && (!scheme || scheme === "0002") && isFrench(party)) {
      findings.push(finding(
        "FR-009",
        `${role} legal id (${role === "Seller" ? "BT-30" : "BT-47"}) is a 14-digit SIRET; the French rules (BR-FR-32) accept only the 9-digit SIREN there.`,
        "Give the SIREN, the SIRET's first 9 digits. The establishment's SIRET can go in the party's identifier instead.",
        path,
      ));
    }
  }

  const typeCode = str(invoice.document_code);
  if (typeCode && !FR_TYPE_CODES.has(typeCode)) {
    findings.push(finding(
      "FR-010",
      `Document type code ${typeCode} (BT-3) is not one France accepts (BR-FR-04).`,
      typeCode === "326" || /^87[567]$/.test(typeCode)
        ? "A deposit invoice is 386 (facture d'acompte); the final invoice is 380 and deducts what was paid (BT-113), naming the deposit invoices (BT-25)."
        : "Use 380 for an invoice, 381 for a credit note, 386 for a deposit invoice or 384 for a corrected invoice.",
      "/document_code",
    ));
  }

  const vat = digitsOnly(str(supplier.vat_id).replace(/^FR/i, ""));
  if (/^FR/i.test(str(supplier.vat_id)) && sellerId && vat.length === 11 && (sirenValid(sellerId) || siretValid(sellerId))) {
    if (vat.slice(2) !== sellerId.slice(0, 9)) {
      findings.push(finding(
        "FR-003",
        "The SIREN inside the seller's French VAT number is not the seller's SIREN.",
        "A French VAT number is FR, two key digits, then the SIREN. Check that VAT number and legal_id belong to the same company.",
        "/supplier/vat_id",
      ));
    }
  }

  // The reference to the corrected invoice. A credit note without any BT-25 is INV-033 already;
  // one with the number but no date passes it and is still refused by BR-FR-CO-05, and a 384
  // without a reference was seen only by BR-FR-CO-04 (avoir-bench.mjs, 2026-11-29). A credit note
  // may instead carry the reference on each line, so FR-011 waits when any line has one.
  const code = str(invoice.document_code).trim();
  const original = str(invoice.original_invoice).trim();
  if (FR_CREDIT_CODES.has(code) && original && !str(invoice.original_invoice_date).trim() && !invoice.line_invoice_references) {
    findings.push(finding(
      "FR-011",
      `Credit note ${code} names the corrected invoice (BT-25) without its date (BT-26); the French rules (BR-FR-CO-05) refuse it.`,
      "Add the corrected invoice's issue date next to its number (CII: InvoiceReferencedDocument/FormattedIssueDateTime; UBL: BillingReference/InvoiceDocumentReference/IssueDate).",
      "/original_invoice_date",
    ));
  }
  if (FR_CORRECTIVE_CODES.has(code) && !original) {
    findings.push(finding(
      "FR-012",
      `Corrective invoice ${code} names no prior invoice (BT-25); the French rules (BR-FR-CO-04) want exactly one, with its date (BT-26).`,
      "Add the number and date of the invoice this one corrects, or send an ordinary invoice (380) if it corrects nothing.",
      "/original_invoice",
    ));
  }

  const isCredit = str(invoice.document_type) === "credit_note";
  if (sellerFrench && !isCredit) {
    const text = noteText(invoice);
    if (!/#PMD#|p[eé]nalit|late[- ]payment|taux d'int[eé]r[eê]t/i.test(text)) {
      findings.push(finding(
        "FR-005",
        "No late-payment penalty rate is stated (L441-10).",
        "Add a note such as: Pénalités de retard : taux BCE + 10 points (minimum three times the legal interest rate). Factur-X uses subject code PMD.",
        "/notes",
      ));
    }
    if (!/#PMT#|recouvrement|indemnit|recovery/i.test(text)) {
      findings.push(finding(
        "FR-006",
        "No fixed recovery indemnity is stated (D441-5).",
        "Add a note such as: Indemnité forfaitaire pour frais de recouvrement : 40 €. Factur-X uses subject code PMT.",
        "/notes",
      ));
    }
    if (!/#AAB#|escompte|early[- ]payment|discount/i.test(text)) {
      findings.push(finding(
        "FR-007",
        "No early-payment discount (escompte) condition is stated (L441-9).",
        "Add a note such as: Pas d'escompte pour paiement anticipé (or the rate you grant). Factur-X uses subject code AAB.",
        "/notes",
      ));
    }
    // The billing mode (BT-23, BR-FR-08) states the category by its letter: B goods, S services,
    // M both. An invoice that carries one says it in a structured field, so no note is needed.
    const billingMode = /^[BSM][1-9]$/.test(str(invoice.profile_id).trim());
    if (!billingMode && !/livraisons? de biens|prestations? de services?|op[eé]ration mixte|\bgoods\b|\bservices\b|\bmixed\b/i.test(text)) {
      findings.push(finding(
        "FR-008",
        "No category of operation (goods, services or mixed) is stated in the notes.",
        "Set the billing mode (BT-23: B1 goods, S1 services, M1 both, on an ordinary invoice), whose letter states the category, or add a note such as: Catégorie d'opération : prestation de services. The reform lists it among the invoice data.",
        "/notes",
      ));
    }
  }
  return findings;
}

// ---------------------------------------------------------------------------
// Slovakia: domestic e-invoicing from 1 January 2027 (Act 385/2025, § 85o of the
// VAT Act 222/2004). The format is EN 16931 over Peppol, so this profile runs the
// Peppol rules above plus the fields the Financial Administration's table
// "Transpozície štandardu Peppol BIS v podmienkach Slovenskej legislatívy"
// (v1.13, 29 October 2026, column R "Povinná náležitosť faktúry podľa SK
// legislatívy") marks required where EN 16931 leaves them optional. Rule ids are
// SK-nnn. Offline observation, not a certified delivery service's validation and
// not legal advice. Source and what was left out: eval/slovakia-act-385-2025-2026-11-16.md.

export const SLOVAK_RULES = {
  "SK-001": "Seller postal address lacks a street, city or postcode (BT-35, BT-37, BT-38; VAT Act § 74(1)(a)).",
  "SK-002": "Buyer postal address lacks a street, city or postcode (BT-50, BT-52, BT-53; VAT Act § 74(1)(b)).",
  "SK-003": "A Slovak party's electronic address uses a scheme other than 0245 (DIČ), the one the Slovak table names.",
  "SK-004": "An electronic address with scheme 0245 is not a 10-digit DIČ.",
  "SK-005": "No supplier payment account (BT-84); the Slovak table marks it required.",
  "SK-006": "The seller's DIČ in its 0245 electronic address differs from the digits of its SK VAT number.",
};

function isSlovak(party) {
  if (!isObject(party)) return false;
  return str(party.country).toUpperCase() === "SK" || /^SK/i.test(str(party.vat_id));
}

function missingAddressParts(party) {
  const p = isObject(party) ? party : {};
  const out = [];
  if (!str(p.street)) out.push("street (line 1)");
  if (!str(p.city)) out.push("city");
  if (!str(p.postal_code)) out.push("postcode");
  return out;
}

export function slovakDicShapeValid(value) {
  return /^\d{10}$/.test(digitsOnly(value));
}

export function inspectSlovakProfile(invoice) {
  if (!isObject(invoice)) return [];
  const findings = [];
  const supplier = isObject(invoice.supplier) ? invoice.supplier : {};
  const customer = isObject(invoice.customer) ? invoice.customer : {};

  for (const [rule, role, party, path, para, bts] of [
    ["SK-001", "Seller", supplier, "/supplier", "a", "BT-35, BT-37, BT-38"],
    ["SK-002", "Buyer", customer, "/customer", "b", "BT-50, BT-52, BT-53"],
  ]) {
    const missing = missingAddressParts(party);
    if (missing.length) {
      findings.push(finding(
        rule,
        `${role} postal address has no ${missing.join(", ")} (${bts}). EN 16931 makes these optional; Slovak VAT Act § 74(1)(${para}) asks for the address.`,
        `Fill ${path.slice(1)}.street, .city and .postal_code (UBL cac:PostalAddress cbc:StreetName, cbc:CityName, cbc:PostalZone).`,
        path,
      ));
    }
  }

  for (const [role, party, path] of [["Seller", supplier, "/supplier/endpoint"], ["Buyer", customer, "/customer/endpoint"]]) {
    const ep = isObject(party.endpoint) ? party.endpoint : null;
    if (!ep || !str(ep.id)) continue; // PP-003 / PP-004 report a missing address
    const scheme = str(ep.scheme);
    if (scheme === "0245") {
      if (!slovakDicShapeValid(ep.id)) {
        findings.push(finding(
          "SK-004",
          `${role} electronic address has scheme 0245 (DIČ) but its id is not 10 digits.`,
          "A Slovak DIČ is 10 digits with no SK prefix (the VAT number is SK plus the DIČ for most payers). Copy it from the tax registration.",
          path,
        ));
      }
    } else if (isSlovak(party)) {
      findings.push({ ...finding(
        "SK-003",
        `${role} is Slovak but its electronic address uses scheme ${scheme || "(none)"}, not 0245 (DIČ).`,
        "The Financial Administration's table names scheme 0245 = DIČ for Slovak parties. Check with your delivery service (digitálny poštár) which id you are registered under in the SMP.",
        path,
      ), severity: "warning" });
    }
  }

  const sellerEp = isObject(supplier.endpoint) ? supplier.endpoint : {};
  const vatDigits = /^SK/i.test(str(supplier.vat_id)) ? digitsOnly(str(supplier.vat_id).replace(/^SK/i, "")) : "";
  if (str(sellerEp.scheme) === "0245" && slovakDicShapeValid(sellerEp.id) && /^\d{10}$/.test(vatDigits) && digitsOnly(sellerEp.id) !== vatDigits) {
    findings.push({ ...finding(
      "SK-006",
      "The seller's 0245 electronic address and the digits of its SK VAT number differ.",
      "For most payers the IČ DPH is SK followed by the DIČ. A VAT group has its own IČ DPH, so this can be right; otherwise one of the two is mistyped.",
      "/supplier/endpoint",
    ), severity: "warning" });
  }

  const payment = isObject(invoice.payment) ? invoice.payment : {};
  if (!str(payment.iban) && str(invoice.document_type) !== "credit_note") {
    findings.push({ ...finding(
      "SK-005",
      "No supplier payment account (BT-84) is given.",
      "Add payment.iban (UBL cac:PayeeFinancialAccount/cbc:ID). The Slovak table marks the supplier's account as required; the VAT Act adds it to § 74(1) as letter q) from 1 July 2030.",
      "/payment/iban",
    ), severity: "warning" });
  }
  return findings;
}
