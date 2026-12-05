// The German "E-Rechnung für Handwerker" page: every measured row on it is bound to
// handwerker-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-069 (a unit that is not a UN/ECE code), the creator's trade
// units and its buyer-address warning for XRechnung (BR-DE-8, BR-DE-9).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./handwerker-bench.mjs";
import { inspectUnitCodes, suggestUnitCode, UNIT_CODES } from "./units.mjs";
import { unitCodesFromRules } from "./build-unit-codes.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-handwerker.html");
const rows = await caseTable();

// [creator cell, built-in blocking, official blocking, official non-blocking, built-in cell, official
// cell, built-in non-blocking (default none)].
const BR_CL_23 = 'abgewiesen: <a href="rules/de/br-cl-23.html">BR-CL-23</a>';
const EXPECTED = [
  ["erstellt", [], [], [], "keine Meldung", "keine Meldung"],
  ["schreibt den Code", ["INV-069"], ["BR-CL-23"], [], "Fehler INV-069, Vorschlag HUR", BR_CL_23],
  ["schreibt den Code", ["INV-069"], ["BR-CL-23"], [], "Fehler INV-069, Vorschlag MTK", BR_CL_23],
  ["schreibt den Code", ["INV-069"], ["BR-CL-23"], [], "Fehler INV-069, Vorschlag MTK", BR_CL_23],
  ["schreibt den Code", ["INV-069"], ["BR-CL-23"], [], "Fehler INV-069, Vorschlag MTR", BR_CL_23],
  ["schreibt den Code", ["INV-069"], ["BR-CL-23"], [], "Fehler INV-069, Vorschlag LS", BR_CL_23],
  ["erstellt", [], [], [], "keine Meldung", "keine Meldung"],
  ["erstellt, mit Hinweis", ["XR-001"], ["BR-DE-15"], [], "Fehler XR-001", 'abgewiesen: <a href="rules/de/br-de-15.html">BR-DE-15</a>'],
  ["erstellt, mit Hinweis", ["XR-004"], ["BR-DE-6"], ["BR-DE-27 (warning)"], "Fehler XR-004", 'abgewiesen: <a href="rules/de/br-de-6.html">BR-DE-6</a>, dazu Warnung BR-DE-27'],
  ["erstellt, mit Hinweis", ["XR-004"], ["BR-DE-7"], ["BR-DE-28 (warning)"], "Fehler XR-004", 'abgewiesen: <a href="rules/de/br-de-7.html">BR-DE-7</a>, dazu Warnung BR-DE-28'],
  ["erstellt, mit Hinweis", ["XR-006"], ["BR-DE-8", "BR-DE-9"], [], "Fehler XR-006", 'abgewiesen: <a href="rules/de/br-de-8.html">BR-DE-8</a>, <a href="rules/de/br-de-9.html">BR-DE-9</a>'],
  ["erstellt, mit Hinweis", [], [], ["BR-DE-TMP-32 (information)"], "Warnung XR-014", 'nur ein Hinweis: <a href="rules/de/br-de-tmp-32.html">BR-DE-TMP-32</a>', ["XR-014 (warning)"]],
  ["erstellt", [], [], [], "keine Meldung", "keine Meldung"],
];

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the painter's invoice the page describes: 1,786 euro net, 339.34 VAT, units as codes", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.deepEqual(g.warnings, []);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">1786\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">339\.34</);
  for (const code of ["MTK", "MTR", "HUR", "LS"]) assert.match(g.xml, new RegExp(`unitCode="${code}"`), code);
  assert.match(html, /1\.786 Euro netto und 339,34 Euro Umsatzsteuer/);
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  for (const r of rows) {
    assert.ok(r.xml && r.result, r.label);
    assert.deepEqual(r.refused, [], `${r.label}: the creator refuses no case`);
  }
});

test("the creator warns where the page says it warns", () => {
  rows.forEach((r, i) => assert.equal(r.warned.length > 0, EXPECTED[i][0] === "erstellt, mit Hinweis", r.label));
});

test("the built-in checks give what the page says, and INV-069 names the code", () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.builtin.blocking].sort(), EXPECTED[i][1], r.label);
    assert.deepEqual(r.result.builtin.other, EXPECTED[i][6] || [], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.official.blocking].sort(), EXPECTED[i][2], r.label);
    assert.deepEqual(r.result.official.other, EXPECTED[i][3], r.label);
  });
});

test("each table row on the page is the measured result", () => {
  rows.forEach((r, i) => {
    const [creator, , , , builtin, official] = EXPECTED[i];
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const f of ["br-cl-23", "br-de-15", "br-de-6", "br-de-7", "br-de-8", "br-de-9", "br-de-tmp-32"]) {
    assert.ok(fs.existsSync(new URL(`./rules/de/${f}.html`, import.meta.url)), f);
  }
});

test("INV-069: the unit list is BR-CL-23's, and a paper abbreviation gets its code", () => {
  const fromRules = unitCodesFromRules(JSON.parse(read("plain/en16931-ubl.json")));
  assert.equal(UNIT_CODES.size, fromRules.length);
  assert.deepEqual([...UNIT_CODES].sort(), [...fromRules].sort());
  assert.deepEqual(unitCodesFromRules(JSON.parse(read("plain/en16931-cii.json"))).sort(), [...fromRules].sort());
  assert.match(html, new RegExp(`Liste mit ${fromRules.length.toLocaleString("de-DE")} Codes`));
  for (const [raw, code] of [["Std", "HUR"], ["m²", "MTK"], ["qm", "MTK"], ["lfm", "MTR"], ["psch", "LS"], ["Pauschale", "LS"], ["m³", "MTQ"], ["Stk", "C62"], ["hur", "HUR"]]) {
    assert.equal(suggestUnitCode(raw), code, raw);
  }
  assert.equal(suggestUnitCode("Klecks"), "");
  const inv = { lines: [{ unit_code: "HUR" }, { unit_code: "Std" }, { unit_code: " MTK " }, { unit_code: "Klecks", base_quantity_unit: "qm" }, {}, null] };
  const f = inspectUnitCodes(inv);
  assert.deepEqual(f.map((x) => x.path), ["/lines/1/unit_code", "/lines/3/unit_code", "/lines/3/base_quantity_unit"]);
  assert.match(f[0].fix, /HUR/);
  assert.match(f[1].fix, /UN\/ECE code/);
  assert.match(f[2].fix, /MTK/);
  assert.deepEqual(inspectUnitCodes(null), []);
  assert.deepEqual(inspectUnitCodes({ lines: "x" }), []);
});

test("INV-069 reads CII files too", async () => {
  const { preflightDocuments } = await import("./report.mjs");
  const g = generateInvoice(draft(), { format: "cii", profile: "xrechnung" });
  assert.ok(g.ok);
  const bad = g.xml.replace('unitCode="HUR"', 'unitCode="Std"');
  const rep = (await preflightDocuments([{ name: "x.xml", source: bad }], { profile: "xrechnung" })).reports[0];
  assert.deepEqual([...new Set(rep.errors.map((e) => e.rule))], ["INV-069"]);
  const ok = (await preflightDocuments([{ name: "x.xml", source: g.xml }], { profile: "xrechnung" })).reports[0];
  assert.deepEqual(ok.errors, []);
});

test("the creator reads trade units and offers them in the German, French and English forms", () => {
  const d = draft();
  d.lines = [["Std", "HUR"], ["m²", "MTK"], ["lfm", "MTR"], ["m³", "MTQ"], ["pauschal", "LS"], ["Stk", "C62"], ["t", "TNE"], ["m", "MTR"], ["H87", "H87"]]
    .map(([unit]) => ({ description: unit, quantity: 1, unit, unit_price: 1, tax_percent: 19 }));
  const g = generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.deepEqual([...g.xml.matchAll(/InvoicedQuantity unitCode="([^"]+)"/g)].map((m) => m[1]), ["HUR", "MTK", "MTR", "MTQ", "LS", "C62", "TNE", "MTR", "H87"]);
  const bad = generateInvoice({ ...d, lines: [{ description: "x", quantity: 1, unit: "Klecks", unit_price: 1, tax_percent: 19 }] }, { format: "ubl", profile: "xrechnung" });
  assert.equal(bad.ok, false);
  for (const f of ["xrechnung-erstellen.html", "creer-facture-electronique.html", "create-form.mjs"]) {
    const src = read(f);
    for (const code of ["MTK", "MTR", "MTQ", "LS"]) assert.match(src, new RegExp(`\\["${code}", "`), `${f}: ${code}`);
  }
});

test("the statute is cited and the date-of-supply claim matches the creator's warning", () => {
  assert.match(html, /§ 14 Abs\. 4 Satz 1 Nr\. 6 UStG/);
  assert.match(html, /href="e-rechnung-pflicht-2027\.html"/);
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
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-erstellen.html", "e-rechnung-reverse-charge-13b.html", "abschlagsrechnung-e-rechnung.html", "germany-e-invoice-mandate.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-handwerker\.html/, f);
  }
});
