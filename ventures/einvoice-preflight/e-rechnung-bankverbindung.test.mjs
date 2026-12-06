// The German "Bankverbindung in der E-Rechnung" page: every measured row on it is bound to
// bankverbindung-bench.mjs, so a change to the creator, the parsers or the checker that moves a
// result fails here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { bankverbindungTable, pageRows, VARIANTS } from "./bankverbindung-bench.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-bankverbindung.html", import.meta.url), "utf8");
const rows = await bankverbindungTable();
const official = rows[0].official !== null;
const shown = pageRows(rows);
// Text of a table cell, tags removed. Repeated until nothing changes so a tag split by another
// ("<<a>b>") cannot survive one pass (CodeQL js/incomplete-multi-character-sanitization).
const strip = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/<[^>]*>/g, "");
  } while (s !== prev);
  return s;
};

/** label -> [official cell, built-in cell] as the page shows them, links stripped. */
function tr(label) {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = html.match(new RegExp(`<tr><td>${esc}</td><td>.*?</td><td>.*?</td><td>.*?</td><td>(.*?)</td><td>(.*?)</td></tr>`));
  return m && [strip(m[1]), strip(m[2])];
}

test("German page with the disclaimer, the licence line, the page's count and live links", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Varianten gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Varianten gemessen\\.`));
  for (const href of html.matchAll(/href="([a-z0-9/-]+\.html)"/g)) {
    assert.ok(fs.existsSync(new URL(`./${href[1]}`, import.meta.url)), href[1]);
  }
});

test("each row's built-in cell is the measured result", () => {
  assert.equal(shown.length, VARIANTS.length);
  for (const r of shown) {
    const row = tr(r.label);
    assert.ok(row, `row missing: ${r.label}`);
    assert.equal(row[1], r.builtin, r.label);
  }
  // The prose: the four bad IBANs are errors here, and a 9-character BIC is INV-026 in both syntaxes.
  for (const label of ["IBAN, Prüfziffer falsch", "IBAN eine Stelle zu kurz", "Kontonummer statt IBAN", "Platzhalter-IBAN"]) {
    assert.match(shown.find((r) => r.label === label).builtin, /^abgewiesen: INV-02[45]$/, label);
  }
  assert.equal(shown.find((r) => r.label.startsWith("BIC falsch")).builtin, "abgewiesen: INV-026");
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of shown) assert.equal(tr(r.label)[0], r.official, r.label);
  // A wrong IBAN only warns under the official rules (the page's headline claim).
  const wrong = rows.find((r) => r.format === "ubl" && r.label === "IBAN, Prüfziffer falsch");
  assert.deepEqual(wrong.official.filter((id) => !id.startsWith("INV-")), ["BR-DE-19 (warning)"]);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});
