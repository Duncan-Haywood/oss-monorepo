// The German "E-Rechnung archivieren" page: every measured row on it is bound to
// archiv-bench.mjs, so a change to the creator, the PDF writer or the checker that moves a result
// fails here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { IBAN, OTHER_IBAN, archiveTable, crlf, ibanCount, originals, reindent, variants } from "./archiv-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-archivieren.html");
const rows = await archiveTable();

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("every copy the page lists is measured, in the page's order", () => {
  const labels = variants().rows.map(([label]) => label);
  assert.equal(rows.length, labels.length);
  for (const label of labels) assert.ok(html.includes(`<tr><td>${label}</td>`), label);
});

test("the built-in rules pass every copy they can read; only the stripped PDF is unreadable", () => {
  const read = rows.map((r) => r.read);
  assert.deepEqual(read, [true, true, true, true, true, false, true]);
  for (const r of rows) assert.deepEqual(r.blocking, [], r.label);
  assert.match(rows[5].message, /no embedded invoice file/);
  assert.match(html, /nein: „keine eingebettete Rechnungsdatei“/);
});

test("the official rules, when installed, pass every readable copy too", { skip: rows[0].official === null && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows.filter((x) => x.read)) assert.deepEqual(r.official, [], r.label);
});

test("only the untouched files keep the checksum; the swapped IBAN is what the checker reads", () => {
  assert.deepEqual(rows.map((r) => r.sameHash), [true, false, false, false, true, false, false]);
  assert.equal(rows[0].iban, IBAN);
  assert.equal(rows[3].iban, OTHER_IBAN);
  assert.equal(rows[6].iban, OTHER_IBAN);
  const cells = [...html.matchAll(/<tr><td>[^<]*<\/td><td>[^<]*<\/td><td>[^<]*<\/td><td>[^<]*<\/td><td>(gleich|anders)<\/td><\/tr>/g)].map((m) => m[1] === "gleich");
  assert.deepEqual(cells, rows.map((r) => r.sameHash));
});

test("the PDF's IBAN lives only in its XML, so the swap leaves the page as it was", () => {
  // The page is drawn with subset fonts (glyph ids), so the IBAN's letters occur once: in the XML.
  assert.equal(ibanCount(originals().pdf), 1);
  assert.equal(IBAN.length, OTHER_IBAN.length);
  assert.match(html, /Seite, die ein Mensch liest, zeigt weiter die alte IBAN/);
});

test("the edits change bytes but not content", () => {
  const { xml } = originals();
  const squash = (s) => s.replace(/\s+/g, " ").replace(/> </g, "><").trim();
  assert.equal(squash(reindent(xml)), squash(xml));
  assert.equal(squash(crlf(xml)), squash(xml));
});

test("states the legal points with their official sources", () => {
  assert.match(html, /bundesfinanzministerium\.de\/Content\/DE\/FAQ\/e-rechnung\.html/);
  assert.match(html, /2025-10-15-einfuehrung-obligatorische-e-rechnung\.html/);
  assert.match(html, /§ 14b Abs\. 1 UStG/);
  assert.match(html, /Acht Jahre/);
  assert.match(html, /unversehrt in seiner ursprünglichen Form/);
  assert.match(html, /14c\.1 Abs\. 4a UStAE/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity or archive claim, and the paid service is not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert|ist GoBD-konform/);
  assert.match(html, /Er ist kein Archiv und ersetzt keines/);
  assert.match(html, /Noch ist nichts zu kaufen/);
});

test("linked from the checker, the German pages, the sitemap and llms.txt", () => {
  for (const f of ["index.html", "e-rechnung-pruefen.html", "e-rechnung-kleinunternehmer.html", "xrechnung-anzeigen.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-archivieren\.html/, f);
  }
});
