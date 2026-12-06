// Invoice creator: a plain "draft" (who, what, how much) in, a ready-to-send
// EN 16931 e-invoice out, as UBL 2.1 or UN/CEFACT CII, with the totals and the
// VAT breakdown computed for you. It is the other half of the preflight
// checker: whatever this writes is read straight back through the same readers
// and checks the checker applies, so a draft that would be rejected says so
// before you download it.
//
// Not a certified invoicing system and not tax advice. It writes the common
// B2B/B2G cases (standard, zero, exempt, reverse-charge, intra-EU, export, and
// out-of-scope VAT; invoices and credit notes). It does not sign, archive,
// transmit, or look up a Leitweg-ID or Peppol participant.
//
// Zero dependencies. Runs in Node 20+ and in the browser (create.html).

import { AMBIGUOUS_UNITS, UNIT_ALIASES, UNIT_CODES as BR_CL_23_UNITS } from "./units.mjs";
import { roundHalfUpToCents } from "./checks.mjs";
import { paymentTermsText } from "./profile.mjs";
import { inspectDirectDebit } from "./iban.mjs";

export const PROFILES = {
  xrechnung: {
    label: "XRechnung 3.0 (Germany, B2G and B2B)",
    customization: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0",
    profileId: "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
  },
  peppol: {
    label: "Peppol BIS Billing 3.0",
    customization: "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0",
    profileId: "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
  },
  en16931: {
    label: "EN 16931 core",
    customization: "urn:cen.eu:en16931:2017",
    profileId: "",
  },
  france: {
    label: "France, EN 16931 with the BR-FR rules (2026 reform)",
    customization: "urn:cen.eu:en16931:2017",
    profileId: "", // the billing mode (cadre de facturation, BT-23, BR-FR-08); a draft's `billing_mode` sets it
  },
  hr: {
    label: "HR-CIUS 2025 with the HR extension (Croatia, Fiskalizacija 2.0)",
    customization: "urn:cen.eu:en16931:2017#compliant#urn:mfin.gov.hr:cius-2025:1.0#conformant#urn:mfin.gov.hr:ext-2025:1.0",
    profileId: "P1", // the business process (HR-BR-34); a draft's `process` replaces it
  },
};

// Croatia (HR-CIUS 2025). The OIB is 11 digits with an ISO 7064 MOD 11,10 check digit (HR-BR-53, -9).
export function oibOk(value) {
  const s = String(value ?? "").replace(/^HR/i, "");
  if (!/^\d{11}$/.test(s)) return false;
  let a = 10;
  for (const c of s.slice(0, 10)) { a = (a + +c) % 10 || 10; a = (a * 2) % 11; }
  return (11 - a) % 10 === +s[10];
}
// HR-TB-2 labels (HR-BR-CL-1) for the categories this creator writes. Standard rate: 25, 13 or 5 %.
const HR_LABEL = { Z: "HR:Z", E: "HR:E", AE: "HR:AE", K: "HR:K", G: "HR:G", O: "HR:O" };
const hrLabel = (category, percent) => category === "S" ? `HR:PDV${percent}` : HR_LABEL[category];
const HR_RATES = new Set([25, 13, 5]);
// HR-TB-2's out-of-scope labels: amounts outside the VAT base (a refundable deposit, consumption
// tax, the special tax on motor vehicles, other non-taxable fees such as the tourist tax). The
// Porezna uprava's own samples write each as category E in the EN layer, with the reason
// "#HR:<label>#<text>", and as category O with the label in the HR breakdown, under its own tax
// scheme (OTH, LOC, CAR; VAT for HR:N); the amount goes to OutOfScopeOfVATAmount (HR-BR-32) and
// leaves the HR tax base (HR-BR-27).
export const HR_OUT_OF_SCOPE = {
  POVNAK: { text: "Povratna naknada", scheme: "OTH" },
  PP: { text: "Porez na potrošnju", scheme: "LOC" },
  PPMV: { text: "Posebni porez na motorna vozila", scheme: "CAR" },
  N: { text: "Neoporeziva naknada", scheme: "VAT" },
};
const hrOutOfScope = (label) => (Object.hasOwn(HR_OUT_OF_SCOPE, label) ? HR_OUT_OF_SCOPE[label] : { text: "", scheme: "VAT" });
// Invoice type codes on which a line may go without a KPD class (HR-BR-25): advance invoices and credit notes.
/** Invoice type codes (BT-3) the creator writes for an invoice, besides 381 for a credit note. */
export const INVOICE_TYPE_CODES = new Set(["380", "326", "386", "875", "876", "877"]);
// France's BR-FR-04 accepts 16 type codes and rejects 326, 875, 876 and 877; of the codes this creator
// writes it keeps 380 and 386 (facture d'acompte). Measured in facture-acompte-bench.mjs.
export const FR_INVOICE_TYPE_CODES = new Set(["380", "386"]);
const HR_NO_KPD = new Set(["386", "81", "83", "261", "262", "296", "308", "381", "396", "420", "458", "532"]);

const NEEDS_REASON = new Set(["E", "AE", "K", "G", "O"]);
// France (BR-FR rules of FNFE-MPE, the controls the platforms agréées run): the billing modes BT-23
// may take (BR-FR-08), and the three notes every invoice carries with their subject code (BR-FR-05).
export const FR_BILLING_MODES = ["B1", "S1", "M1", "B2", "S2", "M2", "S3", "B4", "S4", "M4", "S5", "S6", "B7", "S7", "B8", "S8", "M8", "B9", "S9", "M9"];
export const FR_REQUIRED_NOTES = {
  PMD: "Pénalités de retard : taux d'intérêt de la BCE majoré de 10 points.",
  PMT: "Indemnité forfaitaire pour frais de recouvrement : 40 euros.",
  AAB: "Pas d'escompte pour paiement anticipé.",
};
// The SIREN's check digit (Luhn), as INSEE assigns it.
function luhnOk(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let v = +digits[digits.length - 1 - i];
    if (i % 2) { v *= 2; if (v > 9) v -= 9; }
    sum += v;
  }
  return sum % 10 === 0;
}
const CATEGORIES = new Set(["S", "Z", ...NEEDS_REASON]);
// The codes the creator writes from a typed unit; any code BR-CL-23 accepts is taken as written
// (units.mjs, ported from the free edition 2026-11-30).
const UNIT_CODES = BR_CL_23_UNITS;

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const text = (value) => (typeof value === "string" ? value.trim() : value === undefined || value === null ? "" : String(value).trim());
const cents = (value) => Math.round(roundHalfUpToCents(value) * 100);
const fixed = (centsValue) => (centsValue / 100).toFixed(2);

function num(value) {
  if (value === "" || value === undefined || value === null) return null;
  const n = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function dateOk(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // A two-digit year typed in a date box arrives as 0026; refuse it rather than invoice in year 26.
  if (value < "1900") return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function unitCode(raw) {
  const t = text(raw);
  if (!t) return "C62";
  // A word first ("m" is a metre, "t" a tonne), then any code BR-CL-23 accepts.
  if (Object.hasOwn(UNIT_ALIASES, t.toLowerCase())) return UNIT_ALIASES[t.toLowerCase()];
  return UNIT_CODES.has(t.toUpperCase()) ? t.toUpperCase() : "";
}

function normalizeParty(raw, role) {
  const p = raw && typeof raw === "object" ? raw : {};
  const endpoint = p.endpoint && typeof p.endpoint === "object" ? p.endpoint : null;
  const contact = p.contact && typeof p.contact === "object" ? p.contact : {};
  return {
    role,
    name: text(p.name),
    street: text(p.street),
    street2: text(p.street2),
    city: text(p.city),
    postal_code: text(p.postal_code),
    country: text(p.country).toUpperCase(),
    vat_id: text(p.vat_id).replace(/\s+/g, "").toUpperCase(),
    tax_number: text(p.tax_number),
    company_id: text(p.company_id),
    // BT-30 / BT-47, the legal registration id (France: the SIREN, scheme 0002).
    legal_id: text(p.legal_id).replace(/\s+/g, ""),
    legal_scheme: text(p.legal_scheme) || (text(p.country).toUpperCase() === "FR" && /^\d{9}(\d{5})?$/.test(text(p.legal_id).replace(/\s+/g, "")) ? "0002" : ""),
    endpoint: endpoint && text(endpoint.id) ? { scheme: text(endpoint.scheme), id: text(endpoint.id) } : null,
    contact: { name: text(contact.name), phone: text(contact.phone), email: text(contact.email) },
  };
}

/** Validate and normalize a draft; compute every amount. Throws nothing:
 *  problems come back as `errors` (cannot write a usable document) and
 *  `warnings` (writable, but the chosen profile or a receiver will want more). */
export function buildInvoice(draft, { profile = "xrechnung" } = {}) {
  const errors = [];
  const warnings = [];
  const err = (path, message) => errors.push({ path, message });
  const warn = (path, message) => warnings.push({ path, message });

  const d = draft && typeof draft === "object" ? draft : {};
  if (!PROFILES[profile]) err("profile", `Unknown profile "${profile}". Use xrechnung, peppol, en16931, france or hr.`);
  const hr = profile === "hr";
  const fr = profile === "france";

  const kind = /credit/i.test(text(d.document_type)) ? "credit_note" : "invoice";
  // BT-3 for an invoice: 380 by default; 326 (Teilrechnung) and the construction codes 875
  // (Abschlagsrechnung), 876 (Teilschlussrechnung) and 877 (Schlussrechnung) that XRechnung's
  // BR-DE-17 lists. Measured per profile in abschlagsrechnung-bench.mjs.
  const typeCodeIn = text(d.type_code);
  let typeCode = kind === "credit_note" ? "381" : "380";
  if (typeCodeIn) {
    if (kind === "credit_note") {
      if (typeCodeIn !== "381") err("type_code", "A credit note is written with type code 381; leave type_code empty.");
    } else if (!INVOICE_TYPE_CODES.has(typeCodeIn)) {
      err("type_code", `Type code "${typeCodeIn}" is not one this creator writes. Use 380 (invoice), 326 (partial invoice), 386 (prepayment invoice), 875 (progress invoice, construction), 876 (partial final invoice, construction) or 877 (final invoice, construction).`);
    } else if (fr && !FR_INVOICE_TYPE_CODES.has(typeCodeIn)) {
      err("type_code", `France rejects type code ${typeCodeIn} (BR-FR-04). Use 386 for a facture d'acompte and 380 for the final invoice (facture de solde), which deducts what was paid (BT-113) and names the acompte invoices (BT-25).`);
    } else typeCode = typeCodeIn;
  }
  const currency = (text(d.currency) || "EUR").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) err("currency", "Currency must be a 3-letter ISO 4217 code such as EUR.");
  const number = text(d.number);
  if (!number) err("number", "Invoice number is required.");
  const issue = text(d.issue_date);
  if (!dateOk(issue)) err("issue_date", "Issue date must be a real date as YYYY-MM-DD.");
  const due = text(d.due_date);
  if (due && !dateOk(due)) err("due_date", "Due date must be a real date as YYYY-MM-DD.");
  if (due && dateOk(due) && dateOk(issue) && due < issue) warn("due_date", "Due date is before the issue date.");

  const seller = normalizeParty(d.seller, "seller");
  const buyer = normalizeParty(d.buyer, "buyer");
  for (const p of [seller, buyer]) {
    const path = p.role;
    if (!p.name) err(`${path}.name`, `The ${p.role}'s name is required.`);
    if (!/^[A-Z]{2}$/.test(p.country)) err(`${path}.country`, `The ${p.role}'s country must be a 2-letter ISO code such as DE.`);
  }
  if (seller.name && !seller.city) err("seller.city", "The seller's city is required.");
  if (seller.name && !seller.vat_id && !seller.tax_number) {
    err("seller.vat_id", "The seller needs a VAT ID or a national tax number (EN 16931 rule BR-CO-9 / BT-31 or BT-32)." +
      (fr || seller.country === "FR" ? " A SIREN alone is not enough: the EN 16931 rules for each VAT category (BR-S-02, BR-E-02 and the like) want BT-31 or BT-32 too, also under the franchise en base (art. 293 B du CGI). Ask your plateforme agréée or your accountant which identifier it expects." : ""));
  }
  if (seller.vat_id && !/^[A-Z]{2}[A-Z0-9]{2,12}$/.test(seller.vat_id)) {
    err("seller.vat_id", "VAT ID should start with a 2-letter country prefix, e.g. DE136695976.");
  }

  if (profile === "xrechnung") {
    if (!text(d.buyer_reference)) {
      warn("buyer_reference", "XRechnung requires a buyer reference (BT-10): the Leitweg-ID for a public body, or the customer's own routing reference.");
    }
    const c = seller.contact;
    if (!c.name || !c.phone || !c.email) {
      warn("seller.contact", "XRechnung requires a seller contact with name, phone and email (BR-DE-2, -5, -6, -7).");
    }
    if (!seller.street || !seller.postal_code) warn("seller.street", "XRechnung requires the seller's street and postal code (BR-DE-3, BR-DE-4).");
    // BR-DE-8, BR-DE-9 (fatal): the buyer's city (BT-52) and post code (BT-53). A trade business's
    // paper invoice to a regular customer often names the customer only; every such XRechnung
    // failed both rules (the free edition's handwerker-bench.mjs, 2026-11-29).
    if (!buyer.city || !buyer.postal_code) warn("buyer.city", "XRechnung requires the buyer's city and post code (BR-DE-8, BR-DE-9).");
    if (!text(d.payment && d.payment.iban) && !(d.payment && (d.payment.means || d.payment.mandate_reference))) {
      warn("payment", "XRechnung requires payment instructions (BR-DE-1): add an IBAN or a payment means code.");
    }
  }
  if (profile === "peppol" && !text(d.buyer_reference) && !text(d.order_reference)) {
    warn("buyer_reference", "Peppol BIS requires a buyer reference or an order reference (PEPPOL-EN16931-R003).");
  }
  if (profile !== "en16931" && !hr && !fr && !seller.endpoint) {
    warn("seller.endpoint", "Peppol and XRechnung require the seller's electronic address (BT-34), e.g. {\"scheme\":\"EM\",\"id\":\"billing@you.example\"}.");
  }
  if (profile !== "en16931" && !hr && !fr && !buyer.endpoint) {
    warn("buyer.endpoint", "Peppol and XRechnung require the buyer's electronic address (BT-49), e.g. {\"scheme\":\"EM\",\"id\":\"ap@them.example\"}.");
  }

  const rawLines = Array.isArray(d.lines) ? d.lines : [];
  if (!rawLines.length) err("lines", "At least one line is required.");

  // The VAT side of a line, allowance or charge: category, rate, exemption reason, and in Croatia
  // an out-of-scope label (hr_label). Null when the rate cannot be read.
  const taxOf = (l, path) => {
    const percent = num(l.tax_percent ?? 0);
    if (percent === null || percent < 0 || percent > 100) err(`${path}.tax_percent`, "VAT percent must be a number from 0 to 100.");
    let category = text(l.tax_category).toUpperCase();
    let reason = text(l.tax_reason);
    // BT-121, the exemption reason code from the VATEX list. Under the France profile an exempt
    // line whose reason cites art. 293 B du CGI (the franchise en base) gets VATEX-FR-FRANCHISE.
    let reason_code = text(l.tax_reason_code).toUpperCase();
    if (reason_code && !/^VATEX-[A-Z0-9-]+$/.test(reason_code)) err(`${path}.tax_reason_code`, `Exemption reason code "${text(l.tax_reason_code)}" is not a VATEX code (e.g. VATEX-EU-AE, VATEX-FR-FRANCHISE).`);
    let label = text(l.hr_label).toUpperCase().replace(/^HR:/, "");
    if (label && !hr) {
      err(`${path}.hr_label`, "hr_label is one of Croatia's out-of-scope labels (HR:POVNAK, HR:PP, HR:PPMV, HR:N): use the hr profile, or leave it out.");
      label = "";
    } else if (label && !Object.hasOwn(HR_OUT_OF_SCOPE, label)) {
      err(`${path}.hr_label`, `Unknown out-of-scope label "${text(l.hr_label)}". Use POVNAK (refundable deposit), PP (consumption tax), PPMV (special tax on motor vehicles) or N (other non-taxable fee, e.g. tourist tax) (HR-TB-2).`);
      label = "";
    } else if (label) {
      // The authority's samples: E at 0 % in the EN layer, O in the HR breakdown.
      if (category && category !== "E") err(`${path}.tax_category`, `An amount labelled HR:${label} is outside the VAT base: its EN category is E (the HR breakdown says O). Leave tax_category out or set it to E.`);
      if (percent > 0) err(`${path}.tax_percent`, `An amount labelled HR:${label} carries no VAT: set tax_percent to 0.`);
      category = "E";
      if (!reason) reason = hrOutOfScope(label).text;
    }
    if (!category) category = percent > 0 ? "S" : "Z";
    if (!CATEGORIES.has(category)) err(`${path}.tax_category`, `VAT category must be one of ${[...CATEGORIES].join(", ")}.`);
    if (category === "S" && percent === 0) err(`${path}.tax_percent`, "Standard-rated (S) needs a rate above 0. For 0% pick Z, E, AE, K, G or O.");
    if (category !== "S" && percent > 0 && !label) err(`${path}.tax_percent`, `Category ${category} is a 0% category; set tax_percent to 0.`);
    if (hr && category === "S" && percent !== null && percent > 0 && !HR_RATES.has(percent)) {
      err(`${path}.tax_percent`, "Croatia's standard-rate labels are HR:PDV25, HR:PDV13 and HR:PDV5 (HR-BR-CL-1): use 25, 13 or 5.");
    }
    if (NEEDS_REASON.has(category) && !reason) {
      // EN 16931 accepts a VATEX code alone (BR-AE-10 and the like), but the creator wants the
      // text: German law asks for the words on the invoice itself (§ 14a Abs. 5 UStG for AE).
      // Ported from the free edition 2026-11-30 (8d54377f7).
      err(`${path}.tax_reason`, category === "AE"
        ? `Category AE needs an exemption reason as text, even with a VATEX code: in Germany § 14a (5) UStG asks for "Steuerschuldnerschaft des Leistungsempfängers" on the invoice.`
        : category === "G"
          ? `Category G needs an exemption reason, e.g. "Steuerfreie Ausfuhrlieferung" or "Export outside the EU", with the code VATEX-EU-G if you like (BR-G-10).`
          : `Category ${category} needs an exemption reason, e.g. "Reverse charge" (AE), "Intra-community supply" (K), "Kleinunternehmer § 19 UStG" (E).`);
    }
    if (percent === null) return null;
    if (fr && !reason_code && category === "E" && /293\s*B/i.test(reason)) reason_code = "VATEX-FR-FRANCHISE";
    const en_reason = label && !reason.startsWith("#HR:") ? `#HR:${label}#${reason}` : reason;
    return { category, percent: label ? 0 : percent, reason, en_reason, reason_code, hr_label: label };
  };

  const lines = [];
  rawLines.forEach((raw, i) => {
    const path = `lines[${i}]`;
    const l = raw && typeof raw === "object" ? raw : {};
    const description = text(l.description);
    if (!description) err(`${path}.description`, "Line description is required.");
    const quantity = num(l.quantity ?? 1);
    if (quantity === null || quantity === 0) err(`${path}.quantity`, "Quantity must be a non-zero number.");
    const price = num(l.unit_price);
    if (price === null || price < 0) err(`${path}.unit_price`, "Unit price must be a number, 0 or more (use a credit note for refunds).");
    const unit = unitCode(l.unit);
    if (!unit) {
      const u = text(l.unit).toLowerCase();
      const ambiguous = Object.hasOwn(AMBIGUOUS_UNITS, u) ? AMBIGUOUS_UNITS[u] : null;
      err(`${path}.unit`, `Unknown unit "${text(l.unit)}". ${ambiguous ? `Write ${ambiguous.en}.` : "Use a UN/ECE code (C62 piece, HUR hour, DAY, MON, KGM...) or hours/days/pieces."}`);
    }
    const tax = taxOf(l, path);
    if (hr && text(l.kpd) && !/^\d{2}\.\d{2}\.\d{2}$/.test(text(l.kpd))) {
      err(`${path}.kpd`, "KPD 2025 class as six digits in pairs, e.g. 62.20.30 (HR-BR-25, HR-BR-CL-2).");
    }
    // Allowances (BG-27) and charges (BG-28) on this line: a row discount ("Rabatt 10 %") or a
    // surcharge. Each needs a reason (BR-42, BR-44) and an amount above 0 (BR-41, BR-43). A percent
    // (BT-138, BT-143) is taken of quantity x price, the base (BT-137, BT-142), when no amount is
    // given; when both are given they must agree to the cent. The line net is quantity x price less
    // its allowances plus its charges (BT-131; PEPPOL-EN16931-R120). They take the line's VAT
    // category, so they carry none of their own.
    const adjustments = [];
    const gross = quantity === null || price === null ? null : cents(quantity * price);
    for (const [field, isCharge] of [["allowances", false], ["charges", true]]) {
      const raw = l[field];
      if (raw === undefined || raw === null || raw === "") continue;
      if (!Array.isArray(raw)) { err(`${path}.${field}`, `A line's ${field} must be a list of { reason, amount } or { reason, percent }.`); continue; }
      const what = isCharge ? "charge" : "discount";
      raw.forEach((r0, k) => {
        const p = `${path}.${field}[${k}]`;
        const a = r0 && typeof r0 === "object" ? r0 : {};
        const reason = text(a.reason);
        const given = (v) => v !== undefined && v !== null && v !== "";
        const percent = given(a.percent) ? num(a.percent) : null;
        const amount = given(a.amount) ? num(a.amount) : null;
        let ok = true;
        if (!reason) { ok = false; err(`${p}.reason`, `A line ${what} needs a reason, e.g. "${isCharge ? "Express surcharge" : "Rabatt"}" (${isCharge ? "BR-44" : "BR-42"}).`); }
        if (given(a.percent) && (percent === null || percent <= 0 || percent > 100)) { ok = false; err(`${p}.percent`, "The percent must be a number above 0 and at most 100."); }
        if (given(a.amount) && (amount === null || amount <= 0)) { ok = false; err(`${p}.amount`, `The ${what} amount must be a number above 0 (${isCharge ? "BR-43" : "BR-41"}).`); }
        if (!given(a.amount) && !given(a.percent)) { ok = false; err(`${p}.amount`, `Give the ${what}'s amount, or its percent of quantity x price.`); }
        if (!ok || gross === null) return;
        const fromPercent = percent !== null ? cents((gross / 100) * (percent / 100)) : null;
        if (amount !== null && fromPercent !== null && cents(amount) !== fromPercent) {
          err(`${p}.amount`, `${percent} % of ${fixed(gross)} is ${fixed(fromPercent)}, not ${fixed(cents(amount))}: correct the amount or the percent.`);
          return;
        }
        adjustments.push({ charge: isCharge, reason, amount: amount !== null ? cents(amount) : fromPercent, ...(percent !== null ? { percent, base: gross } : {}) });
      });
    }
    if (quantity === null || price === null || !tax) return;
    const net = gross + adjustments.reduce((s, a) => s + (a.charge ? a.amount : -a.amount), 0);
    if (adjustments.length && quantity > 0 && net < 0) err(`${path}.allowances`, `The line's discounts are larger than quantity x price (${fixed(gross)}): the line net would be negative.`);
    lines.push({
      id: String(i + 1), description, quantity, unit, unit_price: price, net,
      ...tax, note: text(l.note), kpd: text(l.kpd), adjustments,
    });
  });

  // Document-level allowances (BG-20) and charges (BG-21): a discount on the whole invoice, a
  // delivery charge, and in Croatia the out-of-scope fees the authority's samples carry as
  // charges (HR:PP, HR:PPMV, HR:N). Each has its own VAT category and counts in its row of the
  // VAT breakdown (BR-S-08 and the like).
  const adjustments = [];
  for (const [field, isCharge] of [["allowances", false], ["charges", true]]) {
    const raw = d[field];
    if (raw === undefined || raw === null || raw === "") continue;
    if (!Array.isArray(raw)) { err(field, `${field} must be a list of { reason, amount, tax_percent }.`); continue; }
    raw.forEach((r0, i) => {
      const path = `${field}[${i}]`;
      const a = r0 && typeof r0 === "object" ? r0 : {};
      const amount = num(a.amount);
      if (amount === null || amount <= 0) err(`${path}.amount`, `The ${isCharge ? "charge" : "allowance"} amount must be a number above 0.`);
      if (!isCharge && text(a.hr_label)) err(`${path}.hr_label`, "Croatia's out-of-scope labels (HR:POVNAK, HR:PP, HR:PPMV, HR:N) go on a line or a charge (HR-BR-30), not an allowance.");
      const tax = taxOf(isCharge ? a : { ...a, hr_label: "" }, path);
      let reason = text(a.reason);
      if (!reason && tax && tax.hr_label) reason = hrOutOfScope(tax.hr_label).text;
      if (!reason) err(`${path}.reason`, `A document-level ${isCharge ? "charge" : "allowance"} needs a reason, e.g. "${isCharge ? "Delivery" : "Early payment discount"}" (${isCharge ? "BR-38" : "BR-33"}).`);
      if (amount === null || amount <= 0 || !tax) return;
      if (tax.hr_label && !reason.startsWith("#HR:")) reason = `#HR:${tax.hr_label}#${reason}`;
      adjustments.push({ ...tax, charge: isCharge, charge_reason: reason, amount: cents(amount) });
    });
  }
  const allowances = adjustments.filter((a) => !a.charge);
  const charges = adjustments.filter((a) => a.charge);

  // Group into VAT breakdown rows by (category, percent): EN 16931 BG-23. Lines and charges add
  // to a row, allowances take from it. EN 16931 allows one row per category and rate (BR-E-01 and
  // the like), so an HR:E line and an HR:PP charge share the E row and its reasons are joined.
  const items = [
    ...lines.map((l) => ({ ...l, signed: l.net })),
    ...adjustments.map((a) => ({ ...a, signed: a.charge ? a.amount : -a.amount })),
  ];
  const groups = new Map();
  for (const it of items) {
    const key = `${it.category}|${it.percent}`;
    const g = groups.get(key) || { category: it.category, percent: it.percent, reasons: [], codes: [], taxable: 0, tax: 0 };
    g.taxable += it.signed;
    if (it.en_reason && !g.reasons.includes(it.en_reason)) g.reasons.push(it.en_reason);
    if (it.reason_code && !g.codes.includes(it.reason_code)) g.codes.push(it.reason_code);
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    if (g.codes.length > 1) err("lines", `VAT category ${g.category} ${g.percent} % has more than one exemption reason code (${g.codes.join(", ")}); a VAT breakdown row carries one (BT-121): put them on separate invoices.`);
  }
  const breakdown = [...groups.values()].map(({ reasons, codes, ...g }) => ({
    ...g,
    reason: reasons.join("; "),
    reason_code: codes[0] || "",
    tax: g.category === "S" ? cents((g.taxable / 100) * (g.percent / 100)) : 0,
  }));
  for (const g of breakdown) {
    if (g.taxable < 0) err("allowances", `The allowances in VAT category ${g.category} ${g.percent} % are larger than the lines and charges in it: the taxable amount would be negative.`);
  }

  const netTotal = lines.reduce((s, l) => s + l.net, 0);
  const allowanceTotal = allowances.reduce((s, a) => s + a.amount, 0);
  const chargeTotal = charges.reduce((s, a) => s + a.amount, 0);
  const taxBasis = netTotal - allowanceTotal + chargeTotal;
  const taxTotal = breakdown.reduce((s, g) => s + g.tax, 0);
  const gross = taxBasis + taxTotal;
  const prepaidNum = num(d.prepaid ?? 0);
  if (prepaidNum === null || prepaidNum < 0) err("prepaid", "Prepaid amount must be a number, 0 or more.");
  const prepaid = cents(prepaidNum || 0);
  if (prepaid > gross) warn("prepaid", "Prepaid amount is larger than the invoice total.");
  const due_amount = gross - prepaid;

  // Notes with a subject code (BG-1: BT-22 text, BT-21 code from UNTDID 4451, e.g. PMD, PMT, AAB).
  const notes = [];
  if (d.notes !== undefined && d.notes !== null && d.notes !== "") {
    if (!Array.isArray(d.notes)) err("notes", "notes must be a list of { subject, text }.");
    else d.notes.forEach((n0, i) => {
      const n = n0 && typeof n0 === "object" ? n0 : { text: n0 };
      const subject = text(n.subject).toUpperCase();
      const body = text(n.text);
      if (!body) return;
      if (subject && !/^[A-Z]{3}$/.test(subject)) err(`notes[${i}].subject`, `Note subject "${text(n.subject)}" should be a 3-letter UNTDID 4451 code such as PMD, PMT, AAB or REG.`);
      notes.push({ subject, text: body });
    });
  }

  if (kind === "credit_note" && !text(d.original_invoice)) {
    warn("original_invoice", "A credit note should name the invoice it corrects (BT-25).");
  }
  // More preceding invoices (BG-3 repeats): a final invoice naming each progress invoice it settles.
  const preceding = [];
  if (d.preceding_invoices !== undefined && d.preceding_invoices !== null && d.preceding_invoices !== "") {
    if (!Array.isArray(d.preceding_invoices)) err("preceding_invoices", "preceding_invoices must be a list of { number, date }.");
    else d.preceding_invoices.forEach((p0, i) => {
      const p = p0 && typeof p0 === "object" ? p0 : { number: p0 };
      const n = text(p.number);
      const when = text(p.date);
      if (!n) return err(`preceding_invoices[${i}].number`, "Each preceding invoice needs its number (BT-25).");
      if (when && !dateOk(when)) return err(`preceding_invoices[${i}].date`, "A preceding invoice's date must be a real date as YYYY-MM-DD.");
      preceding.push({ number: n, date: when });
    });
  }
  if ((typeCode === "876" || typeCode === "877") && !prepaid && !text(d.original_invoice) && !preceding.length) {
    warn("prepaid", "A final invoice usually settles the progress invoices before it: enter what was paid on them (BT-113) and name them (BT-25), or ask your tax adviser how to settle them (§ 14 Abs. 5 UStG).");
  }
  // A French final invoice after deposits: BT-113 without BT-25 leaves the buyer unable to match the
  // acomptes, and BT-25 without BT-113 bills the whole price again (facture-acompte-bench.mjs).
  if (fr && typeCode === "380" && preceding.length && !prepaid && !(Array.isArray(d.lines) && d.lines.some((l) => num(l && l.quantity) < 0 || num(l && l.unit_price) < 0))) {
    warn("prepaid", "You name earlier invoices (BT-25) but deduct nothing: if they are factures d'acompte that were paid, enter the amount paid, VAT included (BT-113), or the buyer is asked for the whole price again.");
  }
  if (fr && typeCode === "380" && prepaid && !preceding.length && !text(d.original_invoice)) {
    warn("preceding_invoices", "You deduct an amount already paid (BT-113): name the factures d'acompte it settles (BT-25, with their dates) so the buyer can match them.");
  }
  if (typeCode === "386" && profile === "xrechnung") {
    warn("type_code", "XRechnung's BR-DE-17 warns on 386: it lists 326, 380, 384, 389, 381 and 875 to 877. For construction, a progress invoice is 875; ask the buyer which code they accept.");
  }
  if (typeCode === "386" && prepaid) {
    warn("prepaid", "A prepayment invoice (386) bills the deposit itself; an amount already paid (BT-113) belongs on the final invoice.");
  }
  const originalDate = text(d.original_invoice_date);
  if (originalDate && !dateOk(originalDate)) err("original_invoice_date", "The original invoice's date must be a real date as YYYY-MM-DD.");
  if (hr && text(d.original_invoice) && !originalDate) err("original_invoice_date", "Croatia requires the referenced invoice's issue date (BT-26, HR-BR-6).");
  const period = d.period && typeof d.period === "object" ? d.period : null;
  if (period && (period.start || period.end)) {
    if ((period.start && !dateOk(text(period.start))) || (period.end && !dateOk(text(period.end)))) {
      err("period", "Period start and end must be real dates as YYYY-MM-DD.");
    } else if (period.start && period.end && text(period.end) < text(period.start)) {
      err("period", "Period end is before its start.");
    }
  }
  const delivery = text(d.delivery_date);
  if (delivery && !dateOk(delivery)) err("delivery_date", "Delivery date must be a real date as YYYY-MM-DD.");
  if (profile === "xrechnung" && !delivery && !(period && (period.start || period.end))) {
    warn("delivery_date", "XRechnung asks for the date of supply: an actual delivery date (BT-72) or an invoicing period (BG-14) (BR-DE-TMP-32). German law (§14 (4) no. 6 UStG) also requires it on the invoice.");
  }

  // Not subject to VAT (O) stands alone: no other category (BR-O-11, -12) and no VAT IDs (BR-O-02).
  const hasO = items.some((l) => l.category === "O");
  if (hasO && items.some((l) => l.category !== "O")) err("lines", "A line not subject to VAT (O) cannot share an invoice with lines in other VAT categories (BR-O-11, BR-O-12): put them on separate invoices.");
  if (hasO && !hr) {
    for (const p of [seller, buyer]) if (p.vat_id) err(`${p.role}.vat_id`, `An invoice whose lines are not subject to VAT (O) must not carry the ${p.role}'s VAT ID (BR-O-02).${p.role === "seller" ? " Give a company registration number (company_id) instead." : ""}`);
    if (!seller.company_id && !seller.legal_id) err("seller.company_id", "With no VAT ID (category O), identify the seller by a company registration or other seller identifier (company_id, or legal_id for BT-30, BR-CO-26).");
  }
  // BR-CO-26 holds on every invoice, not only category O: a seller with a national tax number
  // (BT-32) and no VAT ID, e.g. a German Kleinunternehmer (§ 34a UStDV allows the Steuernummer),
  // still needs a seller identifier (BT-29) or legal registration (BT-30). The official EN 16931
  // Schematron rejects the file without one; the tax number does not count.
  // A legal registration id (legal_id, BT-30: a French SIREN, for one) satisfies it too.
  else if (seller.name && !seller.vat_id && !seller.company_id && !seller.legal_id) {
    err("seller.company_id", "With no VAT ID, EN 16931 still needs a seller identifier (BR-CO-26: BT-29, BT-30 or BT-31); a tax number (BT-32) does not count. Give company_id: a register number (e.g. HRB 12345), or the supplier number your customer gave you.");
  }
  // Reverse charge (AE, in Germany § 13b UStG) needs the buyer's VAT ID (BT-48) or legal
  // registration (BT-47) (BR-AE-02 to -04); the seller's VAT ID or tax number is required above.
  if (items.some((l) => l.category === "AE") && !buyer.vat_id && !buyer.legal_id) {
    err("buyer.vat_id", "Reverse charge (AE) needs the buyer's VAT ID (BT-48) or legal registration ID (BT-47) (BR-AE-02): ask your customer for their VAT ID (in Germany the USt-IdNr.), or give their register number (e.g. HRB 12345) as legal_id.");
  }
  // Export outside the EU (G) needs the seller's VAT ID (BT-31) or its tax representative's (BT-63)
  // (BR-G-02); the creator writes no tax representative, and a tax number (BT-32) does not count.
  // ausfuhr-bench.mjs (free edition): before this, a G invoice with only a Steuernummer was written
  // and then rejected by the official rules.
  if (items.some((l) => l.category === "G") && seller.name && !seller.vat_id) {
    err("seller.vat_id", "An export outside the EU (category G) needs the seller's VAT ID (BT-31, in Germany the USt-IdNr.) (BR-G-02); a tax number (BT-32) does not count.");
  }
  // Intra-community supply (K) needs the date of supply and the country the goods go to (BR-IC-11, -12).
  const hasK = lines.some((l) => l.category === "K");
  // The deliver-to address (BT-70, BT-75 to BT-80). France made it a mandatory mention from
  // 1 September 2026 when the goods go somewhere other than the billing address (DGFiP FAQ 3.4).
  const da = d.delivery_address && typeof d.delivery_address === "object" ? d.delivery_address : null;
  let deliveryAddress = da ? {
    name: text(da.name), street: text(da.street), street2: text(da.street2),
    city: text(da.city), postal_code: text(da.postal_code), country: text(da.country).toUpperCase(),
  } : null;
  if (deliveryAddress) {
    if (!deliveryAddress.country) err("delivery_address.country", "A deliver-to address needs its country, a 2-letter ISO code (BT-80, BR-57).");
    if (!deliveryAddress.street && !deliveryAddress.city) err("delivery_address", "A deliver-to address needs at least the street (BT-75) or the city (BT-77).");
  }
  const deliveryCountry = text(d.delivery_country).toUpperCase() || (deliveryAddress && deliveryAddress.country) || (hasK ? buyer.country : "");
  if (deliveryCountry && !/^[A-Z]{2}$/.test(deliveryCountry)) err("delivery_country", "Deliver-to country must be a 2-letter ISO code (BT-80).");
  if (deliveryCountry && !/^[A-Z]{2}$/.test(deliveryCountry)) err("delivery_country", "Deliver-to country must be a 2-letter ISO code (BT-80).");
  // XRechnung: a deliver-to address (BG-15) needs its city and post code (BR-DE-10, BR-DE-11, fatal in
  // KoSIT's Schematron). Before 2026-11-29 an intra-community supply (K) was written with the country
  // alone and every such XRechnung failed both rules (xrechnung-erstellen-bench.mjs). When the goods go
  // to the buyer's country and no other address is given, the buyer's address is the deliver-to address.
  if (profile === "xrechnung" && deliveryCountry && !(deliveryAddress && deliveryAddress.city && deliveryAddress.postal_code)) {
    if (!deliveryAddress && deliveryCountry === buyer.country && buyer.city && buyer.postal_code) {
      deliveryAddress = { name: "", street: buyer.street, street2: "", city: buyer.city, postal_code: buyer.postal_code, country: deliveryCountry };
    } else {
      warn("delivery_address", "XRechnung requires the deliver-to city (BT-77) and post code (BT-78) whenever a deliver-to address or country is given (BR-DE-10, BR-DE-11): add them in delivery_address, or give the buyer's city and post code when the goods go to the buyer.");
    }
  }
  if (deliveryAddress && text(d.delivery_country) && deliveryAddress.country && text(d.delivery_country).toUpperCase() !== deliveryAddress.country) {
    err("delivery_country", "delivery_country and delivery_address.country differ: give the country once, in delivery_address.");
  }
  // VAT on debits (option pour le paiement de la TVA d'après les débits): BT-8, the VAT point date
  // code, set to the invoice date: 3 in UBL (UNTDID 2005, "Invoice document issue date time"), 5 in
  // CII (BR-CL-06 accepts 5, 29, 72). DGFiP's table of invoice data maps the mention to BT-8.
  if (d.vat_on_debits !== undefined && typeof d.vat_on_debits !== "boolean") err("vat_on_debits", "vat_on_debits is true or false.");
  const vatOnDebits = d.vat_on_debits === true;
  if (hasK && !delivery && !(period && (period.start || period.end))) err("delivery_date", "An intra-community supply (K) needs the delivery date or the invoicing period (BR-IC-11).");

  // Croatia: the fields HR-CIUS 2025 makes compulsory, checked here so the file is not
  // written only to fail the Porezna uprava's rules, and the HR extension (HRFISK20Data).
  let hrData = null, time = "", hrProcess = "";
  if (hr) {
    time = text(d.issue_time);
    if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) err("issue_time", "Croatia requires the issue time as hh:mm:ss, e.g. 09:30:00 (HR-BR-2).");
    hrProcess = text(d.process) || "P1";
    if (!/^(P([1-9]|1[0-2])|P99:.+)$/.test(hrProcess)) err("process", "Business process P1 to P12, or P99:<your own id> (HR-BR-34). P1 is an invoice for goods or services under a contract.");
    if (dateOk(issue) && issue < "2026-01-01") err("issue_date", "HR-CIUS 2025 applies to invoices issued from 1 January 2026 (HR-BR-40).");
    if (kind === "invoice" && !due) err("due_date", "Croatia requires a due date on an invoice (HR-CIUS 2025, BT-9).");
    if (currency !== "EUR") warn("currency", "Croatia's rules assume EUR; an invoice in another currency also needs the VAT total in EUR (BT-6, BT-111), which this creator does not write.");
    const op = d.operator && typeof d.operator === "object" ? d.operator : {};
    const operator = { name: text(op.name), oib: text(op.oib).replace(/\s+/g, "") };
    if (!operator.name) err("operator.name", "Croatia requires the operator's name, the person issuing the invoice (HR-BR-37).");
    if (!oibOk(operator.oib) || /^HR/i.test(operator.oib)) err("operator.oib", "The operator's OIB: 11 digits with a valid check digit, no HR prefix (HR-BR-9).");
    for (const p of [seller, buyer]) {
      if (p.country === "HR" && p.vat_id && (!/^HR\d{11}$/.test(p.vat_id) || !oibOk(p.vat_id))) {
        err(`${p.role}.vat_id`, `The ${p.role}'s VAT ID must be HR plus a valid 11-digit OIB (HR-BR-53).`);
      }
      if (!p.endpoint && /^HR\d{11}$/.test(p.vat_id)) p.endpoint = { scheme: "9934", id: p.vat_id.slice(2) };
      if (!p.endpoint) err(`${p.role}.endpoint`, `Croatia requires the ${p.role}'s electronic address (BT-${p.role === "seller" ? 34 : 49}); with a Croatian VAT ID it defaults to scheme 9934 and the OIB.`);
    }
    if (seller.country === "HR" && !/^HR\d{11}$/.test(seller.vat_id)) err("seller.vat_id", "A Croatian seller needs its VAT ID as HR plus the OIB (HR-BR-53).");
    if (!buyer.vat_id && items.some((l) => ["S", "Z", "E", "AE"].includes(l.category))) {
      err("buyer.vat_id", "Croatia requires the buyer's VAT ID (BT-48) on an invoice with an S, Z, E or AE line, allowance or charge (HR-BR-S-1 to -AE-3).");
    }
    if (hasO) err("lines", "On a Croatian invoice use E with the reason (the Porezna uprava's own sample for a seller outside the VAT system writes E, HR:E, \"Nije u sustavu PDV-a\"): category O would forbid the VAT IDs that HR-CIUS requires (BR-O-02).");
    lines.forEach((l, i) => {
      if (!l.kpd && !HR_NO_KPD.has(typeCode)) err(`lines[${i}].kpd`, "Croatia requires a KPD 2025 class on every invoice line, e.g. 62.20.30 for IT services (HR-BR-25).");
    });
    // HRFISK20Data: compulsory when a line is exempt (HR-BR-26). Its breakdown carries the HR
    // labels; amounts outside the tax base (category O) go to OutOfScopeOfVATAmount (HR-BR-32)
    // and leave the HR tax base (HR-BR-27).
    // An out-of-scope label (E in the EN layer) gets an O row of its own, under its label and tax
    // scheme; every other row repeats the EN row with its HR label.
    if (items.some((l) => l.category === "E" || l.category === "O")) {
      const rows = new Map();
      for (const it of items) {
        const key = it.hr_label ? `O|${it.hr_label}` : `${it.category}|${it.percent}`;
        const g = rows.get(key) || (it.hr_label
          ? { category: "O", name: `HR:${it.hr_label}`, percent: 0, scheme: hrOutOfScope(it.hr_label).scheme, reasons: [], taxable: 0 }
          : { category: it.category, name: hrLabel(it.category, it.percent), percent: it.percent, scheme: "VAT", reasons: [], taxable: 0 });
        g.taxable += it.signed;
        if (!it.hr_label && it.reason && !g.reasons.includes(it.reason)) g.reasons.push(it.reason);
        rows.set(key, g);
      }
      const hrBreakdown = [...rows.values()].map(({ reasons, ...g }) => ({
        ...g, reason: reasons.join("; "),
        tax: g.category === "S" ? cents((g.taxable / 100) * (g.percent / 100)) : 0,
      }));
      const outOfScope = hrBreakdown.filter((g) => g.category === "O").reduce((s, g) => s + g.taxable, 0);
      hrData = { taxExclusive: taxBasis - outOfScope, outOfScope, breakdown: hrBreakdown };
    }
    seller.operator = operator;
  }

  // France: the BR-FR rules (FNFE-MPE) that the platforms agréées run, checked here so the file is
  // not written only to be refused. Measured with the official rule files: micro-entrepreneur-bench.mjs.
  let frMode = "";
  if (fr) {
    frMode = text(d.billing_mode).toUpperCase();
    if (!FR_BILLING_MODES.includes(frMode)) {
      err("billing_mode", `France requires the billing mode (cadre de facturation, BT-23, BR-FR-08): B1 for goods, S1 for services, M1 for both, on an ordinary invoice not yet paid. Accepted: ${FR_BILLING_MODES.join(", ")}.`);
    }
    if (number && (number.length > 35 || !/^[A-Za-z0-9+_/-]+$/.test(number))) {
      err("number", "France allows at most 35 characters in the invoice number, letters, digits and + - _ / only, no spaces (BR-FR-01, BR-FR-02).");
    }
    if (seller.country === "FR") {
      if (!seller.legal_id) err("seller.legal_id", "France requires the seller's SIREN (BT-30, BR-FR-10): the 9 digits on your Kbis or INSEE avis de situation.");
      else if (!/^\d{9}$/.test(seller.legal_id)) err("seller.legal_id", "The seller's SIREN must be exactly 9 digits (BR-FR-10); a 14-digit SIRET is not accepted here.");
      else if (!luhnOk(seller.legal_id)) err("seller.legal_id", "The seller's SIREN fails its check digit: copy it again from the Kbis or INSEE avis de situation.");
    }
    if (buyer.country === "FR") {
      if (!buyer.legal_id) warn("buyer.legal_id", "A French buyer's SIREN (BT-47) is how a platform routes the invoice to them: ask your customer for it.");
      else if (/^\d{14}$/.test(buyer.legal_id) && luhnOk(buyer.legal_id)) err("buyer.legal_id", `The buyer's legal id (BT-47) is the 9-digit SIREN, not a 14-digit SIRET (BR-FR-32): use ${buyer.legal_id.slice(0, 9)}, the SIRET's first 9 digits.`);
      else if (!/^\d{9}$/.test(buyer.legal_id) || !luhnOk(buyer.legal_id)) err("buyer.legal_id", "The buyer's SIREN must be 9 digits with a valid check digit (BR-FR-32): copy it again from your customer's Kbis or the directory (annuaire).");
    }
    if (kind === "invoice") {
      for (const [code, example] of Object.entries(FR_REQUIRED_NOTES)) {
        if (!notes.some((n) => n.subject === code)) err("notes", `France requires a note with subject code ${code} (BR-FR-05), e.g. { "subject": "${code}", "text": "${example}" }.`);
      }
    }
    // BR-FR-CO-05 (fatal): a credit note names the corrected invoice with its date (BT-25 and BT-26).
    if (kind === "credit_note" && text(d.original_invoice) && !originalDate) {
      warn("original_invoice_date", "France requires the corrected invoice's date (BT-26) next to its number on a credit note (BR-FR-CO-05).");
    }
    if (!seller.endpoint) warn("seller.endpoint", "France requires the seller's electronic address (BT-34, BR-FR-13): the address your platform registered for you in the directory (annuaire).");
    if (!buyer.endpoint) warn("buyer.endpoint", "France requires the buyer's electronic address (BT-49, BR-FR-12): look it up in the directory (annuaire), or ask your customer or your platform.");
  }

  const pay = d.payment && typeof d.payment === "object" ? d.payment : {};
  const iban = text(pay.iban).replace(/\s+/g, "").toUpperCase();
  // SEPA direct debit (payment means 59, BG-19; 2026-12-01): the mandate reference (BT-89), the
  // seller's creditor identifier (BT-90) and the customer's IBAN to collect from (BT-91). The seller's
  // own IBAN is then left out, as BR-DE-25-b forbids a credit-transfer account beside a debit.
  const mandate = text(pay.mandate_reference);
  const creditorId = text(pay.creditor_id).replace(/\s+/g, "").toUpperCase();
  const debitedIban = text(pay.debited_iban).replace(/\s+/g, "").toUpperCase();
  const directDebit = text(pay.means) === "59" || (!text(pay.means) && Boolean(mandate || debitedIban));
  if (directDebit) {
    for (const f of inspectDirectDebit({ payment: { creditor_id: creditorId, debited_iban: debitedIban } })) {
      err(f.path.slice(1).replace("/", "."), f.path.endsWith("creditor_id")
        ? "The creditor identifier (Gläubiger-ID) fails its check digits: copy it again from your bank's or the Bundesbank's letter."
        : "The customer's IBAN for the direct debit fails its checksum: copy it again from the signed SEPA mandate.");
    }
    if (profile === "xrechnung") {
      if (!mandate) warn("payment.mandate_reference", "A direct debit needs the mandate reference (BT-89) the customer signed, so their bank and bookkeeping can match the debit; no official rule checks it (INV-087).");
      if (!creditorId) warn("payment.creditor_id", "XRechnung requires your creditor identifier (Gläubiger-ID) for a direct debit (BT-90, BR-DE-30).");
      if (!debitedIban) warn("payment.debited_iban", "XRechnung requires the customer's IBAN the amount is collected from (BT-91, BR-DE-31).");
    }
  }
  const payment = {
    means: directDebit ? "59" : text(pay.means) || (iban ? "58" : ""),
    mandate: directDebit ? mandate : "",
    creditor_id: directDebit ? creditorId : "",
    debited_iban: directDebit ? debitedIban : "",
    iban,
    bic: text(pay.bic).replace(/\s+/g, "").toUpperCase(),
    account_name: text(pay.account_name),
    reference: text(pay.reference) || (iban ? number : ""),
    // BT-20 keeps the line break BR-DE-18 needs after a Skonto line (paymentTermsText).
    terms: paymentTermsText(text(d.terms) ? d.terms : pay.terms),
  };

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    doc: {
      profile, kind, type_code: typeCode, number, issue_date: issue, due_date: due, currency,
      buyer_reference: text(d.buyer_reference), order_reference: text(d.order_reference),
      // BT-16, the delivery note (Lieferschein) the invoice bills. EN 16931 allows one per invoice;
      // a collective invoice over several names the others per line (e-rechnung-sammelrechnung.html).
      // BT-11 project, BT-12 contract, BT-15 receiving advice (Wareneingang): one each (UBL-SR-01/02/39).
      project_reference: text(d.project_reference), project_name: text(d.project_name),
      contract_reference: text(d.contract_reference),
      receiving_reference: text(d.receiving_reference), despatch_reference: text(d.despatch_reference),
      original_invoice: text(d.original_invoice), original_invoice_date: originalDate && dateOk(originalDate) ? originalDate : "", preceding, note: text(d.note),
      period: period && (period.start || period.end) ? { start: text(period.start), end: text(period.end) } : null,
      delivery_date: delivery && dateOk(delivery) ? delivery : "", delivery_country: deliveryCountry,
      delivery_address: deliveryAddress, vat_on_debits: vatOnDebits,
      seller, buyer, lines, allowances, charges, breakdown, payment,
      notes, issue_time: time, process: hr ? hrProcess : frMode, hr_extension: hrData,
      totals: { net: netTotal, allowances: allowanceTotal, charges: chargeTotal, taxable: taxBasis, tax: taxTotal, gross, prepaid, due: due_amount },
    },
  };
}

// ---------------------------------------------------------------- UBL 2.1

function ublParty(p) {
  const x = [];
  if (p.endpoint) x.push(`      <cbc:EndpointID schemeID="${esc(p.endpoint.scheme)}">${esc(p.endpoint.id)}</cbc:EndpointID>`);
  if (p.company_id) x.push(`      <cac:PartyIdentification><cbc:ID>${esc(p.company_id)}</cbc:ID></cac:PartyIdentification>`);
  x.push(`      <cac:PartyName><cbc:Name>${esc(p.name)}</cbc:Name></cac:PartyName>`);
  const addr = [];
  if (p.street) addr.push(`        <cbc:StreetName>${esc(p.street)}</cbc:StreetName>`);
  if (p.street2) addr.push(`        <cbc:AdditionalStreetName>${esc(p.street2)}</cbc:AdditionalStreetName>`);
  if (p.city) addr.push(`        <cbc:CityName>${esc(p.city)}</cbc:CityName>`);
  if (p.postal_code) addr.push(`        <cbc:PostalZone>${esc(p.postal_code)}</cbc:PostalZone>`);
  addr.push(`        <cac:Country><cbc:IdentificationCode>${esc(p.country)}</cbc:IdentificationCode></cac:Country>`);
  x.push(`      <cac:PostalAddress>\n${addr.join("\n")}\n      </cac:PostalAddress>`);
  if (p.vat_id) {
    x.push(`      <cac:PartyTaxScheme>\n        <cbc:CompanyID>${esc(p.vat_id)}</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n      </cac:PartyTaxScheme>`);
  }
  if (p.tax_number) {
    x.push(`      <cac:PartyTaxScheme>\n        <cbc:CompanyID>${esc(p.tax_number)}</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme>\n      </cac:PartyTaxScheme>`);
  }
  const legal = p.legal_id ? `<cbc:CompanyID${p.legal_scheme ? ` schemeID="${esc(p.legal_scheme)}"` : ""}>${esc(p.legal_id)}</cbc:CompanyID>` : "";
  x.push(`      <cac:PartyLegalEntity><cbc:RegistrationName>${esc(p.name)}</cbc:RegistrationName>${legal}</cac:PartyLegalEntity>`);
  const c = p.contact;
  if (c.name || c.phone || c.email) {
    const parts = [];
    if (c.name) parts.push(`        <cbc:Name>${esc(c.name)}</cbc:Name>`);
    if (c.phone) parts.push(`        <cbc:Telephone>${esc(c.phone)}</cbc:Telephone>`);
    if (c.email) parts.push(`        <cbc:ElectronicMail>${esc(c.email)}</cbc:ElectronicMail>`);
    x.push(`      <cac:Contact>\n${parts.join("\n")}\n      </cac:Contact>`);
  }
  return x.join("\n");
}

const amt = (name, value, cur, indent = "    ") => `${indent}<cbc:${name} currencyID="${esc(cur)}">${fixed(value)}</cbc:${name}>`;

// The VAT breakdown row's category (BG-23). EN 16931 lets an O row leave out the rate (BT-119),
// but XRechnung's BR-DE-14 (and its Peppol twin DE-R-014) wants BT-119 in every row, so under
// those profiles an O row says 0: a stand-alone O invoice failed both without it
// (durchlaufende-posten-bench.mjs). Lines (BR-O-05) and
// document-level allowances and charges (BR-O-06, -07) never carry a rate on O.
const O_ROW_RATE = new Set(["xrechnung", "peppol"]);
function taxCategoryXml(category, percent, reason, indent, code = "", rateOnO = false) {
  const lines = [`${indent}<cac:TaxCategory>`, `${indent}  <cbc:ID>${category}</cbc:ID>`];
  if (category !== "O" || rateOnO) lines.push(`${indent}  <cbc:Percent>${category === "O" ? 0 : percent}</cbc:Percent>`);
  if (code) lines.push(`${indent}  <cbc:TaxExemptionReasonCode>${esc(code)}</cbc:TaxExemptionReasonCode>`);
  if (reason) lines.push(`${indent}  <cbc:TaxExemptionReason>${esc(reason)}</cbc:TaxExemptionReason>`);
  lines.push(`${indent}  <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`, `${indent}</cac:TaxCategory>`);
  return lines.join("\n");
}

// The HR extension (HRFISK20Data, HRExtensionAggregateComponents-1.xsd): the VAT breakdown
// again with the HR labels, and the HR totals. Element order follows the XSD.
function hrExtensionXml(doc) {
  const cur = doc.currency;
  const x = doc.hr_extension;
  const o = [`  <ext:UBLExtensions>`, `    <ext:UBLExtension>`, `      <ext:ExtensionContent>`, `        <hrextac:HRFISK20Data>`, `          <hrextac:HRTaxTotal>`];
  o.push(amt("TaxAmount", doc.totals.tax, cur, "            "));
  for (const g of x.breakdown) {
    o.push(`            <hrextac:HRTaxSubtotal>`);
    o.push(amt("TaxableAmount", g.taxable, cur, "              "));
    o.push(amt("TaxAmount", g.tax, cur, "              "));
    o.push(`              <hrextac:HRTaxCategory>`);
    o.push(`                <cbc:ID>${g.category}</cbc:ID>`);
    o.push(`                <cbc:Name>${g.name}</cbc:Name>`);
    o.push(`                <cbc:Percent>${g.percent}</cbc:Percent>`); // the authority's samples write 0 on an O row too
    if (g.reason) o.push(`                <cbc:TaxExemptionReason>${esc(g.reason)}</cbc:TaxExemptionReason>`);
    o.push(`                <hrextac:HRTaxScheme><cbc:ID>${g.scheme}</cbc:ID></hrextac:HRTaxScheme>`);
    o.push(`              </hrextac:HRTaxCategory>`);
    o.push(`            </hrextac:HRTaxSubtotal>`);
  }
  o.push(`          </hrextac:HRTaxTotal>`, `          <hrextac:HRLegalMonetaryTotal>`);
  o.push(amt("TaxExclusiveAmount", x.taxExclusive, cur, "            "));
  o.push(`            <hrextac:OutOfScopeOfVATAmount currencyID="${esc(cur)}">${fixed(x.outOfScope)}</hrextac:OutOfScopeOfVATAmount>`);
  o.push(`          </hrextac:HRLegalMonetaryTotal>`, `        </hrextac:HRFISK20Data>`, `      </ext:ExtensionContent>`, `    </ext:UBLExtension>`, `  </ext:UBLExtensions>`);
  return o.join("\n");
}

export function toUbl(doc) {
  const credit = doc.kind === "credit_note";
  const root = credit ? "CreditNote" : "Invoice";
  const prof = Object.hasOwn(PROFILES, doc.profile) ? PROFILES[doc.profile] : undefined;
  const cur = doc.currency;
  const o = [];
  o.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  o.push(`<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2"`);
  o.push(`    xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"`);
  const hr = doc.profile === "hr";
  const ext = hr && doc.hr_extension;
  if (ext) {
    o.push(`    xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"`);
    o.push(`    xmlns:hrextac="urn:mfin.gov.hr:schema:xsd:HRExtensionAggregateComponents-1"`);
  }
  o.push(`    xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`);
  if (ext) o.push(hrExtensionXml(doc));
  o.push(`  <cbc:CustomizationID>${esc(prof.customization)}</cbc:CustomizationID>`);
  const profileId = hr || doc.profile === "france" ? doc.process : prof.profileId;
  if (profileId) o.push(`  <cbc:ProfileID>${esc(profileId)}</cbc:ProfileID>`);
  o.push(`  <cbc:ID>${esc(doc.number)}</cbc:ID>`);
  o.push(`  <cbc:IssueDate>${doc.issue_date}</cbc:IssueDate>`);
  if (hr && doc.issue_time) o.push(`  <cbc:IssueTime>${doc.issue_time}</cbc:IssueTime>`);
  if (!credit && doc.due_date) o.push(`  <cbc:DueDate>${doc.due_date}</cbc:DueDate>`);
  o.push(`  <cbc:${credit ? "CreditNoteTypeCode>381</cbc:CreditNoteTypeCode" : `InvoiceTypeCode>${doc.type_code || "380"}</cbc:InvoiceTypeCode`}>`);
  if (doc.note) o.push(`  <cbc:Note>${esc(doc.note)}</cbc:Note>`);
  // A coded note in UBL: "#CODE#text", the convention of Peppol BIS and the French rules.
  for (const n of doc.notes || []) o.push(`  <cbc:Note>${esc(n.subject ? `#${n.subject}#${n.text}` : n.text)}</cbc:Note>`);
  o.push(`  <cbc:DocumentCurrencyCode>${esc(cur)}</cbc:DocumentCurrencyCode>`);
  if (doc.buyer_reference) o.push(`  <cbc:BuyerReference>${esc(doc.buyer_reference)}</cbc:BuyerReference>`);
  if (doc.period || doc.vat_on_debits) {
    o.push(`  <cac:InvoicePeriod>`);
    if (doc.period && doc.period.start) o.push(`    <cbc:StartDate>${doc.period.start}</cbc:StartDate>`);
    if (doc.period && doc.period.end) o.push(`    <cbc:EndDate>${doc.period.end}</cbc:EndDate>`);
    if (doc.vat_on_debits) o.push(`    <cbc:DescriptionCode>3</cbc:DescriptionCode>`);
    o.push(`  </cac:InvoicePeriod>`);
  }
  if (doc.order_reference) o.push(`  <cac:OrderReference><cbc:ID>${esc(doc.order_reference)}</cbc:ID></cac:OrderReference>`);
  if (doc.original_invoice) {
    const when = doc.original_invoice_date ? `<cbc:IssueDate>${doc.original_invoice_date}</cbc:IssueDate>` : "";
    o.push(`  <cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${esc(doc.original_invoice)}</cbc:ID>${when}</cac:InvoiceDocumentReference></cac:BillingReference>`);
  }
  for (const p of doc.preceding || []) {
    const when = p.date ? `<cbc:IssueDate>${p.date}</cbc:IssueDate>` : "";
    o.push(`  <cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${esc(p.number)}</cbc:ID>${when}</cac:InvoiceDocumentReference></cac:BillingReference>`);
  }
  // UBL order: Despatch, Receipt, Contract, AdditionalDocumentReference, Project. A UBL credit note
  // has no ProjectReference: BT-11 goes in an AdditionalDocumentReference typed 50 (UBL-SR-43).
  if (doc.despatch_reference) o.push(`  <cac:DespatchDocumentReference><cbc:ID>${esc(doc.despatch_reference)}</cbc:ID></cac:DespatchDocumentReference>`);
  if (doc.receiving_reference) o.push(`  <cac:ReceiptDocumentReference><cbc:ID>${esc(doc.receiving_reference)}</cbc:ID></cac:ReceiptDocumentReference>`);
  if (doc.contract_reference) o.push(`  <cac:ContractDocumentReference><cbc:ID>${esc(doc.contract_reference)}</cbc:ID></cac:ContractDocumentReference>`);
  if (doc.project_reference) {
    o.push(credit
      ? `  <cac:AdditionalDocumentReference><cbc:ID>${esc(doc.project_reference)}</cbc:ID><cbc:DocumentTypeCode>50</cbc:DocumentTypeCode></cac:AdditionalDocumentReference>`
      : `  <cac:ProjectReference><cbc:ID>${esc(doc.project_reference)}</cbc:ID></cac:ProjectReference>`);
  }
  const operator = hr && doc.seller.operator
    ? `\n    <cac:SellerContact>\n      <cbc:ID>${esc(doc.seller.operator.oib)}</cbc:ID>\n      <cbc:Name>${esc(doc.seller.operator.name)}</cbc:Name>\n    </cac:SellerContact>`
    : "";
  // BT-90, the SEPA creditor identifier, is a seller PartyIdentification with schemeID "SEPA".
  const sellerParty = doc.payment.creditor_id
    ? ublParty(doc.seller).replace(/(<cac:PartyName>)/, `<cac:PartyIdentification><cbc:ID schemeID="SEPA">${esc(doc.payment.creditor_id)}</cbc:ID></cac:PartyIdentification>\n      $1`)
    : ublParty(doc.seller);
  o.push(`  <cac:AccountingSupplierParty>\n    <cac:Party>\n${sellerParty}\n    </cac:Party>${operator}\n  </cac:AccountingSupplierParty>`);
  o.push(`  <cac:AccountingCustomerParty>\n    <cac:Party>\n${ublParty(doc.buyer)}\n    </cac:Party>\n  </cac:AccountingCustomerParty>`);
  if (doc.delivery_date || doc.delivery_country) {
    const when = doc.delivery_date ? `<cbc:ActualDeliveryDate>${doc.delivery_date}</cbc:ActualDeliveryDate>` : "";
    const a = doc.delivery_address || {};
    const lines = [
      a.street ? `<cbc:StreetName>${esc(a.street)}</cbc:StreetName>` : "",
      a.street2 ? `<cbc:AdditionalStreetName>${esc(a.street2)}</cbc:AdditionalStreetName>` : "",
      a.city ? `<cbc:CityName>${esc(a.city)}</cbc:CityName>` : "",
      a.postal_code ? `<cbc:PostalZone>${esc(a.postal_code)}</cbc:PostalZone>` : "",
    ].join("");
    const where = doc.delivery_country ? `<cac:DeliveryLocation><cac:Address>${lines}<cac:Country><cbc:IdentificationCode>${esc(doc.delivery_country)}</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation>` : "";
    const who = a.name ? `<cac:DeliveryParty><cac:PartyName><cbc:Name>${esc(a.name)}</cbc:Name></cac:PartyName></cac:DeliveryParty>` : "";
    o.push(`  <cac:Delivery>${when}${where}${who}</cac:Delivery>`);
  }

  const p = doc.payment;
  if (p.means) {
    o.push(`  <cac:PaymentMeans>`);
    o.push(`    <cbc:PaymentMeansCode>${esc(p.means)}</cbc:PaymentMeansCode>`);
    if (p.reference) o.push(`    <cbc:PaymentID>${esc(p.reference)}</cbc:PaymentID>`);
    if (p.iban && p.means !== "59") {
      o.push(`    <cac:PayeeFinancialAccount>`);
      o.push(`      <cbc:ID>${esc(p.iban)}</cbc:ID>`);
      if (p.account_name) o.push(`      <cbc:Name>${esc(p.account_name)}</cbc:Name>`);
      if (p.bic) o.push(`      <cac:FinancialInstitutionBranch><cbc:ID>${esc(p.bic)}</cbc:ID></cac:FinancialInstitutionBranch>`);
      o.push(`    </cac:PayeeFinancialAccount>`);
    }
    if (p.means === "59" && (p.mandate || p.debited_iban)) {
      o.push(`    <cac:PaymentMandate>`);
      if (p.mandate) o.push(`      <cbc:ID>${esc(p.mandate)}</cbc:ID>`);
      if (p.debited_iban) o.push(`      <cac:PayerFinancialAccount><cbc:ID>${esc(p.debited_iban)}</cbc:ID></cac:PayerFinancialAccount>`);
      o.push(`    </cac:PaymentMandate>`);
    }
    o.push(`  </cac:PaymentMeans>`);
  }
  if (p.terms) o.push(`  <cac:PaymentTerms><cbc:Note>${esc(p.terms)}</cbc:Note></cac:PaymentTerms>`);
  for (const a of [...doc.allowances, ...doc.charges]) {
    o.push(`  <cac:AllowanceCharge>`);
    o.push(`    <cbc:ChargeIndicator>${a.charge}</cbc:ChargeIndicator>`);
    o.push(`    <cbc:AllowanceChargeReason>${esc(a.charge_reason)}</cbc:AllowanceChargeReason>`);
    o.push(amt("Amount", a.amount, cur));
    o.push(`    <cac:TaxCategory>`);
    o.push(`      <cbc:ID>${a.category}</cbc:ID>`);
    // Croatia wants the HR label and, for E and O, the reason on a charge too (HR-BR-11, -13).
    if (hr) o.push(`      <cbc:Name>${a.hr_label ? `HR:${a.hr_label}` : hrLabel(a.category, a.percent)}</cbc:Name>`);
    if (a.category !== "O") o.push(`      <cbc:Percent>${a.percent}</cbc:Percent>`);
    if (hr && a.reason) o.push(`      <cbc:TaxExemptionReason>${esc(a.reason)}</cbc:TaxExemptionReason>`);
    o.push(`      <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`);
    o.push(`    </cac:TaxCategory>`);
    o.push(`  </cac:AllowanceCharge>`);
  }

  o.push(`  <cac:TaxTotal>`);
  o.push(amt("TaxAmount", doc.totals.tax, cur));
  for (const g of doc.breakdown) {
    o.push(`    <cac:TaxSubtotal>`);
    o.push(amt("TaxableAmount", g.taxable, cur, "      "));
    o.push(amt("TaxAmount", g.tax, cur, "      "));
    o.push(taxCategoryXml(g.category, g.percent, g.reason, "      ", g.reason_code, O_ROW_RATE.has(doc.profile)));
    o.push(`    </cac:TaxSubtotal>`);
  }
  o.push(`  </cac:TaxTotal>`);

  const t = doc.totals;
  o.push(`  <cac:LegalMonetaryTotal>`);
  o.push(amt("LineExtensionAmount", t.net, cur));
  o.push(amt("TaxExclusiveAmount", t.taxable, cur));
  o.push(amt("TaxInclusiveAmount", t.gross, cur));
  if (doc.allowances.length) o.push(amt("AllowanceTotalAmount", t.allowances, cur));
  if (doc.charges.length) o.push(amt("ChargeTotalAmount", t.charges, cur));
  if (t.prepaid) o.push(amt("PrepaidAmount", t.prepaid, cur));
  o.push(amt("PayableAmount", t.due, cur));
  o.push(`  </cac:LegalMonetaryTotal>`);

  for (const l of doc.lines) {
    const qtyTag = credit ? "CreditedQuantity" : "InvoicedQuantity";
    o.push(`  <cac:${credit ? "CreditNoteLine" : "InvoiceLine"}>`);
    o.push(`    <cbc:ID>${l.id}</cbc:ID>`);
    if (l.note) o.push(`    <cbc:Note>${esc(l.note)}</cbc:Note>`);
    o.push(`    <cbc:${qtyTag} unitCode="${l.unit}">${l.quantity}</cbc:${qtyTag}>`);
    o.push(amt("LineExtensionAmount", l.net, cur));
    for (const a of l.adjustments) {
      o.push(`    <cac:AllowanceCharge>`);
      o.push(`      <cbc:ChargeIndicator>${a.charge}</cbc:ChargeIndicator>`);
      o.push(`      <cbc:AllowanceChargeReason>${esc(a.reason)}</cbc:AllowanceChargeReason>`);
      if (a.percent !== undefined) o.push(`      <cbc:MultiplierFactorNumeric>${a.percent}</cbc:MultiplierFactorNumeric>`);
      o.push(amt("Amount", a.amount, cur, "      "));
      if (a.percent !== undefined) o.push(amt("BaseAmount", a.base, cur, "      "));
      o.push(`    </cac:AllowanceCharge>`);
    }
    o.push(`    <cac:Item>`);
    o.push(`      <cbc:Name>${esc(l.description)}</cbc:Name>`);
    if (hr && l.kpd) o.push(`      <cac:CommodityClassification><cbc:ItemClassificationCode listID="CG">${esc(l.kpd)}</cbc:ItemClassificationCode></cac:CommodityClassification>`);
    o.push(`      <cac:ClassifiedTaxCategory>`);
    o.push(`        <cbc:ID>${l.category}</cbc:ID>`);
    if (hr) o.push(`        <cbc:Name>${l.hr_label ? `HR:${l.hr_label}` : hrLabel(l.category, l.percent)}</cbc:Name>`);
    if (l.category !== "O") o.push(`        <cbc:Percent>${l.percent}</cbc:Percent>`);
    if (hr && l.en_reason) o.push(`        <cbc:TaxExemptionReason>${esc(l.en_reason)}</cbc:TaxExemptionReason>`);
    o.push(`        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`);
    o.push(`      </cac:ClassifiedTaxCategory>`);
    o.push(`    </cac:Item>`);
    o.push(`    <cac:Price><cbc:PriceAmount currencyID="${esc(cur)}">${l.unit_price}</cbc:PriceAmount></cac:Price>`);
    o.push(`  </cac:${credit ? "CreditNoteLine" : "InvoiceLine"}>`);
  }
  o.push(`</${root}>`);
  return o.join("\n") + "\n";
}

// ---------------------------------------------------------------- CII

const ciiDate = (iso) => `      <udt:DateTimeString format="102">${iso.replace(/-/g, "")}</udt:DateTimeString>`;

function ciiParty(tag, p) {
  const o = [`      <ram:${tag}>`];
  if (p.company_id) o.push(`        <ram:ID>${esc(p.company_id)}</ram:ID>`);
  o.push(`        <ram:Name>${esc(p.name)}</ram:Name>`);
  if (p.legal_id) o.push(`        <ram:SpecifiedLegalOrganization><ram:ID${p.legal_scheme ? ` schemeID="${esc(p.legal_scheme)}"` : ""}>${esc(p.legal_id)}</ram:ID></ram:SpecifiedLegalOrganization>`);
  const c = p.contact;
  if (c.name || c.phone || c.email) {
    o.push(`        <ram:DefinedTradeContact>`);
    if (c.name) o.push(`          <ram:PersonName>${esc(c.name)}</ram:PersonName>`);
    if (c.phone) o.push(`          <ram:TelephoneUniversalCommunication><ram:CompleteNumber>${esc(c.phone)}</ram:CompleteNumber></ram:TelephoneUniversalCommunication>`);
    if (c.email) o.push(`          <ram:EmailURIUniversalCommunication><ram:URIID>${esc(c.email)}</ram:URIID></ram:EmailURIUniversalCommunication>`);
    o.push(`        </ram:DefinedTradeContact>`);
  }
  o.push(`        <ram:PostalTradeAddress>`);
  if (p.postal_code) o.push(`          <ram:PostcodeCode>${esc(p.postal_code)}</ram:PostcodeCode>`);
  if (p.street) o.push(`          <ram:LineOne>${esc(p.street)}</ram:LineOne>`);
  if (p.street2) o.push(`          <ram:LineTwo>${esc(p.street2)}</ram:LineTwo>`);
  if (p.city) o.push(`          <ram:CityName>${esc(p.city)}</ram:CityName>`);
  o.push(`          <ram:CountryID>${esc(p.country)}</ram:CountryID>`);
  o.push(`        </ram:PostalTradeAddress>`);
  if (p.endpoint) o.push(`        <ram:URIUniversalCommunication><ram:URIID schemeID="${esc(p.endpoint.scheme)}">${esc(p.endpoint.id)}</ram:URIID></ram:URIUniversalCommunication>`);
  if (p.vat_id) o.push(`        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${esc(p.vat_id)}</ram:ID></ram:SpecifiedTaxRegistration>`);
  if (p.tax_number) o.push(`        <ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${esc(p.tax_number)}</ram:ID></ram:SpecifiedTaxRegistration>`);
  o.push(`      </ram:${tag}>`);
  return o.join("\n");
}

export function toCii(doc) {
  const prof = Object.hasOwn(PROFILES, doc.profile) ? PROFILES[doc.profile] : undefined;
  const cur = doc.currency;
  const o = [];
  o.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  o.push(`<rsm:CrossIndustryInvoice`);
  o.push(`    xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"`);
  o.push(`    xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"`);
  o.push(`    xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">`);
  o.push(`  <rsm:ExchangedDocumentContext>`);
  const processId = doc.profile === "france" ? doc.process : prof.profileId;
  if (processId) o.push(`    <ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>${esc(processId)}</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>`);
  o.push(`    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${esc(prof.customization)}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>`);
  o.push(`  </rsm:ExchangedDocumentContext>`);
  o.push(`  <rsm:ExchangedDocument>`);
  o.push(`    <ram:ID>${esc(doc.number)}</ram:ID>`);
  o.push(`    <ram:TypeCode>${doc.kind === "credit_note" ? 381 : doc.type_code || 380}</ram:TypeCode>`);
  o.push(`    <ram:IssueDateTime>\n${ciiDate(doc.issue_date)}\n    </ram:IssueDateTime>`);
  if (doc.note) o.push(`    <ram:IncludedNote><ram:Content>${esc(doc.note)}</ram:Content></ram:IncludedNote>`);
  for (const n of doc.notes || []) o.push(`    <ram:IncludedNote><ram:Content>${esc(n.text)}</ram:Content>${n.subject ? `<ram:SubjectCode>${esc(n.subject)}</ram:SubjectCode>` : ""}</ram:IncludedNote>`);
  o.push(`  </rsm:ExchangedDocument>`);
  o.push(`  <rsm:SupplyChainTradeTransaction>`);
  for (const l of doc.lines) {
    o.push(`    <ram:IncludedSupplyChainTradeLineItem>`);
    // BT-127, the line note, as UBL writes it (a delivery note number per line in a Sammelrechnung).
    const lineNote = l.note ? `<ram:IncludedNote><ram:Content>${esc(l.note)}</ram:Content></ram:IncludedNote>` : "";
    o.push(`      <ram:AssociatedDocumentLineDocument><ram:LineID>${l.id}</ram:LineID>${lineNote}</ram:AssociatedDocumentLineDocument>`);
    o.push(`      <ram:SpecifiedTradeProduct><ram:Name>${esc(l.description)}</ram:Name></ram:SpecifiedTradeProduct>`);
    o.push(`      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${l.unit_price}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>`);
    o.push(`      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${l.unit}">${l.quantity}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>`);
    o.push(`      <ram:SpecifiedLineTradeSettlement>`);
    o.push(`        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${l.category}</ram:CategoryCode>${l.category === "O" ? "" : `<ram:RateApplicablePercent>${l.percent}</ram:RateApplicablePercent>`}</ram:ApplicableTradeTax>`);
    for (const a of l.adjustments) {
      o.push(`        <ram:SpecifiedTradeAllowanceCharge>`);
      o.push(`          <ram:ChargeIndicator><udt:Indicator>${a.charge}</udt:Indicator></ram:ChargeIndicator>`);
      if (a.percent !== undefined) o.push(`          <ram:CalculationPercent>${a.percent}</ram:CalculationPercent>`);
      if (a.percent !== undefined) o.push(`          <ram:BasisAmount>${fixed(a.base)}</ram:BasisAmount>`);
      o.push(`          <ram:ActualAmount>${fixed(a.amount)}</ram:ActualAmount>`);
      o.push(`          <ram:Reason>${esc(a.reason)}</ram:Reason>`);
      o.push(`        </ram:SpecifiedTradeAllowanceCharge>`);
    }
    o.push(`        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${fixed(l.net)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>`);
    o.push(`      </ram:SpecifiedLineTradeSettlement>`);
    o.push(`    </ram:IncludedSupplyChainTradeLineItem>`);
  }
  o.push(`    <ram:ApplicableHeaderTradeAgreement>`);
  if (doc.buyer_reference) o.push(`      <ram:BuyerReference>${esc(doc.buyer_reference)}</ram:BuyerReference>`);
  o.push(ciiParty("SellerTradeParty", doc.seller));
  o.push(ciiParty("BuyerTradeParty", doc.buyer));
  if (doc.order_reference) o.push(`      <ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${esc(doc.order_reference)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>`);
  if (doc.contract_reference) o.push(`      <ram:ContractReferencedDocument><ram:IssuerAssignedID>${esc(doc.contract_reference)}</ram:IssuerAssignedID></ram:ContractReferencedDocument>`);
  // The CII schema requires a project name next to its ID; BT-11 itself is only the ID.
  if (doc.project_reference) o.push(`      <ram:SpecifiedProcuringProject><ram:ID>${esc(doc.project_reference)}</ram:ID><ram:Name>${esc(doc.project_name || "Projekt")}</ram:Name></ram:SpecifiedProcuringProject>`);
  o.push(`    </ram:ApplicableHeaderTradeAgreement>`);
  // ApplicableHeaderTradeDelivery is mandatory in the CII schema; empty only when
  // there is nothing to put in it (PEPPOL-EN16931-R008 then warns, as Mustang does).
  if (doc.delivery_date || doc.delivery_country || doc.despatch_reference || doc.receiving_reference) {
    o.push(`    <ram:ApplicableHeaderTradeDelivery>`);
    if (doc.delivery_country) {
      const a = doc.delivery_address || {};
      const name = a.name ? `<ram:Name>${esc(a.name)}</ram:Name>` : "";
      const lines = [
        a.postal_code ? `<ram:PostcodeCode>${esc(a.postal_code)}</ram:PostcodeCode>` : "",
        a.street ? `<ram:LineOne>${esc(a.street)}</ram:LineOne>` : "",
        a.street2 ? `<ram:LineTwo>${esc(a.street2)}</ram:LineTwo>` : "",
        a.city ? `<ram:CityName>${esc(a.city)}</ram:CityName>` : "",
      ].join("");
      o.push(`      <ram:ShipToTradeParty>${name}<ram:PostalTradeAddress>${lines}<ram:CountryID>${esc(doc.delivery_country)}</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>`);
    }
    if (doc.delivery_date) o.push(`      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime>\n  ${ciiDate(doc.delivery_date)}\n      </ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>`);
    if (doc.despatch_reference) o.push(`      <ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>${esc(doc.despatch_reference)}</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>`);
    if (doc.receiving_reference) o.push(`      <ram:ReceivingAdviceReferencedDocument><ram:IssuerAssignedID>${esc(doc.receiving_reference)}</ram:IssuerAssignedID></ram:ReceivingAdviceReferencedDocument>`);
    o.push(`    </ram:ApplicableHeaderTradeDelivery>`);
  } else {
    o.push(`    <ram:ApplicableHeaderTradeDelivery/>`);
  }
  o.push(`    <ram:ApplicableHeaderTradeSettlement>`);
  const p = doc.payment;
  if (p.creditor_id) o.push(`      <ram:CreditorReferenceID>${esc(p.creditor_id)}</ram:CreditorReferenceID>`);
  if (p.reference) o.push(`      <ram:PaymentReference>${esc(p.reference)}</ram:PaymentReference>`);
  o.push(`      <ram:InvoiceCurrencyCode>${esc(cur)}</ram:InvoiceCurrencyCode>`);
  if (p.means) {
    o.push(`      <ram:SpecifiedTradeSettlementPaymentMeans>`);
    o.push(`        <ram:TypeCode>${esc(p.means)}</ram:TypeCode>`);
    if (p.debited_iban) o.push(`        <ram:PayerPartyDebtorFinancialAccount><ram:IBANID>${esc(p.debited_iban)}</ram:IBANID></ram:PayerPartyDebtorFinancialAccount>`);
    if (p.iban && p.means !== "59") {
      o.push(`        <ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${esc(p.iban)}</ram:IBANID>${p.account_name ? `<ram:AccountName>${esc(p.account_name)}</ram:AccountName>` : ""}</ram:PayeePartyCreditorFinancialAccount>`);
      if (p.bic) o.push(`        <ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>${esc(p.bic)}</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>`);
    }
    o.push(`      </ram:SpecifiedTradeSettlementPaymentMeans>`);
  }
  for (const g of doc.breakdown) {
    o.push(`      <ram:ApplicableTradeTax>`);
    o.push(`        <ram:CalculatedAmount>${fixed(g.tax)}</ram:CalculatedAmount>`);
    o.push(`        <ram:TypeCode>VAT</ram:TypeCode>`);
    if (g.reason) o.push(`        <ram:ExemptionReason>${esc(g.reason)}</ram:ExemptionReason>`);
    o.push(`        <ram:BasisAmount>${fixed(g.taxable)}</ram:BasisAmount>`);
    o.push(`        <ram:CategoryCode>${g.category}</ram:CategoryCode>`);
    if (g.reason_code) o.push(`        <ram:ExemptionReasonCode>${esc(g.reason_code)}</ram:ExemptionReasonCode>`);
    if (doc.vat_on_debits) o.push(`        <ram:DueDateTypeCode>5</ram:DueDateTypeCode>`);
    if (g.category !== "O" || O_ROW_RATE.has(doc.profile)) o.push(`        <ram:RateApplicablePercent>${g.category === "O" ? 0 : g.percent}</ram:RateApplicablePercent>`); // BR-DE-14, as in taxCategoryXml
    o.push(`      </ram:ApplicableTradeTax>`);
  }
  if (doc.period) {
    o.push(`      <ram:BillingSpecifiedPeriod>`);
    if (doc.period.start) o.push(`        <ram:StartDateTime>\n  ${ciiDate(doc.period.start)}\n        </ram:StartDateTime>`);
    if (doc.period.end) o.push(`        <ram:EndDateTime>\n  ${ciiDate(doc.period.end)}\n        </ram:EndDateTime>`);
    o.push(`      </ram:BillingSpecifiedPeriod>`);
  }
  for (const a of [...doc.allowances, ...doc.charges]) {
    o.push(`      <ram:SpecifiedTradeAllowanceCharge>`);
    o.push(`        <ram:ChargeIndicator><udt:Indicator>${a.charge}</udt:Indicator></ram:ChargeIndicator>`);
    o.push(`        <ram:ActualAmount>${fixed(a.amount)}</ram:ActualAmount>`);
    o.push(`        <ram:Reason>${esc(a.charge_reason)}</ram:Reason>`);
    o.push(`        <ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${a.category}</ram:CategoryCode>${a.category === "O" ? "" : `<ram:RateApplicablePercent>${a.percent}</ram:RateApplicablePercent>`}</ram:CategoryTradeTax>`);
    o.push(`      </ram:SpecifiedTradeAllowanceCharge>`);
  }
  if (p.terms || p.mandate || (doc.kind !== "credit_note" && doc.due_date)) {
    o.push(`      <ram:SpecifiedTradePaymentTerms>`);
    if (p.terms) o.push(`        <ram:Description>${esc(p.terms)}</ram:Description>`);
    if (doc.kind !== "credit_note" && doc.due_date) o.push(`        <ram:DueDateDateTime>\n  ${ciiDate(doc.due_date)}\n        </ram:DueDateDateTime>`);
    if (p.mandate) o.push(`        <ram:DirectDebitMandateID>${esc(p.mandate)}</ram:DirectDebitMandateID>`);
    o.push(`      </ram:SpecifiedTradePaymentTerms>`);
  }
  const t = doc.totals;
  o.push(`      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>`);
  o.push(`        <ram:LineTotalAmount>${fixed(t.net)}</ram:LineTotalAmount>`);
  if (doc.charges.length) o.push(`        <ram:ChargeTotalAmount>${fixed(t.charges)}</ram:ChargeTotalAmount>`);
  if (doc.allowances.length) o.push(`        <ram:AllowanceTotalAmount>${fixed(t.allowances)}</ram:AllowanceTotalAmount>`);
  o.push(`        <ram:TaxBasisTotalAmount>${fixed(t.taxable)}</ram:TaxBasisTotalAmount>`);
  o.push(`        <ram:TaxTotalAmount currencyID="${esc(cur)}">${fixed(t.tax)}</ram:TaxTotalAmount>`);
  o.push(`        <ram:GrandTotalAmount>${fixed(t.gross)}</ram:GrandTotalAmount>`);
  if (t.prepaid) o.push(`        <ram:TotalPrepaidAmount>${fixed(t.prepaid)}</ram:TotalPrepaidAmount>`);
  o.push(`        <ram:DuePayableAmount>${fixed(t.due)}</ram:DuePayableAmount>`);
  o.push(`      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>`);
  // BT-25 with its date, BT-26 (qdt, declared here so files without a reference are unchanged): France's
  // BR-FR-CO-05 rejects a credit note whose reference has no date (creer-facture-electronique-bench.mjs).
  const refs = [...(doc.original_invoice ? [{ number: doc.original_invoice, date: doc.original_invoice_date }] : []), ...(doc.preceding || [])];
  for (const r of refs) {
    const when = r.date ? `<ram:FormattedIssueDateTime><qdt:DateTimeString xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" format="102">${r.date.replace(/-/g, "")}</qdt:DateTimeString></ram:FormattedIssueDateTime>` : "";
    o.push(`      <ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${esc(r.number)}</ram:IssuerAssignedID>${when}</ram:InvoiceReferencedDocument>`);
  }
  o.push(`    </ram:ApplicableHeaderTradeSettlement>`);
  o.push(`  </rsm:SupplyChainTradeTransaction>`);
  o.push(`</rsm:CrossIndustryInvoice>`);
  return o.join("\n") + "\n";
}

/** Draft -> { ok, errors, warnings, totals, xml, format, filename }. */
export function generateInvoice(draft, { format = "ubl", profile = "xrechnung" } = {}) {
  const built = buildInvoice(draft, { profile });
  const result = { ok: built.ok, errors: built.errors, warnings: built.warnings, format };
  if (format !== "ubl" && format !== "cii") {
    result.ok = false;
    result.errors = [...result.errors, { path: "format", message: 'Format must be "ubl" or "cii".' }];
  }
  if (profile === "hr" && format !== "ubl") {
    result.ok = false;
    result.errors = [...result.errors, { path: "format", message: "HR-CIUS 2025 is published for UBL 2.1 only: pick UBL." }];
  }
  if (!result.ok) return result;
  const t = built.doc.totals;
  result.totals = { net: t.net / 100, tax: t.tax / 100, gross: t.gross / 100, prepaid: t.prepaid / 100, due: t.due / 100 };
  if (built.doc.allowances.length) result.totals.allowances = t.allowances / 100;
  if (built.doc.charges.length) result.totals.charges = t.charges / 100;
  if (built.doc.allowances.length || built.doc.charges.length) result.totals.taxable = t.taxable / 100;
  result.xml = format === "cii" ? toCii(built.doc) : toUbl(built.doc);
  result.filename = `${built.doc.number.replace(/[^\w.-]+/g, "_")}.xml`;
  return result;
}
