// E-Rechnung mit SEPA-Lastschrift: one valid XRechnung (CII) for a monthly maintenance contract the
// seller collects by SEPA direct debit (payment means 59, BG-19), built by the creator, then the
// ways billing software writes a direct-debit invoice wrong: the mandate reference, the creditor
// identifier (Gläubiger-ID) or the customer's IBAN left out, the code 59 with no direct-debit
// details at all, the seller's own IBAN written beside the debit, one wrong digit in the
// creditor identifier, a typo in the customer's IBAN, and the debit announced only in the payment
// terms text under a credit-transfer code.
// Each file is checked by the preflight's own rules and, when slimdom and fontoxpath are installed,
// by the official EN 16931 and XRechnung Schematron.
// It measures what e-rechnung-lastschrift.html says: which of these a validator refuses, warns on,
// or lets through.
//
//   npm i --no-save slimdom fontoxpath   # the official rules (optional)
//   node lastschrift-bench.mjs           # prints the table quoted on the page
//
// The companies, mandate and amounts are invented; the creditor identifier DE98ZZZ09999999999 is
// the Bundesbank's published test number and the IBANs are the usual test IBANs. An observation
// about generated files, not a legal or banking claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { ruleLink } from "./pflichtangaben-bench.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

export const CREDITOR_ID = "DE98ZZZ09999999999";
/** The creditor identifier with its last digit mistyped (9 → 0), as when it is copied by hand. */
export const CREDITOR_ID_TYPO = "DE98ZZZ09999999990";
export const CUSTOMER_IBAN = "DE89370400440532013000";
/** The customer's IBAN with one digit wrong, as when it is typed from a paper mandate. */
export const CUSTOMER_IBAN_TYPO = "DE89370400440532013001";
export const SELLER_IBAN = "DE02120300000000202051";

/** A monthly heating maintenance contract, collected by SEPA core direct debit. */
export function debitDraft() {
  return {
    number: "WV-2027-0112",
    issue_date: "2027-01-05",
    due_date: "2027-01-15",
    period: { start: "2027-01-01", end: "2027-01-31" },
    currency: "EUR",
    buyer_reference: "Wartungsvertrag 4711",
    terms: "Der Betrag wird am 15.01.2027 per SEPA-Lastschrift eingezogen.",
    seller: {
      name: "Muster Haustechnik GmbH", street: "Industriestraße 12", postal_code: "70565", city: "Stuttgart", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@haustechnik.example" },
      contact: { name: "Buchhaltung", phone: "+49 711 123456", email: "rechnung@haustechnik.example" },
    },
    buyer: {
      name: "Bäckerei Beispiel GmbH", street: "Marktplatz 3", postal_code: "70173", city: "Stuttgart", country: "DE",
      endpoint: { scheme: "EM", id: "buchhaltung@baeckerei.example" },
    },
    payment: { means: "59", mandate_reference: "WV4711-2025-01", creditor_id: CREDITOR_ID, debited_iban: CUSTOMER_IBAN },
    lines: [
      { description: "Wartungspauschale Heizungsanlage, Monat Januar", quantity: 1, unit: "month", unit_price: 89, tax_percent: 19 },
    ],
  };
}

/** The creator's XRechnung (CII) for a draft, or a thrown error if the creator refuses it. */
export function debitXml(d = debitDraft()) {
  const r = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  if (!r.ok) throw new Error(`creator refused the direct-debit invoice: ${JSON.stringify(r.errors)}`);
  return r.xml;
}

/** BT-89, the mandate reference, left out. */
export const noMandate = (xml) => must(xml, xml.replace(/\s*<ram:DirectDebitMandateID>[^<]*<\/ram:DirectDebitMandateID>/, ""), "mandate");
/** BT-90, the creditor identifier, left out. */
export const noCreditor = (xml) => must(xml, xml.replace(/\s*<ram:CreditorReferenceID>[^<]*<\/ram:CreditorReferenceID>/, ""), "creditor id");
/** BT-91, the customer's IBAN, left out. */
export const noDebited = (xml) => must(xml, xml.replace(/\s*<ram:PayerPartyDebtorFinancialAccount>.*?<\/ram:PayerPartyDebtorFinancialAccount>/, ""), "debited account");
/** The seller's own account (BG-17) written beside the debit, as a template with a fixed bank line does. */
export const withPayeeAccount = (xml) => must(xml, xml.replace(
  "</ram:PayerPartyDebtorFinancialAccount>",
  `</ram:PayerPartyDebtorFinancialAccount>\n        <ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${SELLER_IBAN}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount>`,
), "payee account");
const swap = (from, to) => (xml) => must(xml, xml.split(from).join(to), `${from} -> ${to}`);

/** [page label, XML] in the page's order. */
export function variants() {
  const base = debitXml();
  const d = debitDraft;
  // Code 58 (SEPA credit transfer) with the seller's IBAN and the debit only in the terms text.
  const textOnly = debitXml({ ...d(), payment: { iban: SELLER_IBAN, bic: "BYLADEM1001" } });
  return [
    ["Lastschrift (Code 59) mit Mandatsreferenz, Gläubiger-ID und Kunden-IBAN", base],
    ["Mandatsreferenz fehlt (BT-89)", noMandate(base)],
    ["Gläubiger-ID fehlt (BT-90)", noCreditor(base)],
    ["IBAN des Kunden fehlt (BT-91)", noDebited(base)],
    ["nur Code 59, keine Lastschriftangaben", noMandate(noCreditor(noDebited(base)))],
    ["eigene IBAN zusätzlich angegeben (Überweisungskonto neben der Lastschrift)", withPayeeAccount(base)],
    ["Gläubiger-ID mit einer falschen Ziffer", swap(CREDITOR_ID, CREDITOR_ID_TYPO)(base)],
    ["IBAN des Kunden mit Tippfehler", swap(CUSTOMER_IBAN, CUSTOMER_IBAN_TYPO)(base)],
    ["Lastschrift nur im Zahlungstext, Code 58 mit eigener IBAN", textOnly],
  ];
}

const sorted = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** For each file: read or not, built-in blocking rules, built-in warnings, and official rules beyond
 * the built-in ones, blocking and notes (null when the official rules cannot run here). */
export async function debitTable() {
  const out = [];
  for (const [label, xml] of variants()) {
    const base = await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung" });
    if (base.readErrors?.length) {
      out.push({ label, read: false, message: String(base.readErrors[0].error), blocking: [], warnings: [], official: null, officialNotes: null });
      continue;
    }
    const errors = base.reports[0].errors;
    const full = (await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung", schematron: true })).reports[0];
    const ran = full.schematron && full.schematron !== "unavailable";
    out.push({
      label,
      read: true,
      blocking: sorted(errors.filter(isBlocking)),
      warnings: sorted(errors.filter((f) => !isBlocking(f))),
      official: ran ? sorted(full.errors.filter(isBlocking)).filter((id) => !errors.some((f) => f.rule === id)) : null,
      officialNotes: ran ? sorted(full.errors.filter((f) => !isBlocking(f))).filter((id) => !errors.some((f) => f.rule === id)) : null,
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("file | built-in blocking | built-in warnings | official blocking (beyond built-in) | official notes");
  for (const r of await debitTable()) {
    if (!r.read) { console.log(`${r.label} | not read: ${r.message.slice(0, 160)}`); continue; }
    console.log(`${r.label} | ${r.blocking.join(", ") || "none"} | ${r.warnings.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.officialNotes === null ? "n/a" : r.officialNotes.join(", ") || "none"}`);
  }
}

/** The built-in column of a row (German). */
export const builtinCell = (r) =>
  [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";

/** One table row of e-rechnung-lastschrift.html for a measured result (German cells). */
export function rowHtml(r, exists) {
  const link = (ids) => ids.map((id) => ruleLink(id, exists)).join(", ");
  const parts = [];
  if (r.official?.length) parts.push(`abgewiesen: ${link(r.official)}`);
  if (r.officialNotes?.length) parts.push(`nur Hinweis: ${link(r.officialNotes)}`);
  // No official rule reports an INV-* id, so an empty column means the official rules said nothing.
  const official = r.official === null ? "–" : parts.join("; ") || "keine Meldung";
  return `<tr><td>${r.label}</td><td>${builtinCell(r)}</td><td>${official}</td></tr>`;
}
