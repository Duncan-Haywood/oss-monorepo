// The German "Ausfuhrlieferung als E-Rechnung" page: every measured row on it is bound to
// ausfuhr-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-086 (a VATEX code that names another VAT category) and the
// creator's BR-G-02 refusal (an export with no seller VAT ID).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./ausfuhr-bench.mjs";
import { inspectVatexCategory, VATEX_CATEGORY } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";
import { parseUblInvoice } from "./ubl.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-ausfuhrlieferung.html");
const rows = await caseTable();

const R = ["lines[0].tax_reason", "lines[1].tax_reason"];
const P = ["lines[0].tax_percent", "lines[1].tax_percent"];
// [creator refused paths, built-in (blocking ids, then warnings), official blocking].
const EXPECTED = [
  [[], [], []],
  [[], [], []],
  [R, [], []],
  [[], [], []],
  [R, ["INV-035"], ["BR-G-10"]],
  [P, ["INV-018", "INV-038"], ["BR-CO-17", "BR-G-05"]],
  [["seller.vat_id"], [], ["BR-G-02"]],
  [[], ["INV-086 (warning)"], []],
  [[], ["INV-075"], ["BR-CL-22"]],
  [[], ["INV-086 (warning)"], []],
  [[], [], ["BR-Z-10"]],
  [[], [], ["BR-IC-02"]],
  [[], [], []],
  [[], [], []],
];
const key = (list) => [...new Set(list)].sort().join(",");

const CREATOR_CELL = {
  "": "erstellt",
  [key(R)]: "verweigert (Text fehlt)",
  [key(P)]: "verweigert (Steuersatz)",
  "seller.vat_id": "verweigert (USt-IdNr. fehlt)",
};
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-035": "Fehler INV-035 (Befreiungsgrund fehlt)",
  "INV-018,INV-038": "Fehler INV-018, INV-038 (Steuerbetrag passt nicht)",
  "INV-086 (warning)": "Warnung INV-086 (Code passt nicht zur Kategorie)",
  "INV-075": "Fehler INV-075 (Code nicht auf der VATEX-Liste)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: 1,900 euro net, no VAT, two G lines to Zürich", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">1900\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">0\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReason>Steuerfreie Ausfuhrlieferung</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-G</);
  assert.match(g.xml, /<cbc:IdentificationCode>CH</);
  assert.match(html, /zusammen 1\.900 Euro netto ohne Umsatzsteuer/);
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  for (const r of rows) assert.ok(r.xml && r.result, r.label);
});

test("the creator refuses what the page says it refuses", () => {
  rows.forEach((r, i) => assert.equal(key(r.refused), key(EXPECTED[i][0]), r.label));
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
    const creator = CREATOR_CELL[key(EXPECTED[i][0])];
    const builtin = BUILTIN_CELL[key(EXPECTED[i][1])];
    const official = officialCell(EXPECTED[i][2]);
    assert.ok(creator && builtin, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const row of EXPECTED) for (const id of row[2]) assert.ok(fs.existsSync(new URL(`./rules/de/${id.toLowerCase()}.html`, import.meta.url)), id);
});

test("INV-086: the VATEX code and the category disagree, once per pair; agreeing rows and other codes pass", () => {
  assert.deepEqual(inspectVatexCategory({ lines: [{ tax_category: "G", tax_reason_code: "VATEX-EU-G" }] }), []);
  assert.deepEqual(inspectVatexCategory({ lines: [{ tax_category: "E", tax_reason_code: "VATEX-EU-132-1C" }] }), []);
  // AE is INV-070's.
  assert.deepEqual(inspectVatexCategory({ lines: [{ tax_category: "E", tax_reason_code: "VATEX-EU-AE" }] }), []);
  const f = inspectVatexCategory({
    lines: [{ tax_category: "G", tax_reason_code: "VATEX-EU-IC" }, { tax_category: "g", tax_reason_code: " vatex-eu-ic " }],
    tax_breakdown: [{ tax_category: "E", exemption_reason_code: "VATEX-EU-G" }, { tax_category: "K", exemption_reason_code: "VATEX-EU-IC" }],
  });
  assert.deepEqual(f.map((x) => [x.rule, x.path, x.severity]), [
    ["INV-086", "/lines/0/tax_category", "warning"],
    ["INV-086", "/tax_breakdown/0/tax_category", "warning"],
  ]);
  assert.match(f[0].message, /VATEX-EU-IC means category K/);
  for (const bad of [null, [], "x", { lines: "x", tax_breakdown: [null, 3] }]) assert.deepEqual(inspectVatexCategory(bad), []);
});

test("INV-086's pairs are the Peppol rules P0104 to P0111 in the compiled rules", () => {
  const rules = read("plain/peppol-ubl.json");
  for (const [code, cat] of Object.entries(VATEX_CATEGORY)) {
    const at = rules.indexOf(`TaxExemptionReasonCode)='${code}']`);
    assert.ok(at > 0, code);
    assert.match(rules.slice(at, at + 300), new RegExp(`normalize-space\\(cbc:ID\\)='${cat}'`), code);
  }
});

test("the UBL reader keeps each VAT breakdown row's exemption reason code", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  const inv = parseUblInvoice(g.xml);
  assert.deepEqual(inv.tax_breakdown.map((r) => [r.tax_category, r.exemption_reason_code]), [["G", "VATEX-EU-G"]]);
});

test("the BMF sentence is quoted with its source", () => {
  assert.match(html, /„Auch für Umsätze, die nach § 4 Nr\. 1 bis 7 UStG steuerfrei sind, ist unter den übrigen Voraussetzungen eine E-Rechnung auszustellen“ \(Abschnitt 14\.1 Abs\. 4 Satz 9 UStAE\)/);
  assert.match(html, /III C 2 - S 7287-a\/00019\/007\/243/);
  // The same words as the page that read the letter.
  assert.match(read("e-rechnung-steuerfrei.html"), /„Auch für Umsätze, die nach § 4 Nr\. 1 bis 7 UStG steuerfrei sind, ist unter den übrigen Voraussetzungen eine E-Rechnung auszustellen“/);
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
  for (const f of ["e-rechnung-steuerfrei.html", "e-rechnung-pruefen.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-ausfuhrlieferung\.html/, f);
  }
});
