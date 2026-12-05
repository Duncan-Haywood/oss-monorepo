// Steuerfreie Umsätze in der E-Rechnung (§ 4 UStG, category E): an occupational-health practice
// invoices a haulage company for one line it treats as exempt (category E, reason text and the
// VATEX code) and one at 19 %. The creator (generate.mjs) writes the XRechnung (UBL), then one
// thing changes at a time: the reason, the code, the category, the rate. It measures what
// e-rechnung-steuerfrei.html says: which of these the official rules reject, which only this
// tool's own checks catch, and which nothing catches.
//
//   node steuerfrei-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in reverse-charge-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the correct XML instead, so the checks still run. Whether a supply is exempt is a tax
// question the file cannot answer; this measures files, it is not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const REASON = "Steuerfrei nach § 4 Nr. 14 Buchst. a UStG";
export const CODE = "VATEX-EU-132-1C";

/** A practice in Bremen invoices a haulier in Hamburg: 12 check-ups (E) and 3 reports (19 %). */
export function draft() {
  return {
    number: "AM-2026-0412",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    delivery_date: "2026-11-20",
    currency: "EUR",
    buyer_reference: "Personalabteilung",
    order_reference: "Rahmenvertrag 2026",
    seller: {
      name: "Arbeitsmedizin Muster GmbH", street: "Am Wall 10", postal_code: "28195", city: "Bremen", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@arbeitsmedizin.example" },
      contact: { name: "Petra Muster", phone: "+49 421 123456", email: "rechnung@arbeitsmedizin.example" },
    },
    buyer: {
      name: "Nordspedition GmbH", street: "Hafenstraße 5", postal_code: "20457", city: "Hamburg", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@nordspedition.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Arbeitsmedizinische Vorsorge", quantity: 12, unit: "pieces", unit_price: 85, tax_category: "E", tax_percent: 0, tax_reason: REASON, tax_reason_code: CODE },
      { description: "Gutachten Fahreignung", quantity: 3, unit: "pieces", unit_price: 120, tax_percent: 19 },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const exempt = (d, f) => { d.lines[0] = f({ ...d.lines[0] }); return d; };

// XML edits for drafts the creator refuses (applied to the correct file).
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };
const dropReasonText = (xml) => must(xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, ""), xml, "reason text");
const dropReasons = (xml) => must(xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, ""), xml, "reasons");
const eAt = (pct) => (xml) => must(xml.replaceAll("<cbc:ID>E</cbc:ID>\n        <cbc:Percent>0</cbc:Percent>", `<cbc:ID>E</cbc:ID>\n        <cbc:Percent>${pct}</cbc:Percent>`), xml, "E rate");
const eAs = (cat, { keepReason = true } = {}) => (xml) => {
  let out = xml.replaceAll("<cbc:ID>E</cbc:ID>", `<cbc:ID>${cat}</cbc:ID>`);
  out = out.replace(/\s*<cbc:TaxExemptionReasonCode>[^<]*<\/cbc:TaxExemptionReasonCode>/g, "");
  if (!keepReason) out = out.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, "");
  return must(out, xml, `E as ${cat}`);
};

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["richtig: E, 0 %, Hinweis auf § 4 Nr. 14 und Code", () => ({ draft: draft() })],
  ["Hinweis nur als Text, ohne Code", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["Hinweis nur als Code, ohne Text", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["nur „steuerfrei“, ohne Paragraf", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason_code; l.tax_reason = "steuerfrei"; return l; }) })],
  ["E ganz ohne Hinweis (weder Text noch Code)", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["E mit 19 % statt 0 %", () => ({ draft: exempt(draft(), (l) => ({ ...l, tax_percent: 19 })), edit: eAt(19) })],
  ["Code einer anderen Befreiung (VATEX-EU-132-1I, Bildung)", () => ({ draft: exempt(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-EU-132-1I" })) })],
  ["Code der Steuerschuldnerschaft (VATEX-EU-AE) bei Kategorie E", () => ({ draft: exempt(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-EU-AE" })) })],
  ["Code, den es nicht gibt (VATEX-DE-4-14)", () => ({ draft: exempt(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-DE-4-14" })), edit: (x) => must(x.replace(CODE, "VATEX-DE-4-14"), x, "code") })],
  ["Nullsatz (Z) statt E, mit Hinweis", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason_code; return { ...l, tax_category: "Z" }; }), edit: eAs("Z") })],
  ["Nullsatz (Z) statt E, ohne Hinweis", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return { ...l, tax_category: "Z" }; }) })],
  // The creator writes a 0 % line with no category as Z, so this file is always the edited one.
  ["„0 %“ als Normalsatz (S) ohne Hinweis", () => ({ edit: eAs("S", { keepReason: false }) })],
  ["nicht steuerbar (O) statt E", () => ({ draft: exempt(draft(), (l) => { delete l.tax_reason_code; return { ...l, tax_category: "O" }; }), edit: eAs("O") })],
  ["steuerfreie Position mit 19 % abgerechnet (S)", () => ({ draft: exempt(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 19 })) })],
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
    if (!c.draft) { rows.push({ label, refused: [], refusedText: [], edited: true, xml: c.edit(base.xml), result: await check(c.edit(base.xml)) }); continue; }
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
