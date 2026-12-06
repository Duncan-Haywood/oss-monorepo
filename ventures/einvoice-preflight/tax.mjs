// Offline 0% / exemption-category tax-reason observations.
// Shape check only — not a tax-law determination.
import { parseDecimal } from "./numbers.mjs";
import { VATEX_CODES } from "./vatex-codes.mjs";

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

// INV-084 (2026-12-05): category O (not subject to VAT) on an invoice that has other categories.
// EN 16931 BR-O-11 and BR-O-12: an invoice with an O breakdown has no other breakdowns and only O
// lines. Software that marks a pass-through amount (in Germany a durchlaufender Posten, § 10 Abs. 1
// UStG) as O next to the taxed lines writes exactly this; the official rules reject it, and before
// this the built-in checks said nothing (durchlaufende-posten-bench.mjs).
export function inspectOutOfScopeMix(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const rows = [
    ...(Array.isArray(invoice.lines) ? invoice.lines : []),
    ...(Array.isArray(invoice.tax_breakdown) ? invoice.tax_breakdown : []),
  ];
  const categories = new Set(rows
    .filter((row) => row && typeof row === "object" && !Array.isArray(row))
    .map((row) => normalizeTaxCategory(row.tax_category))
    .filter(Boolean));
  if (!categories.has("O") || categories.size < 2) return [];
  const others = [...categories].filter((c) => c !== "O").sort().join(", ");
  return [finding(
    "INV-084",
    `Lines not subject to VAT (category O) share this invoice with category ${others} (EN 16931 BR-O-11, BR-O-12); the official rules reject it.`,
    "Put the O amounts on an invoice of their own, or, for an amount passed on in the customer's name (a durchlaufender Posten), write it as exempt (E) at 0 % with the reason as text and, if you like, the code VATEX-EU-79-C.",
    "/lines",
  )];
}

// INV-077 (2026-12-06, re-landed from PR #21219): an invoice whose rows are all not subject to
// VAT (category O) names the seller's or buyer's VAT number (BT-31, BT-48). EN 16931 BR-O-02
// forbids both there; the official rules reject the file. Typical case: disbursements (débours,
// a durchlaufender Posten) moved to an invoice of their own as O, which the seller's software still
// stamps with its VAT number. debours-bench.mjs measured it: the official rules rejected it
// (BR-O-02) and the built-in checks said nothing. O beside other categories is INV-084's.
export function inspectOutOfScopeVatIds(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const categories = new Set();
  for (const field of ["lines", "tax_breakdown", "allowances", "charges"]) {
    if (!Array.isArray(invoice[field])) continue;
    for (const row of invoice[field]) {
      if (row && typeof row === "object" && !Array.isArray(row)) {
        const c = normalizeTaxCategory(row.tax_category);
        if (c) categories.add(c);
      }
    }
  }
  if (!categories.has("O") || categories.size !== 1) return [];
  const party = (key) => invoice[key] && typeof invoice[key] === "object" && typeof invoice[key].vat_id === "string" && invoice[key].vat_id.trim();
  const named = [["supplier", "seller"], ["customer", "buyer"]].filter(([key]) => party(key));
  if (!named.length) return [];
  return [finding(
    "INV-077",
    `An invoice not subject to VAT (category O) names the ${named.map(([, who]) => who).join(" and ")}'s VAT number (BT-31, BT-48). EN 16931 forbids both on such an invoice (BR-O-02); the official rules reject the file.`,
    "Leave the VAT numbers off the O-only invoice and identify the parties by their registration number (in France the SIREN, BT-30 / BT-47), or code the amounts in the category that applies to them.",
    `/${named[0][0]}/vat_id`,
  )];
}

// INV-070 (2026-11-30): a reverse-charge mention under another VAT category. A reason that says
// "Autoliquidation", "Reverse charge", "§ 13b UStG" or the code VATEX-EU-AE, on an invoice with
// no category AE anywhere, puts the right words on the wrong category: E (exempt), O (outside
// scope) or Z. No official rule compares the two, so the file passes (facture-btp-bench.mjs: an
// autoliquidation written as E passed EN 16931 and BR-FR; reverse-charge-bench.mjs: the same
// for § 13b under XRechnung). A warning, since which treatment applies is the seller's call.
// "medecontractant"/"cocontractant" (2026-11-30): the pre-2023 Belgian wording, "Btw te voldoen
// door de medecontractant", still in templates; under O it passed every rule (e-factuur-bouw-bench.mjs).
const REVERSE_CHARGE_WORDS = /autoliquidation|auto-liquidation|reverse[\s-]*charge|steuerschuldnerschaft|§\s*13\s*b|\b13b\s+UStG|btw\s+verlegd|verlegging|verlegd\b|medecontractant|cocontractant|inversione\s+contabile|inversi[oó]n\s+del\s+sujeto\s+pasivo|odwrotne\s+obci[aą][żz]enie|omv[äa]nd\s+skattskyldighet|omvendt\s+betalingspligt|VATEX-EU-AE/i;

// Red team 2026-11-30: wording that negates the phrase ("no reverse charge", "kein Reverse-Charge",
// "pas d'autoliquidation", "reverse charge: not applicable") says the opposite, so a mention
// counts only when at least one match is not negated within its own clause.
const RC_ALL = new RegExp(REVERSE_CHARGE_WORDS.source, "gi");
const NEGATION_BEFORE = /(?<![\w-])(no|not|non|kein(?:e|en|er)?|nicht|pas|sans|sin|geen|niet|nie|brak|ingen|ikke|inte)(?![\w-])[^.;,:!?\n()]{0,25}$/i;
// Red team 2026-12-03: a copula may sit between the phrase and its negation ("reverse charge
// is not applicable", "Reverse-Charge ist nicht anwendbar"); only copulas, so "Reverse charge:
// VAT not applicable" (the negation belongs to VAT) still counts as a mention.
const NEGATION_AFTER = /^\s*[:\-–]?\s*(?:(?:is|are|ist|sind|est|es|is\s+hier|is\s+here)\s+)?(not applicable|n\/a\b|does not apply|doesn't apply|nicht anwendbar|findet keine anwendung|entf[äa]llt|non applicable|non applicabile|ne s'applique pas|n'est pas applicable|niet van toepassing|no aplica|no es aplicable)/i;
function affirmsReverseCharge(text) {
  for (const m of text.matchAll(RC_ALL)) {
    const before = text.slice(0, m.index).split(/[.;,:!?\n()]/).pop();
    const after = text.slice(m.index + m[0].length);
    if (!NEGATION_BEFORE.test(before) && !NEGATION_AFTER.test(after)) return true;
  }
  return false;
}
const mentionsReverseCharge = (...values) => values.some((v) => typeof v === "string" && affirmsReverseCharge(v));
// An explicit VATEX code other than VATEX-EU-AE (VATEX-EU-IC on an intra-EU supply of goods,
// say) is the machine-read reason; loose "reverse charge" wording beside it is not a miscoding.
const otherVatex = (code) => typeof code === "string" && /^\s*VATEX-/i.test(code) && !/^\s*VATEX-EU-AE\s*$/i.test(code);

export function inspectReverseChargeCategory(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const lines = Array.isArray(invoice.lines) ? invoice.lines : [];
  const breakdown = Array.isArray(invoice.tax_breakdown) ? invoice.tax_breakdown : [];
  const rows = [...lines, ...breakdown].filter((row) => row && typeof row === "object" && !Array.isArray(row));
  if (rows.some((row) => normalizeTaxCategory(row.tax_category) === "AE")) return [];
  const categories = [...new Set(rows.map((row) => normalizeTaxCategory(row.tax_category)).filter(Boolean))];
  let path = "";
  lines.forEach((line, index) => {
    if (path || !line || typeof line !== "object") return;
    if (!otherVatex(line.tax_reason_code) && mentionsReverseCharge(line.tax_reason, line.tax_reason_code)) path = `/lines/${index}/tax_category`;
  });
  breakdown.forEach((row, index) => {
    if (path || !row || typeof row !== "object") return;
    if (!otherVatex(row.tax_reason_code) && !otherVatex(row.exemption_reason_code) && mentionsReverseCharge(row.exemption_reason, row.tax_reason, row.tax_reason_code, row.exemption_reason_code)) path = `/tax_breakdown/${index}/tax_category`;
  });
  if (!path && !otherVatex(invoice.tax_exemption_reason_code) && mentionsReverseCharge(invoice.tax_exemption_reason, invoice.tax_exemption_reason_code)) path = "/tax_exemption_reason";
  if (!path) return [];
  const shown = categories.length ? categories.join(", ") : "none";
  return [{
    rule: "INV-070",
    message: `The tax exemption reason says reverse charge (autoliquidation, § 13b UStG, VATEX-EU-AE), but no line or VAT breakdown row has category AE (categories here: ${shown}). The official rules do not compare the two, so the file passes with the wrong category.`,
    fix: "If the buyer owes the VAT (reverse charge), set the category to AE at 0 % on those lines and in the VAT breakdown, with the reason and the code VATEX-EU-AE. If the supply is exempt or outside scope instead, change the reason so it says why.",
    path,
    severity: "warning",
  }];
}

// INV-075 (2026-12-01): a VAT exemption reason code (BT-121) that looks like a VATEX code but is
// not on the list EN 16931 accepts (BR-CL-22, vatex-codes.mjs). Software and people make up
// national-looking codes ("VATEX-DE-4-14" for § 4 Nr. 14 UStG); the official rules reject the file,
// and before this the built-in checks said nothing (steuerfrei-bench.mjs). Only VATEX-prefixed
// values are judged, so a national format's own reason codes are left alone. One finding per code.
export function inspectExemptionReasonCodes(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const seen = new Set();
  const findings = [];
  const look = (value, path) => {
    if (typeof value !== "string") return;
    const code = value.trim();
    if (!/^VATEX-/i.test(code) || VATEX_CODES.has(code) || seen.has(code)) return;
    seen.add(code);
    // BR-CL-22 compares upper-case(.) with the list, so a listed code in small letters passes the
    // official rules (differenz-bench.mjs, 2026-12-04: "vatex-eu-f" passed EN 16931 and XRechnung,
    // while this check called it an error). It stays a warning: a receiver comparing the code as
    // written does not find it. A space inside the code fails BR-CL-22 whatever the case.
    if (VATEX_CODES.has(code.toUpperCase())) {
      findings.push({
        rule: "INV-075",
        message: `The VAT exemption reason code "${code}" is on the VATEX list only in capitals (${code.toUpperCase()}). The official rules (BR-CL-22) compare it in capitals, so the file passes, but software that compares the code as written may not recognise it.`,
        fix: `Write the code in capitals: ${code.toUpperCase()}.`,
        path,
        severity: "warning",
      });
      return;
    }
    const upper = code.toUpperCase().replace(/\s+/g, "");
    const near = VATEX_CODES.has(upper) ? ` Did you mean ${upper}? The list allows no spaces inside a code.` : "";
    findings.push(finding(
      "INV-075",
      `The VAT exemption reason code "${code}" is not on the VATEX list EN 16931 accepts (BR-CL-22); the official rules reject the file.${near}`,
      "Use a code from the CEF VATEX list (for an exemption under EU VAT Directive Art. 132, e.g. VATEX-EU-132-1C for medical care by the medical professions), or leave the code out and give the reason as text (BT-120).",
      path,
    ));
  };
  if (Array.isArray(invoice.lines)) {
    invoice.lines.forEach((line, i) => { if (line && typeof line === "object") look(line.tax_reason_code, `/lines/${i}/tax_reason_code`); });
  }
  if (Array.isArray(invoice.tax_breakdown)) {
    invoice.tax_breakdown.forEach((row, i) => {
      if (!row || typeof row !== "object") return;
      look(row.tax_reason_code, `/tax_breakdown/${i}/tax_reason_code`);
      look(row.exemption_reason_code, `/tax_breakdown/${i}/exemption_reason_code`);
    });
  }
  look(invoice.tax_exemption_reason_code, "/tax_exemption_reason_code");
  return findings;
}

// INV-086 (2026-12-05, a warning): a VATEX code that names one VAT category on a line or VAT
// breakdown row of another. Peppol BIS Billing rejects these (PEPPOL-EN16931-P0104 to P0111:
// VATEX-EU-G must be G, VATEX-EU-O must be O, VATEX-EU-IC must be K, VATEX-EU-D, -F, -I and -J must
// be E), but EN 16931 and XRechnung do not compare the two, so the file passes there.
// ausfuhr-bench.mjs (an export invoice to Zürich, changed 14 ways for
// e-rechnung-ausfuhrlieferung.html) found two: the intra-community code VATEX-EU-IC on an export
// (G) line, and VATEX-EU-G on a line written as exempt (E). A warning: the receiver's software,
// or a later switch to Peppol, reads the code and the category as two different treatments.
// VATEX-EU-AE is left to INV-070, which already reads it. One finding per code and category.
export const VATEX_CATEGORY = {
  "VATEX-EU-G": "G",
  "VATEX-EU-O": "O",
  "VATEX-EU-IC": "K",
  "VATEX-EU-D": "E",
  "VATEX-EU-F": "E",
  "VATEX-EU-I": "E",
  "VATEX-EU-J": "E",
};
const CATEGORY_NAMES = { G: "export outside the EU", O: "outside the scope of VAT", K: "intra-community supply", E: "exempt" };

export function inspectVatexCategory(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const seen = new Set();
  const findings = [];
  const look = (row, codeValue, path) => {
    if (!row || typeof row !== "object" || typeof codeValue !== "string") return;
    const code = codeValue.trim().toUpperCase();
    if (!Object.hasOwn(VATEX_CATEGORY, code)) return;
    const want = VATEX_CATEGORY[code];
    const has = normalizeTaxCategory(row.tax_category);
    if (!has || has === want || seen.has(`${code}|${has}`)) return;
    seen.add(`${code}|${has}`);
    findings.push({
      rule: "INV-086",
      message: `The exemption reason code ${code} means category ${want} (${CATEGORY_NAMES[want]}), but this row has category ${has}. EN 16931 and XRechnung do not compare the two, so the file passes; Peppol BIS Billing rejects it (PEPPOL-EN16931-P0104 to P0111).`,
      fix: `Make the two agree: if the supply is ${CATEGORY_NAMES[want]}, set the category to ${want} on the lines and in the VAT breakdown; otherwise use the code for category ${has}, or leave the code out and give the reason as text (BT-120).`,
      path: `${path}/tax_category`,
      severity: "warning",
    });
  };
  if (Array.isArray(invoice.lines)) invoice.lines.forEach((line, i) => look(line, line?.tax_reason_code, `/lines/${i}`));
  if (Array.isArray(invoice.tax_breakdown)) {
    invoice.tax_breakdown.forEach((row, i) => {
      look(row, row?.exemption_reason_code, `/tax_breakdown/${i}`);
      look(row, row?.tax_reason_code, `/tax_breakdown/${i}`);
    });
  }
  return findings;
}

// INV-078 (2026-12-02, a warning): a German seller's standard-rated (S) line or VAT breakdown row
// at a rate Germany does not have. Germany's rates are 19 % and 7 % (5 % and 16 % for supplies
// from 1 July to 31 December 2020). steuersaetze-bench.mjs (a bookshop invoice with 7 % and 19 %
// lines, changed 14 ways for e-rechnung-mehrere-steuersaetze.html) found three files every check
// passed: the reduced rate written as a fraction (0.07), a rate Germany does not have (5 %) and
// one blended rate for a mixed line (12.66 %). EN 16931 and XRechnung check only that the rate is
// above zero (BR-S-05) and that the sums agree, so the receiver's VAT deduction is what fails.
// A warning, not an error: special schemes (the § 24 UStG flat rates for farmers) invoice other
// rates. One finding per distinct rate. Not a tax determination: which rate a supply takes is
// for the seller and their tax adviser.
const DE_RATES = new Set([7, 19]);
const DE_RATES_2020 = new Set([5, 16, 7, 19]);

function germanSeller(invoice) {
  const s = invoice.supplier ?? invoice.seller;
  if (!s || typeof s !== "object") return false;
  const country = typeof s.country === "string" ? s.country.trim().toUpperCase() : "";
  if (country) return country === "DE";
  return typeof s.vat_id === "string" && /^DE\d{9}$/.test(s.vat_id.replace(/\s+/g, "").toUpperCase());
}

function supplyDate(invoice) {
  for (const value of [invoice.delivery_date, invoice.tax_point_date, invoice.issue_date]) {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  }
  return null;
}

export function inspectGermanVatRates(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice) || !germanSeller(invoice)) return [];
  const date = supplyDate(invoice);
  const in2020Cut = date !== null && date >= "2020-07-01" && date <= "2020-12-31";
  const allowed = in2020Cut ? DE_RATES_2020 : DE_RATES;
  const seen = new Set();
  const findings = [];
  const look = (holder, path) => {
    if (!holder || typeof holder !== "object") return;
    const category = normalizeTaxCategory(holder.tax_category);
    if (category !== "S") return;
    const rate = parseNumber(holder.tax_percent);
    if (rate === null || rate <= 0 || allowed.has(rate) || seen.has(rate)) return;
    seen.add(rate);
    const fraction = rate < 1 && allowed.has(Math.round(rate * 10000) / 100);
    const named = in2020Cut ? "16 %, 5 % (1 July to 31 December 2020), 19 % or 7 %" : "19 % or 7 %";
    const message = fraction
      ? `The VAT rate ${rate} looks like ${Math.round(rate * 10000) / 100} % written as a fraction. EN 16931 reads BT-152 as a percentage, so this line is taxed at ${rate} %; the official rules check only that the sums agree, so the file passes with almost no VAT.`
      : `The VAT rate ${rate} % on a standard-rated (S) item is not a German rate (${named}). The official rules check only that the rate is above zero and the sums agree, so the file passes, but the buyer cannot deduct VAT at a rate the law does not have. A line mixing items at 7 % and 19 % needs one line per rate, not a blended rate.`;
    findings.push({
      rule: "INV-078",
      message,
      fix: fraction
        ? `Write the rate as a percentage (${Math.round(rate * 10000) / 100}, not ${rate}) on the line and in the VAT breakdown, and recalculate the VAT.`
        : "Use 19 % or 7 % as the supply requires, splitting mixed items into one line per rate, so the VAT breakdown has one row per rate. If a special scheme applies (for example the § 24 UStG flat rates for farmers), keep the rate and note the scheme on the invoice.",
      path,
      severity: "warning",
    });
  };
  if (Array.isArray(invoice.lines)) invoice.lines.forEach((line, i) => look(line, `/lines/${i}/tax_percent`));
  if (Array.isArray(invoice.tax_breakdown)) invoice.tax_breakdown.forEach((row, i) => look(row, `/tax_breakdown/${i}/tax_percent`));
  return findings;
}

// INV-079 (2026-12-05, an error): a VAT category code EN 16931 does not allow. BR-CL-17 and
// BR-CL-18 take ten codes from UNCL 5305 (S, Z, E, AE, K, G, O, L, M and B), written in capitals;
// the rest of UNCL 5305 (AA "lower rate", H "higher rate" and the others) is rejected. Measured by
// steuersaetze-bench.mjs: the bookshop invoice with the 7 % books coded AA instead of S passed
// every built-in check and was refused only by the official rules (BR-CL-17, BR-CL-18), which a
// user without the Schematron installed never sees. Only for EN 16931 documents: the
// specification identifier (BT-24) starts urn:cen.eu:en16931:2017 and does not say
// #conformant (Factur-X Extended) or name CIUS-PT, whose own rules accept other codes. Peppol
// PINT, national formats and JSON drafts with no identifier keep their own lists. One finding
// per distinct code. It checks the code, not which category a supply takes.
const EN16931_CATEGORIES = new Set(["S", "Z", "E", "AE", "K", "G", "O", "L", "M", "B"]);

function en16931Document(invoice) {
  const spec = typeof invoice.specification_id === "string" ? invoice.specification_id.trim() : "";
  if (!spec.startsWith("urn:cen.eu:en16931:2017")) return false;
  return !/#conformant/i.test(spec) && !/cius-pt/i.test(spec);
}

export function inspectVatCategoryCodes(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice) || !en16931Document(invoice)) return [];
  const seen = new Set();
  const findings = [];
  const look = (holder, path) => {
    if (!holder || typeof holder !== "object" || typeof holder.tax_category !== "string") return;
    const written = holder.tax_category.trim();
    if (!written || EN16931_CATEGORIES.has(written) || seen.has(written)) return;
    seen.add(written);
    const upper = written.toUpperCase();
    let message;
    let fix;
    if (EN16931_CATEGORIES.has(upper)) {
      message = `The VAT category code "${written}" is in lower case. EN 16931 compares the code exactly, so the official rules (BR-CL-17, BR-CL-18) reject it although the letter is right.`;
      fix = `Write the code in capitals: ${upper}.`;
    } else if (upper === "AA" || upper === "H") {
      message = `The VAT category code ${written} ("${upper === "AA" ? "lower rate" : "higher rate"}" in UNCL 5305) is not one of the ten codes EN 16931 allows, so the official rules (BR-CL-17, BR-CL-18) reject the file. In EN 16931 a ${upper === "AA" ? "reduced" : "standard or higher"} rate is category S with its own percentage.`;
      fix = "Use S and keep the rate in the percentage field (for example S with 7 for the German reduced rate), on the line and in its VAT breakdown row.";
    } else if (/^\d+([.,]\d+)?%?$/.test(written)) {
      message = `The VAT category code is "${written}", a rate, not a category. EN 16931 allows only S, Z, E, AE, K, G, O, L, M and B, so the official rules (BR-CL-17, BR-CL-18) reject the file.`;
      fix = "Put the rate in the percentage field and the category letter (S for a standard or reduced rate) in the category code.";
    } else {
      message = `The VAT category code "${written}" is not one of the ten codes EN 16931 allows (S, Z, E, AE, K, G, O, L, M, B), so the official rules (BR-CL-17, BR-CL-18) reject the file.`;
      fix = "Use the EN 16931 letter for the case: S for any standard or reduced rate (with its percentage), Z zero rate, E exempt, AE reverse charge, K intra-EU supply, G export outside the EU, O outside the scope of VAT, L Canary Islands, M Ceuta and Melilla, B Italian split payment. Which one a supply takes is for the seller and their tax adviser.";
    }
    findings.push({ rule: "INV-079", message, fix, path });
  };
  if (Array.isArray(invoice.lines)) invoice.lines.forEach((line, i) => look(line, `/lines/${i}/tax_category`));
  if (Array.isArray(invoice.tax_breakdown)) invoice.tax_breakdown.forEach((row, i) => look(row, `/tax_breakdown/${i}/tax_category`));
  if (Array.isArray(invoice.adjustments)) invoice.adjustments.forEach((row, i) => look(row, `/adjustments/${i}/tax_category`));
  return findings;
}

// INV-083 (2026-12-04, a warning): the special schemes for second-hand goods, works of art,
// collectors' items and antiques (§ 25a UStG, the margin scheme, Art. 311-343 of the EU VAT
// Directive) and for travel agents (§ 25 UStG). EN 16931 gives them the VATEX codes VATEX-EU-F,
// -I, -J and -D, all under category E (Peppol rejects any other category: PEPPOL-EN16931-P0108 to
// P0111). differenz-bench.mjs (a used-car dealer's invoice, changed 15 ways for
// e-rechnung-differenzbesteuerung.html) found files every check passed: the margin item under
// category AE with the reverse-charge code, the wording "Differenzbesteuert nach § 25a UStG" or
// just "steuerfrei" instead of the wording § 14a Abs. 6 UStG asks for, and the code for works of
// art on a car described as second-hand goods. Four signals, one finding per line or row:
//   1. a scheme code (D/F/I/J) under a category other than E;
//   2. scheme wording ("Sonderregelung", "§ 25a", "Differenzbesteuerung", "margin scheme") under a
//      category other than E;
//   3. a German seller's E line with a scheme code, or with § 25a wording, whose reason text lacks
//      the statutory wording for that scheme;
//   4. reason wording that names one scheme and a code that names another.
// A warning: whether the scheme applies is the seller's call, and the rules do not ask for it.
const SCHEME_WORDING = {
  "VATEX-EU-F": "Gebrauchtgegenstände/Sonderregelung",
  "VATEX-EU-I": "Kunstgegenstände/Sonderregelung",
  "VATEX-EU-J": "Sammlungsstücke und Antiquitäten/Sonderregelung",
  "VATEX-EU-D": "Sonderregelung für Reisebüros",
};
const SCHEME_NAMES = {
  "VATEX-EU-F": "second-hand goods",
  "VATEX-EU-I": "works of art",
  "VATEX-EU-J": "collectors' items and antiques",
  "VATEX-EU-D": "travel agents",
};
// Bare "Sonderregelung" is not enough: the small-business scheme is a "Sonderregelung für
// Kleinunternehmen" too. The statutory wordings themselves are matched by schemeNamed().
const SCHEME_HINT = /differenzbesteuer|§\s*25\s*a\b|\b25a\s+UStG|margin\s+scheme|r[ée]gime\s+de\s+la\s+marge|margeregeling/i;
const squash = (s) => s.toLowerCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, " ").trim();
const schemeCode = (code) => {
  if (typeof code !== "string") return null;
  const c = code.trim().toUpperCase();
  return Object.hasOwn(SCHEME_WORDING, c) ? c : null;
};
/** The scheme a German reason text names by its § 14a Abs. 6 wording, if any. */
function schemeNamed(text) {
  if (typeof text !== "string") return null;
  const t = squash(text);
  for (const [code, wording] of Object.entries(SCHEME_WORDING)) if (t.includes(squash(wording))) return code;
  return null;
}

export function inspectMarginScheme(invoice) {
  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) return [];
  const german = germanSeller(invoice);
  const findings = [];
  const look = (row, path, texts, codes) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return;
    const category = normalizeTaxCategory(row.tax_category);
    const text = texts.filter((v) => typeof v === "string" && v.trim()).join(" ");
    const code = codes.map(schemeCode).find(Boolean) ?? null;
    const named = schemeNamed(text);
    const hinted = named !== null || SCHEME_HINT.test(text);
    const warn = (message, fix) => findings.push({ rule: "INV-083", message, fix, path: `${path}/tax_category`, severity: "warning" });
    if (!category) return;
    if (category !== "E" && (code || hinted)) {
      const what = code ? `the code ${code} (the special scheme for ${SCHEME_NAMES[code]})` : "wording for a special scheme (margin scheme, Sonderregelung, § 25a UStG)";
      warn(
        `This line or VAT breakdown row carries ${what} under VAT category ${category}. EN 16931 puts the margin and travel-agent schemes under category E at 0 % (Peppol rejects anything else, PEPPOL-EN16931-P0108 to P0111); under ${category} the file says something else about who owes which VAT.`,
        "If the special scheme applies, set the category to E at 0 % on the line and in the VAT breakdown, keep the wording (for second-hand goods in Germany: \"Gebrauchtgegenstände/Sonderregelung\") and the code (VATEX-EU-F for second-hand goods). If it does not apply, remove the scheme wording and code.",
      );
      return;
    }
    if (category !== "E") return;
    if (code && named && named !== code) {
      warn(
        `The reason text names the special scheme for ${SCHEME_NAMES[named]} ("${SCHEME_WORDING[named]}"), but the code ${code} is the one for ${SCHEME_NAMES[code]}. No official rule compares the two, so the file passes with a contradiction.`,
        `Use the code that matches the goods: ${named} for ${SCHEME_NAMES[named]}, or change the wording to "${SCHEME_WORDING[code]}".`,
      );
      return;
    }
    if (german && (code || hinted) && !named) {
      const want = code ? `"${SCHEME_WORDING[code]}"` : "\"Gebrauchtgegenstände/Sonderregelung\", \"Kunstgegenstände/Sonderregelung\" or \"Sammlungsstücke und Antiquitäten/Sonderregelung\"";
      warn(
        `A German seller's margin-scheme or travel-agent item (${code ?? "§ 25a wording"}) has a reason text without the wording § 14a Abs. 6 UStG asks for (${want}). The official rules accept any text, so the file passes.`,
        `Put ${want} in the exemption reason text (BT-120) of the line and of the VAT breakdown row.`,
      );
    }
  };
  if (Array.isArray(invoice.lines)) invoice.lines.forEach((line, i) => look(line, `/lines/${i}`, [line?.tax_reason], [line?.tax_reason_code]));
  if (Array.isArray(invoice.tax_breakdown)) {
    invoice.tax_breakdown.forEach((row, i) => look(row, `/tax_breakdown/${i}`, [row?.exemption_reason, row?.tax_reason], [row?.tax_reason_code, row?.exemption_reason_code]));
  }
  return findings;
}
