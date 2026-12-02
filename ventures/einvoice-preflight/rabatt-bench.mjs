// Rabatt (Nachlass) und Zuschlag in XRechnung: the creator's example invoice (generate.mjs) with a
// 20.00 EUR document-level discount on the 19 % line, then written one wrong or right way at a
// time, in UBL and CII. It measures which forms the checker's own rules flag, which the official
// KoSIT rules flag, and which pass both although the numbers are wrong.
//
//   node rabatt-bench.mjs          # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about generated files, not a legal validity claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const base = () => {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.allowances = [{ reason: "Rabatt", amount: 20, tax_percent: 19 }];
  return d;
};

// Small, exact text edits; each throws if its anchor is missing, so a creator change cannot make a
// variant silently test nothing.
const sub = (xml, from, to) => {
  if (!xml.includes(from)) throw new Error(`rabatt-bench: anchor not found: ${from}`);
  return xml.replace(from, to);
};
const cut = (xml, re) => {
  if (!re.test(xml)) throw new Error(`rabatt-bench: block not found: ${re}`);
  return xml.replace(re, "");
};
const UBL_AC = /<cac:AllowanceCharge>[\s\S]*?<\/cac:AllowanceCharge>/;
const CII_AC = /<ram:SpecifiedTradeAllowanceCharge>[\s\S]*?<\/ram:SpecifiedTradeAllowanceCharge>/;
const inUbl = (xml, f) => xml.replace(UBL_AC, (b) => f(b));
const inCii = (xml, f) => xml.replace(CII_AC, (b) => f(b));
const R_UBL = "<cbc:AllowanceChargeReason>Rabatt</cbc:AllowanceChargeReason>";
const R_CII = "<ram:Reason>Rabatt</ram:Reason>";
const A_UBL = '<cbc:Amount currencyID="EUR">20.00</cbc:Amount>';
const A_CII = "<ram:ActualAmount>20.00</ram:ActualAmount>";

/**
 * [label, { draft?(d), ubl?(xml), cii?(xml) }]. The first four are correct. A draft edit changes
 * the creator's input; a ubl/cii edit changes the creator's file afterwards, byte for byte.
 */
export const VARIANTS = [
  ["richtig: Nachlass mit Text, 19 %", {}],
  ["richtig: Code 95, Prozent und Basis", {
    ubl: (x) => inUbl(x, (b) => sub(sub(b, R_UBL, `<cbc:AllowanceChargeReasonCode>95</cbc:AllowanceChargeReasonCode>\n    ${R_UBL}\n    <cbc:MultiplierFactorNumeric>10</cbc:MultiplierFactorNumeric>`), A_UBL, `${A_UBL}\n    <cbc:BaseAmount currencyID="EUR">200.00</cbc:BaseAmount>`)),
    cii: (x) => inCii(x, (b) => sub(b, `${A_CII}\n        ${R_CII}`, `<ram:CalculationPercent>10</ram:CalculationPercent>\n        <ram:BasisAmount>200.00</ram:BasisAmount>\n        ${A_CII}\n        <ram:ReasonCode>95</ram:ReasonCode>\n        ${R_CII}`)),
  }],
  ["richtig: nur Code 95, ohne Text", {
    ubl: (x) => inUbl(x, (b) => sub(b, R_UBL, "<cbc:AllowanceChargeReasonCode>95</cbc:AllowanceChargeReasonCode>")),
    cii: (x) => inCii(x, (b) => sub(b, R_CII, "<ram:ReasonCode>95</ram:ReasonCode>")),
  }],
  ["richtig: dazu Versandkosten als Zuschlag", { draft: (d) => { d.charges = [{ reason: "Versand", amount: 9.9, tax_percent: 19 }]; } }],
  ["ohne Text und ohne Code", {
    ubl: (x) => inUbl(x, (b) => sub(b, `\n    ${R_UBL}`, "")),
    cii: (x) => inCii(x, (b) => sub(b, `\n        ${R_CII}`, "")),
  }],
  ["Text im Code-Feld", {
    ubl: (x) => inUbl(x, (b) => sub(b, R_UBL, "<cbc:AllowanceChargeReasonCode>Rabatt</cbc:AllowanceChargeReasonCode>")),
    cii: (x) => inCii(x, (b) => sub(b, R_CII, "<ram:ReasonCode>Rabatt</ram:ReasonCode>")),
  }],
  ["ohne Steuerkategorie", {
    ubl: (x) => inUbl(x, (b) => cut(b, /\n\s*<cac:TaxCategory>[\s\S]*?<\/cac:TaxCategory>/)),
    cii: (x) => inCii(x, (b) => cut(b, /\n\s*<ram:CategoryTradeTax>[\s\S]*?<\/ram:CategoryTradeTax>/)),
  }],
  ["Prozent passt nicht zum Betrag (15 % von 200, Betrag 20)", {
    ubl: (x) => inUbl(x, (b) => sub(sub(b, R_UBL, `${R_UBL}\n    <cbc:MultiplierFactorNumeric>15</cbc:MultiplierFactorNumeric>`), A_UBL, `${A_UBL}\n    <cbc:BaseAmount currencyID="EUR">200.00</cbc:BaseAmount>`)),
    cii: (x) => inCii(x, (b) => sub(b, A_CII, `<ram:CalculationPercent>15</ram:CalculationPercent>\n        <ram:BasisAmount>200.00</ram:BasisAmount>\n        ${A_CII}`)),
  }],
  ["Summe der Nachlässe fehlt", {
    ubl: (x) => cut(x, /\n\s*<cbc:AllowanceTotalAmount[^>]*>20\.00<\/cbc:AllowanceTotalAmount>/),
    cii: (x) => cut(x, /\n\s*<ram:AllowanceTotalAmount>20\.00<\/ram:AllowanceTotalAmount>/),
  }],
  ["Nettosumme nicht gekürzt (350 statt 330)", {
    ubl: (x) => sub(x, '<cbc:TaxExclusiveAmount currencyID="EUR">330.00', '<cbc:TaxExclusiveAmount currencyID="EUR">350.00'),
    cii: (x) => sub(x, "<ram:TaxBasisTotalAmount>330.00", "<ram:TaxBasisTotalAmount>350.00"),
  }],
  ["USt-Aufschlüsselung nicht gekürzt (200 statt 180)", {
    ubl: (x) => sub(x, '<cbc:TaxableAmount currencyID="EUR">180.00', '<cbc:TaxableAmount currencyID="EUR">200.00'),
    cii: (x) => sub(x, "<ram:BasisAmount>180.00", "<ram:BasisAmount>200.00"),
  }],
  ["Nachlass mit 7 % statt 19 %", {
    ubl: (x) => inUbl(x, (b) => sub(b, "<cbc:Percent>19</cbc:Percent>", "<cbc:Percent>7</cbc:Percent>")),
    cii: (x) => inCii(x, (b) => sub(b, "<ram:RateApplicablePercent>19</ram:RateApplicablePercent>", "<ram:RateApplicablePercent>7</ram:RateApplicablePercent>")),
  }],
  ["als eigene Position, Menge −1", { draft: (d) => { d.allowances = []; d.lines.push({ description: "Rabatt", quantity: -1, unit: "pieces", unit_price: 20, tax_percent: 19 }); } }],
  ["als eigene Position, Preis −20", {
    draft: (d) => { d.allowances = []; d.lines.push({ description: "Rabatt", quantity: -1, unit: "pieces", unit_price: 20, tax_percent: 19 }); },
    ubl: (x) => sub(sub(x, 'unitCode="C62">-1<', 'unitCode="C62">1<'), '<cbc:PriceAmount currencyID="EUR">20</cbc:PriceAmount>', '<cbc:PriceAmount currencyID="EUR">-20</cbc:PriceAmount>'),
    cii: (x) => sub(sub(x, 'unitCode="C62">-1<', 'unitCode="C62">1<'), "<ram:ChargeAmount>20</ram:ChargeAmount>", "<ram:ChargeAmount>-20</ram:ChargeAmount>"),
  }],
];

const ids = (report) => report.errors.map((f) => (isBlocking(f) ? f.rule : `${f.rule} (${f.severity})`));

async function check(xml, schematron) {
  const report = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile: "xrechnung", schematron })).reports[0];
  if (schematron && (!report.schematron || report.schematron === "unavailable")) return null;
  return ids(report);
}

/** The variant's file in one syntax, or a string saying why the creator refused its draft. */
export function variantXml(edit, format) {
  const d = base();
  if (edit.draft) edit.draft(d);
  const made = generateInvoice(d, { format, profile: "xrechnung" });
  if (!made.ok) return { refused: made.errors.map((e) => e.message ?? String(e)).join("; ") };
  return { xml: edit[format] ? edit[format](made.xml) : made.xml };
}

/**
 * The page's two cells for one measured row: [official rules only, this checker's own rules], each
 * "keine Meldung" or "abgewiesen: A, B" with rule ids de-duplicated and sorted. The official cell
 * leaves out what the checker already says, as the page's columns do.
 */
export function pageCells(row) {
  const uniq = (a) => [...new Set(a)].sort();
  const builtin = uniq(row.builtin);
  const official = row.official === null ? null : uniq(row.official.filter((id) => !builtin.includes(id)));
  const cell = (a) => (a === null ? "n/a" : a.length === 0 ? "keine Meldung" : `abgewiesen: ${a.join(", ")}`);
  return [cell(official), cell(builtin)];
}

/** For each variant and syntax: the checker's own findings, and with the official rules added. */
export async function rabattTable({ schematron = true } = {}) {
  const rows = [];
  for (const format of ["ubl", "cii"]) {
    for (const [label, edit] of VARIANTS) {
      const v = variantXml(edit, format);
      if (v.refused) { rows.push({ format, label, refused: v.refused }); continue; }
      rows.push({ format, label, builtin: await check(v.xml, false), official: schematron ? await check(v.xml, true) : null });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : c.join(", ") || "keine");
  console.log("syntax | variant | built-in | built-in + official");
  for (const r of await rabattTable()) console.log(r.refused ? `${r.format} | ${r.label} | creator refused: ${r.refused}` : `${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}
