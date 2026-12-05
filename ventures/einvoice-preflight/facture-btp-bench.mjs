// Facture électronique dans le BTP: an invented French subcontractor's invoice in autoliquidation
// (art. 283, 2 nonies du CGI, the premise of the creator's "btp" example), made by the creator
// (generate.mjs) with the France profile and then changed one habit at a time: the VAT category,
// the rate, the mention, the buyer's identifiers, the units written as on paper, and a retenue de
// garantie typed as a discount. It measures what facture-electronique-btp.html says: which of these
// the official rules reject, which only this tool's own checks catch, and which nothing catches.
//
//   npm i --no-save slimdom fontoxpath     # the official rules (else the official column is null)
//   node facture-btp-bench.mjs             # prints the table quoted on the page
//
// Two checks per file, as in reverse-charge-bench.mjs, with the France profile:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) Schematron plus FNFE-MPE's BR-FR rules.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by editing
// the correct XML instead, so the checks still run. Invented figures; an observation about
// generated files, not a legal or tax claim, and not a plateforme agréée's acceptance.
import { pathToFileURL } from "node:url";
import { generateInvoice, FR_REQUIRED_NOTES } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const REASON = "Autoliquidation, art. 283, 2 nonies du CGI";
const notes = Object.entries(FR_REQUIRED_NOTES).map(([subject, text]) => ({ subject, text }));

/** An electrician in Bordeaux, subcontractor on a building site, invoices the main contractor. */
export function draft() {
  return {
    number: "F-2026-0330",
    issue_date: "2026-11-02",
    due_date: "2026-12-02",
    delivery_date: "2026-10-30",
    currency: "EUR",
    order_reference: "Contrat de sous-traitance ST-2026-18",
    buyer_reference: "Chantier 12 quai des Chartrons",
    billing_mode: "M1",
    notes,
    seller: {
      name: "Exemple Électricité SARL", street: "21 rue des Artisans", postal_code: "33000", city: "Bordeaux", country: "FR",
      vat_id: "FR48333333334", legal_id: "333333334", endpoint: { scheme: "0225", id: "333333334" },
      contact: { name: "Paul Exemple", phone: "+33 5 12 34 56 78", email: "factures@exemple-elec.example" },
    },
    buyer: {
      name: "Bâtiment Exemple SAS", street: "10 quai des Chartrons", postal_code: "33000", city: "Bordeaux", country: "FR",
      vat_id: "FR50444444442", legal_id: "444444442", endpoint: { scheme: "0225", id: "444444442" },
    },
    payment: { iban: "FR7630006000011234567890189", account_name: "Exemple Électricité SARL" },
    lines: [
      { description: "Installation électrique, 2e étage", quantity: 32, unit: "HUR", unit_price: 55, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" },
      { description: "Pose de chemins de câbles", quantity: 46, unit: "MTR", unit_price: 18, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" },
      { description: "Fournitures électriques", quantity: 1, unit: "LS", unit_price: 740, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" },
    ],
  };
}

/** 32 h x 55 + 46 m x 18 + 740 = 3,328.00 net; no VAT on the invoice in autoliquidation. */
export const NET = 3328;

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "france" });
const lines = (d, f) => { d.lines = d.lines.map((l) => f({ ...l })); return d; };
const unitDraft = (code, typed) => lines(draft(), (l) => ({ ...l, unit: l.unit === code ? typed : l.unit }));
const withDraft = (f) => () => { const d = draft(); f(d); return { draft: d }; };

// XML edits for drafts the creator refuses (what software without the creator's checks sends).
const dropReasons = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason(?:Code)?>[^<]*<\/cbc:TaxExemptionReason(?:Code)?>/g, "");
const dropReasonText = (xml) => xml.replace(/\s*<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/g, "");
const aeAt20 = (xml) => xml.replaceAll(/(<cbc:ID>AE<\/cbc:ID>\s*<cbc:Percent>)0(<\/cbc:Percent>)/g, "$120$2");
const unit = (from, to) => (xml) => xml.replace(`unitCode="${from}"`, `unitCode="${to}"`);
const dropBuyerIds = (xml) => xml
  .replace(/(<cac:AccountingCustomerParty>[\s\S]*?)\s*<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/, "$1")
  .replace(/(<cac:AccountingCustomerParty>[\s\S]*?<cac:PartyLegalEntity>[\s\S]*?)\s*<cbc:CompanyID[^>]*>[^<]*<\/cbc:CompanyID>/, "$1");

/** Each case: a label (French, the page's) and a function giving { draft, edit? }. */
export const CASES = [
  ["juste : AE, 0 %, mention « Autoliquidation » et code VATEX-EU-AE, n° de TVA des deux parties", () => ({ draft: draft() })],
  ["mention seulement en code (VATEX-EU-AE), sans texte", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; return l; }), edit: dropReasonText })],
  ["mention seulement en texte, sans code", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason_code; return l; }) })],
  ["AE sans aucune mention (ni texte ni code)", () => ({ draft: lines(draft(), (l) => { delete l.tax_reason; delete l.tax_reason_code; return l; }), edit: dropReasons })],
  ["entreprise principale sans n° de TVA, avec son SIREN", withDraft((d) => { delete d.buyer.vat_id; })],
  ["entreprise principale sans n° de TVA ni SIREN", () => ({ draft: (() => { const d = draft(); delete d.buyer.vat_id; delete d.buyer.legal_id; return d; })(), edit: dropBuyerIds })],
  ["TVA à 20 % facturée quand même (catégorie S)", () => ({ draft: lines(draft(), (l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price, tax_percent: 20 })) })],
  ["AE avec 20 % au lieu de 0 %", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_percent: 20 })), edit: aeAt20 })],
  ["exonérée (E) au lieu de AE, mention « Autoliquidation »", () => ({ draft: lines(draft(), (l) => ({ ...l, tax_category: "E", tax_reason_code: "" })) })],
  // Units: the file carries the abbreviation as software with a free-text unit box sends it
  // (raw: true); the creator column says what the creator does with the same typed unit.
  ["heures écrites « h » au lieu de HUR", () => ({ draft: unitDraft("HUR", "h"), edit: unit("HUR", "h"), raw: true })],
  ["mètres linéaires écrits « ml » au lieu de MTR", () => ({ draft: unitDraft("MTR", "ml"), edit: unit("MTR", "ml"), raw: true })],
  ["fournitures écrites « ens » (ensemble) au lieu d'un code", () => ({ draft: unitDraft("LS", "ens"), edit: unit("LS", "ens"), raw: true })],
  ["fournitures écrites « forfait » au lieu de LS", () => ({ draft: unitDraft("LS", "forfait"), edit: unit("LS", "forfait"), raw: true })],
  ["retenue de garantie de 5 % saisie comme remise sur la facture", withDraft((d) => { d.allowances = [{ reason: "Retenue de garantie 5 %", amount: NET * 0.05, tax_category: "AE", tax_percent: 0, tax_reason: REASON, tax_reason_code: "VATEX-EU-AE" }]; })],
  ["sans référence au chantier ni au contrat", withDraft((d) => { delete d.order_reference; delete d.buyer_reference; })],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)], other: [...new Set(other)] };
}

async function check(xml) {
  const profile = "france";
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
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
    rows.push({ label, refused, refusedText: g.ok ? [] : g.errors, warned: g.ok ? g.warnings.map((w) => w.path) : [], xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "aucun" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const creator = r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") : r.warned.length ? "warns " + r.warned.join(", ") : "ok";
    console.log(`${r.label} | ${creator} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
