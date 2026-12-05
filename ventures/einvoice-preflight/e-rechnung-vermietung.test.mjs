// The German "E-Rechnung bei Vermietung" page: every measured row on it is bound to
// vermietung-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. The built-in column is checked always; the official column only where
// slimdom and fontoxpath are installed (CI installs them for the official-rules tests).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { builtinCell, rentTable, rowHtml, variants } from "./vermietung-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const exists = (f) => fs.existsSync(new URL(`./${f}`, import.meta.url));
const html = read("e-rechnung-vermietung.html");
const rows = await rentTable();
const official = rows[0].official !== null;
const by = Object.fromEntries(rows.map((r) => [r.label, r]));

test("German page with the disclaimer, the licence line and the count it states", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(variants().length, 8);
  assert.equal((html.match(/Acht Fälle/g) || []).length, 2); // description, og:description
  assert.match(html, /in acht Varianten/);
  const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(desc.length <= 160, desc.length);
});

test("the built-in checks give what the page says, and an open-ended Dauerrechnung is only a warning", () => {
  assert.ok(rows.every((r) => r.read), "every file is read");
  for (const r of rows) assert.ok(html.includes(`<tr><td>${r.label}</td><td>${builtinCell(r)}</td>`), r.label);
  const open = by["Dauerrechnung: nur Beginn 1. Januar 2027, kein Ende"];
  assert.deepEqual([open.blocking, open.warnings], [[], ["INV-042"]]);
  assert.deepEqual(by["Ende vor Beginn (31.12.2026 statt 31.01.2027)"].blocking, ["INV-043"]);
  assert.deepEqual(by["Wohnung steuerfrei daneben, ohne Befreiungsgrund"].blocking, ["INV-035"]);
  assert.equal(rows.filter((r) => r.blocking.length).length, 2);
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.ok(html.includes(rowHtml(r, exists)), rowHtml(r, exists));
  // start date alone passes: BR-CO-19 asks for one of the two dates
  assert.deepEqual(by["Dauerrechnung: nur Beginn 1. Januar 2027, kein Ende"].official, []);
  assert.deepEqual(by["Dauerrechnung mit Mietvertrag als PDF-Anhang"].official, []);
  assert.deepEqual(by["Ende vor Beginn (31.12.2026 statt 31.01.2027)"].official, ["BR-29"]);
  assert.deepEqual(by["Wohnung steuerfrei daneben, ohne Befreiungsgrund"].official, ["BR-E-10"]);
  assert.deepEqual(by["kein Leistungszeitraum, kein Lieferdatum"].officialNotes, ["BR-DE-TMP-32"]);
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
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});

test("no price claim, no validity claim, no script, sources dated, and the paid service is not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.match(html, /am 1\. Dezember 2026 gelesen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-pflicht-2027.html", "germany-e-invoice-mandate.html", "e-rechnung-anhang.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-vermietung\.html/, f);
  }
});
