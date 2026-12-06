// Lieferschein, Wareneingang, Vertrag und Projekt (BT-16, BT-15, BT-12, BT-11) in XRechnung: the
// creator's example invoice (generate.mjs) with the delivery note number "LS-1001", written one
// right or wrong way at a time, in UBL and CII. It measures which forms the checker's own rules
// flag, which the official KoSIT rules flag, and which pass both although the buyer's matching
// cannot find the number where it looks.
//
//   node lieferschein-bench.mjs   # prints the table; the official column needs
//                                 # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about generated files, not a legal validity claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const base = () => ({ ...JSON.parse(readFileSync(DRAFT, "utf8")), despatch_reference: "LS-1001" });

// Exact text edits; each throws if its anchor is missing, so a creator change cannot make a
// variant silently test nothing.
const sub = (xml, from, to) => {
  if (!xml.includes(from)) throw new Error(`lieferschein-bench: anchor not found: ${from}`);
  return xml.replace(from, to);
};

const UBL_LS = "<cac:DespatchDocumentReference><cbc:ID>LS-1001</cbc:ID></cac:DespatchDocumentReference>";
const CII_LS = "<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>LS-1001</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>";
// First invoice line: UBL puts cac:DespatchLineReference after LineExtensionAmount; CII puts a
// line's despatch advice in its SpecifiedLineTradeDelivery, after the billed quantity.
const UBL_L1 = '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>';
const CII_L1 = '<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="HUR">2</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>';
const credit = (d) => { d.document_type = "credit_note"; d.original_invoice = "RE-2026-000"; d.original_invoice_date = "2026-10-01"; };

/**
 * [label, { draft?(d), ubl?(xml), cii?(xml) }]. The first six are correct. A draft edit changes
 * the creator's input; a ubl/cii edit changes the creator's file afterwards, byte for byte.
 */
export const VARIANTS = [
  ["richtig: Lieferscheinnummer in BT-16", {}],
  ["richtig: dazu Wareneingangsnummer des Kunden (BT-15)", { draft: (d) => { d.receiving_reference = "WE-55"; } }],
  ["richtig: dazu Vertragsnummer (BT-12)", { draft: (d) => { d.contract_reference = "V-2026-3"; } }],
  ["richtig: dazu Projektnummer (BT-11)", { draft: (d) => { d.project_reference = "BV-Hafenstr-12"; } }],
  ["richtig: alle vier Referenzen", {
    draft: (d) => { Object.assign(d, { receiving_reference: "WE-55", contract_reference: "V-2026-3", project_reference: "BV-Hafenstr-12" }); },
  }],
  ["richtig: Gutschrift mit Projektnummer", { draft: (d) => { credit(d); d.project_reference = "BV-Hafenstr-12"; } }],
  ["Lieferscheinnummer leer", {
    ubl: (x) => sub(x, UBL_LS, "<cac:DespatchDocumentReference><cbc:ID></cbc:ID></cac:DespatchDocumentReference>"),
    cii: (x) => sub(x, CII_LS, "<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID></ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>"),
  }],
  ["Lieferscheinnummer nur im Freitext (BT-22)", {
    draft: (d) => { delete d.despatch_reference; d.notes = [{ text: "Lieferschein LS-1001" }]; },
  }],
  ["Lieferscheinnummer als Bestellnummer (BT-13)", {
    draft: (d) => { delete d.despatch_reference; d.order_reference = "LS-1001"; },
  }],
  ["Lieferscheinnummer nur in der Rechnungszeile", {
    draft: (d) => { delete d.despatch_reference; },
    ubl: (x) => sub(x, UBL_L1, '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:DespatchLineReference><cbc:LineID>NA</cbc:LineID><cac:DocumentReference><cbc:ID>LS-1001</cbc:ID></cac:DocumentReference></cac:DespatchLineReference>\n    <cac:Item>'),
    cii: (x) => sub(x, CII_L1, '<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="HUR">2</ram:BilledQuantity><ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>LS-1001</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument></ram:SpecifiedLineTradeDelivery>'),
  }],
  ["zwei Lieferscheine in einer Rechnung", {
    ubl: (x) => sub(x, UBL_LS, `${UBL_LS}\n  <cac:DespatchDocumentReference><cbc:ID>LS-1002</cbc:ID></cac:DespatchDocumentReference>`),
    cii: (x) => sub(x, CII_LS, `${CII_LS}\n      <ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>LS-1002</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>`),
  }],
  ["zwei Lieferscheine in einem Feld (LS-1001, LS-1002)", { draft: (d) => { d.despatch_reference = "LS-1001, LS-1002"; } }],
  ["Gutschrift: Projekt als ProjectReference", {
    draft: (d) => { credit(d); d.project_reference = "BV-Hafenstr-12"; },
    ubl: (x) => sub(x, "<cac:AdditionalDocumentReference><cbc:ID>BV-Hafenstr-12</cbc:ID><cbc:DocumentTypeCode>50</cbc:DocumentTypeCode></cac:AdditionalDocumentReference>", "<cac:ProjectReference><cbc:ID>BV-Hafenstr-12</cbc:ID></cac:ProjectReference>"),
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
  if ((edit.ubl || edit.cii) && !edit[format]) return null;
  const d = base();
  if (edit.draft) edit.draft(d);
  const made = generateInvoice(d, { format, profile: "xrechnung" });
  if (!made.ok) return { refused: made.errors.map((e) => e.message ?? String(e)).join("; ") };
  return { xml: edit[format] ? edit[format](made.xml) : made.xml };
}

/**
 * The page's two cells for one measured row: [official rules only, this checker's own rules], each
 * "keine Meldung", "abgewiesen: A, B" or "Warnung: C" with rule ids de-duplicated and sorted. The official cell
 * leaves out what the checker already says, as the page's columns do.
 */
export function pageCells(row) {
  const uniq = (a) => [...new Set(a)].sort();
  const builtin = uniq(row.builtin);
  const official = row.official === null ? null : uniq(row.official.filter((id) => !builtin.includes(id)));
  // A warning is not a rejection: "Warnung: X" for ids the report marks "(warning)".
  const cell = (a) => {
    if (a === null) return "n/a";
    if (a.length === 0) return "keine Meldung";
    const errors = a.filter((id) => !id.endsWith(" (warning)"));
    const warnings = a.filter((id) => id.endsWith(" (warning)")).map((id) => id.replace(" (warning)", ""));
    return [errors.length ? `abgewiesen: ${errors.join(", ")}` : "", warnings.length ? `Warnung: ${warnings.join(", ")}` : ""].filter(Boolean).join("; ");
  };
  return [cell(official), cell(builtin)];
}

/** For each variant and syntax: the checker's own findings, and with the official rules added. */
export async function lieferscheinTable({ schematron = true } = {}) {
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
  for (const r of await lieferscheinTable()) console.log(r.refused ? `${r.format} | ${r.label} | creator refused: ${r.refused}` : `${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}
