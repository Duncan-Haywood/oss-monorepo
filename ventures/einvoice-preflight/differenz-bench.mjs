// Differenzbesteuerung (§ 25a UStG) in der E-Rechnung: a used-car dealer in Hannover sells a
// car bought from a private person to a care service, under the margin scheme (category E, the
// § 14a Abs. 6 UStG wording "Gebrauchtgegenstände/Sonderregelung" and the code VATEX-EU-F), with
// a new set of winter tyres at 19 % on the same invoice. The creator (generate.mjs) writes the
// XRechnung (UBL), then one thing changes at a time: the wording, the code, the category, the
// rate. It measures what e-rechnung-differenzbesteuerung.html says: which of these the official
// rules reject, which only this tool's own checks catch, and which nothing catches.
//
//   node differenz-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in steuerfrei-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the correct XML instead, so the checks still run. Whether the margin scheme applies is
// a tax question the file cannot answer; this measures files, it is not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const WORDING = "Gebrauchtgegenstände/Sonderregelung";
export const CODE = "VATEX-EU-F";

/** A dealer in Hannover invoices a care service in Celle: one used car (E, margin) and tyres (19 %). */
export function draft() {
  return {
    number: "GW-2026-0187",
    issue_date: "2026-12-03",
    due_date: "2026-12-17",
    delivery_date: "2026-12-03",
    currency: "EUR",
    buyer_reference: "Fuhrpark",
    order_reference: "Kaufvertrag 0187",
    seller: {
      name: "Autohaus Muster GmbH", street: "Vahrenwalder Straße 200", postal_code: "30165", city: "Hannover", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@autohaus-muster.example" },
      contact: { name: "Jens Muster", phone: "+49 511 123456", email: "rechnung@autohaus-muster.example" },
    },
    buyer: {
      name: "Pflegedienst Allerland GmbH", street: "Bahnhofstraße 3", postal_code: "29221", city: "Celle", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "rechnung@pflegedienst-allerland.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Gebrauchtwagen VW Caddy, Erstzulassung 2021, FIN WVGZZZ2KZMX000000", quantity: 1, unit: "pieces", unit_price: 14900, tax_category: "E", tax_percent: 0, tax_reason: WORDING, tax_reason_code: CODE },
      { description: "Winterkompletträder, neu", quantity: 4, unit: "pieces", unit_price: 150, tax_percent: 19 },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const car = (d, f) => { d.lines[0] = f({ ...d.lines[0] }); return d; };

// XML edits for drafts the creator refuses (applied to the correct file).
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };
const dropReasonText = (xml) => must(xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, ""), xml, "reason text");
const eAt = (pct) => (xml) => must(xml.replaceAll("<cbc:ID>E</cbc:ID>\n        <cbc:Percent>0</cbc:Percent>", `<cbc:ID>E</cbc:ID>\n        <cbc:Percent>${pct}</cbc:Percent>`), xml, "E rate");
const eAs = (cat) => (xml) => must(xml.replaceAll("<cbc:ID>E</cbc:ID>", `<cbc:ID>${cat}</cbc:ID>`), xml, `E as ${cat}`);

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["richtig: E, 0 %, „Gebrauchtgegenstände/Sonderregelung“ und VATEX-EU-F", () => ({ draft: draft() })],
  ["Angabe nur als Text, ohne Code", () => ({ draft: car(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["nur der Code VATEX-EU-F, ohne Text", () => ({ draft: car(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["„Differenzbesteuert nach § 25a UStG“ statt der Angabe", () => ({ draft: car(draft(), (l) => ({ ...l, tax_reason: "Differenzbesteuert nach § 25a UStG" })) })],
  ["„steuerfrei“ mit VATEX-EU-F", () => ({ draft: car(draft(), (l) => ({ ...l, tax_reason: "steuerfrei" })) })],
  ["Code für Kunstgegenstände (VATEX-EU-I) beim Auto", () => ({ draft: car(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-EU-I" })) })],
  ["Code der Steuerschuldnerschaft (VATEX-EU-AE) bei Kategorie E", () => ({ draft: car(draft(), (l) => ({ ...l, tax_reason_code: "VATEX-EU-AE" })) })],
  ["Kategorie AE mit VATEX-EU-AE und der Angabe", () => ({ draft: car(draft(), (l) => ({ ...l, tax_category: "AE", tax_reason_code: "VATEX-EU-AE" })) })],
  ["Kategorie AE mit VATEX-EU-AE, ohne die Angabe", () => ({ draft: car(draft(), (l) => ({ ...l, tax_category: "AE", tax_reason: "Steuerschuldnerschaft des Leistungsempfängers", tax_reason_code: "VATEX-EU-AE" })) })],
  // The creator upper-cases a code, so this file is always the edited one.
  ["Code in Kleinbuchstaben (vatex-eu-f)", () => ({ edit: (x) => must(x.replace(CODE, "vatex-eu-f"), x, "code") })],
  ["E mit 19 % statt 0 %", () => ({ draft: car(draft(), (l) => ({ ...l, tax_percent: 19 })), edit: eAt(19) })],
  ["Nullsatz (Z) statt E, mit Angabe und Code", () => ({ draft: car(draft(), (l) => ({ ...l, tax_category: "Z" })), edit: eAs("Z") })],
  ["nicht steuerbar (O) statt E", () => ({ draft: car(draft(), (l) => ({ ...l, tax_category: "O" })), edit: eAs("O") })],
  ["Normalsatz (S) 19 % auf den ganzen Preis, mit Angabe", () => ({ draft: car(draft(), (l) => ({ ...l, tax_category: "S", tax_percent: 19 })) , edit: (x) => eAt(19)(x).replaceAll("<cbc:ID>E</cbc:ID>", "<cbc:ID>S</cbc:ID>") })],
  ["Normalsatz (S) 19 % auf den ganzen Preis, ohne Angabe", () => ({ draft: car(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 19 })) })],
  ["Marge als eigene 19-%-Zeile ausgewiesen", () => {
    const d = draft();
    // Bought for 12,000, sold for 14,900: the 2,900 margin includes 463.03 VAT, shown on its own line.
    d.lines.splice(0, 1,
      { ...d.lines[0], unit_price: 12000 },
      { description: "Marge Gebrauchtwagen (netto)", quantity: 1, unit: "pieces", unit_price: 2436.97, tax_percent: 19 });
    return { draft: d };
  }],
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
