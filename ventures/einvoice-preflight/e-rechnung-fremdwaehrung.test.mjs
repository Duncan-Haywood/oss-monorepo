// The German "E-Rechnung in Fremdwährung" page: every measured row on it is bound to
// fremdwaehrung-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. The built-in column is checked always; the official column only
// where slimdom and fontoxpath are installed (CI installs them for the official-rules tests).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { currencyTable, rowHtml, variants } from "./fremdwaehrung-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const exists = (f) => fs.existsSync(new URL(`./${f}`, import.meta.url));
const html = read("e-rechnung-fremdwaehrung.html");
const rows = await currencyTable();
const official = rows[0].official !== null;
const by = Object.fromEntries(rows.map((r) => [r.label, r]));

test("German page with the disclaimer, the licence line and the count it states", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(variants().length - 1, 11); // the first file is the euro invoice for comparison
  assert.equal((html.match(/11 Fälle/g) || []).length, 2); // description, og:description
  assert.match(html, /auf 11 Arten/);
  const desc = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(desc.length <= 160, desc.length);
});

test("the built-in checks give what the page says: INV-071 on BT-6 without BT-111, INV-072 on BT-111 without BT-6", () => {
  assert.ok(rows.every((r) => r.read), "every file is read");
  assert.deepEqual(by["in US-Dollar, BT-6 EUR und BT-111 in Euro"].blocking, []);
  assert.deepEqual(by["in US-Dollar, BT-6 EUR und BT-111 in Euro"].warnings, []);
  assert.deepEqual(by["BT-6 EUR, aber BT-111 fehlt"].blocking, ["INV-071"]);
  assert.deepEqual(by["BT-111 in Euro, aber BT-6 fehlt"].warnings, ["INV-072"]);
  assert.deepEqual(by["Steuerwährung klein geschrieben „eur“"].blocking, ["INV-071"]);
  for (const label of ["in US-Dollar, Euro-Steuer nur im Freitext", "BT-111 mit falschem Kurs (Dollarbetrag übernommen)", "BT-111 ungerundet (drei Nachkommastellen)"]) {
    assert.deepEqual([by[label].blocking, by[label].warnings], [[], []], label);
  }
  for (const r of rows) {
    const cell = [r.blocking.length ? `abgewiesen: ${r.blocking.join(", ")}` : "", r.warnings.length ? `Warnung ${r.warnings.join(", ")}` : ""].filter(Boolean).join("; ") || "keine Meldung";
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${cell}</td>`), r.label);
  }
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.ok(html.includes(rowHtml(r, exists)), rowHtml(r, exists));
  // "Drei Fehler kommen durch jede Prüfung": note only, BT-111 without BT-6, wrong rate
  const passing = rows.slice(1).filter((r) => !r.blocking.length && !r.official.length).map((r) => r.label);
  assert.deepEqual(passing, ["in US-Dollar, ohne Steuerwährung", "in US-Dollar, Euro-Steuer nur im Freitext", "in US-Dollar, BT-6 EUR und BT-111 in Euro", "BT-111 in Euro, aber BT-6 fehlt", "BT-111 mit falschem Kurs (Dollarbetrag übernommen)"]);
  assert.deepEqual(by["BT-6 EUR, aber BT-111 fehlt"].official, ["BR-53", "BR-DEC-15"]);
  assert.deepEqual(by["BT-111 ungerundet (drei Nachkommastellen)"].official, ["BR-DEC-15"]);
  assert.deepEqual(by["Steuerwährung klein geschrieben „eur“"].official, ["BR-CL-03", "BR-CL-05"]);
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
    assert.ok(html.includes(q.acceptedAnswer.text.replaceAll('"EUR"', "&quot;EUR&quot;")), q.name);
  }
});

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the error-code page, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "germany-e-invoice-mandate.html", "e-rechnung-pflichtangaben.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-fremdwaehrung\.html/, f);
  }
});
