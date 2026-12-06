// The German "E-Rechnung bei steuerfreien Umsätzen" page: every measured row on it is bound to
// steuerfrei-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-075 (a VATEX code that is not on the EN 16931 list).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./steuerfrei-bench.mjs";
import { inspectExemptionReasonCodes } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-steuerfrei.html");
const rows = await caseTable();

// [creator refused paths, built-in (blocking ids, then warnings), official blocking].
const EXPECTED = [
  [[], [], []],
  [[], [], []],
  [["lines[0].tax_reason"], [], []],
  [[], [], []],
  [["lines[0].tax_reason"], ["INV-035"], ["BR-E-10"]],
  [["lines[0].tax_percent"], ["INV-018", "INV-038"], ["BR-CO-17", "BR-E-05"]],
  [[], [], []],
  [[], ["INV-070 (warning)"], []],
  [[], ["INV-075"], ["BR-CL-22"]],
  [[], [], ["BR-Z-10"]],
  [[], [], []],
  [[], ["INV-035"], ["BR-S-05"]],
  [["buyer.vat_id", "lines", "seller.company_id", "seller.vat_id"], ["INV-084"], ["BR-O-02", "BR-O-05", "BR-O-11", "BR-O-12"]],
  [[], [], []],
];
const key = (list) => [...new Set(list)].sort().join(",");

const CREATOR_CELL = {
  "": "erstellt",
  "lines[0].tax_reason": "verweigert (Text fehlt)",
  "lines[0].tax_percent": "verweigert (Steuersatz)",
  "buyer.vat_id,lines,seller.company_id,seller.vat_id": "verweigert (O neben anderen Kategorien)",
};
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-035": "Fehler INV-035 (Befreiungsgrund fehlt)",
  "INV-018,INV-038": "Fehler INV-018, INV-038 (Steuerbetrag passt nicht)",
  "INV-070 (warning)": "Warnung INV-070 (Kategorie AE erwartet)",
  "INV-075": "Fehler INV-075 (Code nicht auf der VATEX-Liste)",
  "INV-084": "Fehler INV-084 (O neben anderen Kategorien)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: 1,380 euro net, 68.40 VAT, E beside S", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">1380\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">68\.40</);
  assert.match(g.xml, /<cbc:TaxExemptionReason>Steuerfrei nach § 4 Nr\. 14 Buchst\. a UStG</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-132-1C</);
  assert.match(html, /zusammen 1\.380 Euro netto und 68,40 Euro Umsatzsteuer/);
});

test("the creator writes a 0 % line with no category as Z, as the page's S row says", () => {
  const d = draft();
  d.lines[0] = { description: "x", quantity: 1, unit: "pieces", unit_price: 10, tax_percent: 0 };
  const g = generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.match(g.xml, /<cbc:ID>Z<\/cbc:ID>/);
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
    const creator = r.edited ? "geändert (schreibt Z)" : CREATOR_CELL[key(EXPECTED[i][0])];
    const builtin = BUILTIN_CELL[key(EXPECTED[i][1])];
    const official = officialCell(EXPECTED[i][2]);
    assert.ok(creator && builtin, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const row of EXPECTED) for (const id of row[2]) assert.ok(fs.existsSync(new URL(`./rules/de/${id.toLowerCase()}.html`, import.meta.url)), id);
});

test("INV-075: a VATEX-looking code off the EN 16931 list, once per code", () => {
  assert.deepEqual(inspectExemptionReasonCodes({ lines: [{ tax_reason_code: "VATEX-EU-132-1C" }] }), []);
  const bad = inspectExemptionReasonCodes({
    lines: [{ tax_reason_code: "VATEX-DE-4-14" }, { tax_reason_code: "VATEX-DE-4-14" }],
    tax_breakdown: [{ exemption_reason_code: "vatex-eu-132-1c" }],
  });
  assert.deepEqual(bad.map((f) => [f.rule, f.path, f.severity]), [["INV-075", "/lines/0/tax_reason_code", undefined], ["INV-075", "/tax_breakdown/0/exemption_reason_code", "warning"]]);
  // BR-CL-22 upper-cases the code, so a listed code in small letters passes the official rules
  // (differenz-bench.mjs): a warning, not an error. A space inside the code still fails.
  assert.match(bad[1].message, /only in capitals \(VATEX-EU-132-1C\)/);
  const spaced = inspectExemptionReasonCodes({ lines: [{ tax_reason_code: "VATEX-EU-132 -1C" }] });
  assert.equal(spaced[0].severity, undefined);
  assert.match(spaced[0].message, /Did you mean VATEX-EU-132-1C\?/);
  // A national format's own codes (not VATEX-prefixed) are not judged here.
  assert.deepEqual(inspectExemptionReasonCodes({ lines: [{ tax_reason_code: "N2.2" }], tax_exemption_reason_code: "" }), []);
  assert.equal(inspectExemptionReasonCodes({ tax_exemption_reason_code: " VATEX-XX " }).length, 1);
  assert.deepEqual(inspectExemptionReasonCodes(null), []);
  assert.deepEqual(inspectExemptionReasonCodes({ lines: "x", tax_breakdown: [null, 3] }), []);
});

test("the VATEX list matches BR-CL-22 in the compiled official rules", async () => {
  const { VATEX_CODES } = await import("./vatex-codes.mjs");
  const rules = read("plain/en16931-ubl.json");
  const at = rules.indexOf('"id":"BR-CL-22"');
  assert.ok(at > 0);
  const m = /contains\(' (.*?) '/.exec(rules.slice(at, at + 20000));
  assert.deepEqual([...VATEX_CODES].sort(), m[1].split(/\s+/).filter(Boolean).sort());
});

test("the statutes and the BMF letter are quoted with their sources", () => {
  assert.match(html, /„wenn der Umsatz nicht nach § 4 Nummer 8 bis 29 steuerfrei ist“ \(§ 14 Abs\. 2 Satz 2 UStG\)/);
  assert.match(html, /„nur bei Zustimmung des Rechnungsempfängers“ möglich \(Abschnitt 14\.1 Abs\. 6 Satz 5 UStAE\)/);
  assert.match(html, /\(Abschnitt 14\.1 Abs\. 4 Satz 9 UStAE\)/);
  assert.match(html, /\(Abschnitt 14\.1 Abs\. 4 Satz 10 UStAE\)/);
  assert.match(html, /dejure\.org\/gesetze\/UStG\/14\.html/);
  assert.match(html, /III C 2 - S 7287-a\/00019\/007\/243/);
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
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-kleinunternehmer.html", "e-rechnung-reverse-charge-13b.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-steuerfrei\.html/, f);
  }
});
