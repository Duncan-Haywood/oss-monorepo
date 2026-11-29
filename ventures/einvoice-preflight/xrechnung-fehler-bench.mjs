// XRechnung-Fehler: the creator's example XRechnung (generate.mjs, UBL) with one common mistake put
// in at a time, each checked with the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron.
// It measures what xrechnung-fehler.html says: which BR-DE code (or other code) a given slip
// produces, whether it rejects the file or only warns, and what this tool's own checks add.
//
//   node xrechnung-fehler-bench.mjs     # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in gutschrift-bench.mjs:
//   built-in   the preflight's own rules.
//   official   EN 16931 + KoSIT Schematron, picked by the file's specification identifier (BT-24).
//              Runs only when slimdom and fontoxpath are installed
//              (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// The variants are made by editing the generated XML, because the creator refuses most of these
// mistakes. An observation about generated files, not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);

/** The example invoice as XRechnung 3.0 UBL. */
export function baseFile() {
  const r = generateInvoice(JSON.parse(readFileSync(DRAFT, "utf8")), { format: "ubl", profile: "xrechnung" });
  if (!r.ok) throw new Error("the creator refused the example draft");
  return r.xml;
}

/** Replace exactly one occurrence, so a creator change that moves the text fails loudly. */
function once(xml, from, to) {
  const n = xml.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one ${JSON.stringify(from)}, found ${n}`);
  return xml.replace(from, to);
}
const drop = (re) => (xml) => {
  if (!re.test(xml)) throw new Error(`nothing to drop for ${re}`);
  return xml.replace(re, "");
};
const SELLER_CONTACT = /\s*<cac:Contact>.*?<\/cac:Contact>/s;
const ATTACHMENT = (name) => `<cac:AdditionalDocumentReference><cbc:ID>${name}</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="application/pdf" filename="${name}">JVBERi0xLjQK</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`;

/** [anchor, label (German, as on the page), make]. The anchor is the code the page files it under. */
export const CASES = [
  ["ok", "Beispielrechnung, richtig", (x) => x],
  ["BR-DE-15", "Käuferreferenz (BT-10, bei Behörden die Leitweg-ID) fehlt", drop(/\s*<cbc:BuyerReference>[^<]*<\/cbc:BuyerReference>/)],
  ["BR-DE-2", "Ansprechpartner des Verkäufers fehlt ganz", drop(SELLER_CONTACT)],
  ["BR-DE-6", "Telefonnummer des Ansprechpartners fehlt", drop(/\s*<cbc:Telephone>[^<]*<\/cbc:Telephone>/)],
  ["BR-DE-27", "Telefonnummer „k. A.“ statt einer Nummer", (x) => once(x, "+49 30 123456", "k. A.")],
  ["BR-DE-7", "E-Mail des Ansprechpartners fehlt", drop(/\s*<cbc:ElectronicMail>[^<]*<\/cbc:ElectronicMail>/)],
  ["BR-DE-28", "E-Mail ohne @ („billing(at)muster.example“)", (x) => once(x, "<cbc:ElectronicMail>billing@muster.example", "<cbc:ElectronicMail>billing(at)muster.example")],
  ["BR-DE-4", "Postleitzahl des Verkäufers fehlt", (x) => once(x, "\n        <cbc:PostalZone>10115</cbc:PostalZone>", "")],
  ["BR-DE-9", "Postleitzahl des Käufers fehlt", (x) => once(x, "\n        <cbc:PostalZone>20095</cbc:PostalZone>", "")],
  ["BR-DE-1", "keine Zahlungsangaben (PaymentMeans fehlt)", drop(/\s*<cac:PaymentMeans>.*?<\/cac:PaymentMeans>/s)],
  ["BR-DE-23-a", "SEPA-Überweisung (58) ohne Bankverbindung", drop(/\s*<cac:PayeeFinancialAccount>.*?<\/cac:PayeeFinancialAccount>/s)],
  ["BR-DE-19", "SEPA-Überweisung (58) mit falscher IBAN-Prüfziffer", (x) => once(x, "DE02120300000000202051", "DE03120300000000202051")],
  ["BR-DE-16", "keine USt-IdNr. und keine Steuernummer des Verkäufers", drop(/\s*<cac:PartyTaxScheme>.*?<\/cac:PartyTaxScheme>/s)],
  ["BR-DE-21", "alte Kennung XRechnung 2.3 in BT-24", (x) => once(x, "kosit:xrechnung_3.0<", "kosit:xrechnung_2.3<")],
  ["BR-DE-18", "Skonto ohne zwei Nachkommastellen (#SKONTO#TAGE=10#PROZENT=2#)", (x) => once(x, "<cbc:Note>Payable within 30 days</cbc:Note>", "<cbc:Note>#SKONTO#TAGE=10#PROZENT=2#\n</cbc:Note>")],
  ["BR-DE-TMP-32", "kein Liefer- oder Leistungsdatum, kein Zeitraum", drop(/\s*<cac:Delivery>.*?<\/cac:Delivery>/s)],
  ["BR-DE-17", "Rechnungsart 383 (Belastungsanzeige)", (x) => once(x, "<cbc:InvoiceTypeCode>380<", "<cbc:InvoiceTypeCode>383<")],
  ["BR-DE-26", "korrigierte Rechnung (384) ohne Bezug auf die alte", (x) => once(x, "<cbc:InvoiceTypeCode>380<", "<cbc:InvoiceTypeCode>384<")],
  ["BR-DE-22", "zwei Anhänge mit demselben Dateinamen", (x) => once(x, "  <cac:AccountingSupplierParty>", `  ${ATTACHMENT("stundenzettel.pdf")}\n  ${ATTACHMENT("stundenzettel.pdf")}\n  <cac:AccountingSupplierParty>`)],
  ["BR-TMP-6", "Rechnungsdatum deutsch geschrieben (15.10.2026)", (x) => once(x, "<cbc:IssueDate>2026-10-15<", "<cbc:IssueDate>15.10.2026<")],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)].sort(), other: [...new Set(other)].sort() };
}

async function check(xml) {
  const profile = "xrechnung";
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  return {
    builtin: split(builtin.errors),
    // Findings that carry an official source (CEN or KoSIT), whatever the built-in rules said.
    official: ran ? split(withOfficial.errors.filter((f) => f.source)) : null,
  };
}

/** For each case: its anchor, label and both checks. */
export async function caseTable() {
  const base = baseFile();
  const rows = [];
  for (const [anchor, label, make] of CASES) rows.push({ anchor, label, result: await check(make(base)) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("anchor | case | official | built-in");
  for (const r of await caseTable()) console.log(`${r.anchor} | ${r.label} | ${show(r.result.official)} | ${show(r.result.builtin)}`);
}
