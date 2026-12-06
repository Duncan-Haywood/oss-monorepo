// Sammelrechnung in der E-Rechnung: one invoice over several delivery notes (Lieferscheine). A
// builders' merchant in Kassel bills a roofing firm once a month for three deliveries in November
// 2026 (LS-24811 on the 4th, LS-24877 on the 12th, LS-24950 on the 26th). EN 16931 has one
// document-level delivery-note reference (BT-16, 0..1) and nothing per line, so the question
// buyers' accounts-payable teams ask is where the other two numbers go. The creator (generate.mjs)
// writes each way it supports; the rest are edits to its XML. Each file runs through two checks,
// both with the XRechnung profile, as in steuersaetze-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
//   node sammelrechnung-bench.mjs      # prints the table quoted on e-rechnung-sammelrechnung.html
//
// The Schematron does not check the XML schema (XSD) itself; where an edit adds an element the
// EN 16931 syntax binding has no place for, the page says so rather than claiming a pass means
// the file is accepted. This measures files; whether a buyer's system reads a reference is up to
// that system.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const NOTES = [
  { id: "LS-24811", date: "2026-11-04", de: "04.11.2026" },
  { id: "LS-24877", date: "2026-11-12", de: "12.11.2026" },
  { id: "LS-24950", date: "2026-11-26", de: "26.11.2026" },
];

const LINES = [
  { description: "Dachziegel Doppelmulde, naturrot", quantity: 1200, unit: "pieces", unit_price: 1.05, tax_percent: 19 },
  { description: "Dachlatten 30 x 50 mm, imprägniert", quantity: 400, unit: "MTR", unit_price: 0.95, tax_percent: 19 },
  { description: "Unterspannbahn diffusionsoffen, Rolle 75 m²", quantity: 6, unit: "pieces", unit_price: 89, tax_percent: 19 },
];

/** The monthly collective invoice: one line per delivery, the period of the month (BG-14). */
export function draft() {
  return {
    number: "RE-2026-11-0457",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    period: { start: "2026-11-01", end: "2026-11-30" },
    currency: "EUR",
    buyer_reference: "Einkauf",
    seller: {
      name: "Baustoffe Muster GmbH", street: "Industriestraße 14", postal_code: "34123", city: "Kassel", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@baustoffe.example" },
      contact: { name: "Petra Muster", phone: "+49 561 123456", email: "rechnung@baustoffe.example" },
    },
    buyer: {
      name: "Dachdeckerei Nord GmbH", street: "Am Hang 3", postal_code: "34117", city: "Kassel", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@dach-nord.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: LINES.map((l) => ({ ...l })),
  };
}

const withLines = (f) => { const d = draft(); d.lines = d.lines.map(f); return d; };
const allIds = NOTES.map((n) => n.id).join(", ");

// XML edits on a file the creator wrote.
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };
const DESPATCH = /<cac:DespatchDocumentReference>[\s\S]*?<\/cac:DespatchDocumentReference>/;
// Three DespatchDocumentReference elements (UBL allows many; EN 16931 binds one).
const threeUblRefs = (xml) => must(xml.replace(DESPATCH, NOTES.map((n) => `<cac:DespatchDocumentReference><cbc:ID>${n.id}</cbc:ID></cac:DespatchDocumentReference>`).join("\n  ")), xml, "three refs");
// Each invoice line edited by its position (1-based), UBL.
const eachUblLine = (f) => (xml) => {
  let i = 0;
  return must(xml.replace(/<cac:InvoiceLine>([\s\S]*?)<\/cac:InvoiceLine>/g, (all, body) => `<cac:InvoiceLine>${f(body, i++)}</cac:InvoiceLine>`), xml, "lines");
};
// BT-128, the line object identifier, carrying the delivery note number (scheme AAK, despatch advice).
const ublObjectId = eachUblLine((body, i) => body.replace(/(<cbc:LineExtensionAmount[^>]*>[^<]*<\/cbc:LineExtensionAmount>)/, `$1\n    <cac:DocumentReference><cbc:ID schemeID="AAK">${NOTES[i].id}</cbc:ID><cbc:DocumentTypeCode>130</cbc:DocumentTypeCode></cac:DocumentReference>`));
// UBL's own line-level DespatchLineReference, which EN 16931 does not bind.
const ublDespatchLine = eachUblLine((body, i) => body.replace(/(<cbc:LineExtensionAmount[^>]*>[^<]*<\/cbc:LineExtensionAmount>)/, `$1\n    <cac:DespatchLineReference><cbc:LineID>NA</cbc:LineID><cac:DocumentReference><cbc:ID>${NOTES[i].id}</cbc:ID></cac:DocumentReference></cac:DespatchLineReference>`));
// CII: the delivery note per line in SpecifiedLineTradeDelivery (an EXTENDED-profile element).
const ciiLineDespatch = (xml) => {
  let i = 0;
  return must(xml.replace(/(<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity[^>]*>[^<]*<\/ram:BilledQuantity>)/g, (m) => `${m}<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>${NOTES[i++].id}</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>`), xml, "cii lines");
};
// CII: three DespatchAdviceReferencedDocument at the header.
const ciiThreeRefs = (xml) => must(xml.replace(/<ram:DespatchAdviceReferencedDocument>[\s\S]*?<\/ram:DespatchAdviceReferencedDocument>/, NOTES.map((n) => `<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>${n.id}</ram:IssuerAssignedID></ram:DespatchAdviceReferencedDocument>`).join("")), xml, "cii three");

const withRef = (d, ref) => ({ ...d, despatch_reference: ref });
const noteLines = () => withLines((l, i) => ({ ...l, note: `Lieferschein ${NOTES[i].id} vom ${NOTES[i].de}` }));
const textLines = () => withLines((l, i) => ({ ...l, description: `${NOTES[i].id} (${NOTES[i].de}): ${l.description}` }));

/** Each case: a label (German, the page's), the syntax, and a function giving { draft, edit? }. */
export const CASES = [
  ["eine Lieferung, ihr Lieferschein in BT-16", "ubl", () => ({ draft: { ...withRef(draft(), NOTES[0].id), period: null, delivery_date: NOTES[0].date, lines: [draft().lines[0]] } })],
  ["Sammelrechnung: Lieferschein je Position in der Positionsnotiz (BT-127)", "ubl", () => ({ draft: noteLines() })],
  ["Sammelrechnung: Lieferschein je Position im Artikeltext (BT-153)", "ubl", () => ({ draft: textLines() })],
  ["Sammelrechnung: alle drei Nummern in einem BT-16", "ubl", () => ({ draft: withRef(draft(), allIds) })],
  ["Sammelrechnung: drei DespatchDocumentReference", "ubl", () => ({ draft: withRef(draft(), NOTES[0].id), edit: threeUblRefs })],
  ["Sammelrechnung: Lieferschein als Objektkennung der Position (BT-128)", "ubl", () => ({ draft: draft(), edit: ublObjectId })],
  ["Sammelrechnung: UBL-DespatchLineReference je Position", "ubl", () => ({ draft: draft(), edit: ublDespatchLine })],
  ["Sammelrechnung: Lieferscheine nur in der Rechnungsnotiz (BT-22)", "ubl", () => ({ draft: { ...draft(), note: `Lieferscheine ${allIds}` } })],
  ["Sammelrechnung ohne Zeitraum, nur letzter Liefertag (BT-72)", "ubl", () => ({ draft: { ...noteLines(), period: null, delivery_date: NOTES[2].date } })],
  ["Sammelrechnung ohne Zeitraum und ohne Lieferdatum", "ubl", () => ({ draft: { ...noteLines(), period: null } })],
  ["CII: ein Lieferschein in BT-16, die anderen in BT-127", "cii", () => ({ draft: withRef(noteLines(), NOTES[0].id) })],
  ["CII: Lieferschein je Position (Element aus EXTENDED)", "cii", () => ({ draft: withRef(draft(), NOTES[0].id), edit: ciiLineDespatch })],
  ["CII: drei Lieferscheine im Kopf", "cii", () => ({ draft: withRef(draft(), NOTES[0].id), edit: ciiThreeRefs })],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)], other: [...new Set(other)] };
}

async function check(xml) {
  const profile = "xrechnung";
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** For each case: the creator's warnings (or its refusal), and both checks on the file. */
export async function caseTable() {
  const rows = [];
  for (const [label, format, make] of CASES) {
    const c = make();
    const g = generateInvoice(c.draft, { format, profile: "xrechnung" });
    if (!g.ok) {
      rows.push({ label, format, refused: g.errors, warnings: [], xml: null, result: null });
      continue;
    }
    const xml = c.edit ? c.edit(g.xml) : g.xml;
    rows.push({ label, format, refused: [], warnings: (g.warnings || []).map((w) => w.field ?? w.path), edited: !!c.edit, xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const creator = r.refused.length ? `refused ${r.refused.map((e) => e.field ?? e.path).join(", ")}` : `${r.edited ? "edited" : "ok"}${r.warnings.length ? ` (warns ${r.warnings.join(", ")})` : ""}`;
    console.log(`${r.label} | ${creator} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
