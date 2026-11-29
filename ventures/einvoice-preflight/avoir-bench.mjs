// Avoir, facture rectificative, annulation: the French credit-note example of
// creer-facture-electronique.html (create-examples-fr.mjs, "avoir") written by the creator with the
// France profile, as an invoice and as a credit note, then one common mistake with the type code
// (BT-3), the reference to the corrected invoice (BT-25, BT-26) or the sign of the amounts, put in
// at a time. It measures what avoir-facture-electronique.html says: which of these the official
// rules catch, which only this tool's own checks catch, and which nothing catches.
//
//   npm i --no-save slimdom fontoxpath     # the official rules
//   node avoir-bench.mjs                   # prints the table quoted on the page
//
// Two checks per file, as in creer-facture-electronique-bench.mjs:
//   built-in   the preflight's own rules with profile "france". Always runs.
//   official   the published EN 16931 (CEN) Schematron and the FNFE-MPE BR-FR rules, run in the
//              plain-JS route. Only when slimdom and fontoxpath are installed; otherwise null.
//
// Most cases are CII, the XML inside a Factur-X PDF, which is what most French invoicing tools
// send; the last three are UBL, where an invoice and a credit note are different file types. The
// variants are made by editing the generated XML, because the creator writes only 380 and 381 and
// refuses negative prices. An observation about generated files, not a legal claim: the
// Schematron is not a plateforme agréée's acceptance, and neither says whether a credit note is
// the right correction for a real sale.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { draftFor } from "./create-examples-fr.mjs";

export const ORIGINAL = "F-2026-0101";
export const ORIGINAL_DATE = "20261102";

/** The example credit note (381) and the same line as an invoice (380), in CII and UBL. */
export function baseFiles() {
  const out = {};
  for (const format of ["cii", "ubl"]) {
    const inv = draftFor("avoir");
    inv.document_type = "invoice";
    inv.number = "F-2026-0450";
    inv.original_invoice = "";
    inv.original_invoice_date = "";
    inv.terms = "Paiement à 30 jours";
    const a = generateInvoice(inv, { format, profile: "france" });
    const c = generateInvoice(draftFor("avoir"), { format, profile: "france" });
    if (!a.ok || !c.ok) throw new Error(`the creator refused the example draft (${format})`);
    out[format] = { invoice: a.xml, credit: c.xml };
  }
  return out;
}

const CII_AMOUNTS = "BilledQuantity|LineTotalAmount|BasisAmount|CalculatedAmount|TaxBasisTotalAmount|TaxTotalAmount|GrandTotalAmount|DuePayableAmount";
const UBL_AMOUNTS = "InvoicedQuantity|CreditedQuantity|LineExtensionAmount|TaxableAmount|TaxAmount|TaxExclusiveAmount|TaxInclusiveAmount|PayableAmount";
/** Every quantity and amount made negative; net prices stay positive (BR-27 forbids negative). */
export const negate = (xml) => xml.replace(new RegExp(`(<(?:ram|cbc):(?:${CII_AMOUNTS}|${UBL_AMOUNTS})(?: [^>]*)?>)(?!-)`, "g"), "$1-");
/** The document type code BT-3: the first <ram:TypeCode> (ExchangedDocument) or UBL's own element. */
const typeCode = (xml, code) => xml
  .replace(/(<rsm:ExchangedDocument>.*?<ram:TypeCode>)\d+(<)/s, `$1${code}$2`)
  .replace(/(<cbc:(?:Invoice|CreditNote)TypeCode>)\d+(<)/, `$1${code}$2`);
const dropReference = (xml) => xml.replace(/ *<ram:InvoiceReferencedDocument>.*?<\/ram:InvoiceReferencedDocument>\n?/s, "");
const dropReferenceDate = (xml) => xml.replace(/<ram:FormattedIssueDateTime>.*?<\/ram:FormattedIssueDateTime>/s, "");
const addReference = (xml) => xml.replace(
  "    </ram:ApplicableHeaderTradeSettlement>",
  `      <ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${ORIGINAL}</ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" format="102">${ORIGINAL_DATE}</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>\n    </ram:ApplicableHeaderTradeSettlement>`,
);

/** One case at a time: [label, format, make]. Labels are the page's (French). */
export const CASES = [
  ["Facture (380), correcte", "cii", (f) => f.invoice],
  ["Avoir (381) avec le numéro et la date de la facture d'origine, correct", "cii", (f) => f.credit],
  ["Avoir (381) sans référence à la facture d'origine (BT-25 absent)", "cii", (f) => dropReference(f.credit)],
  ["Avoir (381) avec le numéro mais sans la date de la facture d'origine (BT-26 absente)", "cii", (f) => dropReferenceDate(f.credit)],
  ["Avoir (381) aux montants négatifs (double négatif)", "cii", (f) => negate(f.credit)],
  ["Annulation par une facture (380) aux montants négatifs, avec référence", "cii", (f) => addReference(negate(f.invoice))],
  ["Annulation par une facture (380) aux montants négatifs, sans référence", "cii", (f) => negate(f.invoice)],
  ["Facture rectificative (384) sans référence", "cii", (f) => typeCode(f.invoice, "384")],
  ["Facture rectificative (384) avec référence", "cii", (f) => addReference(typeCode(f.invoice, "384"))],
  ["Avoir d'autofacturation (261), émis par le client, avec référence", "cii", (f) => typeCode(f.credit, "261")],
  ["Note de débit (383)", "cii", (f) => typeCode(f.invoice, "383")],
  ["Avoir en UBL (fichier CreditNote, 381), correct", "ubl", (f) => f.credit],
  ["Fichier CreditNote en UBL avec le code 380", "ubl", (f) => typeCode(f.credit, "380")],
  ["Fichier Invoice en UBL avec le code 381", "ubl", (f) => typeCode(f.invoice, "381")],
];

function split(findings) {
  return {
    blocking: [...new Set(findings.filter(isBlocking).map((f) => f.rule))],
    other: [...new Set(findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`))],
  };
}

async function check(source) {
  const profile = "france";
  const builtin = (await preflightDocuments([{ name: "x.xml", source }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron === "ok";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

const CODE = /<(?:rsm:ExchangedDocument>.*?<ram:TypeCode|cbc:(?:Invoice|CreditNote)TypeCode)>(\d+)</s;
const PAYABLE = /<(?:ram:DuePayableAmount|cbc:PayableAmount)[^>]*>([^<]+)</;

/** For each case: format, type code, whether BT-25 and BT-26 are there, the amount due, both checks. */
export async function caseTable() {
  const files = baseFiles();
  const rows = [];
  for (const [label, format, make] of CASES) {
    const xml = make(files[format]);
    rows.push({
      label,
      format,
      code: CODE.exec(xml)[1],
      reference: xml.includes("<ram:InvoiceReferencedDocument>") || xml.includes("<cac:BillingReference>"),
      referenceDate: /<ram:InvoiceReferencedDocument>.*?FormattedIssueDateTime/s.test(xml) || /<cac:InvoiceDocumentReference>.*?<cbc:IssueDate>/s.test(xml),
      payable: PAYABLE.exec(xml)[1],
      result: await check(xml),
    });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "aucune" : "n/a");
  console.log("case | format | BT-3 | BT-25 | BT-26 | payable | built-in | official");
  for (const r of await caseTable()) {
    console.log(`${r.label} | ${r.format} | ${r.code} | ${r.reference} | ${r.referenceDate} | ${r.payable} | ${show(r.result.builtin)} | ${show(r.result.official)}`);
  }
}
