// The Dutch "e-factuur in de bouw" page for Belgian subcontractors under the construction reverse
// charge (medecontractant): every measured row on it is bound to e-factuur-bouw-bench.mjs, so a
// change to the creator or the checker that moves a result fails here until the page is updated.
// Also the Dutch trade units the creator reads ("uur", "st", "lm", and "u" refused as ambiguous:
// unité in French, uur in Dutch) and INV-070 on the pre-2023 "medecontractant" wording.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, MENTION, NET, OLD_MENTION, caseTable, draft } from "./e-factuur-bouw-bench.mjs";
import { generateInvoice } from "./generate.mjs";
import { inspectReverseChargeCategory } from "./tax.mjs";
import { inspectUnitCodes, suggestUnitCode } from "./units.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-factuur-bouw-medecontractant.html");
const rows = await caseTable();
const key = (list) => [...new Set(list)].sort().join(",");
const TAX = "lines[0].tax_percent,lines[1].tax_percent,lines[2].tax_percent";
const REASON = "lines[0].tax_reason,lines[1].tax_reason,lines[2].tax_reason";

// [creator refusal paths, creator warnings, built-in blocking, built-in other, official blocking].
const EXPECTED = [
  ["", [], [], [], []],
  ["", [], [], [], []],
  [REASON, [], [], [], []],
  ["", [], [], [], []],
  [REASON, [], ["INV-035"], [], ["BR-AE-10"]],
  ["", [], [], [], []],
  ["buyer.vat_id", [], ["INV-068"], [], ["BR-AE-02"]],
  ["", [], [], [], []],
  [TAX, [], ["INV-018", "INV-038"], [], ["BR-AE-05", "BR-CO-17"]],
  [TAX, [], ["INV-018", "INV-038"], [], ["BR-AE-05", "BR-CO-17"]],
  ["", [], [], ["INV-070 (warning)"], []],
  ["buyer.vat_id,seller.vat_id", [], ["INV-077"], ["INV-070 (warning)"], ["BR-O-02"]],
  ["lines[0].unit", [], ["INV-069"], [], ["BR-CL-23"]],
  ["", [], ["INV-069"], [], ["BR-CL-23"]],
  ["", [], ["INV-069"], [], ["BR-CL-23"]],
  ["", [], ["INV-069"], [], ["BR-CL-23"]],
  ["", [], ["INV-069"], [], ["BR-CL-23"]],
  ["", [], [], [], []],
  ["", ["buyer_reference"], ["PP-005"], [], ["PEPPOL-EN16931-R003"]],
];
const r = (id) => `<a href="rules/nl/${id.toLowerCase()}.html">${id}</a>`;
// The page's cells, in order: [creator, official, built-in].
const CELLS = [
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["weigert (vermelding als tekst ontbreekt)", "geen melding", "geen melding"],
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["weigert (vermelding als tekst ontbreekt)", `geweigerd: ${r("BR-AE-10")}`, "fout INV-035"],
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["weigert (identificatie van de klant)", `geweigerd: ${r("BR-AE-02")}`, "fout INV-068"],
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["weigert (tarief)", `geweigerd: ${r("BR-AE-05")}, ${r("BR-CO-17")}`, "fout INV-018, INV-038"],
  ["weigert (tarief)", `geweigerd: ${r("BR-AE-05")}, ${r("BR-CO-17")}`, "fout INV-018, INV-038"],
  ["schrijft het bestand", "geen melding", "waarschuwing INV-070"],
  ["weigert (btw-nummers bij O)", `geweigerd: ${r("BR-O-02")}`, "fout INV-077, waarschuwing INV-070"],
  ["weigert, vraagt C62 of HUR", `geweigerd: ${r("BR-CL-23")}`, "fout INV-069, vraagt C62 of HUR"],
  ["schrijft de code HUR", `geweigerd: ${r("BR-CL-23")}`, "fout INV-069, stelt HUR voor"],
  ["schrijft de code LM", `geweigerd: ${r("BR-CL-23")}`, "fout INV-069, stelt LM voor"],
  ["schrijft de code C62", `geweigerd: ${r("BR-CL-23")}`, "fout INV-069, stelt C62 voor"],
  ["schrijft de code LS", `geweigerd: ${r("BR-CL-23")}`, "fout INV-069, stelt LS voor"],
  ["schrijft het bestand", "geen melding", "geen melding"],
  ["waarschuwt (referentie van de klant)", `geweigerd: ${r("PEPPOL-EN16931-R003")}`, "fout PP-005"],
];
// The code the creator writes for each unit row's typed abbreviation ("" when it refuses).
const UNIT_WRITTEN = { "u": "", uur: "HUR", lm: "LM", st: "C62", forfait: "LS" };

test("Dutch page with the disclaimer, the licence line and no native-reviewer claim", () => {
  assert.match(html, /<html lang="nl">/);
  assert.match(html, /Zonder garantie \(no warranty\)/);
  assert.match(html, /Dit is geen juridisch, fiscaal, financieel of boekhoudkundig advies/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /zonder nalezing door een moedertaalspreker/);
});

test("the example is the subcontractor's invoice the page describes: AE, 3,540 euro net, no VAT, 0208 addresses", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "peppol" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.deepEqual(g.warnings, []);
  assert.equal(NET, 32 * 58 + 46 * 19 + 810);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">3540\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">0\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-AE</);
  assert.match(g.xml, /<cbc:EndpointID schemeID="0208">0765432146</);
  assert.match(html, /3\.540,00 euro zonder btw/);
  assert.match(html, /met 177,00 euro/);
  assert.equal((NET * 0.05).toFixed(2), "177.00");
});

test("the 2023 mention on the page is the one the bench writes, and the old one is the bench's", () => {
  assert.ok(html.includes(`<blockquote><p>${MENTION}</p></blockquote>`));
  assert.match(MENTION, /^Verlegging van heffing\./);
  assert.match(OLD_MENTION, /medecontractant/);
  assert.match(html, /KB van 26 oktober 2022, BS 10 november 2022/);
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  assert.equal(rows.length, CELLS.length);
  for (const row of rows) assert.ok(row.xml && row.result, row.label);
});

test("the creator refuses and warns where the page says it does", () => {
  rows.forEach((row, i) => {
    assert.equal(key(row.refused), EXPECTED[i][0], row.label);
    assert.deepEqual(row.warned, EXPECTED[i][1], row.label);
    assert.equal(CELLS[i][0].startsWith("weigert"), EXPECTED[i][0] !== "", row.label);
    assert.equal(CELLS[i][0].startsWith("waarschuwt"), EXPECTED[i][1].length > 0, row.label);
  });
});

test("the built-in checks give what the page says", () => {
  rows.forEach((row, i) => {
    assert.deepEqual([...row.result.builtin.blocking].sort(), EXPECTED[i][2], row.label);
    assert.deepEqual(row.result.builtin.other, EXPECTED[i][3], row.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((row, i) => {
    assert.deepEqual([...row.result.official.blocking].sort(), EXPECTED[i][4], row.label);
    assert.deepEqual(row.result.official.other, [], row.label);
  });
});

test("each table row on the page is the measured result, and every linked rule page exists", () => {
  rows.forEach((row, i) => {
    const [creator, official, builtin] = CELLS[i];
    assert.ok(html.includes(`<tr><td>${row.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), row.label);
    for (const id of EXPECTED[i][4]) assert.ok(official.includes(id), `${row.label}: ${id}`);
    for (const id of [...EXPECTED[i][2], ...EXPECTED[i][3].map((x) => x.split(" ")[0])]) assert.ok(builtin.includes(id), `${row.label}: ${id}`);
  });
  for (const m of html.matchAll(/href="(rules\/nl\/[^"]+)"/g)) assert.ok(fs.existsSync(new URL(`./${m[1]}`, import.meta.url)), m[1]);
});

test("the unit cases carry the abbreviation, and the creator writes the code the page names", () => {
  const unitRows = rows.filter((row) => row.label.includes(" geschreven als "));
  assert.equal(unitRows.length, Object.keys(UNIT_WRITTEN).length);
  for (const [abbr, code] of Object.entries(UNIT_WRITTEN)) {
    const row = unitRows.find((x) => x.label.includes(`“${abbr}”`));
    assert.ok(row.xml.includes(`unitCode="${abbr}"`), abbr);
    assert.equal(suggestUnitCode(abbr), code, abbr);
    if (code) assert.ok(row.written.includes(code), `${abbr} -> ${row.written}`);
    else assert.match(row.refusedText[0].message, /C62 if it is a unit or piece \(unité\), HUR if it is an hour \(uur\)/);
    const [f] = inspectUnitCodes({ lines: [{ unit_code: abbr }] });
    assert.match(f.fix, code ? new RegExp(`code ${code} instead`) : /C62 .* HUR/, abbr);
  }
  for (const [abbr, code] of [["uren", "HUR"], ["stuk", "C62"], ["stuks", "C62"], ["st.", "C62"], ["dag", "DAY"], ["lopende meter", "LM"]]) assert.equal(suggestUnitCode(abbr), code, abbr);
  assert.equal(suggestUnitCode("u."), "");
});

test("INV-070 reads the pre-2023 Belgian wording; negated or under AE it stays silent", () => {
  const line = (category, reason) => ({ tax_category: category, tax_percent: 0, tax_reason: reason });
  for (const reason of [OLD_MENTION, "TVA due par le cocontractant, art. 20 AR n° 1", MENTION]) {
    for (const cat of ["E", "O", "Z"]) assert.equal(inspectReverseChargeCategory({ lines: [line(cat, reason)] })[0]?.rule, "INV-070", `${cat} ${reason}`);
    assert.deepEqual(inspectReverseChargeCategory({ lines: [line("AE", reason)] }), [], reason);
  }
  assert.deepEqual(inspectReverseChargeCategory({ lines: [line("E", "Geen medecontractant: vrijgesteld, art. 44")] }), []);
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
  assert.doesNotMatch(html, /is geldig|gegarandeerd conform|100 % conform/);
  assert.match(html, /Er is nog niets te koop/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the Belgian pages, the French BTP page, the error-code page, the sitemap and llms.txt", () => {
  for (const f of ["peppol-factuur-controleren.html", "belgium-e-invoice-mandate.html", "facture-electronique-btp.html", "what-does-this-e-invoice-error-code-mean.html", "index.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-factuur-bouw-medecontractant\.html/, f);
  }
});
