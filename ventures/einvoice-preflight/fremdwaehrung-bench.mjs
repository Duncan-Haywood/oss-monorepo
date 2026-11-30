// E-Rechnung in Fremdwährung: one valid XRechnung (CII) from the creator, billed in US dollars,
// then the ways a German seller's software writes the dollar amount and the euro VAT that goes
// with it: no VAT accounting currency at all, the euro VAT only in a note, the VAT accounting
// currency (BT-6) with and without the VAT total in it (BT-111), BT-111 marked in the wrong
// currency, three decimals, a currency written as a symbol or in lower case, and a euro figure
// that does not fit any exchange rate. Each file is checked by the preflight's own rules and,
// when slimdom and fontoxpath are installed, by the official EN 16931 and XRechnung Schematron.
// It measures what e-rechnung-fremdwaehrung.html says: which currency mistakes a validator
// refuses, and which it cannot see because the exchange rate is not in the file.
//
//   node fremdwaehrung-bench.mjs     # prints the table quoted on the page
//
// The mistakes are made by editing bytes here or by changing the creator's draft. They stand for
// what a sender's software can get wrong and say nothing about any named product. The exchange
// rate 0.8613 is an example, not a published rate. An observation about generated files, not
// a legal or tax claim.
import { pathToFileURL } from "node:url";
import { draft, xrechnung } from "./empfang-bench.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";
import { ruleLink } from "./pflichtangaben-bench.mjs";

const must = (before, after, what) => {
  if (after === before) throw new Error(`nothing changed: ${what}`);
  return after;
};

/** The example rate: 1 USD = 0.8613 EUR. The creator's VAT total is 48.50 USD. */
export const RATE = 0.8613;
export const TAX_USD = "48.50";
export const TAX_EUR = (48.5 * RATE).toFixed(2); // 41.77 (41.77305 unrounded)

/** The creator's draft billed in another currency (default USD). */
export function inCurrency(code = "USD") {
  const d = draft();
  d.currency = code;
  return d;
}

/** BT-6, the VAT accounting currency, written where CII puts it: before InvoiceCurrencyCode. */
export const withTaxCurrency = (xml, code = "EUR") =>
  must(xml, xml.replace("<ram:InvoiceCurrencyCode>", `<ram:TaxCurrencyCode>${code}</ram:TaxCurrencyCode>\n      <ram:InvoiceCurrencyCode>`), "BT-6");

/** BT-111, the VAT total in the accounting currency, as a second TaxTotalAmount after BT-110. */
export const withTaxInAccountingCurrency = (xml, amount = TAX_EUR, code = "EUR") =>
  must(xml, xml.replace(`<ram:TaxTotalAmount currencyID="USD">${TAX_USD}</ram:TaxTotalAmount>`, `<ram:TaxTotalAmount currencyID="USD">${TAX_USD}</ram:TaxTotalAmount>\n        <ram:TaxTotalAmount currencyID="${code}">${amount}</ram:TaxTotalAmount>`), "BT-111");

/** A free-text note (BT-22) with the rate and the euro VAT, the habit from paper invoices. */
export const euroNote = (xml) =>
  must(xml, xml.replace("</ram:IssueDateTime>\n", `</ram:IssueDateTime>\n    <ram:IncludedNote><ram:Content>Umrechnungskurs 1 USD = ${String(RATE).replace(".", ",")} EUR. Umsatzsteuer: ${TAX_EUR.replace(".", ",")} EUR.</ram:Content></ram:IncludedNote>\n`), "note");

/** The invoice currency written as something other than the ISO 4217 code. */
export const invoiceCurrencyAs = (xml, text) =>
  must(xml, xml.replace("<ram:InvoiceCurrencyCode>USD</ram:InvoiceCurrencyCode>", `<ram:InvoiceCurrencyCode>${text}</ram:InvoiceCurrencyCode>`), "invoice currency");

/** [page label, XML] in the page's order. */
export function variants() {
  const eur = xrechnung();
  const usd = xrechnung(inCurrency("USD"));
  const full = withTaxInAccountingCurrency(withTaxCurrency(usd));
  return [
    ["in Euro (zum Vergleich)", eur],
    ["in US-Dollar, ohne Steuerwährung", usd],
    ["in US-Dollar, Euro-Steuer nur im Freitext", euroNote(usd)],
    ["in US-Dollar, BT-6 EUR und BT-111 in Euro", full],
    ["BT-6 EUR, aber BT-111 fehlt", withTaxCurrency(usd)],
    ["BT-111 in Euro, aber BT-6 fehlt", withTaxInAccountingCurrency(usd)],
    ["BT-6 EUR, BT-111 als USD ausgezeichnet", withTaxInAccountingCurrency(withTaxCurrency(usd), TAX_EUR, "USD")],
    ["BT-111 ungerundet (drei Nachkommastellen)", withTaxInAccountingCurrency(withTaxCurrency(usd), (48.5 * RATE).toFixed(3))],
    ["BT-111 mit falschem Kurs (Dollarbetrag übernommen)", withTaxInAccountingCurrency(withTaxCurrency(usd), TAX_USD)],
    ["Währung als Zeichen „$“", invoiceCurrencyAs(usd, "$")],
    ["Währung klein geschrieben „usd“", invoiceCurrencyAs(usd, "usd")],
    ["Steuerwährung klein geschrieben „eur“", withTaxInAccountingCurrency(withTaxCurrency(usd, "eur"), TAX_EUR, "eur")],
  ];
}

const sorted = (findings) => [...new Set(findings.map((f) => f.rule))].sort();

/** For each file: read or not, built-in blocking rules, built-in warnings, and official blocking
 * rules beyond the built-in ones (null when the official rules cannot run here). */
export async function currencyTable() {
  const out = [];
  for (const [label, xml] of variants()) {
    const base = await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung" });
    if (base.readErrors?.length) {
      out.push({ label, read: false, message: String(base.readErrors[0].error), blocking: [], warnings: [], official: null, officialNotes: null });
      continue;
    }
    const errors = base.reports[0].errors;
    const full = (await preflightDocuments([{ name: "rechnung.xml", source: xml }], { profile: "xrechnung", schematron: true })).reports[0];
    const ran = full.schematron && full.schematron !== "unavailable";
    out.push({
      label,
      read: true,
      blocking: sorted(errors.filter(isBlocking)),
      warnings: sorted(errors.filter((f) => !isBlocking(f))),
      official: ran ? sorted(full.errors.filter(isBlocking)).filter((id) => !errors.some((f) => f.rule === id)) : null,
      officialNotes: ran ? sorted(full.errors.filter((f) => !isBlocking(f))).filter((id) => !errors.some((f) => f.rule === id)) : null,
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("file | built-in blocking | built-in warnings | official blocking (beyond built-in) | official notes");
  for (const r of await currencyTable()) {
    if (!r.read) { console.log(`${r.label} | not read: ${r.message.slice(0, 160)}`); continue; }
    console.log(`${r.label} | ${r.blocking.join(", ") || "none"} | ${r.warnings.join(", ") || "none"} | ${r.official === null ? "n/a" : r.official.join(", ") || "none"} | ${r.officialNotes === null ? "n/a" : r.officialNotes.join(", ") || "none"}`);
  }
}

/** One table row of e-rechnung-fremdwaehrung.html for a measured result (German cells). */
export function rowHtml(r, exists) {
  const link = (ids) => ids.map((id) => ruleLink(id, exists)).join(", ");
  const builtin = [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";
  const parts = [];
  if (r.official?.length) parts.push(`abgewiesen: ${link(r.official)}`);
  if (r.officialNotes?.length) parts.push(`nur Hinweis: ${link(r.officialNotes)}`);
  const official = r.official === null ? "–" : parts.join("; ") || (r.blocking.length ? "abgewiesen (dieselben Regeln)" : "keine Meldung");
  return `<tr><td>${r.label}</td><td>${builtin}</td><td>${official}</td></tr>`;
}
