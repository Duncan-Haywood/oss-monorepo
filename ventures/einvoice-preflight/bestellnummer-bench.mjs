// Bestellnummer (BT-13) in XRechnung: the creator's example invoice (generate.mjs), whose draft
// carries the buyer's purchase order number "PO-77", written one right or wrong way at a time, in
// UBL and CII. It measures which forms the checker's own rules flag, which the official KoSIT
// rules flag, and which pass both although the buyer's order matching cannot find the number.
//
//   node bestellnummer-bench.mjs   # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about generated files, not a legal validity claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const base = () => JSON.parse(readFileSync(DRAFT, "utf8"));

// Exact text edits; each throws if its anchor is missing, so a creator change cannot make a
// variant silently test nothing.
const sub = (xml, from, to) => {
  if (!xml.includes(from)) throw new Error(`bestellnummer-bench: anchor not found: ${from}`);
  return xml.replace(from, to);
};

const UBL_PO = "<cac:OrderReference><cbc:ID>PO-77</cbc:ID></cac:OrderReference>";
const CII_PO = "<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>PO-77</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>";
const UBL_BR = "<cbc:BuyerReference>04011000-12345-03</cbc:BuyerReference>";
const CII_BR = "<ram:BuyerReference>04011000-12345-03</ram:BuyerReference>";
// First invoice line: UBL puts BT-132 (cac:OrderLineReference) after LineExtensionAmount; CII puts
// it in the line's SpecifiedLineTradeAgreement, before the net price.
const UBL_L1 = '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>';
const CII_L1 = "<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>100</ram:ChargeAmount>";
// CII header: the seller's order reference (BT-14) sits before the buyer's (BT-13).
const CII_SO = "<ram:SellerOrderReferencedDocument><ram:IssuerAssignedID>AB-4711</ram:IssuerAssignedID></ram:SellerOrderReferencedDocument>";

/**
 * [label, { draft?(d), ubl?(xml), cii?(xml) }]. The first five are correct. A draft edit changes
 * the creator's input; a ubl/cii edit changes the creator's file afterwards, byte for byte.
 */
export const VARIANTS = [
  ["richtig: Bestellnummer in BT-13", {}],
  ["richtig: ohne Bestellnummer", { draft: (d) => { delete d.order_reference; } }],
  ["richtig: dazu Auftragsnummer des Verkäufers (BT-14)", {
    ubl: (x) => sub(x, UBL_PO, "<cac:OrderReference><cbc:ID>PO-77</cbc:ID><cbc:SalesOrderID>AB-4711</cbc:SalesOrderID></cac:OrderReference>"),
    cii: (x) => sub(x, CII_PO, `${CII_SO}\n      ${CII_PO}`),
  }],
  ["richtig: nur BT-14, in UBL mit ID „NA“", {
    ubl: (x) => sub(x, UBL_PO, "<cac:OrderReference><cbc:ID>NA</cbc:ID><cbc:SalesOrderID>AB-4711</cbc:SalesOrderID></cac:OrderReference>"),
    cii: (x) => sub(x, CII_PO, CII_SO),
  }],
  ["richtig: dazu Bestellposition je Zeile (BT-132)", {
    ubl: (x) => sub(x, UBL_L1, '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:OrderLineReference><cbc:LineID>10</cbc:LineID></cac:OrderLineReference>\n    <cac:Item>'),
    cii: (x) => sub(x, CII_L1, "<ram:SpecifiedLineTradeAgreement><ram:BuyerOrderReferencedDocument><ram:LineID>10</ram:LineID></ram:BuyerOrderReferencedDocument><ram:NetPriceProductTradePrice><ram:ChargeAmount>100</ram:ChargeAmount>"),
  }],
  ["nur BT-14, in UBL ohne ID", {
    ubl: (x) => sub(x, UBL_PO, "<cac:OrderReference><cbc:SalesOrderID>AB-4711</cbc:SalesOrderID></cac:OrderReference>"),
  }],
  ["Bestellnummer leer", {
    ubl: (x) => sub(x, UBL_PO, "<cac:OrderReference><cbc:ID></cbc:ID></cac:OrderReference>"),
    cii: (x) => sub(x, CII_PO, "<ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID></ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>"),
  }],
  ["Bestellnummer statt Leitweg-ID in BT-10", {
    draft: (d) => { delete d.order_reference; d.buyer_reference = "PO-77"; },
  }],
  ["Bestellnummer nur im Freitext (BT-22)", {
    draft: (d) => { delete d.order_reference; d.notes = [{ text: "Ihre Bestellung PO-77" }]; },
  }],
  ["Bestellnummer als Projektreferenz (BT-11)", {
    ubl: (x) => sub(x, UBL_PO, "<cac:ProjectReference><cbc:ID>PO-77</cbc:ID></cac:ProjectReference>"),
    cii: (x) => sub(x, CII_PO, "<ram:SpecifiedProcuringProject><ram:ID>PO-77</ram:ID><ram:Name>Projekt</ram:Name></ram:SpecifiedProcuringProject>"),
  }],
  ["Bestellposition je Zeile ohne Bestellnummer", {
    draft: (d) => { delete d.order_reference; },
    ubl: (x) => sub(x, UBL_L1, '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:OrderLineReference><cbc:LineID>10</cbc:LineID></cac:OrderLineReference>\n    <cac:Item>'),
    cii: (x) => sub(x, CII_L1, "<ram:SpecifiedLineTradeAgreement><ram:BuyerOrderReferencedDocument><ram:LineID>10</ram:LineID></ram:BuyerOrderReferencedDocument><ram:NetPriceProductTradePrice><ram:ChargeAmount>100</ram:ChargeAmount>"),
  }],
  ["zwei Bestellnummern in einer Rechnung", {
    ubl: (x) => sub(x, UBL_PO, `${UBL_PO}\n  <cac:OrderReference><cbc:ID>PO-78</cbc:ID></cac:OrderReference>`),
    cii: (x) => sub(x, CII_PO, `${CII_PO}\n      <ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>PO-78</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument>`),
  }],
  ["Bestellnummer vor der Leitweg-ID (falsche Reihenfolge)", {
    ubl: (x) => sub(sub(x, `\n  ${UBL_PO}`, ""), UBL_BR, `${UBL_PO}\n  ${UBL_BR}`),
    cii: (x) => sub(sub(x, `\n      ${CII_PO}`, ""), CII_BR, `${CII_PO}\n      ${CII_BR}`),
  }],
];

const ids = (report) => report.errors.map((f) => (isBlocking(f) ? f.rule : `${f.rule} (${f.severity})`));

async function check(xml, schematron) {
  const report = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile: "xrechnung", schematron })).reports[0];
  if (schematron && (!report.schematron || report.schematron === "unavailable")) return null;
  return ids(report);
}

/** The variant's file in one syntax, null when the variant has no edit for it, or why the creator refused. */
export function variantXml(edit, format) {
  if (!edit.draft && (edit.ubl || edit.cii) && !edit[format]) return null;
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
export async function bestellnummerTable({ schematron = true } = {}) {
  const rows = [];
  for (const format of ["ubl", "cii"]) {
    for (const [label, edit] of VARIANTS) {
      const v = variantXml(edit, format);
      if (v === null) continue;
      if (v.refused) { rows.push({ format, label, refused: v.refused }); continue; }
      rows.push({ format, label, builtin: await check(v.xml, false), official: schematron ? await check(v.xml, true) : null });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : c.join(", ") || "keine");
  console.log("syntax | variant | built-in | built-in + official");
  for (const r of await bestellnummerTable()) console.log(r.refused ? `${r.format} | ${r.label} | creator refused: ${r.refused}` : `${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}
