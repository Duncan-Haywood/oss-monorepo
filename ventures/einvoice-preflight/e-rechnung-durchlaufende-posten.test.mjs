// The German "Durchlaufende Posten in der E-Rechnung" page: every measured row on it is bound to
// durchlaufende-posten-bench.mjs, so a change to the creator or the checker that moves a result
// fails here until the page is updated. Also INV-084 (category O beside other categories) and the
// creator's rate of 0 on an O breakdown row under XRechnung and Peppol (BR-DE-14, DE-R-014).
//
//   ROWS=1 node e-rechnung-durchlaufende-posten.test.mjs   # prints the page's table rows
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./durchlaufende-posten-bench.mjs";
import { inspectOutOfScopeMix } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-durchlaufende-posten.html");
const rows = await caseTable();

// [creator refused paths, built-in (blocking ids, then warnings), official blocking].
const EXPECTED = [
  [[], [], []],
  [[], [], []],
  [["lines[1].tax_reason"], ["INV-035"], ["BR-E-10"]],
  [[], [], []],
  [["buyer.vat_id", "lines", "seller.company_id", "seller.vat_id"], ["INV-084"], ["BR-O-02", "BR-O-05", "BR-O-11", "BR-O-12"]],
  [[], [], []],
  [[], [], []],
  [["lines[1].tax_percent"], ["INV-035"], ["BR-S-05"]],
  [[], [], []],
  [[], ["INV-029"], ["BR-CO-16"]],
];
const key = (list) => [...new Set(list)].sort().join(",");

const CREATOR_CELL = {
  "": "erstellt",
  "lines[1].tax_reason": "verweigert (Hinweis fehlt)",
  "lines[1].tax_percent": "verweigert (Normalsatz mit 0 %)",
  "buyer.vat_id,lines,seller.company_id,seller.vat_id": "verweigert (O neben anderen Kategorien)",
};
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-035": "Fehler INV-035 (Befreiungsgrund fehlt)",
  "INV-084": "Fehler INV-084 (O neben anderen Kategorien)",
  "INV-029": "Fehler INV-029 (Zahlbetrag passt nicht zu den Summen)",
};
const link = (id) => `<a href="rules/de/${id.toLowerCase()}.html">${id}</a>`;
const officialCell = (ids) => (ids.length ? `abgewiesen: ${ids.map(link).join(", ")}` : "keine Meldung");
const rowHtml = (r, i) => {
  const creator = i === 9 ? "erstellt, Zahlbetrag danach geändert" : CREATOR_CELL[key(EXPECTED[i][0])];
  return `<tr><td>${r.label}</td><td>${creator}</td><td>${officialCell(EXPECTED[i][2])}</td><td>${BUILTIN_CELL[key(EXPECTED[i][1])]}</td></tr>`;
};
if (process.env.ROWS) console.log(rows.map(rowHtml).join("\n"));

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the invoice the page describes: 1,638 net, 228 VAT, 1,866 due", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">1638\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">228\.00</);
  assert.match(g.xml, /<cbc:PayableAmount currencyID="EUR">1866\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-79-C</);
  assert.match(html, /zusammen 1\.638 Euro netto, 228 Euro Umsatzsteuer und 1\.866 Euro Zahlbetrag/);
  // The 19 % variant's VAT on the court fee, quoted on the page: 438 x 19 % = 83.22.
  assert.match(html, /83,22 Euro/);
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
  rows.forEach((r, i) => assert.ok(html.includes(rowHtml(r, i)), r.label));
  for (const row of EXPECTED) for (const id of row[2]) assert.ok(fs.existsSync(new URL(`./rules/de/${id.toLowerCase()}.html`, import.meta.url)), id);
  assert.ok(fs.existsSync(new URL("./rules/de/br-de-14.html", import.meta.url)));
});

test("the lede counts what the table shows: ten ways, four rejected", () => {
  const rejected = EXPECTED.filter((e) => e[2].length).length;
  assert.equal(rows.length, 10);
  assert.equal(rejected, 4);
  assert.match(html, /zehn Arten/);
  assert.match(html, /vier werden abgewiesen, zwei bestehen mit der falschen Steuer/);
});

test("INV-084: category O beside another category, on lines or breakdown rows", () => {
  assert.deepEqual(inspectOutOfScopeMix({ lines: [{ tax_category: "O" }, { tax_category: "O" }] }), []);
  assert.deepEqual(inspectOutOfScopeMix({ lines: [{ tax_category: "S" }, { tax_category: "E" }] }), []);
  const mixed = inspectOutOfScopeMix({ lines: [{ tax_category: "S" }, { tax_category: " o " }] });
  assert.deepEqual(mixed.map((f) => f.rule), ["INV-084"]);
  assert.match(mixed[0].message, /category S/);
  assert.equal(inspectOutOfScopeMix({ lines: [{ tax_category: "O" }], tax_breakdown: [{ tax_category: "Z" }] }).length, 1);
  assert.deepEqual(inspectOutOfScopeMix(null), []);
  assert.deepEqual(inspectOutOfScopeMix({ lines: "x", tax_breakdown: [null, 3] }), []);
});

test("an O-only invoice carries a 0 rate on its breakdown row under XRechnung and Peppol, not elsewhere", () => {
  const d = CASES[5][1]().draft;
  const rate = (format, profile) => {
    const g = generateInvoice(structuredClone(d), { format, profile });
    assert.ok(g.ok, `${format} ${profile}`);
    return format === "ubl"
      ? /<cac:TaxSubtotal>[\s\S]*?<cbc:ID>O<\/cbc:ID>\s*<cbc:Percent>0<\/cbc:Percent>/.test(g.xml)
      : /<ram:CategoryCode>O<\/ram:CategoryCode>[\s\S]*?<ram:RateApplicablePercent>0<\/ram:RateApplicablePercent>\s*<\/ram:ApplicableTradeTax>/.test(g.xml);
  };
  assert.equal(rate("ubl", "xrechnung"), true);
  assert.equal(rate("cii", "xrechnung"), true);
  assert.equal(rate("ubl", "peppol"), true);
  assert.equal(rate("ubl", "en16931"), false);
  // Lines never carry a rate on O (BR-O-05).
  const g = generateInvoice(structuredClone(d), { format: "ubl", profile: "xrechnung" });
  assert.doesNotMatch(g.xml.slice(g.xml.indexOf("<cac:InvoiceLine>")), /<cbc:ID>O<\/cbc:ID>\s*<cbc:Percent>/);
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
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-steuerfrei.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-durchlaufende-posten\.html/, f);
  }
});
