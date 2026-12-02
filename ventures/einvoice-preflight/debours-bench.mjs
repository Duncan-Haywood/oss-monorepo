// Débours sur une facture électronique: a French invoice for fees at 20 % plus an amount the
// seller paid in the customer's name and on their behalf (frais de greffe), written by the creator
// with the France profile, then the débours line coded one way at a time: at 20 %, as exempt (E)
// with and without the VATEX-EU-79-C code, as not subject to VAT (O) beside the fees, at 0 % (Z),
// as a document-level charge, left out of the lines, and on a separate invoice of its own. It
// measures what debours-facture-electronique.html says: which codings the official rules reject,
// which only this tool's own checks catch, and which pass every rule.
//
//   npm i --no-save slimdom fontoxpath     # the official rules
//   node debours-bench.mjs                 # prints the table quoted on the page
//
// Two checks per file, as in avoir-bench.mjs:
//   built-in   the preflight's own rules with profile "france". Always runs.
//   official   the published EN 16931 (CEN) Schematron and the FNFE-MPE BR-FR rules, run in the
//              plain-JS route. Only when slimdom and fontoxpath are installed; otherwise null.
//
// All files are CII, the XML inside a Factur-X PDF. The creator refuses an O line beside other
// categories and a payable amount that is not the total, so those two cases are made by editing
// the generated XML. An observation about generated files, not a legal claim: whether an amount is
// a débours (excluded from the VAT base) or a cost re-invoiced with VAT is for the seller and their
// expert-comptable, and the Schematron is not a plateforme agréée's acceptance.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { draftFor } from "./create-examples-fr.mjs";

export const FEES = 950;
export const DEBOURS = 45.59;
const FEES_LINE = { description: "Honoraires, constitution de société", quantity: 1, unit: "C62", unit_price: FEES, tax_percent: 20 };
const DEBOURS_LINE = { description: "Frais de greffe payés au nom et pour le compte du client", quantity: 1, unit: "C62", unit_price: DEBOURS };
const E79C = { tax_percent: 0, tax_category: "E", tax_reason: "Débours", tax_reason_code: "VATEX-EU-79-C" };

/** The services example with the fees line and the débours coded by `debours` (null: no débours line). */
function draft(debours, { charge = null, linesOnly = null } = {}) {
  const d = draftFor("services");
  d.number = "F-2026-0512";
  d.lines = linesOnly || [{ ...FEES_LINE, tax_category: "", tax_reason: "" }];
  if (debours) d.lines.push({ ...DEBOURS_LINE, tax_category: "", tax_reason: "", ...debours });
  if (charge) d.charges = [charge];
  return d;
}

function make(d) {
  const r = generateInvoice(d, { format: "cii", profile: "france" });
  if (!r.ok) throw new Error(`the creator refused a draft: ${JSON.stringify(r.errors)}`);
  return r.xml;
}

/** Every E category code (only the débours carries E) made O, with the VATEX code dropped and
 *  no rate on the O line (BR-O-05 forbids one; the breakdown row keeps its 0). */
const eToO = (xml) => xml
  .replace(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>(?:(?!<\/ram:ApplicableTradeTax>).)*?<ram:CategoryCode>)E(<\/ram:CategoryCode>)\s*<ram:RateApplicablePercent>[^<]*<\/ram:RateApplicablePercent>/gs, "$1O$2")
  .replaceAll("<ram:CategoryCode>E</ram:CategoryCode>", "<ram:CategoryCode>O</ram:CategoryCode>")
  .replace(/ *<ram:ExemptionReasonCode>VATEX-EU-79-C<\/ram:ExemptionReasonCode>\n?/g, "");
/** The amount due raised by the débours, with no line, charge or total for it. */
const addToDue = (xml) => xml.replace(/(<ram:DuePayableAmount>)([\d.]+)(<)/, (_, a, v, b) => `${a}${(Number(v) + DEBOURS).toFixed(2)}${b}`);
/** The seller's and buyer's VAT numbers (BT-31, BT-48) taken out. */
const dropVatIds = (xml) => xml.replace(/ *<ram:SpecifiedTaxRegistration>\s*<ram:ID schemeID="VA">[^<]*<\/ram:ID>\s*<\/ram:SpecifiedTaxRegistration>\n?/g, "");

/** The débours alone on a separate invoice, written as E + VATEX-EU-79-C (the creator refuses O
 *  for a seller with a VAT number, see the page) and then made O by editing. */
function separate() {
  const d = draft(null, { linesOnly: [{ ...DEBOURS_LINE, ...E79C }] });
  d.number = "F-2026-0513";
  delete d.vat_on_debits;
  return make(d);
}

/** One case at a time: [label, make]. Labels are the page's (French). */
export const CASES = [
  ["Honoraires seuls, sans débours", () => make(draft(null))],
  ["Débours en ligne à 20 % (S), comme les honoraires", () => make(draft({ tax_percent: 20 }))],
  ["Débours en ligne exonérée (E), motif « Débours » et code VATEX-EU-79-C", () => make(draft(E79C))],
  ["Débours en ligne exonérée (E), motif « Débours » sans code", () => make(draft({ tax_percent: 0, tax_category: "E", tax_reason: "Débours" }))],
  ["Débours en ligne hors champ (O) à côté des honoraires", () => eToO(make(draft(E79C)))],
  ["Débours en ligne à 0 % (Z)", () => make(draft({ tax_percent: 0, tax_category: "Z" }))],
  ["Débours en frais de pied de facture (charge E, VATEX-EU-79-C)", () => make(draft(null, { charge: { reason: "Débours : frais de greffe", amount: DEBOURS, ...E79C } }))],
  ["Débours ajoutés au net à payer, sans ligne", () => addToDue(make(draft(null)))],
  ["Débours sur une facture à part, exonérée (E), code VATEX-EU-79-C", () => separate()],
  ["Débours sur une facture à part, hors champ (O), avec les numéros de TVA", () => eToO(separate())],
  ["Débours sur une facture à part, hors champ (O), sans numéros de TVA", () => dropVatIds(eToO(separate()))],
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

const TAX = /<ram:ApplicableHeaderTradeSettlement>.*<ram:TaxTotalAmount[^>]*>([^<]+)</s;
const DUE = /<ram:DuePayableAmount>([^<]+)</;
const CATS = (xml) => [...new Set([...xml.matchAll(/<ram:CategoryCode>([A-Z]+)</g)].map((m) => m[1]))].sort();

/** For each case: the VAT categories in the file, the VAT total, the amount due and both checks. */
export async function caseTable() {
  const rows = [];
  for (const [label, build] of CASES) {
    const xml = build();
    rows.push({ label, xml, categories: CATS(xml), tax: TAX.exec(xml)[1], due: DUE.exec(xml)[1], result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "aucune" : "n/a");
  console.log("case | categories | VAT | due | built-in | official");
  for (const r of await caseTable()) {
    console.log(`${r.label} | ${r.categories.join("+")} | ${r.tax} | ${r.due} | ${show(r.result.builtin)} | ${show(r.result.official)}`);
  }
}
