// Ausfuhrlieferung als E-Rechnung (export outside the EU, VAT category G): a parts supplier in
// Stuttgart invoices a customer in Zürich for two lines of goods it treats as an export (category
// G, reason text and VATEX-EU-G). The creator (generate.mjs) writes the XRechnung (UBL), then one
// thing changes at a time: the reason, the code, the category, the rate, the seller's VAT ID, the
// buyer's country, a freight charge. It measures what e-rechnung-ausfuhrlieferung.html says:
// which of these the official rules reject, which only this tool's own checks catch, and which
// nothing catches.
//
//   node ausfuhr-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in steuerfrei-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the correct XML instead, so the checks still run. Whether a supply is a tax-free export
// is a tax question the file cannot answer (it needs the proof of export, not the invoice); this
// measures files, it is not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const REASON = "Steuerfreie Ausfuhrlieferung";
export const CODE = "VATEX-EU-G";

/** A supplier in Stuttgart invoices a machine builder in Zürich: 40 bushings and 8 shafts, both G. */
export function draft() {
  return {
    number: "EX-2026-0217",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    delivery_date: "2026-11-26",
    currency: "EUR",
    buyer_reference: "PO 4500-8812",
    order_reference: "4500-8812",
    seller: {
      name: "Präzisionsteile Muster GmbH", street: "Industriestraße 12", postal_code: "70565", city: "Stuttgart", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@praezisionsteile.example" },
      contact: { name: "Jana Muster", phone: "+49 711 123456", email: "rechnung@praezisionsteile.example" },
    },
    buyer: {
      name: "Alpenmaschinen AG", street: "Hardturmstrasse 101", postal_code: "8005", city: "Zürich", country: "CH",
      endpoint: { scheme: "EM", id: "kreditoren@alpenmaschinen.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Lagerbuchse 40x50x30, Bronze", quantity: 40, unit: "pieces", unit_price: 18.5, tax_category: "G", tax_percent: 0, tax_reason: REASON, tax_reason_code: CODE },
      { description: "Antriebswelle D25, geschliffen", quantity: 8, unit: "pieces", unit_price: 145, tax_category: "G", tax_percent: 0, tax_reason: REASON, tax_reason_code: CODE },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const every = (d, f) => { d.lines = d.lines.map((l) => f({ ...l })); return d; };
const noCode = (l) => { delete l.tax_reason_code; return l; };

// XML edits for drafts the creator refuses (applied to the correct file).
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };
const dropReasonText = (xml) => must(xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, ""), xml, "reason text");
// The seller with only a Steuernummer (BT-32) and a register number (BT-30), as the creator wrote it before it refused this.
const taxNumberOnly = (xml) => must(xml.replace(
  "<cbc:CompanyID>DE136695976</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>",
  "<cbc:CompanyID>93815/08152</cbc:CompanyID>\n        <cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme>",
).replace(
  "<cbc:RegistrationName>Präzisionsteile Muster GmbH</cbc:RegistrationName></cac:PartyLegalEntity>",
  "<cbc:RegistrationName>Präzisionsteile Muster GmbH</cbc:RegistrationName><cbc:CompanyID>HRB 123456</cbc:CompanyID></cac:PartyLegalEntity>",
), xml, "tax number only");
const dropReasons = (xml) => must(xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, ""), xml, "reasons");
// The rate on the G lines and the G breakdown row; amounts stay as they are.
const gAt = (pct) => (xml) => must(xml.replaceAll("<cbc:ID>G</cbc:ID>\n        <cbc:Percent>0</cbc:Percent>", `<cbc:ID>G</cbc:ID>\n        <cbc:Percent>${pct}</cbc:Percent>`), xml, "G rate");

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["richtig: G, 0 %, Hinweis „Steuerfreie Ausfuhrlieferung“ und VATEX-EU-G", () => ({ draft: draft() })],
  ["Hinweis nur als Text, ohne Code", () => ({ draft: every(draft(), noCode) })],
  ["Hinweis nur als Code, ohne Text", () => ({ draft: every(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["Hinweis auf Englisch („Export outside the EU“)", () => ({ draft: every(draft(), (l) => ({ ...noCode(l), tax_reason: "Export outside the EU" })) })],
  ["G ganz ohne Hinweis (weder Text noch Code)", () => ({ draft: every(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["G mit 19 % statt 0 %", () => ({ draft: every(draft(), (l) => ({ ...l, tax_percent: 19 })), edit: gAt(19) })],
  ["Verkäufer nur mit Steuernummer, ohne USt-IdNr.", () => ({ draft: (() => { const d = draft(); delete d.seller.vat_id; d.seller.tax_number = "93815/08152"; d.seller.company_id = "HRB 123456"; return d; })(), edit: taxNumberOnly })],
  ["Code der innergemeinschaftlichen Lieferung (VATEX-EU-IC) bei G", () => ({ draft: every(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-EU-IC" })) })],
  ["Code, den es nicht gibt (VATEX-DE-6)", () => ({ draft: every(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-DE-6" })) })],
  ["steuerbefreit (E) statt G, Hinweis auf die Ausfuhr", () => ({ draft: every(draft(), (l) => ({ ...l, tax_category: "E" })) })],
  ["Nullsatz (Z) statt G, mit Hinweis", () => ({ draft: every(draft(), (l) => ({ ...noCode(l), tax_category: "Z" })) })],
  ["innergemeinschaftlich (K) statt G, Kunde in der Schweiz", () => ({ draft: every(draft(), (l) => ({ ...l, tax_category: "K", tax_reason: "Innergemeinschaftliche Lieferung", tax_reason_code: "VATEX-EU-IC" })) })],
  ["G für einen Kunden in Frankreich (EU)", () => ({ draft: (() => { const d = draft(); Object.assign(d.buyer, { name: "Mécanique Muster SARL", street: "12 rue de l'Industrie", postal_code: "67000", city: "Strasbourg", country: "FR" }); return d; })() })],
  ["Fracht als Zuschlag mit 19 % neben den G-Positionen", () => ({ draft: { ...draft(), charges: [{ reason: "Fracht", amount: 120, tax_percent: 19 }] } })],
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
    const why = r.refusedText.map((e) => e.message ?? "").join(" / ");
    console.log(`${r.label} | ${r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") + " :: " + why : "ok"} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
