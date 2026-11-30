// E-Rechnung aus Excel: an invoice list as German Excel saves it (examples/e-rechnung-vorlage.csv),
// changed one spreadsheet habit at a time, read by csv-import.mjs, written by the creator
// (generate.mjs) as XRechnung CII and checked. It measures what e-rechnung-aus-excel.html says.
//
//   node excel-bench.mjs          # prints the table quoted on the page
//
// Per variant, the first stage that objects:
//   import     csv-import.mjs refuses a value (row and message).
//   creator    generate.mjs refuses the draft (errors) or writes it with warnings.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron on the written file,
//              plus the preflight's own rules. Runs only when slimdom and fontoxpath are installed
//              (`npm i --no-save slimdom fontoxpath`); otherwise "n/a".
// The variants are made-up data. An observation about generated files, not a legal claim.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importCsv } from "./csv-import.mjs";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

export const TEMPLATE = readFileSync(new URL("./examples/e-rechnung-vorlage.csv", import.meta.url), "utf8");
export const SELLER = {
  name: "Muster Software GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976",
  endpoint: { scheme: "EM", id: "billing@muster.example" },
  contact: { name: "Erika Muster", phone: "+49 30 123456", email: "billing@muster.example" },
};
export const PAYMENT = { iban: "DE02120300000000202051", account_name: "Muster Software GmbH" };

const sub = (from, to) => (csv) => {
  const out = csv.split(from).join(to);
  if (out === csv) throw new Error(`nothing replaced: ${from}`);
  return out;
};
/** Replace one column's values in the data rows (header kept). */
const column = (header, fn) => (csv) => {
  const rows = csv.split("\r\n");
  const i = rows[0].split(";").indexOf(header);
  if (i < 0) throw new Error(`no column ${header}`);
  return rows.map((r, k) => { if (k === 0 || !r) return r; const c = r.split(";"); c[i] = fn(c[i], k); return c.join(";"); }).join("\r\n");
};
const dropColumn = (header) => (csv) => {
  const rows = csv.split("\r\n");
  const i = rows[0].split(";").indexOf(header);
  if (i < 0) throw new Error(`no column ${header}`);
  return rows.map((r) => { if (!r) return r; const c = r.split(";"); c.splice(i, 1); return c.join(";"); }).join("\r\n");
};

/** [page label (German), edit of the template CSV]. Only RE-2027-002 is measured unless the label says otherwise. */
export const VARIANTS = [
  ["Vorlage wie geliefert (Leitweg-ID, Anschrift, E-Mail, Dezimalkomma)", (x) => x],
  ["Käuferreferenz/Leitweg-ID leer", column("Käuferreferenz (Leitweg-ID)", () => "")],
  ["Kundenanschrift ohne PLZ und Ort", (x) => column("Ort", () => "")(column("PLZ", () => "")(x))],
  ["keine E-Mail-Adresse des Kunden", column("E-Mail", () => "")],
  ["kein Leistungsdatum (Rechnungsdatum wird Leistungsdatum)", dropColumn("Leistungsdatum")],
  ["Jahr zweistellig (05.01.27)", sub("05.01.2027", "05.01.27")],
  ["Datum als Excel-Zahl (46392)", sub("05.01.2027", "46392")],
  ["MwSt als „19 %“", column("MwSt %", (v) => `${v} %`)],
  ["MwSt im Prozentformat gespeichert (0,19)", column("MwSt %", (v) => (v === "19" ? "0,19" : "0,07"))],
  ["Preis mit „€“ und Tausenderpunkt (1.250,00 €)", sub("1.250,00", "1.250,00 €")],
  ["englisches Excel: Komma als Trenner, Dezimalpunkt", (x) => x.replaceAll(";", "\t").replaceAll("1.250,00", "1250.00").replaceAll("100,00", "100.00").replaceAll("50,00", "50.00").replaceAll("\t", ",")],
  ["MwSt 0 ohne Steuerkategorie und Hinweis", column("MwSt %", () => "0")],
  ["Kleinunternehmer: MwSt 0, Kategorie E, Hinweis auf § 19 UStG", (x) => x.replace("MwSt %", "MwSt %;Steuerkategorie;Befreiungsgrund").replace(/;(19|7)\r\n/g, ";0;E;Kleinunternehmer gemäß § 19 UStG\r\n")],
  ["Einheit „Paket“", column("Einheit", () => "Paket")],
  ["zwei Zeilen einer Rechnung mit verschiedenem Datum", sub('RE-2027-001;04.01.2027;30.12.2026;03.02.2027;Kunde AG;Marktplatz 2;20095;Hamburg;ap@kunde.example;KD-4711;"Handbuch', 'RE-2027-001;05.01.2027;30.12.2026;03.02.2027;Kunde AG;Marktplatz 2;20095;Hamburg;ap@kunde.example;KD-4711;"Handbuch')],
];

const ids = (findings) => findings.map((f) => f.rule);

/** One variant -> { stage, detail } for each invoice in the file. */
export async function runVariant(csv) {
  const r = importCsv(csv, { seller: SELLER, payment: PAYMENT, terms: "Zahlbar innerhalb von 30 Tagen ohne Abzug" });
  if (r.errors.length) return [{ number: "*", stage: "import", detail: r.errors }];
  const out = [];
  for (const inv of r.invoices) {
    if (inv.errors.length) { out.push({ number: inv.number, stage: "import", detail: inv.errors.map((e) => `Zeile ${e.row}: ${e.message}`) }); continue; }
    const g = generateInvoice(inv.draft, { format: "cii", profile: "xrechnung" });
    if (!g.ok) { out.push({ number: inv.number, stage: "creator", detail: g.errors.map((e) => `${e.path}: ${e.message}`) }); continue; }
    const rep = (await preflightDocuments([{ name: g.filename, source: g.xml }], { profile: "xrechnung", schematron: true })).reports[0];
    const ran = rep.schematron && rep.schematron !== "unavailable";
    const blocking = ids(rep.errors.filter(isBlocking));
    const other = ids(rep.errors.filter((f) => !isBlocking(f)));
    out.push({
      number: inv.number, stage: blocking.length ? "official" : "passes", official: ran,
      warnings: g.warnings.map((w) => w.path), blocking, other, totals: g.totals, lines: inv.draft.lines,
    });
  }
  return out;
}

export async function table() {
  const rows = [];
  for (const [label, edit] of VARIANTS) rows.push({ label, results: await runVariant(edit(TEMPLATE)) });
  return rows;
}

const OURS = /^(INV|XR)-/;
/** One invoice's result as the page's table cell says it (German). */
export function describe(r) {
  if (r.stage === "import") return `Import weist ab (${r.detail.map((d) => d.replace(/:.*$/, "")).join(", ")})`;
  if (r.stage === "creator") return "Ersteller weist ab (Einheit unbekannt)";
  if (r.stage === "passes") return "besteht";
  const official = r.blocking.filter((id) => !OURS.test(id));
  const ours = r.blocking.filter((id) => OURS.test(id));
  return [official.length ? `offizielle Regeln: ${official.join(", ")}` : "", ours.length ? `unser Prüfer: ${ours.join(", ")}` : ""].filter(Boolean).join("; ");
}
/** A variant's cell: one text when every invoice in the file gives it, else per invoice. */
export function cell(results) {
  const texts = results.map(describe);
  if (texts.every((t) => t === texts[0])) return results.length > 1 ? `beide: ${texts[0]}` : texts[0];
  return results.map((r, i) => `${r.number}: ${texts[i]}`).join("; ");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { label, results } of await table()) {
    console.log(`\n## ${label}\n  CELL ${cell(results)}`);
    for (const r of results) {
      if (r.stage === "import" || r.stage === "creator") console.log(`  ${r.number}: ${r.stage} refuses: ${r.detail.join(" | ")}`);
      else console.log(`  ${r.number}: ${r.stage}${r.official ? "" : " (official n/a)"}; blocking: ${r.blocking.join(", ") || "none"}; other: ${r.other.join(", ") || "none"}; creator warns: ${r.warnings.join(", ") || "none"}; due ${r.totals.due}`);
    }
  }
}
