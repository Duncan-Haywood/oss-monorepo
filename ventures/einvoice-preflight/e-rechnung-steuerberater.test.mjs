// The German "E-Rechnung für Steuerberater" page: its measured table is bound to
// steuerberater-bench.mjs, and the classifier (bmf-fehlerart.mjs) is pinned on the cases the page
// explains, so a change to the readers, the rules or the field table that moves a result fails
// here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { classify, PFLICHTANGABEN, termsOf } from "./bmf-fehlerart.mjs";
import { cellDe, sortTable, variants } from "./steuerberater-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-steuerberater.html");
const rows = await sortTable();
const officialRan = rows[0].official !== null;
const pageRows = [...html.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => m.slice(1));

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(desc.length <= 160, desc.length);
});

test("every file the page lists is measured, in the page's order", () => {
  assert.equal(rows.length, 14);
  assert.deepEqual(pageRows.map((r) => r[0]), variants().map(([label]) => label));
});

test("the built-in column is what the classifier says from the built-in rules", () => {
  rows.forEach((r, i) => assert.equal(pageRows[i][1], cellDe(r.builtin), r.label));
});

test("the official column and the rule list are what the KoSIT and EN 16931 Schematron report", { skip: !officialRan && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.equal(pageRows[i][2], cellDe(r.official), r.label);
    assert.equal(pageRows[i][3], r.official.rules.join(", ") || "–", r.label);
  });
});

test("the points the page makes hold", () => {
  const by = Object.fromEntries(rows.map((r) => [r.label, r.builtin]));
  for (const l of ["XRechnung ohne Käuferreferenz (BT-10)", "XRechnung ohne Kontakt des Verkäufers", "XRechnung ohne IBAN bei Überweisung"]) assert.equal(by[l].kind, "unbeachtlich", l);
  assert.deepEqual(by["XRechnung ohne Ort des Käufers"].items, [1]);
  assert.deepEqual(by["XRechnung mit leerer Rechnungsnummer"].items, [4]);
  assert.ok(by["XRechnung ohne USt-IdNr. des Verkäufers"].items.includes(2));
  assert.ok(by["XRechnung, Steuerbetrag passt nicht zum Steuersatz"].items.includes(8));
  for (const l of ["PDF ohne angehängte XML", "XRechnung, beim Download abgeschnitten"]) assert.equal(by[l].kind, "format", l);
  // The two content errors no rule sees: the page's warning.
  for (const l of ["XRechnung, falscher Steuersatz (19 statt 7 %), richtig gerechnet", "XRechnung ohne Leistungsdatum"]) assert.equal(by[l].kind, "ok", l);
});

test("the classifier: format beats everything, unknown fields are never called unbeachtlich", () => {
  assert.equal(classify({ readError: "no embedded invoice file" }).kind, "format");
  assert.equal(classify({ findings: [{ rule: "XML-VALUE-01", message: "" }, { rule: "BR-02", message: "(BT-1)" }] }).kind, "format");
  assert.equal(classify({ findings: [{ rule: "BR-XX-99", message: "Something without a field." }] }).kind, "unklar");
  assert.equal(classify({ findings: [{ rule: "BR-XX-99", message: "no field" }, { rule: "BR-DE-15", message: "" }] }).kind, "unklar");
  assert.equal(classify({ findings: [{ rule: "BR-DE-15", message: "" }, { rule: "BR-DE-8", message: 'Das Element "Buyer city" (BT-52)' }] }).kind, "pflichtangabe");
  // Warnings are not blocking and do not move a file.
  assert.equal(classify({ findings: [{ rule: "BR-02", message: "(BT-1)", severity: "warning" }] }).kind, "ok");
  assert.equal(classify({ findings: [{ rule: "constructor", message: "" }] }).kind, "unklar");
  assert.deepEqual(termsOf({ rule: "BR-CO-10", message: "Sum of Invoice line net amount (BT-106) = Σ (BT-131)." }), ["BT-106", "BT-131"]);
});

test("the field table covers § 14 Abs. 4 Satz 1 Nr. 1 to 8 and no term twice", () => {
  assert.deepEqual(Object.keys(PFLICHTANGABEN).map(Number), [1, 2, 3, 4, 5, 6, 7, 8]);
  const all = Object.values(PFLICHTANGABEN).flatMap((p) => p.terms);
  assert.equal(new Set(all).size, all.length);
  for (const t of ["BT-10", "BT-84", "BG-6", "BT-24"]) assert.ok(!all.includes(t), t);
});

test("states the legal points with their official sources", () => {
  assert.match(html, /2025-10-15-einfuehrung-obligatorische-e-rechnung\.html/);
  assert.match(html, /bundesfinanzministerium\.de\/Content\/DE\/FAQ\/e-rechnung\.html/);
  for (const ref of ["Rn. 6a", "Rn. 6b", "Rn. 35a", "§ 14 Abs. 4", "§ 14b Abs. 1 UStG", "Frage 11"]) assert.ok(html.includes(ref), ref);
  assert.match(html, /unsere Lesart von § 14 Abs. 4 UStG, nicht die des BMF/);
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
  for (const f of ["index.html", "e-rechnung-empfangen.html", "e-rechnung-pflicht-2027.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-steuerberater\.html/, f);
  }
});
