// The German "Innergemeinschaftliche Lieferung als E-Rechnung" page: every row of its measured
// table is bound to innergemeinschaftlich-bench.mjs, so a change to the creator or the checker
// that moves a result fails here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, netTotal } from "./innergemeinschaftlich-bench.mjs";
import { inspectIntraCommunitySupply } from "./tax.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-innergemeinschaftliche-lieferung.html");
const rows = await caseTable();
const official = rows[0].result.official !== null;
const RULE = /\b(?:BR|INV|XR)(?:-[A-Z0-9]+)+\b/g;

// The page's row for a case, as its cells (raw HTML; rule ids are read from the link text, the
// hrefs are lower case, so RULE does not match them).
function pageRow(label) {
  const m = html.match(new RegExp(`<tr><td>${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</td>(.*?)</tr>`));
  assert.ok(m, `no table row for "${label}"`);
  return [...m[1].matchAll(/<td>(.*?)<\/td>/g)].map((c) => c[1]);
}
const ids = (cell) => [...new Set(cell.match(RULE) ?? [])].sort();
const measured = (c) => [...c.blocking, ...c.other.map((o) => o.split(" ")[0])].sort();

test("German page with the disclaimer, the licence line and its counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(CASES.length, 15);
  assert.match(html, /15 Varianten/);
  assert.match(html, /\b15 Fehler gemessen/);
  assert.equal(netTotal(), 8245);
  assert.match(html, /8\.245,00 Euro netto/);
});

test("every case has a row, and the creator column says what the creator did", () => {
  const word = { made: "erstellt", refused: "verweigert", edited: "aus der richtigen Datei geändert" };
  for (const r of rows) {
    const [creator] = pageRow(r.label);
    assert.ok(creator.startsWith(word[r.made]), `${r.label}: ${creator} vs ${r.made}`);
  }
});

test("the tool column names exactly the built-in rules measured, warnings as warnings", () => {
  for (const r of rows) {
    const [, , tool] = pageRow(r.label);
    assert.deepEqual(ids(tool), measured(r.result.builtin), r.label);
    if (!r.result.builtin.blocking.length && !r.result.builtin.other.length) assert.equal(tool, "keine Meldung", r.label);
    for (const w of r.result.builtin.other) assert.match(tool, new RegExp(`Warnung ${w.split(" ")[0]}`), r.label);
  }
});

test("the official column names exactly the official rules measured", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  let refused = 0;
  for (const r of rows) {
    const [, off] = pageRow(r.label);
    assert.deepEqual(ids(off), measured(r.result.official), r.label);
    if (r.result.official.blocking.length) { refused++; assert.match(off, /^abgewiesen: /, r.label); }
    else assert.ok(off === "keine Meldung", r.label);
  }
  assert.equal(refused, 7);
});

test("INV-077 by itself: K needs both VAT ids, the date and the country; it warns on DE to DE and on E with VATEX-EU-IC", () => {
  const k = { lines: [{ tax_category: "K", tax_percent: 0 }] };
  const full = { ...k, supplier: { vat_id: "DE136695976" }, customer: { vat_id: "ATU12345675" }, delivery_date: "2026-11-24", delivery_country: "AT" };
  assert.deepEqual(inspectIntraCommunitySupply(full), []);
  assert.deepEqual(inspectIntraCommunitySupply({ ...full, period: { start: "2026-11-01" }, delivery_date: undefined }), []);
  assert.deepEqual(inspectIntraCommunitySupply({ ...full, tax_representative: { vat_id: "ATU12345675" }, supplier: { tax_number: "99016/12345" } }), []);
  assert.deepEqual(inspectIntraCommunitySupply(k).map((f) => f.path), ["/supplier/vat_id", "/customer/vat_id", "/delivery_date", "/delivery_country"]);
  const same = inspectIntraCommunitySupply({ ...full, customer: { vat_id: "DE123456788" } });
  assert.equal(same.length, 1);
  assert.equal(same[0].severity, "warning");
  const asE = (reason, code) => inspectIntraCommunitySupply({ lines: [{ tax_category: "E", tax_percent: 0, tax_reason: reason, tax_reason_code: code }] });
  assert.equal(asE("x", "VATEX-EU-IC")[0].severity, "warning");
  assert.equal(asE("steuerfrei nach § 4 Nr. 1b UStG", "")[0].path, "/lines/0/tax_category");
  assert.equal(asE("Steuerfreie innergemeinschaftliche Lieferung", "").length, 1);
  assert.deepEqual(asE("keine innergemeinschaftliche Lieferung, steuerfrei nach § 4 Nr. 14 UStG", ""), []);
  assert.deepEqual(asE("Kleinunternehmer § 19 UStG", ""), []);
  assert.deepEqual(inspectIntraCommunitySupply({ lines: [{ tax_category: "S", tax_percent: 19 }] }), []);
});

test("the statute quotes are the ones read, with their source", () => {
  assert.match(html, /„wenn der leistende Unternehmer und der Leistungsempfänger im Inland oder in einem der in § 1 Absatz 3“/);
  assert.match(html, /„Führt der Unternehmer eine innergemeinschaftliche Lieferung aus, ist er zur Ausstellung einer Rechnung“/);
  assert.match(html, /„in der Rechnung sind auch die Umsatzsteuer-Identifikationsnummer des Unternehmers und die des Leistungsempfängers“/);
  assert.match(html, /https:\/\/dejure\.org\/gesetze\/UStG\/14a\.html/);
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
  for (const m of html.matchAll(/href="(rules\/de\/[^"]+)"/g)) assert.ok(fs.existsSync(new URL(`./${m[1]}`, import.meta.url)), m[1]);
});

test("linked from the German pages, the rule reference, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-fehler.html", "e-rechnung-reverse-charge-13b.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-innergemeinschaftliche-lieferung\.html/, f);
  }
});
