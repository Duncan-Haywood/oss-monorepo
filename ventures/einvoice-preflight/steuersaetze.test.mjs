// The German "E-Rechnung mit 7 % und 19 %" page: every measured row on it is bound to
// steuersaetze-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. Also INV-078 (a German seller's S rate that is not 7 or 19).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./steuersaetze-bench.mjs";
import { inspectGermanVatRates, inspectVatCategoryCodes } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-mehrere-steuersaetze.html");
const rows = await caseTable();

// [edited in XML?, built-in (blocking ids, then warnings), official blocking].
const W = "INV-078 (warning)";
const EXPECTED = [
  [false, [], []],
  [false, [], []],
  [false, [], []],
  [false, [], []],
  [false, [], []],
  [true, ["INV-038"], ["BR-CO-14"]],
  [true, ["INV-018", "INV-038"], ["BR-CO-17", "BR-S-09"]],
  [true, ["INV-018", "INV-038"], ["BR-S-08"]],
  [true, ["INV-018", "INV-038"], ["BR-S-08"]],
  [true, ["INV-082"], ["BR-CL-17", "BR-CL-18"]],
  [true, ["INV-038"], ["BR-S-08"]],
  [false, [W], []],
  [false, [W], []],
  [false, [W], []],
];
const key = (list) => [...new Set(list)].sort().join(",");
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-038": "Fehler INV-038 (Steueraufstellung passt nicht)",
  "INV-018,INV-038": "Fehler INV-018, INV-038 (Steuerbetrag passt nicht)",
  [W]: "Warnung INV-078 (kein deutscher Steuersatz)",
  "INV-082": "Fehler INV-082 (Kategorie AA kennt die Norm nicht)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");
const totals = (xml) => Object.fromEntries(["TaxAmount", "TaxExclusiveAmount", "PayableAmount"].map((t) => [t, xml.match(new RegExp(`<cbc:${t} currencyID="EUR">([^<]*)<`))[1]]));

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: 377.60 net, 13.97 + 33.82 VAT", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.deepEqual(totals(g.xml), { TaxAmount: "47.79", TaxExclusiveAmount: "377.60", PayableAmount: "425.39" });
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">13\.97</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">33\.82</);
  assert.match(html, /zusammen 377,60 Euro netto und 47,79 Euro Umsatzsteuer \(13,97 Euro zu 7 %, 33,82 Euro zu 19 %\)/);
});

test("the amounts the page quotes for the discount, shipping and fraction cases", () => {
  const vat = Object.fromEntries(rows.map((r) => [r.label, totals(r.xml).TaxAmount]));
  assert.equal(vat["Rabatt auf die ganze Rechnung, nach Steuersätzen aufgeteilt"], "46.53");
  assert.equal(vat["Rabatt auf die ganze Rechnung, nur mit 19 %"], "45.89");
  assert.equal(vat["Versandkosten, nach Steuersätzen aufgeteilt"], "48.54");
  assert.equal(vat["Versandkosten nur mit 19 %"], "48.91");
  assert.equal(vat["Satz als Bruch: 0,07 statt 7"], "33.96");
  assert.match(html, /0,64 Euro Umsatzsteuer zu wenig aus \(45,89 statt 46,53 Euro\)/);
  assert.match(html, /0,37 Euro mehr aus \(48,91 statt 48,54 Euro\)/);
  assert.match(html, /33,96 statt 47,79 Euro Umsatzsteuer/);
  // The splits the page states are the proportional ones (199.60 : 178.00).
  assert.equal(Math.round(10 * 199.6 / 377.6 * 100) / 100, 5.29);
  assert.equal(Math.round(5.9 * 199.6 / 377.6 * 100) / 100, 3.12);
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  for (const r of rows) assert.ok(r.xml && r.result, r.label);
  rows.forEach((r, i) => assert.equal(!!r.edited, EXPECTED[i][0], r.label));
});

test("the built-in checks give what the page says", () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.builtin.blocking, ...r.result.builtin.other].sort(), EXPECTED[i][1], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.official.blocking].sort(), EXPECTED[i][2], r.label);
    assert.deepEqual(r.result.official.other, [], r.label);
  });
});

test("each table row on the page is the measured result", () => {
  rows.forEach((r, i) => {
    const creator = r.edited ? "geändert (im XML)" : "erstellt";
    const builtin = BUILTIN_CELL[key(EXPECTED[i][1])];
    const official = officialCell(EXPECTED[i][2]);
    assert.ok(builtin, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const row of EXPECTED) for (const id of row[2]) assert.ok(fs.existsSync(new URL(`./rules/de/${id.toLowerCase()}.html`, import.meta.url)), id);
});

test("INV-078: a German seller's S rate other than 7 or 19, once per rate, a warning", () => {
  const de = (lines, extra = {}) => ({ supplier: { country: "DE" }, issue_date: "2026-11-30", lines, ...extra });
  assert.deepEqual(inspectGermanVatRates(de([{ tax_category: "S", tax_percent: 7 }, { tax_category: "S", tax_percent: 19 }])), []);
  const f = inspectGermanVatRates(de([{ tax_category: "S", tax_percent: 0.07 }, { tax_category: "S", tax_percent: 0.07 }], { tax_breakdown: [{ tax_category: "S", tax_percent: 12.66 }] }));
  assert.deepEqual(f.map((x) => [x.rule, x.path, x.severity]), [["INV-078", "/lines/0/tax_percent", "warning"], ["INV-078", "/tax_breakdown/0/tax_percent", "warning"]]);
  assert.match(f[0].message, /looks like 7 % written as a fraction/);
  assert.match(f[1].message, /not a German rate/);
  // The 2020 cut: 16 % and 5 % from 1 July to 31 December 2020 (supply date first).
  assert.deepEqual(inspectGermanVatRates(de([{ tax_category: "S", tax_percent: 16 }], { delivery_date: "2020-12-31", issue_date: "2021-01-05" })), []);
  assert.equal(inspectGermanVatRates(de([{ tax_category: "S", tax_percent: 16 }], { delivery_date: "2021-01-01" })).length, 1);
  // Not judged: other categories, other countries, a VAT ID from elsewhere, no seller.
  assert.deepEqual(inspectGermanVatRates(de([{ tax_category: "E", tax_percent: 5 }, { tax_category: "Z", tax_percent: 0 }])), []);
  assert.deepEqual(inspectGermanVatRates({ supplier: { country: "AT" }, lines: [{ tax_category: "S", tax_percent: 20 }] }), []);
  assert.deepEqual(inspectGermanVatRates({ supplier: { vat_id: "ATU12345678" }, lines: [{ tax_category: "S", tax_percent: 20 }] }), []);
  assert.equal(inspectGermanVatRates({ supplier: { vat_id: "DE 136695976" }, lines: [{ tax_category: "S", tax_percent: 20 }] }).length, 1);
  assert.deepEqual(inspectGermanVatRates({ lines: [{ tax_category: "S", tax_percent: 5 }] }), []);
  assert.deepEqual(inspectGermanVatRates(null), []);
  assert.deepEqual(inspectGermanVatRates(de("x", { tax_breakdown: [null, 3] })), []);
});

test("INV-082: a VAT category code EN 16931 does not allow, once per code, on EN 16931 invoices only", () => {
  const en = (extra) => ({ specification_id: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0", ...extra });
  const ok = en({ lines: ["S", "Z", "E", "AE", "K", "G", "O", "L", "M", " s "].map((c) => ({ tax_category: c })) });
  assert.deepEqual(inspectVatCategoryCodes(ok), []);
  const f = inspectVatCategoryCodes(en({
    lines: [{ tax_category: "AA" }, { tax_category: "aa" }, { tax_category: "S" }],
    tax_breakdown: [{ tax_category: "AA" }, { tax_category: "B" }],
    adjustments: [{ kind: "charge", tax_category: "H" }, { kind: "allowance", tax_category: "N" }],
  }));
  assert.deepEqual(f.map((x) => [x.rule, x.path]), [
    ["INV-082", "/lines/0/tax_category"],
    ["INV-082", "/tax_breakdown/1/tax_category"],
    ["INV-082", "/adjustments/0/tax_category"],
    ["INV-082", "/adjustments/1/tax_category"],
  ]);
  assert.match(f[0].message, /code AA \("lower rate" in UNCL 5305\) at BT-151 .*BR-CL-18/);
  assert.match(f[0].fix, /Write S instead of AA/);
  assert.match(f[1].message, /code B at BT-118 .*BR-CL-17/);
  assert.match(f[2].message, /at BT-102/);
  assert.match(f[3].message, /at BT-95/);
  assert.equal(f[0].severity, undefined);
  // Factur-X and Peppol BIS declare EN 16931 too.
  assert.equal(inspectVatCategoryCodes({ specification_id: "urn:cen.eu:en16931:2017#conformant#urn:factur-x.eu:1p0:extended", lines: [{ tax_category: "AA" }] }).length, 1);
  assert.equal(inspectVatCategoryCodes({ specification_id: "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0", lines: [{ tax_category: "AA" }] }).length, 1);
  // Not judged: PINT (UAE N), no specification, other inputs.
  assert.deepEqual(inspectVatCategoryCodes({ specification_id: "urn:peppol:pint:billing-1@ae-1", lines: [{ tax_category: "N" }] }), []);
  assert.deepEqual(inspectVatCategoryCodes({ specification_id: "urn:cen.eu:en16931:2017#conformant#urn:fdc:peppol.eu:2017:poacc:billing:international:sg:3.0", lines: [{ tax_category: "SR" }] }), []);
  assert.equal(inspectVatCategoryCodes({ specification_id: "urn:cen.eu:en16931:2017", lines: [{ tax_category: "AA" }] }).length, 1);
  assert.deepEqual(inspectVatCategoryCodes({ lines: [{ tax_category: "AA" }] }), []);
  assert.deepEqual(inspectVatCategoryCodes(null), []);
  assert.deepEqual(inspectVatCategoryCodes(en({ lines: "x", tax_breakdown: [null, 3], adjustments: [{}] })), []);
});

// The paid tree is absent where CI checks out this venture alone; the test runs wherever both are.
const pro = new URL("../einvoice-pro/apps/einvoice-preflight/", import.meta.url);
test("both editions carry the same INV-078 and the paid edition explains it", { skip: !fs.existsSync(new URL("tax.mjs", pro)) && "paid edition not checked out" }, async () => {
  assert.equal(read("tax.mjs"), fs.readFileSync(new URL("tax.mjs", pro), "utf8"));
  for (const call of [/inspectGermanVatRates\(invoice\)/, /inspectVatCategoryCodes\(invoice\)/]) {
    assert.match(fs.readFileSync(new URL("checks.mjs", pro), "utf8"), call);
    assert.match(read("checks.mjs"), call);
  }
  const catalog = fs.readFileSync(new URL("pro/explain-catalog.mjs", pro), "utf8");
  const nl = fs.readFileSync(new URL("pro/explain-catalog-nl.mjs", pro), "utf8");
  for (const id of ["INV-078", "INV-082"]) {
    assert.match(catalog, new RegExp(`"${id}": \\{`));
    assert.match(nl, new RegExp(`"${id}": \\[`));
  }
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-steuerfrei.html", "e-rechnung-rundungsdifferenz.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-mehrere-steuersaetze\.html/, f);
  }
});
