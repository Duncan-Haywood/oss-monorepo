// The German "§ 13b UStG als E-Rechnung" page: every measured row on it is bound to
// reverse-charge-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. Also INV-068 (reverse charge without the parties' tax ids).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft } from "./reverse-charge-bench.mjs";
import { inspectReverseChargeParties } from "./tax.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-reverse-charge-13b.html");
const rows = await caseTable();

// [creator refused paths, built-in blocking, official blocking]; no case gives a warning.
const EXPECTED = [
  [[], [], []],
  [["lines[0].tax_reason", "lines[1].tax_reason"], [], []],
  [[], [], []],
  [[], [], []],
  [["lines[0].tax_reason", "lines[1].tax_reason"], ["INV-035"], ["BR-AE-10"]],
  [["buyer.vat_id"], ["INV-068"], ["BR-AE-02"]],
  [[], [], []],
  [["seller.company_id"], ["XR-015"], ["BR-CO-26"]],
  [[], [], []],
  [[], [], []],
  [["lines[0].tax_percent", "lines[1].tax_percent"], ["INV-018", "INV-038"], ["BR-AE-05", "BR-CO-17"]],
  [[], [], []],
  [["buyer.vat_id", "seller.company_id", "seller.vat_id"], ["INV-077"], ["BR-O-02", "BR-O-05"]],
];
const key = (list) => [...new Set(list)].sort().join(",");

const CREATOR_CELL = {
  "": "erstellt",
  "lines[0].tax_reason,lines[1].tax_reason": "verweigert (Text fehlt)",
  "buyer.vat_id": "verweigert (USt-IdNr. des Kunden)",
  "seller.company_id": "verweigert (Verkäuferkennung)",
  "lines[0].tax_percent,lines[1].tax_percent": "verweigert (Steuersatz)",
  "buyer.vat_id,seller.company_id,seller.vat_id": "verweigert (USt-IdNr. bei O)",
};
const BUILTIN_CELL = {
  "": "keine Meldung",
  "INV-035": "Fehler INV-035 (Befreiungsgrund fehlt)",
  "INV-068": "Fehler INV-068 (Kennung des Kunden fehlt)",
  "INV-018,INV-038": "Fehler INV-018, INV-038 (Steuerbetrag passt nicht)",
  "XR-015": "Fehler XR-015 (Verkäuferkennung fehlt)",
};
const OFFICIAL_CELL = {
  "": "keine Meldung",
  "BR-AE-10": 'abgewiesen: <a href="rules/de/br-ae-10.html">BR-AE-10</a>',
  "BR-AE-02": 'abgewiesen: <a href="rules/de/br-ae-02.html">BR-AE-02</a>',
  "BR-CO-26": 'abgewiesen: <a href="rules/de/br-co-26.html">BR-CO-26</a>',
  "BR-AE-05,BR-CO-17": 'abgewiesen: <a href="rules/de/br-ae-05.html">BR-AE-05</a>, BR-CO-17',
  "BR-O-02,BR-O-05": "abgewiesen: BR-O-02, BR-O-05",
};

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the drywall invoice the page describes: AE, 7,930 euro net, no VAT", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(g.ok);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">7930\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">0\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReason>Steuerschuldnerschaft des Leistungsempfängers</);
  assert.match(html, /7\.930 Euro netto/);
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
    assert.deepEqual([...r.result.builtin.blocking].sort(), EXPECTED[i][1], r.label);
    // INV-070 (2026-11-30): a § 13b reason under E or O, with no AE anywhere, is a warning.
    assert.deepEqual(r.result.builtin.other, i === 11 || i === 12 ? ["INV-070 (warning)"] : [], r.label);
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
    const builtin = i === 11 ? "Warnung INV-070 (Kategorie AE erwartet)" : i === 12 ? "Fehler INV-077 (USt-IdNr. bei O), Warnung INV-070 (Kategorie AE erwartet)" : BUILTIN_CELL[key(EXPECTED[i][1])];
    const official = OFFICIAL_CELL[key(EXPECTED[i][2])];
    assert.ok(creator && builtin && official, `${r.label}: no page wording`);
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
  });
  for (const f of ["br-ae-02", "br-ae-05", "br-ae-10", "br-co-26"]) assert.ok(fs.existsSync(new URL(`./rules/de/${f}.html`, import.meta.url)), f);
});

test("INV-068: reverse charge needs the buyer's VAT ID or legal id, and a seller tax id", () => {
  const base = {
    supplier: { vat_id: "DE136695976" },
    customer: { vat_id: "DE123456788" },
    lines: [{ tax_category: "AE", tax_percent: 0 }],
  };
  assert.deepEqual(inspectReverseChargeParties(base), []);
  const noBuyer = { ...base, customer: {} };
  assert.deepEqual(inspectReverseChargeParties(noBuyer).map((f) => f.path), ["/customer/vat_id"]);
  assert.deepEqual(inspectReverseChargeParties({ ...noBuyer, customer: { legal_id: { id: "HRB1", scheme: "" } } }), []);
  assert.deepEqual(inspectReverseChargeParties({ ...base, supplier: {} }).map((f) => f.path), ["/supplier/vat_id"]);
  assert.deepEqual(inspectReverseChargeParties({ ...base, supplier: { tax_number: "231/123/45678" } }), []);
  assert.deepEqual(inspectReverseChargeParties({ ...base, supplier: {}, tax_representative: { vat_id: "DE136695976" } }), []);
  // An AE row only in the breakdown (a document-level allowance or charge) counts too.
  assert.equal(inspectReverseChargeParties({ ...noBuyer, lines: [{ tax_category: "S" }], tax_breakdown: [{ tax_category: " ae " }] }).length, 1);
  // No AE anywhere: nothing to say.
  assert.deepEqual(inspectReverseChargeParties({ ...noBuyer, lines: [{ tax_category: "S", tax_percent: 19 }] }), []);
  assert.deepEqual(inspectReverseChargeParties(null), []);
  assert.deepEqual(inspectReverseChargeParties({ customer: "x", lines: "x", tax_breakdown: [null] }), []);
});

test("the statutes are quoted with their sources", () => {
  assert.match(html, /§ 13b Abs\. 2 Nr\. 4 UStG/);
  assert.match(html, /„der nachhaltig entsprechende Leistungen erbringt“/);
  assert.match(html, /„Steuerschuldnerschaft des Leistungsempfängers“ \(§ 14a Abs\. 5 Satz 1 UStG\)/);
  assert.match(html, /„schuldet er auch den Mehrbetrag“ \(§ 14c Abs\. 1 UStG\)/);
  for (const p of ["__13b", "__14a", "__14c"]) assert.match(html, new RegExp(`gesetze-im-internet\\.de/ustg_1980/${p}\\.html`));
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
  for (const f of ["e-rechnung-pruefen.html", "abschlagsrechnung-e-rechnung.html", "xrechnung-erstellen.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-reverse-charge-13b\.html/, f);
  }
});
