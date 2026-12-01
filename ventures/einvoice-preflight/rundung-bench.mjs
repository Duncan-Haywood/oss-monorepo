// Rundungsdifferenzen in der E-Rechnung: a Handwerker invoice priced gross (66.00, 4.99, 8.99 and
// 12.99 EUR incl. VAT), written by the creator (generate.mjs) with net unit prices to four decimals,
// then changed one rounding habit at a time. It measures which habits the official EN 16931 and
// XRechnung rules refuse (BR-CO-10 to BR-CO-17, BR-DEC), which pass them, and what the built-in
// rules add.
//
//   node rundung-bench.mjs         # prints the table; the official column needs
//                                  # `npm i --no-save slimdom fontoxpath`, else n/a
//
// Every amount below is computed from the four lines, not typed in. An observation about generated
// files, not a legal validity claim.
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

/** The gross shelf prices and what the creator is given: net unit price to four decimals. */
export const LINES = [
  { description: "Arbeitszeit Geselle", quantity: 2.5, unit: "hours", gross: 66.0, tax_percent: 19 },
  { description: "Dichtband", quantity: 3, unit: "pieces", gross: 4.99, tax_percent: 19 },
  { description: "Silikon, Kartusche", quantity: 3, unit: "pieces", gross: 8.99, tax_percent: 19 },
  { description: "Fachbuch Bad", quantity: 1, unit: "pieces", gross: 12.99, tax_percent: 7 },
];

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const r4 = (n) => Math.round((n + Number.EPSILON) * 10000) / 10000;
const f2 = (n) => n.toFixed(2);

export function draft() {
  return {
    number: "RE-2026-117",
    issue_date: "2026-11-30",
    due_date: "2026-12-14",
    delivery_date: "2026-11-27",
    currency: "EUR",
    buyer_reference: "KD-4711",
    order_reference: "Auftrag 2026-88",
    terms: "Zahlbar innerhalb 14 Tagen ohne Abzug",
    seller: {
      name: "Muster Sanitär GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@sanitaer.example" },
      contact: { name: "Erika Muster", phone: "+49 30 123456", email: "rechnung@sanitaer.example" },
    },
    buyer: {
      name: "Kunde GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE",
      endpoint: { scheme: "EM", id: "eingang@kunde.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: LINES.map((l) => ({
      description: l.description, quantity: l.quantity, unit: l.unit,
      unit_price: r4(l.gross / (1 + l.tax_percent / 100)), tax_percent: l.tax_percent,
    })),
  };
}

/** The correct figures (EN 16931: VAT per rate on the summed net, rounded once) and the habits' figures. */
export function figures() {
  const d = draft();
  const net = d.lines.map((l) => r2(l.quantity * l.unit_price));
  const rates = [...new Set(d.lines.map((l) => l.tax_percent))];
  const basis = rates.map((p) => r2(net.filter((_, i) => d.lines[i].tax_percent === p).reduce((a, b) => a + b, 0)));
  const vat = basis.map((b, k) => r2((b * rates[k]) / 100));
  const vatPerLine = rates.map((p) =>
    r2(net.map((n, i) => (d.lines[i].tax_percent === p ? r2((n * p) / 100) : 0)).reduce((a, b) => a + b, 0)),
  );
  const vatTrunc = basis.map((b, k) => Math.floor(((b * rates[k]) / 100) * 100 + 1e-9) / 100);
  const lineTotal = r2(net.reduce((a, b) => a + b, 0));
  const vatTotal = r2(vat.reduce((a, b) => a + b, 0));
  const grand = r2(lineTotal + vatTotal);
  const shelf = r2(LINES.reduce((a, l) => a + l.quantity * l.gross, 0));
  return { net, rates, basis, vat, vatPerLine, vatTrunc, lineTotal, vatTotal, grand, shelf, prices: d.lines.map((l) => l.unit_price) };
}

// Replace the n-th text of an element (by local name) with a value.
function setNth(xml, tag, n, value) {
  let i = -1;
  const re = new RegExp(`(<(?:cbc|ram):${tag}\\b[^>]*>)([^<]*)(</(?:cbc|ram):${tag}>)`, "g");
  return xml.replace(re, (m, open, _old, close) => (++i === n ? `${open}${value}${close}` : m));
}

/** Apply a set of amounts to the creator's file. `rounding` adds BT-114. */
export function applyAmounts(xml, format, a) {
  const L = LINES.length;
  let x = xml;
  const ubl = format === "ubl";
  (a.prices ?? []).forEach((v, i) => { if (v != null) x = setNth(x, ubl ? "PriceAmount" : "ChargeAmount", i, v); });
  (a.net ?? []).forEach((v, i) => { if (v != null) x = setNth(x, ubl ? "LineExtensionAmount" : "LineTotalAmount", ubl ? i + 1 : i, v); });
  (a.basis ?? []).forEach((v, k) => { if (v != null) x = setNth(x, ubl ? "TaxableAmount" : "BasisAmount", k, v); });
  (a.vat ?? []).forEach((v, k) => { if (v != null) x = setNth(x, ubl ? "TaxAmount" : "CalculatedAmount", ubl ? k + 1 : k, v); });
  if (a.lineTotal != null) x = setNth(x, ubl ? "LineExtensionAmount" : "LineTotalAmount", ubl ? 0 : L, a.lineTotal);
  if (a.taxBasisTotal != null) x = setNth(x, ubl ? "TaxExclusiveAmount" : "TaxBasisTotalAmount", 0, a.taxBasisTotal);
  if (a.vatTotal != null) x = setNth(x, ubl ? "TaxAmount" : "TaxTotalAmount", 0, a.vatTotal);
  if (a.grand != null) x = setNth(x, ubl ? "TaxInclusiveAmount" : "GrandTotalAmount", 0, a.grand);
  if (a.payable != null) x = setNth(x, ubl ? "PayableAmount" : "DuePayableAmount", 0, a.payable);
  if (a.rounding != null) {
    x = ubl
      ? x.replace(/(\s*)<cbc:PayableAmount/, `$1<cbc:PayableRoundingAmount currencyID="EUR">${a.rounding}</cbc:PayableRoundingAmount>$1<cbc:PayableAmount`)
      : x.replace(/(\s*)<ram:GrandTotalAmount/, `$1<ram:RoundingAmount>${a.rounding}</ram:RoundingAmount>$1<ram:GrandTotalAmount`);
  }
  return x;
}

/** [label, amounts]. Each habit changes the correct file only where that habit would. */
export function variants() {
  const F = figures();
  const k19 = F.rates.indexOf(19);
  const k7 = F.rates.indexOf(7);
  const withVat = (vat) => {
    const total = r2(vat.reduce((a, b) => a + b, 0));
    return { vat: vat.map(f2), vatTotal: f2(total), grand: f2(r2(F.lineTotal + total)), payable: f2(r2(F.lineTotal + total)) };
  };
  const price2 = F.prices.map(r2);
  const net2 = LINES.map((l, i) => r2(l.quantity * price2[i]));
  const lt2 = r2(net2.reduce((a, b) => a + b, 0));
  const basis2 = F.rates.map((p) => r2(net2.filter((_, i) => LINES[i].tax_percent === p).reduce((a, b) => a + b, 0)));
  const vat2 = basis2.map((b, k) => r2((b * F.rates[k]) / 100));
  const vt2 = r2(vat2.reduce((a, b) => a + b, 0));
  const fiveCents = Math.round(F.grand * 20) / 20;
  const unroundedNet = LINES.map((l, i) => r4(l.quantity * F.prices[i]));
  return [
    ["richtig: Steuer je Steuersatz einmal gerundet", {}],
    ["Steuer je Zeile gerundet und addiert", withVat(F.vatPerLine)],
    ["Steuer abgeschnitten statt gerundet", withVat(F.vatTrunc)],
    ["Zeilenbeträge mit vier Nachkommastellen", { net: unroundedNet.map((v) => v.toFixed(4)) }],
    ["Steuer 19 % um 0,50 EUR zu hoch (Tippfehler)", withVat(F.vat.map((v, k) => (k === k19 ? r2(v + 0.5) : v)))],
    ["Steuer 19 % um genau 1,00 EUR zu hoch", withVat(F.vat.map((v, k) => (k === k19 ? r2(v + 1) : v)))],
    ["Steuer 19 % um 1,50 EUR zu hoch (Tippfehler)", withVat(F.vat.map((v, k) => (k === k19 ? r2(v + 1.5) : v)))],
    ["Einzelpreis auf Cent gerundet, Zeilenbetrag nicht neu gerechnet", { prices: price2.map(f2) }],
    ["Einzelpreis auf Cent gerundet, alles neu gerechnet", {
      prices: price2.map(f2), net: net2.map(f2), basis: basis2.map(f2), lineTotal: f2(lt2), taxBasisTotal: f2(lt2),
      vat: vat2.map(f2), vatTotal: f2(vt2), grand: f2(r2(lt2 + vt2)), payable: f2(r2(lt2 + vt2)),
    }],
    ["Nettosumme einen Cent daneben", { lineTotal: f2(r2(F.lineTotal + 0.01)) }],
    ["Steuersumme passt nicht zur Aufschlüsselung", { vatTotal: f2(r2(F.vatTotal + 0.01)) }],
    ["Bruttosumme einen Cent daneben", { grand: f2(r2(F.grand + 0.01)), payable: f2(r2(F.grand + 0.01)) }],
    ["Zahlbetrag auf 5 Cent gerundet, ohne Rundungsbetrag", { payable: f2(fiveCents) }],
    ["Zahlbetrag auf 5 Cent gerundet, mit Rundungsbetrag (BT-114)", { payable: f2(fiveCents), rounding: f2(r2(fiveCents - F.grand)) }],
    ["Steuerbetrag mit drei Nachkommastellen", { vat: F.rates.map((p, k) => (k === k19 ? ((F.basis[k] * p) / 100).toFixed(3) : null)) }],
  ].filter(([, a]) => a && k7 >= 0);
}

const ids = (report) => report.errors.map((f) => (isBlocking(f) ? f.rule : `${f.rule} (${f.severity})`));

async function check(xml, schematron) {
  const report = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile: "xrechnung", schematron })).reports[0];
  if (schematron && (!report.schematron || report.schematron === "unavailable")) return null;
  return ids(report);
}

export async function rundungTable({ schematron = true } = {}) {
  const rows = [];
  for (const format of ["ubl", "cii"]) {
    const made = generateInvoice(draft(), { format, profile: "xrechnung" });
    if (!made.ok) throw new Error(`creator refused the draft: ${JSON.stringify(made)}`);
    for (const [label, amounts] of variants()) {
      const xml = applyAmounts(made.xml, format, amounts);
      rows.push({ format, label, builtin: await check(xml, false), official: schematron ? await check(xml, true) : null });
    }
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c === null ? "n/a" : c.join(", ") || "keine");
  console.log(JSON.stringify(figures()));
  console.log("syntax | Gewohnheit | built-in | built-in + official");
  for (const r of await rundungTable()) console.log(`${r.format} | ${r.label} | ${show(r.builtin)} | ${show(r.official)}`);
}

// The page's table cells, from one habit's UBL and CII rows (rundung-e-rechnung.test.mjs binds them).
const uniq = (ids) => [...new Set(ids)];
const link = (id) => {
  const page = `rules/de/${id.toLowerCase()}.html`;
  return existsSync(new URL(`./${page}`, import.meta.url)) ? `<a href="${page}">${id}</a>` : id;
};
function ownCell(ids) {
  if (!ids.length) return "keine Meldung";
  const warn = ids.filter((i) => i.endsWith("(warning)")).map((i) => i.replace(" (warning)", ""));
  const block = uniq(ids.filter((i) => !i.endsWith("(warning)")));
  return block.length ? `abgewiesen: ${block.join(", ")}` : `Warnung ${uniq(warn).join(", ")}`;
}
function officialIds(row) {
  return uniq(row.official.filter((id) => !row.builtin.includes(id))).sort();
}
export function pageRow(ubl, cii) {
  const own = ownCell(ubl.builtin);
  if (ownCell(cii.builtin) !== own) throw new Error(`built-in differs between UBL and CII: ${ubl.label}`);
  let official = null;
  if (ubl.official && cii.official) {
    const u = officialIds(ubl);
    const c = officialIds(cii);
    const show = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");
    official = u.join() === c.join() ? show(u) : `UBL ${show(u)}; CII ${show(c)}`;
  }
  return { label: ubl.label, own, official };
}
