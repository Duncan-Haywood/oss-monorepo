// The German "Pflichtangaben der E-Rechnung" page: every measured row on it is bound to
// pflichtangaben-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. The built-in column is checked always; the official column only
// where slimdom and fontoxpath are installed (CI installs them for the official-rules tests).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { pflichtTable, rowHtml, variants } from "./pflichtangaben-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const exists = (f) => fs.existsSync(new URL(`./${f}`, import.meta.url));
const html = read("e-rechnung-pflichtangaben.html");
const rows = await pflichtTable();
const official = rows[0].official !== null;

test("German page with the disclaimer, the licence line and the count it states", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  const cases = variants().length - 1; // the first file is the complete one
  assert.equal(cases, 17);
  assert.equal((html.match(/17 Fälle/g) || []).length, 3); // description, og:description, lede
});

test("the built-in checks give what the page says: XR-014, XR-015 and XR-016 on the three gaps", () => {
  const by = Object.fromEntries(rows.map((r) => [r.label, r]));
  assert.ok(rows.every((r) => r.read), "every file is read");
  assert.deepEqual(by["vollständig (alle Angaben vorhanden)"].blocking, []);
  assert.deepEqual(by["vollständig (alle Angaben vorhanden)"].warnings, []);
  assert.deepEqual(by["Straße des Verkäufers fehlt"].warnings, ["XR-016"]);
  assert.deepEqual(by["Straße des Käufers fehlt"].warnings, ["XR-016"]);
  assert.deepEqual(by["Leistungsdatum fehlt"].warnings, ["XR-014"]);
  assert.deepEqual(by["Leistungsdatum fehlt, Hinweis im Text"].warnings, []);
  assert.deepEqual(by["Steuernummer statt USt-IdNr."].blocking, ["XR-015"]);
  assert.deepEqual(by["falscher Steuersatz (19 statt 7 %), richtig gerechnet"].blocking, []);
  for (const r of rows) {
    const cell = r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : "keine Meldung";
    assert.ok(html.includes(`<tr><td>${r.nr}</td><td>${r.label}</td><td>${cell}</td>`), r.label);
  }
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.ok(html.includes(rowHtml(r, exists)), rowHtml(r, exists));
  // "three missing items pass every official rule": both streets and the delivery date
  const passing = rows.slice(1).filter((r) => !r.blocking.length && !r.official.length).map((r) => r.label);
  assert.deepEqual(passing, ["Straße des Verkäufers fehlt", "Straße des Käufers fehlt", "Leistungsdatum fehlt", "Leistungsdatum fehlt, Hinweis im Text", "falscher Steuersatz (19 statt 7 %), richtig gerechnet"]);
  const tmp = rows.find((r) => r.label === "Leistungsdatum fehlt");
  assert.deepEqual(tmp.officialNotes, ["BR-DE-TMP-32"]);
  assert.deepEqual(rows.find((r) => r.label === "Steuernummer statt USt-IdNr.").official, ["BR-CO-26"]);
});

test("every rule page the table links exists", () => {
  for (const [, href] of html.matchAll(/href="(rules\/de\/[^"]+)"/g)) assert.ok(exists(href), href);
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
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "germany-e-invoice-mandate.html", "e-rechnung-handwerker.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-pflichtangaben\.html/, f);
  }
});
