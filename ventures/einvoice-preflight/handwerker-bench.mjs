// "E-Rechnung für Handwerker": a painter's (Malerbetrieb) invoice to a property manager, the kind a
// trade business writes every week, made by the creator (generate.mjs) and then changed one
// habit from paper at a time: units written as on a paper invoice ("Std", "m2", "qm", "lfm",
// "psch"), no order reference in BT-10, no phone or e-mail of the contact, a customer with name
// only, no date of the work, the call-out charge as a document-level charge. It measures what
// e-rechnung-handwerker.html says: which of these the official rules reject, which only this
// tool's own checks catch, and which nothing catches.
//
//   node handwerker-bench.mjs      # prints the table quoted on the page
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

/** A painter in Kassel invoices a property manager for a stairwell: hours, areas, metres, a lump sum. */
export function draft() {
  return {
    number: "MB-2026-118",
    issue_date: "2026-11-20",
    due_date: "2026-12-04",
    delivery_date: "2026-11-18",
    currency: "EUR",
    buyer_reference: "Auftrag 2026-311 Treppenhaus Goethestr. 7",
    seller: {
      name: "Malerbetrieb Muster GmbH", street: "Wilhelmshöher Allee 40", postal_code: "34117", city: "Kassel", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@maler-muster.example" },
      contact: { name: "Tom Muster", phone: "+49 561 123456", email: "rechnung@maler-muster.example" },
    },
    buyer: {
      name: "Hausverwaltung Nordhessen GmbH", street: "Friedrich-Ebert-Str. 2", postal_code: "34119", city: "Kassel", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "rechnungseingang@hv-nordhessen.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Wände und Decken Treppenhaus streichen", quantity: 85, unit: "m²", unit_price: 14, tax_percent: 19 },
      { description: "Sockelleisten lackieren", quantity: 42, unit: "lfm", unit_price: 6.5, tax_percent: 19 },
      { description: "Ausbesserung Putzschäden", quantity: 3.5, unit: "Std", unit_price: 58, tax_percent: 19 },
      { description: "Abdeckarbeiten und Baustelleneinrichtung", quantity: 1, unit: "pauschal", unit_price: 120, tax_percent: 19 },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
// A paper abbreviation written straight into the file, as an invoicing program that copies the
// unit field does: applied to the creator's output (the creator itself writes the code).
const unitAs = (code, raw) => Object.assign((xml) => xml.replaceAll(`unitCode="${code}"`, `unitCode="${raw}"`), { always: true });
const drop = (re) => (xml) => xml.replace(re, "");

/** Each case: a label (German, the page's), and a function giving { draft, edit? }: `edit` makes
 * the file from the correct XML when the creator refuses the draft (or always, for `unitAs`). */
export const CASES = [
  ["richtig: Einheiten als Code (MTK, MTR, HUR, LS), Auftragsnummer in BT-10", () => ({ draft: draft() })],
  ["Stunden als „Std“ statt HUR", () => ({ draft: draft(), edit: unitAs("HUR", "Std") })],
  ["Quadratmeter als „m2“ statt MTK", () => ({ draft: draft(), edit: unitAs("MTK", "m2") })],
  ["Quadratmeter als „qm“ statt MTK", () => ({ draft: draft(), edit: unitAs("MTK", "qm") })],
  ["laufende Meter als „lfm“ statt MTR", () => ({ draft: draft(), edit: unitAs("MTR", "lfm") })],
  ["Pauschale als „psch“ statt LS", () => ({ draft: draft(), edit: unitAs("LS", "psch") })],
  ["Pauschale als Stück (C62)", () => ({ draft: (() => { const d = draft(); d.lines[3].unit = "C62"; return d; })() })],
  ["ohne Auftragsnummer oder Leitweg-ID (BT-10 leer)", () => ({ draft: (() => { const d = draft(); delete d.buyer_reference; return d; })(), edit: drop(/\s*<cbc:BuyerReference>[^<]*<\/cbc:BuyerReference>/) })],
  ["Ansprechpartner ohne Telefon", () => ({ draft: (() => { const d = draft(); delete d.seller.contact.phone; return d; })(), edit: drop(/\s*<cbc:Telephone>[^<]*<\/cbc:Telephone>/) })],
  ["Ansprechpartner ohne E-Mail", () => ({ draft: (() => { const d = draft(); delete d.seller.contact.email; return d; })(), edit: drop(/\s*<cbc:ElectronicMail>[^<]*<\/cbc:ElectronicMail>/) })],
  ["Kunde nur mit Namen, ohne Anschrift", () => ({ draft: (() => { const d = draft(); delete d.buyer.street; delete d.buyer.postal_code; delete d.buyer.city; return d; })(), edit: (x) => x.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cbc:StreetName>[^<]*<\/cbc:StreetName>\s*<cbc:CityName>[^<]*<\/cbc:CityName>\s*<cbc:PostalZone>[^<]*<\/cbc:PostalZone>\s*/, "$1") })],
  ["ohne Leistungsdatum", () => ({ draft: (() => { const d = draft(); delete d.delivery_date; return d; })() })],
  ["Anfahrt als Zuschlag auf die ganze Rechnung statt als Position", () => ({ draft: (() => { const d = draft(); d.charges = [{ reason: "Anfahrtspauschale", amount: 35, tax_percent: 19 }]; return d; })() })],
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
    if (c.edit && (c.edit.always || !xml)) xml = c.edit(xml ?? base.xml);
    rows.push({ label, refused, refusedText: g.ok ? [] : g.errors, warned: g.ok ? [...new Set((g.warnings || []).map((w) => w.path))] : [], xml, result: xml ? await check(xml) : null });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    console.log(`${r.label} | ${r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") : r.warned.length ? "ok, warns " + r.warned.join(", ") : "ok"} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
