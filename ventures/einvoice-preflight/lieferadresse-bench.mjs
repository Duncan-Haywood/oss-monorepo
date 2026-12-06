// Lieferadresse (deliver-to address, BG-13 and BG-15) in XRechnung: the creator's example invoice
// (generate.mjs) with goods delivered to a building site rather than to the buyer, then written one
// wrong or right way at a time, in UBL and CII. It measures which forms the checker's own rules
// flag, which the official KoSIT rules flag, and which pass both although the address is lost or
// in the wrong place.
//
//   node lieferadresse-bench.mjs   # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about generated files, not a legal validity claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const SITE = { name: "Baustelle Neubau Kita", street: "Gartenweg 5", city: "Lüneburg", postal_code: "21335", country: "DE" };
const base = () => {
  const d = JSON.parse(readFileSync(DRAFT, "utf8"));
  d.delivery_address = { ...SITE };
  return d;
};

// Small, exact text edits; each throws if its anchor is missing, so a creator change cannot make a
// variant silently test nothing.
const sub = (xml, from, to) => {
  if (!xml.includes(from)) throw new Error(`lieferadresse-bench: anchor not found: ${from}`);
  return xml.replace(from, to);
};
const C_UBL = "<cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation>";
const C_CII = "<ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>";
const LOC_UBL = "<cac:DeliveryLocation><cac:Address>";
const SHIP_CII = "<ram:ShipToTradeParty><ram:Name>";
const GLN = "4012345000009";

/**
 * [label, { draft?(d), ubl?(xml), cii?(xml) }]. The first four are correct. A draft edit changes
 * the creator's input; a ubl/cii edit changes the creator's file afterwards, byte for byte.
 */
export const VARIANTS = [
  ["richtig: keine Lieferadresse, Ware geht an den Käufer", { draft: (d) => { delete d.delivery_address; } }],
  ["richtig: Baustelle mit Name, Straße, PLZ, Ort und Land", {}],
  ["richtig: Baustelle ohne Empfängername", { draft: (d) => { delete d.delivery_address.name; } }],
  ["richtig: dazu Lieferort-ID als GLN, Schema 0088", {
    ubl: (x) => sub(x, LOC_UBL, `<cac:DeliveryLocation><cbc:ID schemeID="0088">${GLN}</cbc:ID><cac:Address>`),
    cii: (x) => sub(x, SHIP_CII, `<ram:ShipToTradeParty><ram:GlobalID schemeID="0088">${GLN}</ram:GlobalID><ram:Name>`),
  }],
  ["ohne PLZ", { draft: (d) => { delete d.delivery_address.postal_code; } }],
  ["ohne Ort", { draft: (d) => { delete d.delivery_address.city; } }],
  ["PLZ und Ort in einem Feld", { draft: (d) => { delete d.delivery_address.postal_code; d.delivery_address.city = "21335 Lüneburg"; } }],
  ["ohne Land", {
    ubl: (x) => sub(x, C_UBL, "</cac:Address></cac:DeliveryLocation>"),
    cii: (x) => sub(x, C_CII, "</ram:PostalTradeAddress></ram:ShipToTradeParty>"),
  }],
  ["Land ausgeschrieben (Deutschland statt DE)", {
    ubl: (x) => sub(x, C_UBL, C_UBL.replace(">DE<", ">Deutschland<")),
    cii: (x) => sub(x, C_CII, C_CII.replace(">DE<", ">Deutschland<")),
  }],
  ["GLN mit Schema „GLN“ statt 0088", {
    ubl: (x) => sub(x, LOC_UBL, `<cac:DeliveryLocation><cbc:ID schemeID="GLN">${GLN}</cbc:ID><cac:Address>`),
    cii: (x) => sub(x, SHIP_CII, `<ram:ShipToTradeParty><ram:GlobalID schemeID="GLN">${GLN}</ram:GlobalID><ram:Name>`),
  }],
  ["nur als Freitext in der Bemerkung", {
    draft: (d) => { delete d.delivery_address; d.notes = [{ subject: "AAI", text: "Lieferadresse: Baustelle Neubau Kita, Gartenweg 5, 21335 Lüneburg" }]; },
  }],
  ["Baustelle statt Käufer als Rechnungsadresse", {
    draft: (d) => { delete d.delivery_address; Object.assign(d.buyer, { street: SITE.street, postal_code: SITE.postal_code, city: SITE.city }); },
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
  return { xml: edit[format] ? edit[format](made.xml) : made.xml, warnings: (made.warnings ?? []).map((w) => w.field ?? w.path ?? String(w)) };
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
export async function lieferadresseTable({ schematron = true } = {}) {
  const rows = [];
  for (const format of ["ubl", "cii"]) {
    for (const [label, edit] of VARIANTS) {
      const v = variantXml(edit, format);
      if (v.refused) { rows.push({ format, label, refused: v.refused }); continue; }
      rows.push({ format, label, creatorWarnings: v.warnings, builtin: await check(v.xml, false), official: schematron ? await check(v.xml, true) : null });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : c.join(", ") || "keine");
  console.log("syntax | variant | creator warns | built-in | built-in + official");
  for (const r of await lieferadresseTable()) console.log(r.refused ? `${r.format} | ${r.label} | creator refused: ${r.refused}` : `${r.format} | ${r.label} | ${r.creatorWarnings.join(", ") || "-"} | ${show(r.builtin)} | ${show(r.official)}`);
}
