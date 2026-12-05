// E-Rechnung für Steuerberater: a month of one client's received e-invoices, sorted by the BMF's
// kinds of error (bmf-fehlerart.mjs). The ten files of empfang-bench.mjs plus four mistakes that
// split the "business rule" kind: the seller's contact left out and the IBAN left out (XRechnung
// rules, no § 14 Abs. 4 UStG item), the buyer's city left out and the invoice number left blank
// (§ 14 Abs. 4 Satz 1 Nr. 1 and Nr. 4). Each file is classified from the built-in rules alone and,
// when slimdom and fontoxpath are installed, with the official EN 16931 and XRechnung Schematron.
// It measures what e-rechnung-steuerberater.html says.
//
//   node steuerberater-bench.mjs     # prints the table quoted on the page
//
// The mistakes are made by editing bytes here. They stand for what a sender's software can get
// wrong and say nothing about any named product. An observation about generated files, not a legal
// claim; the right-hand classification is our reading of § 14 Abs. 4 UStG, not the BMF's.
import { pathToFileURL } from "node:url";
import { classifyFile } from "./bmf-fehlerart.mjs";
import { variants as receiveVariants, xrechnung } from "./empfang-bench.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** The seller's contact (BG-6) left out: XRechnung asks for it (BR-DE-2), § 14 UStG does not. */
export const noSellerContact = (xml) => must(xml, xml.replace(/\s*<ram:DefinedTradeContact>[\s\S]*?<\/ram:DefinedTradeContact>/, ""), "seller contact");

/** The IBAN (BT-84) left out of a credit-transfer payment: XRechnung asks for it, § 14 UStG does not. */
export const noIban = (xml) => must(xml, xml.replace(/\s*<ram:PayeePartyCreditorFinancialAccount>[\s\S]*?<\/ram:PayeePartyCreditorFinancialAccount>/, ""), "IBAN");

/** The buyer's city (BT-52) left out: part of the buyer's full address, § 14 Abs. 4 Satz 1 Nr. 1. */
export const noBuyerCity = (xml) => must(xml, xml.replace("<ram:CityName>Hamburg</ram:CityName>", ""), "buyer city");

/** The invoice number (BT-1) blank: § 14 Abs. 4 Satz 1 Nr. 4. */
export const blankInvoiceNumber = (xml) => must(xml, xml.replace("<ram:ID>RE-2026-001</ram:ID>\n    <ram:TypeCode>", "<ram:ID></ram:ID>\n    <ram:TypeCode>"), "invoice number");

/** [page label, file kind, bytes] for each file, in the page's order. */
export function variants() {
  const xml = xrechnung();
  const x = (s) => Buffer.from(s, "utf8");
  return [
    ...receiveVariants(),
    ["XRechnung ohne Kontakt des Verkäufers", "xml", x(noSellerContact(xml))],
    ["XRechnung ohne IBAN bei Überweisung", "xml", x(noIban(xml))],
    ["XRechnung ohne Ort des Käufers", "xml", x(noBuyerCity(xml))],
    ["XRechnung mit leerer Rechnungsnummer", "xml", x(blankInvoiceNumber(xml))],
  ];
}

/** For each file: the kind from the built-in rules and, when they can run, with the official ones. */
export async function sortTable() {
  const out = [];
  for (const [label, kind, bytes] of variants()) {
    const name = kind === "pdf" ? "rechnung.pdf" : "rechnung.xml";
    const source = kind === "pdf" ? new Uint8Array(bytes) : bytes.toString("utf8");
    const builtin = await classifyFile(name, source);
    const official = await classifyFile(name, source, { schematron: true });
    // A file that is not read never reaches the official rules: its kind is the same either way.
    out.push({ label, builtin, official: official.official === false ? null : official });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const r of await sortTable()) {
    const show = (c) => (c ? `${c.kind}${c.reason && c.kind === "pflichtangabe" ? ` (${c.reason})` : ""} [${c.rules.join(", ")}]` : "n/a");
    console.log(`${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
  }
}

/** A kind as the page's table cell says it (German). */
export const cellDe = (c) => {
  if (!c) return "–";
  if (c.kind === "pflichtangabe") return `Pflichtangabe (${c.reason})`;
  return { format: "Formatfehler", unbeachtlich: "unbeachtlich", unklar: "nicht eingeordnet", ok: "ohne Befund" }[c.kind];
};
