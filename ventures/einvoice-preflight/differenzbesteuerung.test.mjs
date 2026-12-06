// The German "Differenzbesteuerung in der E-Rechnung" page: every measured row on it is bound to
// differenz-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-083 (margin and travel-agent schemes, tax.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./differenz-bench.mjs";
import { inspectMarginScheme } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";
import { parseInvoiceSource } from "./report.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-differenzbesteuerung.html");
const rows = await caseTable();

const W83 = "INV-083 (warning)";
const MISSING = "Warnung INV-083 (Angabe nach § 14a Abs. 6 fehlt)";
const MISMATCH = "Warnung INV-083 (Text und Code nennen verschiedene Regelungen)";
const NOT_E = "Warnung INV-083 (Kategorie E erwartet)";
const NONE = "keine Meldung";

// [creator refused paths, built-in (blocking ids, then warnings), official blocking, built-in cell].
const EXPECTED = [
  [[], [], [], NONE],
  [[], [], [], NONE],
  [["lines[0].tax_reason"], [W83], [], MISSING],
  [[], [W83], [], MISSING],
  [[], [W83], [], MISSING],
  [[], [W83], [], MISMATCH],
  [[], ["INV-070 (warning)"], [], "Warnung INV-070 (Kategorie AE erwartet)"],
  [[], [W83], [], NOT_E],
  [[], [], [], NONE],
  [[], ["INV-075 (warning)"], [], "Warnung INV-075 (Code nur in Großbuchstaben auf der Liste)"],
  [["lines[0].tax_percent"], ["INV-018", "INV-038"], ["BR-CO-17", "BR-E-05"], "Fehler INV-018, INV-038 (Steuerbetrag passt nicht)"],
  [[], [W83, "INV-086 (warning)"], ["BR-Z-10"], `${NOT_E}; Warnung INV-086 (VATEX-EU-F gehört zu Kategorie E)`],
  [["buyer.vat_id", "lines", "seller.company_id", "seller.vat_id"], [W83, "INV-084", "INV-086 (warning)"], ["BR-O-02", "BR-O-05", "BR-O-11", "BR-O-12"], `Fehler INV-084 (O neben anderen Kategorien); ${NOT_E}; Warnung INV-086 (VATEX-EU-F gehört zu Kategorie E)`],
  [[], [W83, "INV-086 (warning)"], ["BR-S-10"], `${NOT_E}; Warnung INV-086 (VATEX-EU-F gehört zu Kategorie E)`],
  [[], [], [], NONE],
  [[], [], [], NONE],
];
const key = (list) => [...new Set(list)].sort().join(",");

const CREATOR_CELL = {
  "": "erstellt",
  "lines[0].tax_reason": "verweigert (Text fehlt)",
  "lines[0].tax_percent": "verweigert (Steuersatz)",
  "buyer.vat_id,lines,seller.company_id,seller.vat_id": "verweigert (O neben anderen Kategorien)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : NONE);

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: 15,500 euro net, 114 VAT, E beside S", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">15500\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">114\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReason>Gebrauchtgegenstände\/Sonderregelung</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-F</);
  assert.match(html, /zusammen 15\.500 Euro netto und 114 Euro ausgewiesene Umsatzsteuer/);
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  for (const r of rows) assert.ok(r.xml && r.result, r.label);
  assert.match(html, /16 Varianten/);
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
    const creator = r.edited ? "geändert (schreibt Großbuchstaben)" : CREATOR_CELL[key(EXPECTED[i][0])];
    assert.ok(creator, `${r.label}: no page wording`);
    const row = `<tr><td>${r.label}</td><td>${creator}</td><td>${officialCell(EXPECTED[i][2])}</td><td>${EXPECTED[i][3]}</td></tr>`;
    assert.ok(html.includes(row), row);
  });
  for (const row of EXPECTED) for (const id of row[2]) assert.ok(fs.existsSync(new URL(`./rules/de/${id.toLowerCase()}.html`, import.meta.url)), id);
});

test("the INV-083 cell names the signal the finding gives, read from the measured XML", async () => {
  for (const [i, pattern] of [[3, /§ 14a Abs\. 6/], [5, /names the special scheme for second-hand goods/], [7, /under VAT category AE/]]) {
    const invoice = await parseInvoiceSource("x.xml", rows[i].xml);
    const f = inspectMarginScheme(invoice);
    assert.equal(f.length, 1, rows[i].label);
    assert.match(f[0].message, pattern, rows[i].label);
  }
});

test("INV-083: the four signals, one finding per line or row, and nothing on clean or unrelated rows", () => {
  const de = { country: "DE", vat_id: "DE136695976" };
  const at = { country: "AT", vat_id: "ATU12345678" };
  const run = (supplier, lines, tax_breakdown) => inspectMarginScheme({ supplier, lines, tax_breakdown });
  // Clean: E with the wording, with or without a code; for each scheme.
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Gebrauchtgegenstände/Sonderregelung", tax_reason_code: "VATEX-EU-F" }]), []);
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Kunstgegenstände / Sonderregelung", tax_reason_code: "VATEX-EU-I" }]), []);
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Sammlungsstücke und Antiquitäten/Sonderregelung" }]), []);
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Sonderregelung für Reisebüros", tax_reason_code: "VATEX-EU-D" }]), []);
  // Unrelated E and AE rows say nothing, the small-business "Sonderregelung" included.
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Steuerfrei nach § 4 Nr. 14 UStG", tax_reason_code: "VATEX-EU-132-1C" }]), []);
  assert.deepEqual(run(de, [{ tax_category: "E", tax_reason: "Sonderregelung für Kleinunternehmen (§ 19 UStG)" }]), []);
  assert.deepEqual(run(de, [{ tax_category: "AE", tax_reason: "Steuerschuldnerschaft des Leistungsempfängers", tax_reason_code: "VATEX-EU-AE" }]), []);
  // 1: a scheme code under another category.
  let f = run(at, [{ tax_category: "S", tax_percent: 20, tax_reason_code: "VATEX-EU-F" }]);
  assert.deepEqual(f.map((x) => [x.rule, x.path, x.severity]), [["INV-083", "/lines/0/tax_category", "warning"]]);
  assert.match(f[0].message, /code VATEX-EU-F .* under VAT category S/);
  // 2: scheme wording under another category, on a breakdown row too.
  f = run(de, [], [{ tax_category: "AE", tax_reason: "Differenzbesteuerung nach § 25a UStG" }]);
  assert.deepEqual(f.map((x) => x.path), ["/tax_breakdown/0/tax_category"]);
  // 3: a German E line with the code or § 25a but not the wording; a foreign seller is not asked for it.
  f = run(de, [{ tax_category: "E", tax_reason: "steuerfrei", tax_reason_code: "VATEX-EU-F" }, { tax_category: "E", tax_reason: "Differenzbesteuert nach § 25a UStG" }]);
  assert.deepEqual(f.map((x) => x.path), ["/lines/0/tax_category", "/lines/1/tax_category"]);
  assert.match(f[0].message, /"Gebrauchtgegenstände\/Sonderregelung"/);
  assert.deepEqual(run(at, [{ tax_category: "E", tax_reason: "Differenzbesteuerung", tax_reason_code: "VATEX-EU-F" }]), []);
  // 4: wording for one scheme, code for another (any seller).
  f = run(at, [{ tax_category: "E", tax_reason: "Gebrauchtgegenstände/Sonderregelung", tax_reason_code: "VATEX-EU-J" }]);
  assert.match(f[0].message, /second-hand goods .* collectors' items and antiques/);
  // Garbage in: no throw, no finding.
  assert.deepEqual(inspectMarginScheme(null), []);
  assert.deepEqual(inspectMarginScheme({ lines: "x", tax_breakdown: [null, 3, []] }), []);
  assert.deepEqual(run(de, [{ tax_reason_code: "VATEX-EU-F" }]), []);
});

test("both editions carry the same tax.mjs and the paid edition explains INV-083", { skip: !fs.existsSync(new URL("../einvoice-pro/apps/einvoice-preflight/tax.mjs", import.meta.url)) && "paid tree not checked out" }, () => {
  const pro = new URL("../einvoice-pro/apps/einvoice-preflight/", import.meta.url);
  assert.equal(fs.readFileSync(new URL("tax.mjs", pro), "utf8"), read("tax.mjs"));
  assert.match(fs.readFileSync(new URL("checks.mjs", pro), "utf8"), /inspectMarginScheme\(invoice\)/);
  assert.match(fs.readFileSync(new URL("pro/explain-catalog.mjs", pro), "utf8"), /"INV-083": \{/);
  assert.match(fs.readFileSync(new URL("pro/explain-catalog-nl.mjs", pro), "utf8"), /"INV-083": \[/);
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

test("what the page could not read is said, not guessed", () => {
  assert.match(html, /das BMF-Schreiben selbst konnten wir am 4\. Dezember 2026 nicht öffnen/);
  assert.match(html, /Den Gesetzestext konnten wir am 4\. Dezember 2026 nicht direkt abrufen/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-steuerfrei.html", "e-rechnung-reverse-charge-13b.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-differenzbesteuerung\.html/, f);
  }
});
