// The French "Avoir et facture électronique" page: every measured row on it is bound to
// avoir-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also the built-in FR-011 / FR-012 checks and the CII type-code fix
// that the measurement led to.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, baseFiles, caseTable, negate } from "./avoir-bench.mjs";
import { inspectFrenchProfile } from "./profile.mjs";
import { parseCiiInvoice } from "./cii.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("avoir-facture-electronique.html");
const rows = await caseTable();

// What each case gives, as the page states it: built-in blocking, built-in other, official
// blocking, official other (measured with slimdom 4.3.5 and fontoxpath 3.34.0, as CI installs them).
const EXPECTED = [
  [[], [], [], []],
  [[], [], [], []],
  [["INV-033"], [], ["BR-FR-CO-05_BT-3"], []],
  [["FR-011"], [], ["BR-FR-CO-05_BT-3"], []],
  [[], ["INV-066 (warning)"], [], []],
  [[], [], [], []],
  [[], [], [], []],
  [["FR-012"], [], ["BR-FR-CO-04_BT-4"], []],
  [[], [], [], []],
  [[], [], [], []],
  [["INV-033", "FR-010"], [], ["BR-FR-04_BT-3"], []],
  [[], [], [], []],
  [["INV-034"], [], ["BR-CL-01"], []],
  [["INV-034", "INV-033"], [], ["BR-CL-01"], []],
];

const BUILTIN_CELL = {
  "": "aucun message",
  "INV-033": "erreur INV-033 (référence absente)",
  "INV-066 (warning)": "avertissement INV-066 (double négatif)",
  "FR-011": "erreur FR-011 (date de la facture d'origine absente)",
  "FR-012": "erreur FR-012 (référence absente)",
  "INV-034": "erreur INV-034 (type de fichier et code discordants)",
  "INV-033,INV-034": "erreur INV-034 (type de fichier et code discordants), INV-033 (référence absente)",
  "FR-010,INV-033": "erreur FR-010 (code hors de la liste française), INV-033 (référence absente)",
};
const OFFICIAL_CELL = {
  "": "aucun message",
  "BR-FR-CO-05_BT-3": 'rejeté : <a href="rules/fr/br-fr-co-05.html">BR-FR-CO-05</a>',
  "BR-FR-CO-04_BT-4": 'rejeté : <a href="rules/fr/br-fr-co-04.html">BR-FR-CO-04</a>',
  "BR-FR-04_BT-3": 'rejeté : <a href="rules/fr/br-fr-04.html">BR-FR-04</a>',
  "BR-CL-01": 'rejeté : <a href="rules/fr/br-cl-01.html">BR-CL-01</a>',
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
  assert.equal(by["Avoir (381) avec le numéro et la date de la facture d'origine, correct"].referenceDate, true);
  assert.equal(by["Avoir (381) sans référence à la facture d'origine (BT-25 absent)"].reference, false);
  const noDate = by["Avoir (381) avec le numéro mais sans la date de la facture d'origine (BT-26 absente)"];
  assert.equal(noDate.reference, true);
  assert.equal(noDate.referenceDate, false);
  assert.equal(by["Avoir (381) aux montants négatifs (double négatif)"].payable, "-144.00");
  assert.equal(by["Annulation par une facture (380) aux montants négatifs, avec référence"].reference, true);
  assert.equal(by["Facture rectificative (384) sans référence"].code, "384");
  assert.equal(by["Avoir d'autofacturation (261), émis par le client, avec référence"].code, "261");
  assert.equal(by["Note de débit (383)"].code, "383");
  for (const r of rows.slice(-3)) assert.equal(r.format, "ubl", r.label);
  for (const r of rows) assert.ok(["144.00", "-144.00"].includes(r.payable), r.label);
});

test("negate leaves net prices positive and does not double a minus", () => {
  const x = "<ram:ChargeAmount>120</ram:ChargeAmount><ram:DuePayableAmount>144.00</ram:DuePayableAmount>";
  assert.equal(negate(x), "<ram:ChargeAmount>120</ram:ChargeAmount><ram:DuePayableAmount>-144.00</ram:DuePayableAmount>");
  assert.equal(negate(negate(x)), negate(x));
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
    const builtin = BUILTIN_CELL[key([...EXPECTED[i][0], ...EXPECTED[i][1]])];
    const official = OFFICIAL_CELL[key([...EXPECTED[i][2], ...EXPECTED[i][3]])];
    assert.ok(builtin && official, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const f of ["br-fr-co-04", "br-fr-co-05", "br-fr-04", "br-cl-01"]) assert.ok(fs.existsSync(new URL(`./rules/fr/${f}.html`, import.meta.url)), f);
});

test("FR-011: a credit note's reference without its date; not when the date or a line reference is there", () => {
  const base = { document_type: "credit_note", document_code: "381", original_invoice: "F-1", supplier: {}, customer: {} };
  const rules = (inv) => inspectFrenchProfile(inv).map((f) => f.rule);
  assert.ok(rules(base).includes("FR-011"));
  assert.ok(!rules({ ...base, original_invoice_date: "2026-11-02" }).includes("FR-011"));
  assert.ok(!rules({ ...base, line_invoice_references: true }).includes("FR-011"));
  for (const code of ["261", "396", "502", "503"]) assert.ok(rules({ ...base, document_code: code }).includes("FR-011"), code);
  // No reference at all is INV-033's finding, not repeated here.
  assert.ok(!rules({ ...base, original_invoice: "" }).includes("FR-011"));
});

test("FR-012: a corrective invoice with no prior invoice", () => {
  const rules = (inv) => inspectFrenchProfile({ document_type: "invoice", supplier: {}, customer: {}, ...inv }).map((f) => f.rule);
  for (const code of ["384", "471", "472", "473"]) assert.ok(rules({ document_code: code }).includes("FR-012"), code);
  assert.ok(!rules({ document_code: "384", original_invoice: "F-1" }).includes("FR-012"));
  assert.ok(!rules({ document_code: "380" }).includes("FR-012"));
});

test("CII: the type code alone says credit or debit note (261 is no longer a mismatch)", () => {
  const credit = baseFiles().cii.credit;
  const cii = (code) => credit.replace(/(<rsm:ExchangedDocument>.*?<ram:TypeCode>)\d+(<)/s, `$1${code}$2`);
  assert.equal(parseCiiInvoice(cii("380")).document_type, "invoice");
  assert.equal(parseCiiInvoice(cii("384")).document_type, "invoice");
  for (const code of ["381", "261", "396", "502", "503"]) assert.equal(parseCiiInvoice(cii(code)).document_type, "credit_note", code);
  assert.equal(parseCiiInvoice(cii("383")).document_type, "debit_note");
});

test("the tax doctrine is quoted with its source", () => {
  assert.match(html, /« faire référence de manière explicite à la facture initiale \(numéro et date de la facture\) »/);
  assert.match(html, /5 du I de l'article 289 du CGI/);
  assert.match(html, /BOI-TVA-DECLA-30-20-20-20/);
  assert.match(html, /bofip\.impots\.gouv\.fr\/bofip\/142-PGP\.html\/identifiant%3DBOI-TVA-DECLA-30-20-20-20-20190925/);
  assert.match(html, /144,00 euros/);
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
    assert.match(read(f), /avoir-facture-electronique\.html/, f);
  }
});
