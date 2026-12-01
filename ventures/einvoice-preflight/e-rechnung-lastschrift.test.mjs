// The German "E-Rechnung mit SEPA-Lastschrift" page: every measured row on it is bound to
// lastschrift-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. The built-in column is checked always; the official column only where
// slimdom and fontoxpath are installed (CI installs them for the official-rules tests).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { builtinCell, debitTable, rowHtml, variants } from "./lastschrift-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const exists = (f) => fs.existsSync(new URL(`./${f}`, import.meta.url));
const html = read("e-rechnung-lastschrift.html");
const rows = await debitTable();
const official = rows[0].official !== null;
const by = Object.fromEntries(rows.map((r) => [r.label, r]));

test("German page with the disclaimer, the licence line and the count it states", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(variants().length, 9);
  assert.equal((html.match(/Neun Fälle/g) || []).length, 2); // description, og:description
  assert.match(html, /in neun Varianten/);
  const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(desc.length <= 160, desc.length);
});

test("the built-in checks give what the page says: INV-076 refuses both typos and warns on missing details", () => {
  assert.ok(rows.every((r) => r.read), "every file is read");
  for (const r of rows) assert.ok(html.includes(`<tr><td>${r.label}</td><td>${builtinCell(r)}</td>`), r.label);
  assert.deepEqual(by["Gläubiger-ID mit einer falschen Ziffer"].blocking, ["INV-076"]);
  assert.deepEqual(by["IBAN des Kunden mit Tippfehler"].blocking, ["INV-076"]);
  assert.deepEqual(by["Mandatsreferenz fehlt (BT-89)"].warnings, ["INV-076"]);
  const clean = rows[0];
  assert.deepEqual([clean.blocking, clean.warnings], [[], []]);
  assert.equal(rows.filter((r) => r.blocking.length).length, 2);
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.ok(html.includes(rowHtml(r, exists)), rowHtml(r, exists));
  assert.deepEqual(rows[0].official, []);
  assert.deepEqual(by["Mandatsreferenz fehlt (BT-89)"].official, []);
  assert.deepEqual(by["Gläubiger-ID fehlt (BT-90)"].official, ["BR-DE-30"]);
  assert.deepEqual(by["IBAN des Kunden fehlt (BT-91)"].official, ["BR-DE-31"]);
  assert.deepEqual(by["nur Code 59, keine Lastschriftangaben"].official, ["BR-DE-25-a"]);
  assert.deepEqual(by["eigene IBAN zusätzlich angegeben (Überweisungskonto neben der Lastschrift)"].official, ["BR-DE-25-b"]);
  // what the page calls "durchgeht": the typos pass every refusing official rule
  assert.deepEqual(by["Gläubiger-ID mit einer falschen Ziffer"].official, []);
  assert.deepEqual(by["IBAN des Kunden mit Tippfehler"].official, []);
  assert.deepEqual(by["IBAN des Kunden mit Tippfehler"].officialNotes, ["BR-DE-20"]);
  assert.deepEqual(by["Lastschrift nur im Zahlungstext, Code 58 mit eigener IBAN"].official, []);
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

test("linked from the German pages, the error code list, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-erstellen.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-lastschrift\.html/, f);
  }
});
