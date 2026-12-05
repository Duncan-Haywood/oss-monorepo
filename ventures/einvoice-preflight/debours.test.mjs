// The French "Débours sur une facture électronique" page: every measured row on it is bound to
// debours-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-077 (category O beside other categories, or with VAT
// numbers), which the measurement led to.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable } from "./debours-bench.mjs";
import { inspectOutOfScopeCategory } from "./tax.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("debours-facture-electronique.html");
const rows = await caseTable();

// Built-in blocking, built-in other, official blocking, official other (measured with slimdom
// 4.3.5 and fontoxpath 3.34.0, as CI installs them).
const EXPECTED = [
  [[], [], [], []],
  [[], [], [], []],
  [[], [], [], []],
  [[], [], [], []],
  [["INV-077"], [], ["BR-O-11", "BR-O-12", "BR-O-02"], []],
  [[], [], [], []],
  [[], [], [], []],
  [["INV-029"], [], ["BR-CO-16"], []],
  [[], [], [], []],
  [["INV-077"], [], ["BR-O-02"], []],
  [[], [], [], []],
];

const BUILTIN_CELL = {
  "": "aucun message",
  "INV-077@mixed": "erreur INV-077 (catégorie O mêlée à d'autres, numéros de TVA)",
  "INV-077@alone": "erreur INV-077 (numéros de TVA sur une facture O)",
  "INV-029": "erreur INV-029 (net à payer différent du total)",
};
const OFFICIAL_CELL = {
  "": "aucun message",
  "BR-O-02,BR-O-11,BR-O-12": 'rejeté : <a href="rules/fr/br-o-02.html">BR-O-02</a>, <a href="rules/fr/br-o-11.html">BR-O-11</a>, <a href="rules/fr/br-o-12.html">BR-O-12</a>',
  "BR-O-02": 'rejeté : <a href="rules/fr/br-o-02.html">BR-O-02</a>',
  "BR-CO-16": 'rejeté : <a href="rules/fr/br-co-16.html">BR-CO-16</a>',
};
const key = (list) => [...list].sort().join(",");

test("French page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the cases are what their labels say", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  assert.deepEqual(by["Honoraires seuls, sans débours"].categories, ["S"]);
  assert.equal(by["Honoraires seuls, sans débours"].due, "1140.00");
  const s20 = by["Débours en ligne à 20 % (S), comme les honoraires"];
  assert.deepEqual([s20.categories, s20.tax, s20.due], [["S"], "199.12", "1194.71"]);
  const e = by["Débours en ligne exonérée (E), motif « Débours » et code VATEX-EU-79-C"];
  assert.deepEqual([e.categories, e.tax, e.due], [["E", "S"], "190.00", "1185.59"]);
  assert.match(e.xml, /<ram:ExemptionReasonCode>VATEX-EU-79-C</);
  assert.doesNotMatch(by["Débours en ligne exonérée (E), motif « Débours » sans code"].xml, /ExemptionReasonCode/);
  const o = by["Débours en ligne hors champ (O) à côté des honoraires"];
  assert.deepEqual(o.categories, ["O", "S"]);
  assert.doesNotMatch(o.xml, /VATEX/);
  assert.deepEqual(by["Débours en ligne à 0 % (Z)"].categories, ["S", "Z"]);
  assert.match(by["Débours en frais de pied de facture (charge E, VATEX-EU-79-C)"].xml, /<ram:SpecifiedTradeAllowanceCharge>/);
  const noLine = by["Débours ajoutés au net à payer, sans ligne"];
  assert.deepEqual([noLine.categories, noLine.tax, noLine.due], [["S"], "190.00", "1185.59"]);
  const withIds = by["Débours sur une facture à part, hors champ (O), avec les numéros de TVA"];
  const without = by["Débours sur une facture à part, hors champ (O), sans numéros de TVA"];
  assert.deepEqual([withIds.categories, withIds.due], [["O"], "45.59"]);
  assert.match(withIds.xml, /schemeID="VA"/);
  assert.doesNotMatch(without.xml, /schemeID="VA"/);
});

test("the built-in checks give what the page says", () => {
  rows.forEach((r, i) => {
    assert.deepEqual(r.result.builtin.blocking, EXPECTED[i][0], r.label);
    assert.deepEqual(r.result.builtin.other, EXPECTED[i][1], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.deepEqual(r.result.official.blocking, EXPECTED[i][2], r.label);
    assert.deepEqual(r.result.official.other, EXPECTED[i][3], r.label);
  });
});

test("each table row on the page is the measured result", () => {
  rows.forEach((r, i) => {
    let b = key([...EXPECTED[i][0], ...EXPECTED[i][1]]);
    if (b === "INV-077") b += r.categories.length > 1 ? "@mixed" : "@alone";
    const builtin = BUILTIN_CELL[b];
    const official = OFFICIAL_CELL[key([...EXPECTED[i][2], ...EXPECTED[i][3]])];
    assert.ok(builtin && official, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const f of ["br-o-02", "br-o-11", "br-o-12", "br-co-16"]) assert.ok(fs.existsSync(new URL(`./rules/fr/${f}.html`, import.meta.url)), f);
});

test("INV-077: O beside another category, and O with VAT numbers, each once", () => {
  const rules = (inv) => inspectOutOfScopeCategory(inv).map((f) => [f.rule, f.path]);
  const mixed = { supplier: { vat_id: "FR44111111118" }, customer: {}, lines: [{ tax_category: "S" }, { tax_category: "O" }], tax_breakdown: [{ tax_category: "S" }, { tax_category: "O" }] };
  assert.deepEqual(rules(mixed), [["INV-077", "/lines/1/tax_category"], ["INV-077", "/supplier/vat_id"]]);
  assert.match(inspectOutOfScopeCategory(mixed)[0].message, /beside other VAT categories \(S\)/);
  // O alone, no VAT numbers: nothing. Buyer's number alone: one finding on the buyer.
  const alone = { supplier: { vat_id: "" }, customer: {}, lines: [{ tax_category: "o" }], tax_breakdown: [{ tax_category: "O" }] };
  assert.deepEqual(rules(alone), []);
  assert.deepEqual(rules({ ...alone, customer: { vat_id: "FR14987654324" } }), [["INV-077", "/customer/vat_id"]]);
  // No O at all: nothing, whatever the VAT numbers; malformed input: nothing.
  assert.deepEqual(rules({ supplier: { vat_id: "FR1" }, lines: [{ tax_category: "E" }, { tax_category: "S" }] }), []);
  for (const bad of [null, [], "x", { lines: "x" }]) assert.deepEqual(inspectOutOfScopeCategory(bad), []);
  // A charge in O beside S lines counts too.
  assert.deepEqual(rules({ lines: [{ tax_category: "S" }], charges: [{ tax_category: "O" }] }), [["INV-077", "/charges/0/tax_category"]]);
});

test("the tax statements are summaries marked as such, and the VATEX code is on the list", async () => {
  assert.match(html, /article 267, II-2° du CGI/);
  assert.match(html, /Résumé de l'article, pas une citation/);
  assert.match(html, /article 79, point c, de la directive 2006\/112\/CE/);
  const { VATEX_CODES } = await import("./vatex-codes.mjs");
  assert.ok(VATEX_CODES.has("VATEX-EU-79-C"));
  assert.match(html, /199,12 euros/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.equal(ld.mainEntity.length, 5);
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /est valide|conforme garanti|garantie? de conformité/);
  assert.match(html, /Rien n'est encore en vente/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the checker, the French pages, the sitemap and llms.txt", () => {
  for (const f of ["index.html", "verifier-facture-electronique.html", "creer-facture-electronique.html", "france-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /debours-facture-electronique\.html/, f);
  }
});
