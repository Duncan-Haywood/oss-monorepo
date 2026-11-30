// The German "Anhänge in der E-Rechnung" page: every measured row on it is bound to
// anhang-bench.mjs, so a change to the creator or the checker that moves a result fails here until
// the page is updated. The built-in column is checked always; the official column only where
// slimdom and fontoxpath are installed (CI installs them for the official-rules tests).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { attachmentTable, rowHtml, variants } from "./anhang-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const exists = (f) => fs.existsSync(new URL(`./${f}`, import.meta.url));
const html = read("e-rechnung-anhang.html");
const rows = await attachmentTable();
const official = rows[0].official !== null;
const by = Object.fromEntries(rows.map((r) => [r.label, r]));
const cell = (r) => [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";

test("German page with the disclaimer, the licence line and the count it states", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(variants().length - 1, 16); // the first file has no attachment, for comparison
  assert.equal((html.match(/16 Fälle/g) || []).length, 2); // description, og:description
  assert.match(html, /mit 16 Varianten/);
  const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(desc.length <= 160, desc.length);
});

test("the built-in checks give what the page says: INV-073 on the eight refusals, INV-074 on the four that pass", () => {
  assert.ok(rows.every((r) => r.read), "every file is read");
  const refused = rows.filter((r) => r.blocking.includes("INV-073")).map((r) => r.label);
  const warned = rows.filter((r) => r.warnings.includes("INV-074")).map((r) => r.label);
  assert.equal(refused.length, 8);
  assert.deepEqual(warned, ["gleicher Name, andere Groß-/Kleinschreibung", "Anhang ohne Typcode 916", "Base64 beschädigt", "Word-Datei als „application/pdf“ ausgegeben"]);
  for (const label of ["ohne Anhang (zum Vergleich)", "Stundenzettel als PDF, richtig angehängt", "Aufmaß als Excel-Datei (.xlsx)", "Aufmaß als CSV", "nur ein Link auf den Stundenzettel, keine Datei"]) {
    assert.deepEqual([by[label].blocking, by[label].warnings], [[], []], label);
  }
  for (const r of rows) assert.ok(html.includes(`<tr><td>${r.label}</td><td>${cell(r)}</td>`), r.label);
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.ok(html.includes(rowHtml(r, exists)), rowHtml(r, exists));
  // "Acht Fehler werden abgewiesen, vier kommen durch jede Prüfung"
  const mistakes = rows.slice(5);
  assert.equal(mistakes.filter((r) => r.official.length).length, 8);
  assert.equal(mistakes.filter((r) => !r.official.length).length, 4);
  for (const r of rows.slice(0, 5)) assert.deepEqual(r.official, [], r.label);
  assert.deepEqual(by["Foto vom Lieferschein als „image/jpg“"].official, ["BR-CL-24"]);
  assert.deepEqual(by["zwei Anhänge mit demselben Dateinamen"].official, ["BR-DE-22"]);
  assert.deepEqual(by["Anhang ohne Belegkennung (BT-122)"].official, ["BR-52"]);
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

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the error-code page, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "germany-e-invoice-mandate.html", "e-rechnung-handwerker.html", "xrechnung-fehler.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-anhang\.html/, f);
  }
});
