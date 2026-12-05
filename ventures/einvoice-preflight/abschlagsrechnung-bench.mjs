// Abschlagsrechnung, Teilschlussrechnung, Schlussrechnung als E-Rechnung: the creator (generate.mjs)
// writes one construction job's invoices with the type codes 326, 875, 876 and 877 (BT-3), as
// XRechnung (UBL and CII) and as Peppol BIS Billing 3.0, then a final invoice (877) settled four
// ways. It measures what abschlagsrechnung-e-rechnung.html says: which code each rule set takes,
// and which settlement mistakes the official rules catch.
//
//   node abschlagsrechnung-bench.mjs     # prints the tables quoted on the page
//
// Two checks per file, as in gutschrift-bench.mjs:
//   built-in   the preflight's own rules, with the file's profile.
//   official   the published Schematron for that profile (EN 16931 + KoSIT for XRechnung, EN 16931
//              + OpenPeppol for Peppol), picked by BT-24. Runs only when slimdom and fontoxpath are
//              installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// The job: an electrical subcontractor in Berlin, a general contractor in Hamburg, 50,000 euro net
// at 19 %, two progress invoices paid before the final one. Invented figures; an observation about
// generated files, not a legal or tax claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

/** The job's parties; the Peppol variants add Peppol addresses (BT-34, BT-49). */
function job({ peppol = false, buyerCountry = "DE" } = {}) {
  const d = {
    number: "SR-2026-014",
    issue_date: "2026-11-20",
    due_date: "2026-12-18",
    currency: "EUR",
    buyer_reference: "BV Hafenstrasse 12",
    order_reference: "NU-Vertrag 2026-031",
    period: { start: "2026-09-01", end: "2026-11-13" },
    terms: "Zahlbar innerhalb von 28 Tagen",
    seller: {
      name: "Elektro Muster GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE",
      vat_id: "DE136695976",
      endpoint: peppol ? { scheme: "9930", id: "DE136695976" } : { scheme: "EM", id: "rechnung@elektro-muster.example" },
      contact: { name: "Erika Muster", phone: "+49 30 123456", email: "rechnung@elektro-muster.example" },
    },
    buyer: buyerCountry === "AT"
      ? { name: "Bau Beispiel GmbH", street: "Ringstrasse 5", postal_code: "1010", city: "Wien", country: "AT", vat_id: "ATU12345675" }
      : { name: "Bau Beispiel GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", vat_id: "DE123456788" },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [{ description: "Elektroinstallation BV Hafenstrasse 12 laut Auftrag", quantity: 1, unit: "pieces", unit_price: 50000, tax_percent: 19 }],
  };
  d.buyer.endpoint = peppol ? { scheme: "0088", id: "4000001000005" } : { scheme: "EM", id: "eingangsrechnung@bau-beispiel.example" };
  return d;
}

/** The two progress invoices the final one settles: net, VAT 19 %, gross, all paid. */
export const PROGRESS = [
  { number: "AR-2026-009", date: "2026-09-30", net: 20000, gross: 23800 },
  { number: "AR-2026-011", date: "2026-10-30", net: 15000, gross: 17850 },
];
export const PAID = PROGRESS.reduce((s, p) => s + p.gross, 0); // 41,650.00

function write(draft, format, profile) {
  const r = generateInvoice(draft, { format, profile });
  if (!r.ok) throw new Error(`the creator refused a bench draft: ${JSON.stringify(r.errors)}`);
  return { xml: r.xml, warnings: r.warnings.map((w) => w.path) };
}

/** Part 1: each code, written by the creator, under each rule set. [label, profile, format, code, buyer]. */
export const CODE_CASES = [];
for (const code of ["380", "326", "875", "876", "877"]) {
  CODE_CASES.push([`${code}, XRechnung UBL`, "xrechnung", "ubl", code, "DE"]);
  CODE_CASES.push([`${code}, XRechnung CII`, "xrechnung", "cii", code, "DE"]);
  CODE_CASES.push([`${code}, Peppol, Käufer in Deutschland`, "peppol", "ubl", code, "DE"]);
  CODE_CASES.push([`${code}, Peppol, Käufer in Österreich`, "peppol", "ubl", code, "AT"]);
}

function codeFile([, profile, format, code, buyer]) {
  const d = job({ peppol: profile === "peppol", buyerCountry: buyer });
  d.type_code = code;
  // A final invoice settles the progress invoices (as part 2's correct case), so no warning muddles the table.
  if (code === "876" || code === "877") {
    d.prepaid = PAID;
    d.preceding_invoices = PROGRESS.map((p) => ({ number: p.number, date: p.date }));
  }
  return write(d, format, profile);
}

const finalDraft = () => Object.assign(job(), { type_code: "877" });
const references = () => PROGRESS.map((p) => ({ number: p.number, date: p.date }));

/** Part 2: one final invoice (877, XRechnung) settled in different ways. [label, format, make]. */
export const FINAL_CASES = [
  ["Schlussrechnung über den ganzen Auftrag, gezahlte Abschläge als bereits gezahlt (BT-113), beide Abschlagsrechnungen genannt (BT-25), UBL", "ubl",
    () => write(Object.assign(finalDraft(), { prepaid: PAID, preceding_invoices: references() }), "ubl", "xrechnung")],
  ["dasselbe in CII", "cii",
    () => write(Object.assign(finalDraft(), { prepaid: PAID, preceding_invoices: references() }), "cii", "xrechnung")],
  ["Abschläge als Minuspositionen abgezogen (netto, mit 19 %), Abschlagsrechnungen genannt", "ubl",
    () => {
      const d = Object.assign(finalDraft(), { preceding_invoices: references() });
      for (const p of PROGRESS) d.lines.push({ description: `abzüglich Abschlagsrechnung ${p.number} vom ${p.date}`, quantity: -1, unit: "pieces", unit_price: p.net, tax_percent: 19 });
      return write(d, "ubl", "xrechnung");
    }],
  ["Abschläge gar nicht abgezogen: der ganze Auftrag noch einmal fällig", "ubl",
    () => write(finalDraft(), "ubl", "xrechnung")],
  ["bereits gezahlt eingetragen, aber der fällige Betrag (BT-115) nicht vermindert", "ubl",
    () => {
      const f = write(Object.assign(finalDraft(), { prepaid: PAID, preceding_invoices: references() }), "ubl", "xrechnung");
      const due = /<cbc:PayableAmount currencyID="EUR">([^<]+)</.exec(f.xml)[1];
      f.xml = f.xml.replace(`<cbc:PayableAmount currencyID="EUR">${due}<`, `<cbc:PayableAmount currencyID="EUR">59500.00<`);
      return f;
    }],
  ["Abschläge nur netto (35.000,00) als bereits gezahlt eingetragen", "ubl",
    () => write(Object.assign(finalDraft(), { prepaid: 35000, preceding_invoices: references() }), "ubl", "xrechnung")],
];

function split(findings) {
  const blocking = findings.filter(isBlocking).map((f) => f.rule);
  const other = findings.filter((f) => !isBlocking(f)).map((f) => `${f.rule} (${f.severity})`);
  return { blocking: [...new Set(blocking)].sort(), other: [...new Set(other)].sort() };
}

async function check(xml, profile) {
  const builtin = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  const withOfficial = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile, schematron: true })).reports[0];
  const ran = withOfficial.schematron && withOfficial.schematron !== "unavailable";
  return { builtin: split(builtin.errors), official: ran ? split(withOfficial.errors.filter((f) => f.source)) : null };
}

const amount = (xml, tag) => {
  const ubl = new RegExp(`<cbc:${tag}[^>]*>([^<]+)<`).exec(xml);
  const cii = { PayableAmount: "DuePayableAmount", PrepaidAmount: "TotalPrepaidAmount" }[tag];
  const m = ubl || (cii && new RegExp(`<ram:${cii}>([^<]+)<`).exec(xml));
  return m ? m[1] : "0.00";
};

export async function codeTable() {
  const rows = [];
  for (const c of CODE_CASES) {
    const f = codeFile(c);
    rows.push({ label: c[0], profile: c[1], format: c[2], code: c[3], buyer: c[4], warnings: f.warnings, result: await check(f.xml, c[1]) });
  }
  return rows;
}

export async function finalTable() {
  const rows = [];
  for (const [label, format, make] of FINAL_CASES) {
    const f = make();
    rows.push({ label, format, warnings: f.warnings, due: amount(f.xml, "PayableAmount"), prepaid: amount(f.xml, "PrepaidAmount"), result: await check(f.xml, "xrechnung") });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | official | built-in | creator warnings");
  for (const r of await codeTable()) console.log(`${r.label} | ${show(r.result.official)} | ${show(r.result.builtin)} | ${r.warnings.join(",") || "-"}`);
  console.log("\nfinal case | prepaid | due | official | built-in | creator warnings");
  for (const r of await finalTable()) console.log(`${r.label} | ${r.prepaid} | ${r.due} | ${show(r.result.official)} | ${show(r.result.builtin)} | ${r.warnings.join(",") || "-"}`);
}
