// "E-Rechnung aus Excel": the CSV importer (csv-import.mjs) and the page's measured table, bound
// to excel-bench.mjs so a change to the importer, the creator or the checker that moves a result
// fails here until the page is updated. Rows that depend on the official Schematron run only when
// slimdom and fontoxpath are installed; import and creator rows always run.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { crc32, detectDecimal, detectDelimiter, headerKey, importCsv, mapHeaders, parseCsv, readDate, readNumber, zipFiles } from "./csv-import.mjs";
import { cell, table, TEMPLATE, VARIANTS } from "./excel-bench.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-aus-excel.html");

test("CSV parsing: quotes, doubled quotes, CRLF, BOM, the separator from the header row", () => {
  assert.equal(detectDelimiter('a;b;"c;d"\n1;2;3'), ";");
  assert.equal(detectDelimiter("a,b,c\n"), ",");
  assert.equal(detectDelimiter("a\tb\tc"), "\t");
  assert.deepEqual(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [["a", "b"], ["x;1", 'say "hi"']]);
  assert.deepEqual(parseCsv('a,b\n"multi\nline",2'), [["a", "b"], ["multi\nline", "2"]]);
});

test("numbers and dates as spreadsheets write them; ambiguous dates refused", () => {
  assert.equal(readNumber("1.234,50 €", ","), 1234.5);
  assert.equal(readNumber("1,234.50", "."), 1234.5);
  assert.equal(readNumber("19 %", ","), 19);
  assert.equal(readNumber("(12,00)", ","), -12);
  assert.equal(readNumber("1.2.3", ","), null);
  assert.equal(readNumber("abc", ","), null);
  assert.equal(detectDecimal(["100,00", "2", "1.500"], ","), ",");
  assert.equal(detectDecimal(["9.99", "1,500"], ","), ".");
  assert.equal(detectDecimal(["2", "1.500"], ";"), ",");
  assert.equal(detectDecimal(["2", "1,500"], ","), ".");
  assert.deepEqual(readDate("31.12.2026"), { date: "2026-12-31" });
  assert.deepEqual(readDate("1.2.2027"), { date: "2027-02-01" });
  assert.deepEqual(readDate("2027-02-01"), { date: "2027-02-01" });
  assert.match(readDate("05.01.27").error, /zweistelliges Jahr/);
  assert.match(readDate("46392").error, /Excel-Datumszahl/);
  assert.match(readDate("01/02/2027").error, /mehrdeutig/);
  assert.match(readDate("31.02.2027").error, /kein gültiges Datum/);
});

test("headers matched by German or English name; required columns named when missing", () => {
  assert.equal(headerKey("Einzelpreis (netto)"), "einzelpreis");
  assert.equal(headerKey("Fällig am"), "faelligam");
  const { map, missing } = mapHeaders(["Re-Nr.", "Datum", "Kunde", "Leistung", "EP netto", "MwSt %", "Notiz"]);
  assert.deepEqual(map.filter(Boolean), ["number", "issue_date", "buyer_name", "description", "unit_price", "tax_percent"]);
  assert.deepEqual(missing, []);
  const r = importCsv("Nummer;Datum\n1;01.01.2027\n");
  assert.equal(r.invoices.length, 0);
  assert.match(r.errors[0], /Spalten fehlen: Kunde, Beschreibung, Einzelpreis/);
});

test("the template: two invoices, rows grouped by number, totals as the creator computes them", () => {
  const r = importCsv(TEMPLATE, { seller: { name: "S", city: "Berlin", country: "DE", vat_id: "DE136695976" } });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.invoices.map((i) => [i.number, i.rows]), [["RE-2027-001", [2, 3]], ["RE-2027-002", [4]]]);
  const [a, b] = r.invoices.map((i) => generateInvoice(i.draft, { format: "cii", profile: "en16931" }));
  assert.equal(a.totals.due, 398.5);
  assert.equal(b.totals.due, 1487.5);
  assert.equal(r.invoices[0].draft.lines[1].description, "Handbuch, gedruckt");
  assert.equal(r.invoices[1].draft.lines[0].unit, "pauschal");
  // No Leistungsdatum on RE-2027-002: the invoice date stands in, and the note says so.
  assert.equal(r.invoices[1].draft.delivery_date, "2027-01-05");
  assert.match(r.invoices[1].draft.note, /Leistungsdatum entspricht dem Rechnungsdatum/);
});

test("a 0 % line needs a VAT category; a fraction rate (0,19) is read as 19", () => {
  const head = "Rechnungsnummer;Rechnungsdatum;Kunde;Beschreibung;Einzelpreis;MwSt;Steuerkategorie;Befreiungsgrund\n";
  assert.match(importCsv(`${head}1;01.01.2027;K;X;10;0;;\n`).invoices[0].errors[0].message, /MwSt 0 ohne Steuerkategorie/);
  assert.deepEqual(importCsv(`${head}1;01.01.2027;K;X;10;0;E;Kleinunternehmer gemäß § 19 UStG\n`).invoices[0].errors, []);
  assert.equal(importCsv(`${head}1;01.01.2027;K;X;10;0,19;;\n`).invoices[0].draft.lines[0].tax_percent, 19);
});

test("the ZIP is a valid stored archive (CRC-32 of the standard check value, both names listed)", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const z = zipFiles([{ name: "a.xml", data: "<a/>" }, { name: "a.xml", data: "<b/>" }], new Date(2027, 0, 5, 10, 0, 0));
  const dv = new DataView(z.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  const end = z.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  assert.equal(dv.getUint16(end + 10, true), 2);
  const names = new TextDecoder().decode(z);
  assert.ok(names.includes("a.xml") && names.includes("a-2.xml"));
});

const rows = await table();
const official = rows.some((r) => r.results.some((x) => x.official));
const needsOfficial = (r) => r.results.some((x) => x.stage === "passes" || x.stage === "official");

test("the page's table lists every variant, in order, with the measured result", () => {
  const shown = [...html.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].filter((m) => VARIANTS.some(([l]) => l === m[1]));
  assert.deepEqual(shown.map((m) => m[1]), VARIANTS.map(([l]) => l));
  assert.match(html, new RegExp(`Gemessen: ${VARIANTS.length} Excel-Gewohnheiten`));
  for (const r of rows) {
    if (!official && needsOfficial(r)) continue;
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${cell(r.results)}</td></tr>`), `${r.label}: ${cell(r.results)}`);
  }
});

test("with the official rules installed, the template passes and the habits fail as the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  const by = Object.fromEntries(rows.map((r) => [r.label, r.results]));
  assert.ok(by[VARIANTS[0][0]].every((x) => x.stage === "passes"));
  assert.ok(by["Käuferreferenz/Leitweg-ID leer"].every((x) => x.blocking.includes("BR-DE-15")));
  assert.ok(by["Kundenanschrift ohne PLZ und Ort"].every((x) => x.blocking.includes("BR-DE-8") && x.blocking.includes("BR-DE-9")));
});

test("German page with the disclaimer, the licence line, usage counters and no upload", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /recordUsage\(usageStorage\(\), optedOut\(\), "einvoice_csv_import_attempted"\)/);
  assert.doesNotMatch(html, /fetch\((?!"examples\/e-rechnung-vorlage\.csv")/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.ok(fs.existsSync(new URL("./examples/e-rechnung-vorlage.csv", import.meta.url)));
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.equal(q["@type"], "Question");
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-erstellen.html", "e-rechnung-pflicht-2027.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-aus-excel\.html/, f);
  }
});
