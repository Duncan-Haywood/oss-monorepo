// Innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b, § 6a UStG) as an XRechnung: a Stuttgart
// precision-parts maker ships turned and milled parts to a machine builder in Linz, Austria, made
// by the creator (generate.mjs) and then changed one mistake at a time: the VAT category, the rate,
// the exemption reason, the two VAT identification numbers, the date of supply and the country the
// goods go to. It measures what e-rechnung-innergemeinschaftliche-lieferung.html says: which of
// these the official rules reject, which only this tool's own checks catch, and which nothing
// catches.
//
//   node innergemeinschaftlich-bench.mjs   # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in reverse-charge-bench.mjs:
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

export const REASON = "Steuerfreie innergemeinschaftliche Lieferung";

/** A parts maker in Stuttgart invoices a machine builder in Linz for parts shipped there. */
export function draft() {
  return {
    number: "RE-2026-0412",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    delivery_date: "2026-11-24",
    currency: "EUR",
    buyer_reference: "PO 4500123",
    order_reference: "PO 4500123",
    seller: {
      name: "Muster Präzisionsteile GmbH", street: "Industriestraße 7", postal_code: "70565", city: "Stuttgart", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@praezision.example" },
      contact: { name: "Jonas Muster", phone: "+49 711 123456", email: "rechnung@praezision.example" },
    },
    buyer: {
      name: "Alpen Maschinenbau GmbH", street: "Hafenstraße 3", postal_code: "4020", city: "Linz", country: "AT",
      vat_id: "ATU12345675",
      endpoint: { scheme: "EM", id: "einkauf@alpen.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Drehteil Welle 40 mm, Edelstahl", quantity: 400, unit: "pieces", unit_price: 12.4, tax_category: "K", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-IC" },
      { description: "Frästeil Flansch DN50", quantity: 150, unit: "pieces", unit_price: 21.9, tax_category: "K", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-IC" },
    ],
  };
}

/** Net total of the example, computed from its lines. */
export function netTotal() {
  return Math.round(draft().lines.reduce((a, l) => a + l.quantity * l.unit_price, 0) * 100) / 100;
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const lines = (d, f) => { d.lines = d.lines.map((l) => f({ ...l })); return d; };
const without = (d, path) => { const [a, b] = path.split("."); delete d[a][b]; return d; };

// XML edits for drafts the creator refuses (or would repair by itself).
const dropPartyVat = (xml, role) => xml.replace(
  new RegExp(`(<cac:Accounting${role}Party>[\\s\\S]*?)\\s*<cac:PartyTaxScheme>\\s*<cbc:CompanyID>[^<]*</cbc:CompanyID>\\s*<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\\s*</cac:PartyTaxScheme>`),
  "$1",
);
const dropReasons = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, "");
const dropReasonText = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, "");
const dropDeliveryDate = (xml) => xml.replace(/<cbc:ActualDeliveryDate>[^<]*<\/cbc:ActualDeliveryDate>/, "");
const dropDeliveryCountry = (xml) => xml.replace(/<cac:DeliveryLocation>[\s\S]*?<\/cac:DeliveryLocation>/, "");
const kAt20 = (xml) => xml.replaceAll("<cbc:ID>K</cbc:ID>\n        <cbc:Percent>0</cbc:Percent>", "<cbc:ID>K</cbc:ID>\n        <cbc:Percent>20</cbc:Percent>");
const sellerTaxNumberOnly = (xml) => xml.replace(
  "<cbc:CompanyID>DE136695976</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID>",
  "<cbc:CompanyID>99016/12345</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>FC</cbc:ID>",
);
const buyerVatDe = (xml) => xml.replace("<cbc:CompanyID>ATU12345675</cbc:CompanyID>", "<cbc:CompanyID>DE123456788</cbc:CompanyID>");

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["richtig: K, 0 %, Hinweis und Code, beide USt-IdNrn., Lieferdatum, Lieferland AT", () => ({ draft: draft() })],
  ["Hinweis nur als Code VATEX-EU-IC, ohne Text", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["Hinweis nur als Text, ohne Code", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["K ganz ohne Hinweis (weder Text noch Code)", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["Kunde ohne USt-IdNr.", () => ({ draft: without(draft(), "buyer.vat_id"), edit: (x) => dropPartyVat(x, "Customer") })],
  ["Kunde ohne USt-IdNr., mit Firmenbuchnummer (BT-47)", () => ({ draft: (() => { const d = without(draft(), "buyer.vat_id"); d.buyer.legal_id = "FN123456a"; return d; })(), edit: (x) => dropPartyVat(x, "Customer").replace("<cbc:RegistrationName>Alpen Maschinenbau GmbH</cbc:RegistrationName>", "<cbc:RegistrationName>Alpen Maschinenbau GmbH</cbc:RegistrationName><cbc:CompanyID>FN123456a</cbc:CompanyID>") })],
  ["Kunde mit deutscher USt-IdNr. (DE…) statt der österreichischen", () => ({ draft: (() => { const d = draft(); d.buyer.vat_id = "DE123456788"; return d; })(), edit: buyerVatDe })],
  ["Verkäufer nur mit Steuernummer, ohne USt-IdNr.", () => ({ draft: (() => { const d = without(draft(), "seller.vat_id"); d.seller.tax_number = "99016/12345"; d.seller.legal_id = "HRB 98765"; return d; })(), edit: sellerTaxNumberOnly })],
  ["ohne Lieferdatum und ohne Leistungszeitraum", () => ({ draft: (() => { const d = draft(); delete d.delivery_date; return d; })(), edit: dropDeliveryDate })],
  ["Lieferdatum da, aber kein Lieferland (BT-80)", () => ({ edit: dropDeliveryCountry })],
  ["K mit 20 % (österreichischer Satz) statt 0 %", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_percent: 20 })), edit: kAt20 })],
  ["als S mit 19 % (deutsche Umsatzsteuer ausgewiesen)", () => ({ draft: lines(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 19 })) })],
  ["als steuerfrei (E) statt K, Hinweis und Code wie bei K", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "E" })) })],
  ["als steuerfrei (E) statt K, Hinweis § 4 Nr. 1b UStG, ohne Code", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "E", tax_reason: "steuerfrei nach § 4 Nr. 1b UStG", tax_reason_code: "" })) })],
  ["als Reverse Charge (AE) statt K", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "AE", tax_reason: "Reverse charge", tax_reason_code: "VATEX-EU-AE" })) })],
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
    const g = c.draft ? gen(c.draft) : null;
    let xml = g && g.ok ? g.xml : null;
    const refused = g && !g.ok ? g.errors.map((e) => e.path ?? e.field ?? String(e)) : [];
    if (!xml) {
      if (!c.edit) { rows.push({ label, made: g ? "refused" : "edited", refused, refusedText: g ? g.errors : [], xml: null, result: null }); continue; }
      xml = c.edit(base.xml);
    }
    rows.push({ label, made: !g ? "edited" : g.ok ? "made" : "refused", refused, refusedText: g && !g.ok ? g.errors : [], xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log(`net total ${netTotal()}`);
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const creator = r.made === "refused" ? `refused ${[...new Set(r.refused)].join(", ")}: ${r.refusedText.map((e) => e.message ?? "").join(" / ").slice(0, 160)}` : r.made;
    console.log(`${r.label} | ${creator} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
