// Mehrere Steuersätze in einer E-Rechnung (7 % und 19 %): a specialist bookshop in Leipzig
// invoices a Hamburg engineering firm for four technical books (reduced rate, 7 %) and two toner
// cartridges (standard rate, 19 %). The creator (generate.mjs) writes the XRechnung (UBL), then
// one thing changes at a time: the VAT breakdown rows, the rate on a line, the category code, a
// discount or shipping charge on the whole invoice. It measures what
// e-rechnung-mehrere-steuersaetze.html says: which of these the official rules reject, which
// only this tool's own checks catch, and which nothing catches.
//
//   node steuersaetze-bench.mjs      # prints the table quoted on the page
//
// Two checks per file, both with the XRechnung profile, as in steuerfrei-bench.mjs:
//   built-in   the preflight's own rules.
//   official   the published EN 16931 (CEN) and XRechnung (KoSIT) Schematron, picked by the
//              file's specification identifier (BT-24). Runs only when slimdom and fontoxpath
//              are installed (`npm i --no-save slimdom fontoxpath`); otherwise null.
//
// Where the creator refuses a draft, the case records that refusal and the file is made by
// editing the correct XML instead, so the checks still run. Which rate a supply takes is a tax
// question the file cannot answer; this measures files, it is not a legal claim.
import { pathToFileURL } from "node:url";
import { generateInvoice } from "./generate.mjs";
import { isBlocking, preflightDocuments } from "./report.mjs";

/** 4 books at 49.90 (7 %) and 2 toner cartridges at 89.00 (19 %): 199.60 + 178.00 net. */
export function draft() {
  return {
    number: "FB-2026-1187",
    issue_date: "2026-11-30",
    due_date: "2026-12-30",
    delivery_date: "2026-11-25",
    currency: "EUR",
    buyer_reference: "Einkauf",
    order_reference: "Bestellung 4471",
    seller: {
      name: "Fachbuchhandlung Muster GmbH", street: "Grimmaische Straße 2", postal_code: "04109", city: "Leipzig", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@fachbuch.example" },
      contact: { name: "Jana Muster", phone: "+49 341 123456", email: "rechnung@fachbuch.example" },
    },
    buyer: {
      name: "Ingenieurbüro Nord GmbH", street: "Hafenstraße 5", postal_code: "20457", city: "Hamburg", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "eingangsrechnung@ib-nord.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Fachbuch Statik, 12. Auflage", quantity: 4, unit: "pieces", unit_price: 49.9, tax_percent: 7 },
      { description: "Tonerkartusche schwarz", quantity: 2, unit: "pieces", unit_price: 89, tax_percent: 19 },
    ],
  };
}

const gen = (d) => generateInvoice(d, { format: "ubl", profile: "xrechnung" });
const withLines = (f) => { const d = draft(); d.lines = d.lines.map(f); return d; };

// XML edits on the correct file (or on the file a draft gives), for what the creator will not write.
const must = (out, xml, what) => { if (out === xml) throw new Error(`no change: ${what}`); return out; };
const amount = (v) => `currencyID="EUR">${v}<`;
const swap = (xml, pairs, what) => pairs.reduce((x, [a, b]) => must(x.replace(amount(a), amount(b)), x, `${what}: ${a}`), xml);
const SUBTOTAL = /\s*<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>/g;
const subtotals = (xml) => xml.match(SUBTOTAL);
// The 7 % row dropped; the document totals still count its tax (BR-CO-14 then disagrees).
const drop7Row = (xml) => must(xml.replace(subtotals(xml).find((s) => s.includes("<cbc:Percent>7<")), ""), xml, "7 % row");
// The 7 % row keeps its base but its tax is worked out at 19 % (199.60 x 19 % = 37.92); the
// totals follow, so only the row's own sum is wrong.
const row7TaxAt19 = (xml) => swap(xml, [["13.97", "37.92"], ["47.79", "71.74"], ["425.39", "449.34"], ["425.39", "449.34"]], "row 7 at 19");
// The first line's rate edited (the breakdown untouched).
const line1Rate = (from, to) => (xml) => {
  const i = xml.indexOf("<cac:InvoiceLine>");
  const head = xml.slice(0, i);
  const body = xml.slice(i);
  return must(head + body.replace(`<cbc:Percent>${from}</cbc:Percent>`, `<cbc:Percent>${to}</cbc:Percent>`), xml, `line rate ${from}->${to}`);
};
// The reduced rate written with UNCL5305 code AA ("lower rate") instead of S, on line and row.
const aaFor7 = (xml) => must(xml.replace(/<cbc:ID>S<\/cbc:ID>(\s*<cbc:Percent>7<\/cbc:Percent>)/g, "<cbc:ID>AA</cbc:ID>$1"), xml, "AA");
// The 19 % row written twice (100.00 + 78.00 base, 19.00 + 14.82 tax), one per line group.
const split19Row = (xml) => {
  const row = subtotals(xml).find((s) => s.includes("<cbc:Percent>19<"));
  const a = swap(row, [["178.00", "100.00"], ["33.82", "19.00"]], "row a");
  const b = swap(row, [["178.00", "78.00"], ["33.82", "14.82"]], "row b");
  return must(xml.replace(row, a + b), xml, "split 19");
};

const BOTH = [["Rabatt 7 %", 5.29, 7], ["Rabatt 19 %", 4.71, 19]];
const allowance = (list) => { const d = draft(); d.allowances = list.map(([reason, amount, tax_percent]) => ({ reason, amount, tax_percent })); return d; };
const shipping = (list) => { const d = draft(); d.charges = list.map(([reason, amount, tax_percent]) => ({ reason, amount, tax_percent })); return d; };

/** Each case: a label (German, the page's), and a function giving { draft, edit? }. */
export const CASES = [
  ["richtig: eine Zeile je Steuersatz (7 % und 19 %)", () => ({ draft: draft() })],
  ["Rabatt auf die ganze Rechnung, nach Steuersätzen aufgeteilt", () => ({ draft: allowance(BOTH) })],
  ["Rabatt auf die ganze Rechnung, nur mit 19 %", () => ({ draft: allowance([["Rabatt", 10, 19]]) })],
  ["Versandkosten, nach Steuersätzen aufgeteilt", () => ({ draft: shipping([["Versand 7 %", 3.12, 7], ["Versand 19 %", 2.78, 19]]) })],
  ["Versandkosten nur mit 19 %", () => ({ draft: shipping([["Versand", 5.9, 19]]) })],
  ["Zeile für 7 % fehlt in der Steueraufstellung", () => ({ edit: drop7Row })],
  ["7-%-Zeile mit 19 % gerechnet", () => ({ edit: row7TaxAt19 })],
  ["alles mit 19 % versteuert, Buch-Position sagt 7 %", () => ({ draft: withLines((l) => ({ ...l, tax_percent: 19 })), edit: null, after: line1Rate(19, 7) })],
  ["Buch-Position auf 19 % gestellt, Aufstellung unverändert", () => ({ edit: line1Rate(7, 19) })],
  ["ermäßigter Satz als Kategorie AA statt S", () => ({ edit: aaFor7 })],
  ["19 % in zwei Zeilen der Steueraufstellung", () => ({ edit: split19Row })],
  ["Satz als Bruch: 0,07 statt 7", () => ({ draft: withLines((l, i) => (i === 0 ? { ...l, tax_percent: 0.07 } : l)) })],
  ["Bücher mit 5 % (kein deutscher Satz)", () => ({ draft: withLines((l, i) => (i === 0 ? { ...l, tax_percent: 5 } : l)) })],
  ["eine Sammelposition zum Mischsatz 12,66 %", () => ({ draft: { ...draft(), lines: [{ description: "Bücher und Toner", quantity: 1, unit: "pieces", unit_price: 377.6, tax_percent: 12.66 }] } })],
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
    if (!c.draft) { const xml = c.edit(base.xml); rows.push({ label, refused: [], refusedText: [], edited: true, xml, result: await check(xml) }); continue; }
    const g = gen(c.draft);
    if (!g.ok) {
      const refused = g.errors.map((e) => e.path ?? e.field ?? String(e));
      rows.push({ label, refused, refusedText: g.errors, xml: null, result: null });
      continue;
    }
    const xml = c.after ? c.after(g.xml) : g.xml;
    rows.push({ label, refused: [], refusedText: [], edited: !!c.after, xml, result: await check(xml) });
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const show = (c) => (c ? [...c.blocking, ...c.other].join(", ") || "keine" : "n/a");
  console.log("case | creator | built-in | official");
  for (const r of await caseTable()) {
    const why = r.refusedText.map((e) => e.message ?? "").join(" / ");
    console.log(`${r.label} | ${r.refused.length ? "refused " + [...new Set(r.refused)].join(", ") + " :: " + why : r.edited ? "edited" : "ok"} | ${r.result ? show(r.result.builtin) : "-"} | ${r.result ? show(r.result.official) : "-"}`);
  }
}
