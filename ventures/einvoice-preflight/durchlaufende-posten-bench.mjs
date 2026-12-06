// Durchlaufende Posten in der E-Rechnung: a law firm invoices a company for its fee (19 %) and
// passes on a court fee it paid in the client's name (a pass-through amount, which German VAT law
// keeps out of the consideration: § 10 Abs. 1 UStG, Abschnitt 10.4 UStAE; Article 79(c) of
// Directive 2006/112/EC). EN 16931 has no VAT category called "pass-through", so software writes
// it in several ways. The creator (generate.mjs) writes the XRechnung (UBL) for each, and each
// file is checked by the preflight. It measures what e-rechnung-durchlaufende-posten.html says:
// which ways the official rules reject, which pass, and which pass while carrying the wrong VAT.
//
//   node durchlaufende-posten-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in steuerfrei-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the XML of a draft it accepts, so the checks still run: those files stand for ones
// written by other software. Whether an amount is a pass-through is a tax question the file
// cannot answer; this measures files, it is not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const REASON = "Durchlaufender Posten (§ 10 Abs. 1 UStG), verauslagt im Namen und für Rechnung des Mandanten";
export const CODE = "VATEX-EU-79-C";
export const FEE = 1200;
export const COURT = 438;

const FEE_LINE = { description: "Anwaltliche Vertretung, Verfahren 3 O 112/26", quantity: 1, unit: "pieces", unit_price: FEE, tax_percent: 19 };
const COURT_LINE = { description: "Gerichtskostenvorschuss LG Köln, Az. 3 O 112/26", quantity: 1, unit: "pieces", unit_price: COURT };

/** A law firm in Köln invoices a client company: its fee (19 %) and the court fee it advanced. */
export function draft(court = { tax_category: "E", tax_percent: 0, tax_reason: REASON, tax_reason_code: CODE }) {
  const d = {
    number: "RA-2026-0877",
    issue_date: "2026-11-30",
    due_date: "2026-12-14",
    delivery_date: "2026-11-27",
    currency: "EUR",
    buyer_reference: "Rechtsabteilung",
    order_reference: "Mandat 2026-112",
    seller: {
      name: "Kanzlei Muster Rechtsanwälte PartG mbB", street: "Domstraße 1", postal_code: "50668", city: "Köln", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@kanzlei-muster.example" },
      contact: { name: "Jana Muster", phone: "+49 221 123456", email: "rechnung@kanzlei-muster.example" },
    },
    buyer: {
      name: "Rheinbau GmbH", street: "Industriestraße 7", postal_code: "50735", city: "Köln", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@rheinbau.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [{ ...FEE_LINE }],
  };
  if (court) d.lines.push({ ...COURT_LINE, ...court });
  return d;
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };

// The court fee as its own invoice, not subject to VAT (O): no VAT IDs on it (BR-O-02, -03, -04),
// so the seller is named by its register entry (BR-CO-26).
function separateO() {
  const d = draft(null);
  d.number = "RA-2026-0877-A";
  d.lines = [{ ...COURT_LINE, tax_category: "O", tax_percent: 0, tax_reason: "Nicht steuerbar: durchlaufender Posten (§ 10 Abs. 1 UStG)" }];
  delete d.seller.vat_id;
  delete d.buyer.vat_id;
  d.seller.tax_number = "214/5678/0123";
  d.seller.company_id = "PR 1234";
  return d;
}

// Edits made on the correct file (fee 19 % + court fee E) for drafts the creator refuses.
const eToO = (xml) => must(
  xml.replaceAll("<cbc:ID>E</cbc:ID>", "<cbc:ID>O</cbc:ID>").replace(/\s*<cbc:TaxExemptionReasonCode>[^<]*<\/cbc:TaxExemptionReasonCode>/g, ""),
  xml, "E as O");
const eToS0 = (xml) => must(
  xml.replaceAll("<cbc:ID>E</cbc:ID>", "<cbc:ID>S</cbc:ID>").replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, ""),
  xml, "E as S 0 %");
// The fee-only file with the court fee added to the amount due, mentioned only in a note.
const addToPayable = (xml) => {
  const m = xml.match(/<cbc:PayableAmount currencyID="EUR">([\d.]+)<\/cbc:PayableAmount>/);
  if (!m) throw new Error("no PayableAmount");
  return must(xml.replace(m[0], `<cbc:PayableAmount currencyID="EUR">${(Number(m[1]) + COURT).toFixed(2)}</cbc:PayableAmount>`), xml, "payable");
};

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["eigene Position, E 0 %, Hinweis als Text und Code VATEX-EU-79-C", () => ({ draft: draft() })],
  ["eigene Position, E 0 %, Hinweis nur als Text", () => ({ draft: draft({ tax_category: "E", tax_percent: 0, tax_reason: REASON }) })],
  ["eigene Position, E 0 %, ganz ohne Hinweis", () => ({ draft: draft({ tax_category: "E", tax_percent: 0 }),
    edit: (x) => must(x.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, ""), x, "reasons") })],
  ["Zuschlag auf Belegebene (BG-21), E 0 %, mit Hinweis und Code", () => ({ draft: { ...draft(null),
    charges: [{ reason: "Gerichtskostenvorschuss LG Köln (durchlaufender Posten)", amount: COURT, tax_category: "E", tax_percent: 0, tax_reason: REASON, tax_reason_code: CODE }] } })],
  ["eigene Position, nicht steuerbar (O), neben der 19-%-Position", () => ({
    draft: draft({ tax_category: "O", tax_percent: 0, tax_reason: "Nicht steuerbar: durchlaufender Posten" }), edit: eToO })],
  ["eigene Rechnung nur für den Posten, O, ohne USt-IdNrn.", () => ({ draft: separateO() })],
  ["eigene Position, Nullsatz (Z)", () => ({ draft: draft({ tax_category: "Z", tax_percent: 0 }) })],
  ["eigene Position, Normalsatz (S) mit 0 %", () => ({ draft: draft({ tax_category: "S", tax_percent: 0 }), edit: eToS0 })],
  ["eigene Position mit 19 % (S) abgerechnet", () => ({ draft: draft({ tax_percent: 19 }) })],
  ["Betrag nur im Bemerkungsfeld, zum Zahlbetrag addiert", () => ({
    draft: { ...draft(null), note: `Zzgl. verauslagter Gerichtskostenvorschuss ${COURT},00 EUR (durchlaufender Posten).` }, edit: addToPayable, editAlways: true })],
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
    const refusedText = g.ok ? [] : g.errors;
    let xml = g.ok ? g.xml : null;
    if (c.editAlways) xml = c.edit(xml);
    else if (!xml && c.edit) xml = c.edit(base.xml);
    rows.push({ label, refused: refusedText.map((e) => e.path ?? e.field ?? String(e)), refusedText, xml, result: xml ? await check(xml) : null });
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
