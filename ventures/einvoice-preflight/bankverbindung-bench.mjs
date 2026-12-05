// Bankverbindung in XRechnung: the creator's example invoice (generate.mjs) with the payment
// instructions (BG-16: means code BT-81, IBAN BT-84, BIC BT-86) written one way at a time. It
// measures which forms the official KoSIT and EN 16931 rules refuse, which pass them although a
// buyer's payment run would stall (a wrong IBAN check digit, a placeholder), and what the
// built-in checks add.
//
//   node bankverbindung-bench.mjs   # prints the table; the official column needs
//                                   # `npm i --no-save slimdom fontoxpath`, else n/a
//
// Each variant is put into the file byte for byte: the creator writes placeholders, and the
// bench swaps in the variant's raw text (or drops the element). An observation about generated
// files, not a legal validity claim and not a statement about any bank's processing.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

const DRAFT = new URL("./examples/draft-invoice.json", import.meta.url);
const draft = () => JSON.parse(readFileSync(DRAFT, "utf8"));

const IBAN = "DE02120300000000202051"; // the example draft's IBAN, valid check digits
const BIC = "BYLADEM1001";

/** [label, { means, iban, bic }]. null drops the element; undefined keeps the draft's value. */
export const VARIANTS = [
  ["richtig: 58, IBAN, BIC", { means: "58", iban: IBAN, bic: BIC }],
  ["richtig: 58, IBAN ohne BIC", { means: "58", iban: IBAN, bic: null }],
  ["richtig: 30 (Überweisung), IBAN", { means: "30", iban: IBAN, bic: BIC }],
  ["IBAN mit Leerzeichen", { means: "58", iban: "DE02 1203 0000 0000 2020 51", bic: BIC }],
  ["IBAN in Kleinbuchstaben", { means: "58", iban: IBAN.toLowerCase(), bic: BIC }],
  ["IBAN, Prüfziffer falsch", { means: "58", iban: "DE03120300000000202051", bic: BIC }],
  ["IBAN eine Stelle zu kurz", { means: "58", iban: "DE0212030000000020205", bic: BIC }],
  ["Kontonummer statt IBAN", { means: "58", iban: "202051", bic: BIC }],
  ["Platzhalter-IBAN", { means: "58", iban: "DE00000000000000000000", bic: BIC }],
  ["58 ohne IBAN", { means: "58", iban: null, bic: null }],
  ["30 ohne IBAN", { means: "30", iban: null, bic: null }],
  ["BIC falsch (9 Zeichen)", { means: "58", iban: IBAN, bic: "BYLADEM10" }],
  ["Zahlungsart als Text", { means: "Überweisung", iban: IBAN, bic: BIC }],
  ["Zahlungsart 1 (nicht definiert)", { means: "1", iban: IBAN, bic: BIC }],
  ["Zahlungsart 10 (bar), ohne IBAN", { means: "10", iban: null, bic: null }],
  ["Zahlungsart 42 (Bankkonto, nicht SEPA)", { means: "42", iban: IBAN, bic: BIC }],
  ["keine Zahlungsangaben", { means: null, iban: null, bic: null }],
];

const ids = (report) => report.errors.map((f) => (isBlocking(f) ? f.rule : `${f.rule} (${f.severity})`));

async function check(xml, schematron) {
  const report = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile: "xrechnung", schematron })).reports[0];
  if (schematron && (!report.schematron || report.schematron === "unavailable")) return null;
  return ids(report);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** The example invoice in `format` with the variant's payment instructions placed verbatim. */
export function variantXml(format, v) {
  const d = draft();
  d.payment = { means: "MEANSPH", iban: "IBANPH", bic: "BICPH" };
  let xml = generateInvoice(d, { format, profile: "xrechnung" }).xml;
  if (v.means === null) {
    // No BG-16 at all: the whole payment-means group goes (the payment reference stays).
    xml = xml.replace(/\s*<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, "");
    xml = xml.replace(/\s*<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, "");
  } else {
    xml = xml.replace("MEANSPH", esc(v.means));
  }
  if (v.iban === null) {
    xml = xml.replace(/\s*<cac:PayeeFinancialAccount>[\s\S]*?<\/cac:PayeeFinancialAccount>/, "");
    xml = xml.replace(/\s*<ram:PayeePartyCreditorFinancialAccount>[\s\S]*?<\/ram:PayeePartyCreditorFinancialAccount>/, "");
    xml = xml.replace(/\s*<ram:PayeeSpecifiedCreditorFinancialInstitution>[\s\S]*?<\/ram:PayeeSpecifiedCreditorFinancialInstitution>/, "");
  } else {
    xml = xml.replace("IBANPH", esc(v.iban));
  }
  if (v.bic === null) {
    xml = xml.replace(/\s*<cac:FinancialInstitutionBranch>[\s\S]*?<\/cac:FinancialInstitutionBranch>/, "");
    xml = xml.replace(/\s*<ram:PayeeSpecifiedCreditorFinancialInstitution>[\s\S]*?<\/ram:PayeeSpecifiedCreditorFinancialInstitution>/, "");
  } else if (v.iban !== null) {
    xml = xml.replace("BICPH", esc(v.bic));
  }
  if (/MEANSPH|IBANPH|BICPH/.test(xml)) throw new Error(`placeholder left in ${format} file`);
  return xml;
}

/** For each variant and syntax: built-in findings and built-in + official findings. */
export async function bankverbindungTable({ schematron = true } = {}) {
  const rows = [];
  for (const format of ["ubl", "cii"]) {
    for (const [label, v] of VARIANTS) {
      const xml = variantXml(format, v);
      rows.push({
        format,
        label,
        builtin: await check(xml, false),
        official: schematron ? await check(xml, true) : null,
      });
    }
  }
  return rows;
}

/** One table cell from finding ids: blocking ones "abgewiesen", warnings "Warnung". */
function cell(list) {
  if (list === null) return "n/a";
  const uniq = [...new Set(list)].sort();
  const block = uniq.filter((id) => !id.endsWith(" (warning)"));
  const warn = uniq.filter((id) => id.endsWith(" (warning)")).map((id) => id.replace(" (warning)", ""));
  const parts = [];
  if (block.length) parts.push(`abgewiesen: ${block.join(", ")}`);
  if (warn.length) parts.push(`Warnung: ${warn.join(", ")}`);
  return parts.join("; ") || "keine Meldung";
}

/** The two cells a page row shows: [official rules beyond the built-in ones, built-in]. */
export function pageCells(row) {
  const builtin = row.builtin;
  const official = row.official === null ? null : row.official.filter((id) => !builtin.includes(id));
  return [cell(official), cell(builtin)];
}

/** The page's rows: one per variant, CII named only where its cell differs from UBL's. */
export function pageRows(rows) {
  const ubl = rows.filter((r) => r.format === "ubl");
  const cii = rows.filter((r) => r.format === "cii");
  return ubl.map((u, i) => {
    const [uo, ub] = pageCells(u);
    const [co, cb] = pageCells(cii[i]);
    return {
      label: u.label,
      official: uo === co ? uo : `UBL ${uo}; CII ${co}`,
      builtin: ub === cb ? ub : `UBL ${ub}; CII ${cb}`,
    };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : c.join(", ") || "keine");
  console.log("syntax | Zahlungsangaben | built-in | built-in + official");
  for (const r of await bankverbindungTable()) console.log(`${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}
