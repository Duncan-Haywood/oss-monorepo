// The German "E-Rechnung empfangen" page: every measured row on it is bound to empfang-bench.mjs,
// so a change to the creator, the readers or the official-rules route that moves a result fails
// here until the page is updated. Also pins the two checker fixes the measurement found
// (2026-11-29): a cut-off XML names itself, and a decimal comma is named, not blamed on a space.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { decimalComma, receiveTable, truncate, variants, xrechnung } from "./empfang-bench.mjs";
import { parseCiiInvoice } from "./cii.mjs";
import { parseUblInvoice, parseXmlTree } from "./ubl.mjs";
import { preflightDocuments } from "./report.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-empfangen.html");
const rows = await receiveTable();
const officialRan = rows[0].official !== null;
const cell = (list) => list.join(", ") || "keine";
// Each table row as its five cells.
const pageRows = [...html.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => m.slice(1));

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("every file the page lists is measured, in the page's order", () => {
  const labels = variants().map(([label]) => label);
  assert.equal(rows.length, labels.length);
  assert.deepEqual(pageRows.map((r) => r[0]), labels);
});

test("only the PDF without XML and the cut-off file are unreadable, each with its own message", () => {
  assert.deepEqual(rows.map((r) => r.read), [true, true, false, false, true, true, true, true, true, true]);
  assert.match(rows[2].message, /no embedded invoice file/);
  assert.match(rows[3].message, /ends before the XML is complete/);
  assert.doesNotMatch(rows[3].message, /Cannot read properties/);
  for (const i of [2, 3]) assert.match(pageRows[i][1], /^nein: „/);
});

test("the built-in rules' column is what the checker reports", () => {
  rows.forEach((r, i) => {
    if (!r.read) return assert.equal(pageRows[i][2], "–");
    assert.equal(pageRows[i][2], cell(r.blocking), r.label);
  });
});

test("the official rules' column is what the KoSIT and EN 16931 Schematron report", { skip: !officialRan && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    if (!r.read) return assert.equal(pageRows[i][3], "–");
    assert.equal(pageRows[i][3], cell(r.official), r.label);
  });
});

test("the two content errors pass every rule: the point the page makes", { skip: !officialRan && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows.slice(8)) {
    assert.deepEqual(r.blocking, [], r.label);
    assert.deepEqual(r.official, [], r.label);
  }
  assert.match(html, /Validierung Ihre Pflicht, die Rechnung auf Vollständigkeit und Richtigkeit zu prüfen, nicht ersetzt/);
});

test("a cut-off UBL or CII file is refused with a plain message; a national reader's tree stays lenient", () => {
  const cut = truncate(xrechnung());
  assert.throws(() => parseCiiInvoice(cut), /ends before the XML is complete \(<\w+> is never closed\)/);
  const ubl = read("examples/ubl-invoice.xml");
  assert.throws(() => parseUblInvoice(ubl.slice(0, Math.floor(ubl.length / 2))), /ends before the XML is complete/);
  assert.throws(() => parseCiiInvoice(`${xrechnung().trimEnd()}<ram:Not`), /ends before the XML is complete:/);
  assert.ok(parseXmlTree(cut).incomplete);
  assert.equal(parseXmlTree(xrechnung()).incomplete, undefined);
});

test("a decimal comma is named as such, with the field's path", { skip: !officialRan && "slimdom/fontoxpath not installed" }, async () => {
  const out = await preflightDocuments([{ name: "r.xml", source: decimalComma(xrechnung()) }], { profile: "xrechnung", schematron: true });
  const f = out.reports[0].errors.filter((e) => e.rule === "XML-VALUE-01");
  assert.equal(f.length, 1);
  assert.match(f[0].message, /"350,00" is written with a decimal comma.*\(350\.00\)/);
  assert.match(f[0].fix, /decimal point/);
  assert.doesNotMatch(f[0].fix, /no-break space/);
  assert.match(f[0].path, /SpecifiedTradeSettlementHeaderMonetarySummation\[1\]\/LineTotalAmount\[1\]$/);
});

test("states the legal points with their official sources", () => {
  assert.match(html, /bundesfinanzministerium\.de\/Content\/DE\/FAQ\/e-rechnung\.html/);
  assert.match(html, /2025-10-15-einfuehrung-obligatorische-e-rechnung\.html/);
  for (const ref of ["Rn. 6a", "Rn. 6b", "Rn. 35a", "Abschnitt 14.1 Abs. 5", "§ 14b Abs. 1 UStG", "Abschnitt 14.1 Abs. 14 UStAE"]) assert.ok(html.includes(ref), ref);
  assert.match(html, /E-Mail-Postfach genügt/);
  assert.match(html, /umsatzsteuerlich unbeachtlich/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.ok(ld.mainEntity.length >= 5);
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity guarantee, and the paid service is not on sale", () => {
  const text = html.replace(/<style>.*?<\/style>/s, "");
  assert.doesNotMatch(text, /[$€]\s?\d/);
  assert.doesNotMatch(text, /rechtssicher|garantiert|100 ?%/);
  assert.match(html, /Er ersetzt die eigene Prüfung des Inhalts nicht/);
  assert.match(html, /Noch ist nichts zu kaufen/);
});

test("linked from the checker, the German pages, the sitemap and llms.txt", () => {
  for (const f of ["index.html", "e-rechnung-pruefen.html", "e-rechnung-archivieren.html", "xrechnung-anzeigen.html", "e-rechnung-pflicht-2027.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-empfangen\.html/, f);
  }
});
