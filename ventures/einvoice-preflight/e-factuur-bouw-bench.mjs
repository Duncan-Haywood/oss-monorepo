// E-factuur in de bouw: an invented Belgian subcontractor's Peppol invoice under the construction
// reverse charge (verlegging van heffing, the medecontractant scheme of art. 20 KB nr. 1), made by
// the creator (generate.mjs) with the Peppol profile and then changed one habit at a time: the VAT
// category, the rate, the mention (the wording required since 1 January 2023 or the old one), the
// buyer's identifiers, the units written as on paper, and a retention typed as a discount. It
// measures what e-factuur-bouw-medecontractant.html says: which of these the official rules
// reject, which only this tool's own checks catch, and which nothing catches.
//
//   npm i --no-save slimdom fontoxpath     # the official rules (else the official column is null)
//   node e-factuur-bouw-bench.mjs          # prints the table quoted on the page
//
// Two checks per file, as in belgium-peppol-bench.mjs, with the Peppol profile:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and Peppol BIS Billing 3.0 Schematron.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by editing
// the correct XML instead, so the checks still run. The enterprise numbers are the made-up ones of
// belgium-peppol-bench.mjs (valid check digits, not meant to name a real company). Invented
// figures; an observation about generated files, not a legal or tax claim, and not an access
// point's acceptance.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

/**
 * The mention art. 20 § 3 KB nr. 1 asks for since 1 January 2023 (KB of 26 October 2022, BS
 * 10 November 2022), as quoted by Belgian practitioners; see the page's sources.
 */
export const MENTION = "Verlegging van heffing. Bij gebrek aan schriftelijke betwisting binnen een termijn van één maand na de ontvangst van de factuur, wordt de afnemer geacht te erkennen dat hij een belastingplichtige is gehouden tot de indiening van periodieke aangiften. Als die voorwaarde niet vervuld is, is de afnemer ten aanzien van die voorwaarde aansprakelijk voor de betaling van de verschuldigde belasting, interesten en geldboeten.";
/** The wording used before 2023, still found in invoicing software templates. */
export const OLD_MENTION = "Btw te voldoen door de medecontractant, art. 20 KB nr. 1";

/** An electrician in Ghent, subcontractor on a building site, invoices the main contractor in Antwerp. */
export function draft() {
  return {
    number: "F-2026-0187",
    issue_date: "2026-11-27",
    due_date: "2026-12-27",
    delivery_date: "2026-11-25",
    currency: "EUR",
    order_reference: "Onderaannemingscontract OA-2026-31",
    buyer_reference: "Werf Meir 5 Antwerpen",
    seller: {
      name: "Voorbeeld Elektro BV", street: "Veldstraat 10", postal_code: "9000", city: "Gent", country: "BE",
      vat_id: "BE0123456749", legal_id: "0123456749",
      endpoint: { scheme: "0208", id: "0123456749" },
      contact: { name: "An Peeters", email: "facturen@voorbeeld-elektro.example" },
    },
    buyer: {
      name: "Voorbeeld Bouw NV", street: "Meir 5", postal_code: "2000", city: "Antwerpen", country: "BE",
      vat_id: "BE0765432146", legal_id: "0765432146",
      endpoint: { scheme: "0208", id: "0765432146" },
    },
    payment: { iban: "BE71096123456769", account_name: "Voorbeeld Elektro BV" },
    lines: [
      { description: "Elektrische installatie, 2de verdieping", quantity: 32, unit: "HUR", unit_price: 58, tax_category: "AE", tax_percent: 0, tax_reason: MENTION, tax_reason_code: "VATEX-EU-AE" },
      { description: "Kabelgoten plaatsen", quantity: 46, unit: "MTR", unit_price: 19, tax_category: "AE", tax_percent: 0, tax_reason: MENTION, tax_reason_code: "VATEX-EU-AE" },
      { description: "Elektrisch materiaal", quantity: 1, unit: "LS", unit_price: 810, tax_category: "AE", tax_percent: 0, tax_reason: MENTION, tax_reason_code: "VATEX-EU-AE" },
    ],
  };
}

/** 32 h x 58 + 46 m x 19 + 810 = 3,540.00 net; no VAT on the invoice under the reverse charge. */
export const NET = 3540;

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "peppol" });
const lines = (d, f) => { d.lines = d.lines.map((l) => f({ ...l })); return d; };
const unitDraft = (code, typed) => lines(draft(), (l) => ({ ...l, unit: l.unit === code ? typed : l.unit }));
const withDraft = (f) => () => { const d = draft(); f(d); return { draft: d }; };

// XML edits for drafts the creator refuses (what software without the creator's checks sends).
const dropReasons = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, "");
const dropReasonText = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, "");
const aeAt = (rate) => (xml) => xml.replaceAll(/(<cbc:ID>AE<\/cbc:ID>\s*<cbc:Percent>)0(<\/cbc:Percent>)/g, `$1${rate}$2`);
// Category O with the old wording, both VAT IDs kept: what a template with an "outside scope" box sends.
const asO = (xml) => dropReasons(xml)
  .replaceAll(/<cbc:ID>AE<\/cbc:ID>(\s*)<cbc:Percent>0<\/cbc:Percent>/g, "<cbc:ID>O</cbc:ID>")
  .replace(/(<cac:TaxSubtotal>[\s\S]*?<cbc:ID>O<\/cbc:ID>)/, `$1<cbc:TaxExemptionReason>${OLD_MENTION}</cbc:TaxExemptionReason>`);
const unit = (from, to) => (xml) => xml.replace(`unitCode="${from}"`, `unitCode="${to}"`);
const dropBuyerIds = (xml) => xml
  .replace(/(<cac:AccountingCustomerParty>[\s\S]*?)\s*<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/, "$1")
  .replace(/(<cac:AccountingCustomerParty>[\s\S]*?<cac:PartyLegalEntity>[\s\S]*?)\s*<cbc:CompanyID[^>]*>[^<]*<\/cbc:CompanyID>/, "$1");

/** Each case: a label (Dutch, the page's) and a function giving { draft, edit?, raw? }. */
export const CASES = [
  ["juist: AE, 0 %, de vermelding van 2023 en de code VATEX-EU-AE, btw-nummer van beide partijen", () => ({ draft: draft() })],
  ["oude vermelding (“Btw te voldoen door de medecontractant”) in plaats van die van 2023", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_reason: OLD_MENTION })) })],
  ["alleen de code VATEX-EU-AE, zonder tekst", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["alleen de tekst, zonder code", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["AE zonder enige vermelding (geen tekst, geen code)", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["hoofdaannemer zonder btw-nummer, met ondernemingsnummer", withDraft((d) => { delete d.buyer.vat_id; })],
  ["hoofdaannemer zonder btw-nummer en zonder ondernemingsnummer", () => ({ draft: (() => { const d = draft(); delete d.buyer.vat_id; delete d.buyer.legal_id; return d; })(), edit: dropBuyerIds })],
  ["toch 21 % btw aangerekend (categorie S)", () => ({ draft: lines(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 21 })) })],
  ["AE met 21 % in plaats van 0 %", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_percent: 21 })), edit: aeAt(21) })],
  ["AE met 6 % (renovatietarief) in plaats van 0 %", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_percent: 6 })), edit: aeAt(6) })],
  ["vrijgesteld (E) in plaats van AE, vermelding “Verlegging van heffing”", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "E", tax_reason_code: "" })) })],
  ["niet onderworpen (O) in plaats van AE, oude vermelding", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "O", tax_reason: OLD_MENTION, tax_reason_code: "" })), edit: asO })],
  // Units: the file carries the abbreviation as software with a free-text unit box sends it
  // (raw: true); the creator column says what the creator does with the same typed unit.
  ["uren geschreven als “u” in plaats van HUR", () => ({ draft: unitDraft("HUR", "u"), edit: unit("HUR", "u"), raw: true })],
  ["uren geschreven als “uur” in plaats van HUR", () => ({ draft: unitDraft("HUR", "uur"), edit: unit("HUR", "uur"), raw: true })],
  ["lopende meter geschreven als “lm” in plaats van MTR", () => ({ draft: unitDraft("MTR", "lm"), edit: unit("MTR", "lm"), raw: true })],
  ["materiaal geschreven als “st” (stuks) in plaats van een code", () => ({ draft: unitDraft("LS", "st"), edit: unit("LS", "st"), raw: true })],
  ["materiaal geschreven als “forfait” in plaats van LS", () => ({ draft: unitDraft("LS", "forfait"), edit: unit("LS", "forfait"), raw: true })],
  ["inhouding van 5 % waarborg ingevoerd als korting op de factuur", withDraft((d) => { d.allowances = [{ reason: "Inhouding waarborg 5 %", amount: NET * 0.05, tax_category: "AE", tax_percent: 0, tax_reason: MENTION, tax_reason_code: "VATEX-EU-AE" }]; })],
  ["geen verwijzing naar werf of contract", withDraft((d) => { delete d.order_reference; delete d.buyer_reference; })],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)], other: [...new Set(other)] };
}

async function check(xml) {
  const profile = "peppol";
  const doc = [{ name: "x.xml", source: xml }];
  const builtin = (await preflightDocuments(doc, { profile })).reports[0];
  const withOfficial = (await preflightDocuments(doc, { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  const builtinIds = new Set(builtin.errors.map((f) => f.rule));
  return {
    builtin: split(builtin.errors),
    official: ran ? split(withOfficial.errors.filter((f) => !builtinIds.has(f.rule) || f.source)) : null,
  };
}

/** For each case: whether the creator refused it (and why), its warnings, and both checks. */
export async function caseTable() {
  const base = gen(draft());
  if (!base.ok) throw new Error(`the creator refused the example draft: ${JSON.stringify(base.errors)}`);
  const rows = [];
  for (const [label, make] of CASES) {
    const c = make();
    const g = gen(c.draft);
    let xml = g.ok && !c.raw ? g.xml : null;
    const refused = g.ok ? [] : g.errors.map((e) => e.path ?? e.field ?? String(e));
    if (!xml) {
      if (!c.edit) { rows.push({ label, refused, refusedText: g.errors, warned: [], xml: null, result: null }); continue; }
      xml = c.edit(base.xml);
    }
    const written = g.ok && c.raw ? [...new Set([...g.xml.matchAll(/unitCode="([^"]+)"/g)].map((m) => m[1]))] : [];
    rows.push({ label, refused, refusedText: g.ok ? [] : g.errors, warned: g.ok ? g.warnings.map((w) => w.path) : [], written, xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "geen" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const creator = r.refused.length
      ? "refused " + [...new Set(r.refused)].join(", ") + " :: " + r.refusedText.map((e) => e.message ?? "").join(" / ")
      : (r.written.length ? `writes ${r.written.join("/")} ` : "") + (r.warned.length ? "warns " + r.warned.join(", ") : "ok");
    console.log(`${r.label} | ${creator} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
