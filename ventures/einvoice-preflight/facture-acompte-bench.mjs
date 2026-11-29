// Facture d'acompte et facture de solde en facture électronique: the creator (generate.mjs) writes one
// invented French job, a deposit invoice (386) and then the final invoice (380) that settles it, and the
// official rules check each file. It measures what facture-acompte-electronique.html says: which type
// codes France accepts (BR-FR-04), and which ways of settling a deposit the official rules catch.
//
//   npm i --no-save slimdom fontoxpath     # the official rules
//   node facture-acompte-bench.mjs         # prints the tables quoted on the page
//
// Two checks per file, as in creer-facture-electronique-bench.mjs:
//   built-in   the preflight's own rules with the file's profile. Always runs.
//   official   the published EN 16931 (CEN) Schematron plus FNFE-MPE's BR-FR rules (profile france),
//              KoSIT's XRechnung rules (xrechnung) or OpenPeppol's (peppol), on the plain-JS route.
//              Only when slimdom and fontoxpath are installed; otherwise null.
//
// The job: a joinery in Lyon supplies and fits windows for a company in Paris, 12,000 euro net at 20 %,
// a 30 % deposit invoiced and paid before delivery. Invented figures; an observation about generated
// files, not a legal or tax claim, and not a plateforme agréée's acceptance.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { generateFacturX } from "./facturx-pdf.mjs";
import { readFontsSync } from "./facturx-pdf-node.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { FR_REQUIRED_NOTES } from "./generate.mjs";

/** The deposit invoice the final one settles: 30 % of 12,000 net, VAT 20 %, paid. */
export const DEPOSIT = { number: "FA-2026-0041", date: "2026-10-05", net: 3600, vat: 720, gross: 4320 };
export const TOTAL = { net: 12000, vat: 2400, gross: 14400 };

const seller = {
  name: "Menuiserie Exemple SARL", street: "3 place Bellecour", postal_code: "69002", city: "Lyon", country: "FR",
  vat_id: "FR46222222226", legal_id: "222222226", endpoint: { scheme: "0225", id: "222222226" },
  contact: { name: "Claire Exemple", phone: "+33 4 12 34 56 78", email: "factures@menuiserie-exemple.example" },
};
const buyer = {
  name: "Atelier Exemple SARL", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR",
  vat_id: "FR14987654324", legal_id: "987654324", endpoint: { scheme: "0225", id: "987654324" },
};
const notes = Object.entries(FR_REQUIRED_NOTES).map(([subject, text]) => ({ subject, text }));

/** The French draft: the deposit (386) or the final invoice (380) for the whole job. */
export function frDraft(kind) {
  const deposit = kind === "deposit";
  return {
    type_code: deposit ? "386" : "380",
    number: deposit ? DEPOSIT.number : "F-2026-0118",
    issue_date: deposit ? DEPOSIT.date : "2026-11-20",
    // Service-public: the date of the sale is the day the deposit is paid, for a deposit invoice.
    delivery_date: deposit ? DEPOSIT.date : "2026-11-18",
    currency: "EUR",
    order_reference: "Devis D-2026-112",
    terms: deposit ? "Acompte de 30 % à la commande" : "Paiement à 30 jours",
    billing_mode: "B1",
    notes,
    seller, buyer,
    payment: { iban: "FR7630006000011234567890189", account_name: "Menuiserie Exemple SARL" },
    lines: deposit
      ? [{ description: "Acompte de 30 % sur le devis D-2026-112 : fourniture et pose de 6 fenêtres", quantity: 1, unit: "C62", unit_price: DEPOSIT.net, tax_percent: 20 }]
      : [{ description: "Fourniture et pose de 6 fenêtres PVC, devis D-2026-112", quantity: 6, unit: "C62", unit_price: TOTAL.net / 6, tax_percent: 20 }],
  };
}

function write(draft, format, profile = "france") {
  if (format === "pdf") {
    const r = generateFacturX(draft, { profile, fonts: readFontsSync() });
    if (!r.ok) throw new Error(`the creator refused a bench draft: ${JSON.stringify(r.errors)}`);
    return { name: "x.pdf", source: r.pdf, warnings: r.warnings.map((w) => w.path), xml: null };
  }
  const r = generateInvoice(draft, { format, profile });
  if (!r.ok) throw new Error(`the creator refused a bench draft: ${JSON.stringify(r.errors)}`);
  return { name: "x.xml", source: r.xml, xml: r.xml, warnings: r.warnings.map((w) => w.path) };
}

/** What the creator says to a draft: null when it writes the file, else its first error message. */
export function refusal(draft, profile = "france") {
  const r = generateInvoice(draft, { format: "ubl", profile });
  return r.ok ? null : r.errors[0].message;
}

/** Sets BT-3 in a written file, so a code the creator now refuses can still be put to the rules. */
function retype(xml, code) {
  return xml
    .replace(/<cbc:InvoiceTypeCode>\d+</, `<cbc:InvoiceTypeCode>${code}<`)
    .replace(/(<rsm:ExchangedDocument>[\s\S]*?<ram:TypeCode>)\d+</, `$1${code}<`);
}

const references = () => [{ number: DEPOSIT.number, date: DEPOSIT.date }];
const finalWith = (extra) => Object.assign(frDraft("final"), extra);

/** Part 1: each type code under France's rules, and 386 under XRechnung and Peppol. */
export const CODE_CASES = [];
for (const code of ["380", "386", "326", "875", "877"]) {
  for (const format of ["ubl", "cii"]) CODE_CASES.push({ label: `${code}, France, ${format.toUpperCase()}`, code, format, profile: "france" });
}
CODE_CASES.push({ label: "386, Factur-X (PDF), France", code: "386", format: "pdf", profile: "france" });

function germanDraft() {
  return {
    type_code: "386", number: "VR-2026-007", issue_date: "2026-10-05", due_date: "2026-10-19", currency: "EUR",
    buyer_reference: "BV Hafenstrasse 12", delivery_date: "2026-10-05", terms: "Zahlbar innerhalb von 14 Tagen",
    seller: {
      name: "Elektro Muster GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@elektro-muster.example" },
      contact: { name: "Erika Muster", phone: "+49 30 123456", email: "rechnung@elektro-muster.example" },
    },
    buyer: { name: "Bau Beispiel GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", vat_id: "DE123456788", endpoint: { scheme: "EM", id: "eingang@bau-beispiel.example" } },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [{ description: "Vorauszahlung laut Auftrag", quantity: 1, unit: "pieces", unit_price: 3600, tax_percent: 19 }],
  };
}
CODE_CASES.push({ label: "386, XRechnung UBL (Deutschland)", code: "386", format: "ubl", profile: "xrechnung" });
CODE_CASES.push({
  label: "386, Peppol BIS (Deutschland)", code: "386", format: "ubl", profile: "peppol",
  draft: () => {
    const d = germanDraft();
    d.seller.endpoint = { scheme: "9930", id: "DE136695976" };
    d.buyer.endpoint = { scheme: "0088", id: "4000001000005" };
    return d;
  },
});

function codeFile(c) {
  if (c.profile !== "france") {
    const d = c.draft ? c.draft() : germanDraft();
    return { ...write(d, c.format, c.profile), refused: refusal(d, c.profile) };
  }
  const d = frDraft(c.code === "386" ? "deposit" : "final");
  const refused = c.code === "380" || c.code === "386" ? null : refusal(Object.assign(frDraft("final"), { type_code: c.code }));
  if (c.format === "pdf") return { ...write(d, "pdf"), refused };
  const f = write(d, c.format);
  // A refused code is written as 380 and retyped, which is what software without this check sends.
  if (refused) f.source = f.xml = retype(f.xml, c.code);
  return { ...f, refused };
}

/** Part 2: the final invoice settled in different ways. [label, format, make]. */
export const FINAL_CASES = [
  ["Facture de solde sur le prix total, acompte TTC déduit (BT-113), facture d'acompte citée avec sa date (BT-25, BT-26), UBL", "ubl",
    () => write(finalWith({ prepaid: DEPOSIT.gross, preceding_invoices: references() }), "ubl")],
  ["la même en CII", "cii",
    () => write(finalWith({ prepaid: DEPOSIT.gross, preceding_invoices: references() }), "cii")],
  ["la même en Factur-X (PDF)", "pdf",
    () => write(finalWith({ prepaid: DEPOSIT.gross, preceding_invoices: references() }), "pdf")],
  ["Acompte déduit par une ligne négative (HT, TVA 20 %), facture d'acompte citée", "ubl",
    () => {
      const d = finalWith({ preceding_invoices: references() });
      d.lines.push({ description: `Déduction de la facture d'acompte ${DEPOSIT.number} du ${DEPOSIT.date}`, quantity: -1, unit: "C62", unit_price: DEPOSIT.net, tax_percent: 20 });
      return write(d, "ubl");
    }],
  ["Acompte ni déduit ni cité : le prix total redemandé", "ubl",
    () => write(frDraft("final"), "ubl")],
  ["Facture d'acompte citée, rien de déduit", "ubl",
    () => write(finalWith({ preceding_invoices: references() }), "ubl")],
  ["Acompte déduit, facture d'acompte non citée", "ubl",
    () => write(finalWith({ prepaid: DEPOSIT.gross }), "ubl")],
  ["Déjà payé renseigné, mais net à payer (BT-115) non diminué", "ubl",
    () => {
      const f = write(finalWith({ prepaid: DEPOSIT.gross, preceding_invoices: references() }), "ubl");
      f.source = f.xml = f.xml.replace(/<cbc:PayableAmount currencyID="EUR">[^<]+</, `<cbc:PayableAmount currencyID="EUR">${TOTAL.gross.toFixed(2)}<`);
      return f;
    }],
  ["Acompte déduit pour son montant HT seulement (3 600,00)", "ubl",
    () => write(finalWith({ prepaid: DEPOSIT.net, preceding_invoices: references() }), "ubl")],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)].sort(), other: [...new Set(other)].sort() };
}

async function check(name, source, profile) {
  const builtin = (await preflightDocuments([{ name, source }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name, source }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron === "ok";
  return { builtin: split(builtin.errors), official: ran ? split(withOfficial.errors.filter((f) => f.source)) : null };
}

const amount = (xml, ubl, cii) => {
  if (!xml) return null;
  const m = new RegExp(`<cbc:${ubl}[^>]*>([^<]+)<`).exec(xml) || new RegExp(`<ram:${cii}[^>]*>([^<]+)<`).exec(xml);
  return m ? m[1] : "0.00";
};

export async function codeTable() {
  const rows = [];
  for (const c of CODE_CASES) {
    const f = codeFile(c);
    rows.push({ label: c.label, code: c.code, format: c.format, profile: c.profile, refused: f.refused, warnings: f.warnings, result: await check(f.name, f.source, c.profile) });
  }
  return rows;
}

export async function finalTable() {
  const rows = [];
  for (const [label, format, make] of FINAL_CASES) {
    const f = make();
    rows.push({
      label, format, warnings: f.warnings,
      vat: amount(f.xml, "TaxAmount", "TaxTotalAmount"), prepaid: amount(f.xml, "PrepaidAmount", "TotalPrepaidAmount"), due: amount(f.xml, "PayableAmount", "DuePayableAmount"),
      result: await check(f.name, f.source, "france"),
    });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "aucune" : "n/a");
  console.log("case | creator | official | built-in | creator warnings");
  for (const r of await codeTable()) console.log(`${r.label} | ${r.refused ? "refused" : "writes"} | ${show(r.result.official)} | ${show(r.result.builtin)} | ${r.warnings.join(",") || "-"}`);
  console.log("\nfinal case | VAT | prepaid | due | official | built-in | creator warnings");
  for (const r of await finalTable()) console.log(`${r.label} | ${r.vat} | ${r.prepaid} | ${r.due} | ${show(r.result.official)} | ${show(r.result.builtin)} | ${r.warnings.join(",") || "-"}`);
}
