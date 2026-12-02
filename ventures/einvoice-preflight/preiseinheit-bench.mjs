// Preiseinheit (Basismenge, BT-149/BT-150) in XRechnung: the creator's example invoice
// (generate.mjs) with its second line turned into 400 screws at 12,50 EUR per 100, then written
// one wrong or right way at a time, in UBL and CII. It measures which forms the checker's own
// rules flag, which the official KoSIT rules flag, and which pass both although the line's
// numbers do not add up.
//
//   node preiseinheit-bench.mjs    # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about generated files, not a legal validity claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
/** 400 screws at 0.125 EUR each: net 50.00 at 7 %. The creator writes no base quantity. */
const base = () => {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.lines[1] = { description: "Schrauben M8", quantity: 400, unit: "pieces", unit_price: 0.125, tax_percent: 7 };
  return d;
};

// Small, exact text edits; each throws if its anchor is missing, so a creator change cannot make a
// variant silently test nothing.
const sub = (xml, from, to) => {
  if (!xml.includes(from)) throw new Error(`preiseinheit-bench: anchor not found: ${from}`);
  return xml.replace(from, to);
};
const P_UBL = '<cbc:PriceAmount currencyID="EUR">0.125</cbc:PriceAmount>';
const P_CII = "<ram:ChargeAmount>0.125</ram:ChargeAmount>";
const N_UBL = '<cbc:LineExtensionAmount currencyID="EUR">50.00</cbc:LineExtensionAmount>';
const N_CII = "<ram:LineTotalAmount>50.00</ram:LineTotalAmount>";

/** The screw line's price as `price`, with a base quantity element `baseXml` after it. */
const ubl = (price, baseQty, unit = ' unitCode="C62"') => (x) =>
  sub(x, P_UBL, `<cbc:PriceAmount currencyID="EUR">${price}</cbc:PriceAmount>${baseQty === null ? "" : `<cbc:BaseQuantity${unit}>${baseQty}</cbc:BaseQuantity>`}`);
const cii = (price, baseQty, unit = ' unitCode="C62"') => (x) =>
  sub(x, P_CII, `<ram:ChargeAmount>${price}</ram:ChargeAmount>${baseQty === null ? "" : `<ram:BasisQuantity${unit}>${baseQty}</ram:BasisQuantity>`}`);
const both = (price, baseQty, unit) => ({ ubl: ubl(price, baseQty, unit), cii: cii(price, baseQty, unit) });

/**
 * [label, { ubl?(xml), cii?(xml) }]. The first three are correct; each edit changes the creator's
 * file afterwards, byte for byte.
 */
export const VARIANTS = [
  ["richtig: 0,125 je Stück, ohne Basismenge", {}],
  ["richtig: 12,50 je 100 Stück, Basismenge 100", both("12.50", "100")],
  ["richtig: Basismenge 100 ohne Einheit", both("12.50", "100", "")],
  ["Preis je 100, Basismenge fehlt", both("12.50", null)],
  ["Basismenge 100, Preis je Stück (0,125)", both("0.125", "100")],
  ["Basismenge in anderer Einheit (KGM)", both("12.50", "100", ' unitCode="KGM"')],
  ["Basismenge 0", both("12.50", "0")],
  ["Basismenge −100", both("12.50", "-100")],
  ["Positionsbetrag ohne Basismenge gerechnet (5000,00)", {
    ubl: (x) => sub(ubl("12.50", "100")(x), N_UBL, '<cbc:LineExtensionAmount currencyID="EUR">5000.00</cbc:LineExtensionAmount>'),
    cii: (x) => sub(cii("12.50", "100")(x), N_CII, "<ram:LineTotalAmount>5000.00</ram:LineTotalAmount>"),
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
  const made = generateInvoice(base(), { format, profile: "xrechnung" });
  if (!made.ok) return { refused: made.errors.map((e) => e.message ?? String(e)).join("; ") };
  return { xml: edit[format] ? edit[format](made.xml) : made.xml };
}

/**
 * The page's two cells for one measured row: [official rules only, this checker's own rules], each
 * "keine Meldung", "abgewiesen: A, B" and/or "Hinweis: C" for a warning with rule ids de-duplicated
 * and sorted. The official cell leaves out what the checker already says, as the page's columns do.
 */
export function pageCells(row) {
  const uniq = (a) => [...new Set(a)].sort();
  const builtin = uniq(row.builtin);
  const official = row.official === null ? null : uniq(row.official.filter((id) => !builtin.includes(id)));
  const cell = (a) => {
    if (a === null) return "n/a";
    if (a.length === 0) return "keine Meldung";
    const blocking = a.filter((id) => !id.includes(" ("));
    const hints = a.filter((id) => id.includes(" (")).map((id) => id.replace(/ \(.*\)$/, ""));
    const parts = [];
    if (blocking.length) parts.push(`abgewiesen: ${blocking.join(", ")}`);
    if (hints.length) parts.push(`Hinweis: ${hints.join(", ")}`);
    return parts.join("; ");
  };
  return [cell(official), cell(builtin)];
}

/** For each variant and syntax: the checker's own findings, and with the official rules added. */
export async function preiseinheitTable({ schematron = true } = {}) {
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
  for (const r of await preiseinheitTable()) console.log(r.refused ? `${r.format} | ${r.label} | creator refused: ${r.refused}` : `${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}
