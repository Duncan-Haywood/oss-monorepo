// E-Rechnung empfangen: what a receiving business gets back from the checker for the files that
// actually arrive in an inbox. One invoice from the creator (generate.mjs) as an XRechnung (CII)
// and a ZUGFeRD PDF (facturx-pdf.mjs, profile EN 16931), then the mistakes a sender makes: a PDF
// with no XML, a file cut off in transfer, an amount written with a decimal comma, the buyer
// reference left out, a VAT amount that does not fit its rate, the seller's VAT ID left out, a
// wrong rate computed through consistently, and no delivery date. Each file is checked by the
// preflight's own rules and, when slimdom and fontoxpath are installed, by the official EN 16931
// and XRechnung Schematron. It measures what e-rechnung-empfangen.html says: which of the BMF's
// three kinds of error (format, business rule, content; BMF letter of 15 Oct 2025, Rn. 6a, 6b and
// 35a) a validator can see, and which it cannot.
//
//   node empfang-bench.mjs          # prints the table quoted on the page
//
// The mistakes are made by editing bytes here or by changing the creator's draft. They stand for
// what a sender's software can get wrong and say nothing about any named product. An observation
// about generated files, not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dropAttachment } from "./archiv-bench.mjs";
import { generateFacturX } from "./facturx-pdf.mjs";
import { readFontsSync } from "./facturx-pdf-node.mjs";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const FIXED_DATE = new Date("2026-11-29T09:00:00Z");

export const draft = () => JSON.parse(readFileSync(DRAFT, "utf8"));

/** The creator's XRechnung (CII) for a draft, or a thrown error if the creator refuses it. */
export function xrechnung(d = draft()) {
  const xr = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  if (!xr.ok) throw new Error(`creator refused the XRechnung: ${JSON.stringify(xr.errors)}`);
  return xr.xml;
}

export function zugferd() {
  const zf = generateFacturX(draft(), { profile: "en16931", fonts: readFontsSync(), date: FIXED_DATE });
  if (!zf.ok) throw new Error(`creator refused the ZUGFeRD: ${JSON.stringify(zf.errors)}`);
  return zf.pdf;
}

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** The first half of the file: a download or mail transfer that broke off. */
export const truncate = (xml) => xml.slice(0, Math.floor(xml.length / 2));

/** The header's line total written as German text, 350,00: not an xs:decimal. */
export const decimalComma = (xml) =>
  must(xml, xml.replace("<ram:LineTotalAmount>350.00</ram:LineTotalAmount>\n        <ram:TaxBasisTotalAmount>", "<ram:LineTotalAmount>350,00</ram:LineTotalAmount>\n        <ram:TaxBasisTotalAmount>"), "decimal comma");

/** BT-10 left out: the BMF's own example of a business-rule error with no VAT consequence. */
export const noBuyerReference = (xml) => must(xml, xml.replace(/\s*<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/, ""), "buyer reference");

/** The 19% VAT amount written as 36.00 on a base of 200.00 (should be 38.00), with the totals
 * following it, so the only fault is the BMF's other example: tax that does not fit its rate. */
export function wrongTaxAmount(xml) {
  let out = must(xml, xml.replace("<ram:CalculatedAmount>38.00</ram:CalculatedAmount>", "<ram:CalculatedAmount>36.00</ram:CalculatedAmount>"), "tax amount");
  out = must(out, out.replace('<ram:TaxTotalAmount currencyID="EUR">48.50</ram:TaxTotalAmount>', '<ram:TaxTotalAmount currencyID="EUR">46.50</ram:TaxTotalAmount>'), "tax total");
  out = must(out, out.replace("<ram:GrandTotalAmount>398.50</ram:GrandTotalAmount>", "<ram:GrandTotalAmount>396.50</ram:GrandTotalAmount>"), "grand total");
  return must(out, out.replace("<ram:DuePayableAmount>398.50</ram:DuePayableAmount>", "<ram:DuePayableAmount>396.50</ram:DuePayableAmount>"), "due");
}

/** The seller's VAT ID (BT-31) left out, with no tax number in its place: a § 14 Abs. 4
 * Satz 1 Nr. 2 UStG mandatory item missing. */
export const noSellerVatId = (xml) => must(xml, xml.replace(/\s*<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">[^<]*<\/ram:ID><\/ram:SpecifiedTaxRegistration>/, ""), "seller VAT ID");

/** The handbook (7%) billed at 19% by the creator itself, so every amount fits the wrong rate:
 * the BMF's example of a content error a validation does not report. */
export function wrongRateDraft() {
  const d = draft();
  d.lines[1].tax_percent = 19;
  return d;
}

/** No delivery date (BT-72) and no billing period: § 14 Abs. 4 Satz 1 Nr. 6 UStG asks for the
 * time of supply. */
export function noDeliveryDateDraft() {
  const d = draft();
  delete d.delivery_date;
  return d;
}

/** [page label, file kind, bytes] for each file. Labels are the page's (German). */
export function variants() {
  const xml = xrechnung();
  const pdf = zugferd();
  const x = (s) => Buffer.from(s, "utf8");
  return [
    ["XRechnung, fehlerfrei", "xml", x(xml)],
    ["ZUGFeRD-PDF (EN 16931), fehlerfrei", "pdf", Buffer.from(pdf)],
    ["PDF ohne angehängte XML", "pdf", dropAttachment(pdf)],
    ["XRechnung, beim Download abgeschnitten", "xml", x(truncate(xml))],
    ["XRechnung, Betrag mit Dezimalkomma (350,00)", "xml", x(decimalComma(xml))],
    ["XRechnung ohne Käuferreferenz (BT-10)", "xml", x(noBuyerReference(xml))],
    ["XRechnung, Steuerbetrag passt nicht zum Steuersatz", "xml", x(wrongTaxAmount(xml))],
    ["XRechnung ohne USt-IdNr. des Verkäufers", "xml", x(noSellerVatId(xml))],
    ["XRechnung, falscher Steuersatz (19 statt 7 %), richtig gerechnet", "xml", x(xrechnung(wrongRateDraft()))],
    ["XRechnung ohne Leistungsdatum", "xml", x(xrechnung(noDeliveryDateDraft()))],
  ];
}

const ids = (findings) => [...new Set(findings.filter(isBlocking).map((f) => f.rule))].sort();

async function check(name, bytes) {
  const source = name.endsWith(".pdf") ? new Uint8Array(bytes) : bytes.toString("utf8");
  const profile = name.endsWith(".pdf") ? "" : "xrechnung";
  const out = await preflightDocuments([{ name, source }], { profile });
  if (out.readErrors?.length) return { read: false, blocking: [], official: null, message: String(out.readErrors[0].error) };
  const official = (await preflightDocuments([{ name, source }], { profile, schematron: true })).reports[0];
  const ran = official.schematron && official.schematron !== "unavailable";
  return { read: true, blocking: ids(out.reports[0].errors), official: ran ? ids(official.errors) : null };
}

/** For each received file: does the preflight read it, and which blocking rules fire? */
export async function receiveTable() {
  const out = [];
  for (const [label, kind, bytes] of variants()) {
    out.push({ label, kind, ...(await check(kind === "pdf" ? "rechnung.pdf" : "rechnung.xml", bytes)) });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("file | read as e-invoice | built-in blocking | official blocking");
  for (const r of await receiveTable()) {
    console.log(`${r.label} | ${r.read ? "yes" : `no (${r.message.slice(0, 120)})`} | ${r.blocking.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"}`);
  }
}
