// § 13b UStG (Steuerschuldnerschaft des Leistungsempfängers) as an XRechnung: a drywall
// subcontractor's invoice to a general contractor, the typical German Bauleistung (§ 13b Abs. 2
// Nr. 4), made by the creator (generate.mjs) and then changed one mistake at a time: the VAT
// category, the rate, the exemption reason, the seller's and the buyer's identifiers. It measures
// what e-rechnung-reverse-charge-13b.html says: which of these the official rules reject, which
// only this tool's own checks catch, and which nothing catches.
//
//   node reverse-charge-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in gutschrift-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the correct XML instead, so the checks still run. An observation about generated
// files, not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const REASON = "Steuerschuldnerschaft des Leistungsempfängers";

/** A drywall sub in Leipzig invoices a general contractor in Dresden for work on a building. */
export function draft() {
  return {
    number: "TB-2026-014",
    issue_date: "2026-10-30",
    due_date: "2026-11-29",
    delivery_date: "2026-10-28",
    currency: "EUR",
    buyer_reference: "BV Kesselsdorfer Str. 12",
    order_reference: "NU-Vertrag 2026-07",
    seller: {
      name: "Muster Trockenbau GmbH", street: "Werkstraße 4", postal_code: "04109", city: "Leipzig", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@trockenbau.example" },
      contact: { name: "Jana Muster", phone: "+49 341 123456", email: "rechnung@trockenbau.example" },
    },
    buyer: {
      name: "Generalbau Sachsen GmbH", street: "Bautzner Straße 9", postal_code: "01099", city: "Dresden", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@generalbau.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Trockenbauwände 2. OG, F90", quantity: 120, unit: "MTK", unit_price: 48, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" },
      { description: "Abhangdecke Flur", quantity: 35, unit: "MTK", unit_price: 62, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const lines = (d, f) => { d.lines = d.lines.map((l) => f({ ...l })); return d; };

// XML edits for drafts the creator refuses.
const dropParty = (xml, role, scheme) => xml.replace(
  new RegExp(`(<cac:Accounting${role}Party>[\\s\\S]*?)\\s*<cac:PartyTaxScheme>\\s*<cbc:CompanyID>[^<]*</cbc:CompanyID>\\s*<cac:TaxScheme><cbc:ID>${scheme}</cbc:ID></cac:TaxScheme>\\s*</cac:PartyTaxScheme>`),
  "$1",
);
const dropReasons = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, "");
const dropReasonText = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, "");
const sellerTaxNumberOnly = (xml) => xml.replace(
  "<cbc:CompanyID>DE136695976</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID>",
  "<cbc:CompanyID>231/123/45678</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>FC</cbc:ID>",
);
const aeAt19 = (xml) => xml.replaceAll("<cbc:ID>AE</cbc:ID>\n        <cbc:Percent>0</cbc:Percent>", "<cbc:ID>AE</cbc:ID>\n        <cbc:Percent>19</cbc:Percent>");
const asO = (xml) => xml.replaceAll("<cbc:ID>AE</cbc:ID>", "<cbc:ID>O</cbc:ID>").replace(/\s*<cbc:TaxExemptionReasonCode>VATEX-EU-AE<\/cbc:TaxExemptionReasonCode>/g, "");

/** Each case: a label (German, the page's), and a function giving { draft } or { xml, refused }. */
export const CASES = [
  ["richtig: AE, 0 %, Hinweis und Code, USt-IdNr. beider Seiten", () => ({ draft: draft() })],
  ["Hinweis nur als Code VATEX-EU-AE, ohne Text", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["Hinweis nur als Text, ohne Code", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["Hinweis auf Englisch („Reverse charge“)", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_reason: "Reverse charge" })) })],
  ["AE ganz ohne Hinweis (weder Text noch Code)", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["Kunde ohne USt-IdNr. (nur Name und Anschrift)", () => ({ draft: (() => { const d = draft(); delete d.buyer.vat_id; return d; })(), edit: (x) => dropParty(x, "Customer", "VAT") })],
  ["Kunde ohne USt-IdNr., mit Handelsregisternummer (BT-47)", () => ({ draft: (() => { const d = draft(); delete d.buyer.vat_id; d.buyer.legal_id = "HRB 12345"; return d; })() })],
  ["Verkäufer nur mit Steuernummer, ohne USt-IdNr.", () => ({ draft: (() => { const d = draft(); delete d.seller.vat_id; d.seller.tax_number = "231/123/45678"; return d; })(), edit: sellerTaxNumberOnly })],
  ["Verkäufer mit Steuernummer und Handelsregisternummer, ohne USt-IdNr.", () => ({ draft: (() => { const d = draft(); delete d.seller.vat_id; d.seller.tax_number = "231/123/45678"; d.seller.legal_id = "HRB 98765"; return d; })() })],
  ["Bauleistung als S mit 19 % (Umsatzsteuer trotzdem ausgewiesen)", () => ({ draft: lines(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 19 })) })],
  ["AE mit 19 % statt 0 %", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_percent: 19 })), edit: aeAt19 })],
  ["als steuerfrei (E) statt AE, Hinweis § 13b", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "E", tax_reason: "§ 13b UStG", tax_reason_code: "" })) })],
  ["als nicht steuerbar (O) statt AE", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "O", tax_reason: "§ 13b UStG", tax_reason_code: "" })), edit: asO })],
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

/** For each case: whether the creator refused it (and why), and both checks on the file. */
export async function caseTable() {
  const base = gen(draft());
  if (!base.ok) throw new Error(`the creator refused the example draft: ${JSON.stringify(base.errors)}`);
  const rows = [];
  for (const [label, make] of CASES) {
    const c = make();
    const g = gen(c.draft);
    let xml = g.ok ? g.xml : null;
    const refused = g.ok ? [] : g.errors.map((e) => e.path ?? e.field ?? String(e));
    if (!xml) {
      if (!c.edit) { rows.push({ label, refused, refusedText: g.errors, xml: null, result: null }); continue; }
      xml = c.edit(base.xml);
    }
    rows.push({ label, refused, refusedText: g.ok ? [] : g.errors, xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    console.log(`${r.label} | ${r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") : "ok"} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
