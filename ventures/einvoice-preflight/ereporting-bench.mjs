// E-reporting (France, Flux 10): the three made-up Flux 10 files in fixtures/flux10/ (valid against
// the PPF's XSD with xmllint, see flux10.test.mjs) and copies of each with one common mistake. It
// measures which mistakes the official Flux 10 controls (FNFE-MPE's Annexe 7 v1.8 set,
// plain/flux10-fr.json) refuse, which they let through, and what this checker's own reads
// (FR-F10-101..107, flux10.mjs) add. The French page facture-electronique-e-reporting.html prints
// the table; its test binds every row to this file.
//
//   node ereporting-bench.mjs      # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// An observation about made-up files run through this checker, not a statement of what a
// platform (PA) or the PPF will accept, and not tax advice.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { preflightDocuments } from "./report.mjs";

const fixture = (name) => readFileSync(new URL(`./fixtures/flux10/${name}.xml`, import.meta.url), "utf8");
export const FILES = {
  b2c: fixture("b2c-transactions"),
  intl: fixture("international-invoices"),
  pay: fixture("payments"),
};

const once = (from, to) => (x) => {
  const y = typeof from === "string" ? x.replace(from, to) : x.replace(from, to);
  if (y === x) throw new Error(`mutation did not apply: ${from}`);
  return y;
};

/** [file, French label, change]. Each change is one mistake a spreadsheet or an export makes. */
export const CASES = [
  ["b2c", "fichier correct : ventes aux particuliers par jour (10.3)", (x) => x],
  ["intl", "fichier correct : factures avec l'étranger (10.1)", (x) => x],
  ["pay", "fichier correct : encaissements (10.2 et 10.4)", (x) => x],
  ["b2c", "TVA du jour qui ne fait pas la somme des taux (212,00 au lieu de 211,00)", once("<TaxTotal>211.00</TaxTotal>", "<TaxTotal>212.00</TaxTotal>")],
  ["b2c", "TVA à 20 % qui n'est pas base × taux (209,00 sur 1 000,00)", (x) => once("<TaxTotal>211.00</TaxTotal>", "<TaxTotal>220.00</TaxTotal>")(once("<TaxTotal>200.00</TaxTotal>", "<TaxTotal>209.00</TaxTotal>")(x))],
  ["b2c", "montant écrit avec une virgule (1200,00)", once("<TaxExclusiveAmount>1200.00", "<TaxExclusiveAmount>1200,00")],
  ["b2c", "catégorie de transactions inconnue (TLB au lieu de TLB1)", once("<CategoryCode>TLB1", "<CategoryCode>TLB")],
  ["b2c", "dates écrites 2026-10-01 au lieu de 20261001", once(/(<ReportPeriod>\s*<StartDate>)(\d{4})(\d{2})(\d{2})/, "$1$2-$3-$4")],
  ["b2c", "période qui finit le jour où elle commence", once(/(<StartDate>)(\d{8})(<\/StartDate>\s*<EndDate>)\d{8}/, "$1$2$3$2")],
  ["b2c", "date qui n'existe pas (31 novembre)", once(/(<ReportPeriod>[\s\S]*?<EndDate>)\d{8}/, "$120261131")],
  ["b2c", "journée de ventes hors de la période déclarée", once("<Date>20261002</Date>", "<Date>20261012</Date>")],
  ["b2c", "SIREN avec une faute de frappe (clé fausse)", once('<Id schemeId="0002">100000009', '<Id schemeId="0002">100000008')],
  ["b2c", "SIREN de l'entreprise donné comme émetteur à la place de la plateforme", once(/(<Sender>\s*<Id schemeId=")[^"]+/, "$10002")],
  ["b2c", "transactions et encaissements dans le même fichier", once(/(<\/Report>)/, "<PaymentsReport><ReportPeriod><StartDate>20261001</StartDate><EndDate>20261031</EndDate></ReportPeriod></PaymentsReport>$1")],
  ["intl", "client étranger sans identifiant", once(/<Buyer>\s*<CompanyId[^>]*>[^<]*<\/CompanyId>/, "<Buyer>")],
  ["intl", "numéro de TVA français avec une clé fausse", once("FR88100000009", "FR40100000009")],
  ["intl", "facture rectificative (384) sans la facture d'origine", once("<TypeCode>380</TypeCode>", "<TypeCode>384</TypeCode>")],
  ["pay", "encaissement saisi en négatif", once("<Amount>330.00</Amount>", "<Amount>-330.00</Amount>")],
  ["pay", "encaissement daté d'un autre mois", once("<Date>20261014</Date>", "<Date>20261114</Date>")],
];

const ids = (report) => report.errors.filter((f) => f.rule !== "FR-F10-100").map((f) => f.rule);

async function check(xml, schematron) {
  const report = (await preflightDocuments([{ name: "flux10.xml", source: xml }], { schematron })).reports[0];
  if (schematron && report.schematron !== "ok") return null;
  // Official codes only (the built-in ones are in the other column), each once, in order.
  const all = ids(report);
  return schematron ? [...new Set(all.filter((r) => !r.startsWith("FR-F10-")))] : [...new Set(all)];
}

export async function ereportingTable({ schematron = true } = {}) {
  const rows = [];
  for (const [file, label, change] of CASES) {
    const xml = change(FILES[file]);
    rows.push({ file, label, builtin: await check(xml, false), official: schematron ? await check(xml, true) : null });
  }
  return rows;
}

const cell = (codes) => (codes.length ? codes.join(", ") : "rien");
/** The page's table row for one case (facture-electronique-e-reporting.test.mjs binds it). */
export const pageRow = (r) => ({ label: r.label, official: r.official === null ? null : cell(r.official), own: cell(r.builtin) });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : cell(c));
  console.log("fichier | erreur | contrôles officiels | contrôles en plus");
  for (const r of await ereportingTable()) console.log(`${r.file} | ${r.label} | ${show(r.official)} | ${show(r.builtin)}`);
}
