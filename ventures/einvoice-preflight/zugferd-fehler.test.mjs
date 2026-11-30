// The German "ZUGFeRD-Fehler" page: every measured row on it is bound to zugferd-bench.mjs, so a
// change to the PDF writer, the envelope checks or the reader that moves a result fails here until
// the page is updated. Also the PDF-005 fix of 2026-11-30 (a nested /Params dictionary hid it).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, NET, caseTable, draft, fonts, plainPdf, sameLength } from "./zugferd-bench.mjs";
import { generateFacturX } from "./facturx-pdf.mjs";
import { extractEmbeddedInvoice } from "./facturx.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("zugferd-fehler.html");
const rows = await caseTable();

// [built-in blocking, built-in other, official blocking] or ["refused", reason regex].
const EXPECTED = [
  [[], [], []],
  [["PDF-002"], [], []],
  [[], ["PDF-001 (note)"], []],
  [[], ["PDF-003 (note)"], []],
  [[], ["PDF-005 (note)"], []],
  [[], ["PDF-006 (note)"], []],
  [["PDF-004"], [], []],
  [["INV-017"], [], ["BR-CO-15"]],
  [[], [], []],
  [["XR-001"], [], ["BR-DE-15"]],
  ["refused", /encrypted/],
  ["refused", /no embedded invoice file/],
  ["refused", /ZUGFeRD 1\.0/],
];
// The page's cells, in order: [official, built-in].
const CELLS = [
  ["keine Meldung", "keine Meldung"],
  ["keine Meldung", "Fehler PDF-002"],
  ["keine Meldung", "Hinweis PDF-001"],
  ["keine Meldung", "Hinweis PDF-003"],
  ["keine Meldung", "Hinweis PDF-005"],
  ["keine Meldung", "Hinweis PDF-006"],
  ["keine Meldung", "Fehler PDF-004"],
  ["abgewiesen: <a href=\"rules/de/br-co-15.html\">BR-CO-15</a>", "Fehler INV-017"],
  ["keine Meldung", "keine Meldung"],
  ["abgewiesen: <a href=\"rules/de/br-de-15.html\">BR-DE-15</a>", "Fehler XR-001"],
  ["nicht geprüft", "liest die Datei nicht: verschlüsselt"],
  ["nicht geprüft", "liest die Datei nicht: keine angehängte Rechnung"],
  ["nicht geprüft", "liest die Datei nicht: ZUGFeRD 1.0"],
];

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.ok([...html.match(/<title>(.*?)<\/title>/)[1]].length <= 70);
});

test("the example is the invoice the page describes: a valid ZUGFeRD EN 16931 PDF with factur-x.xml", async () => {
  const g = generateFacturX(draft(), { profile: "en16931", fonts });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.deepEqual(g.totals, { net: NET, tax: 2392.48, gross: 14984.48, prepaid: 0, due: 14984.48 });
  assert.match(html, /12\.592 Euro netto, 2\.392,48 Euro Umsatzsteuer, 14\.984,48 Euro brutto/);
  const { label } = await extractEmbeddedInvoice(g.pdf);
  assert.equal(label, "factur-x.xml");
});

test("every case is measured, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  assert.equal(rows.length, CELLS.length);
  assert.match(html, /dreizehnmal verändert/);
  assert.equal(rows.length, 13);
});

test("the built-in checks and the reader give what the page says", () => {
  rows.forEach((r, i) => {
    const want = EXPECTED[i];
    if (want[0] === "refused") {
      assert.equal(r.result.builtin, null, r.label);
      assert.match(r.result.refused.join(" "), want[1], r.label);
      return;
    }
    assert.deepEqual(r.result.refused, [], r.label);
    assert.deepEqual([...r.result.builtin.blocking].sort(), want[0], r.label);
    assert.deepEqual(r.result.builtin.other, want[1], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    if (EXPECTED[i][0] === "refused") return;
    assert.deepEqual([...r.result.official.blocking].sort(), EXPECTED[i][2], r.label);
    assert.deepEqual(r.result.official.other, [], r.label);
  });
});

test("each table row on the page is the measured result", () => {
  rows.forEach((r, i) => {
    const [official, builtin] = CELLS[i];
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
    if (EXPECTED[i][0] === "refused") return;
    for (const id of EXPECTED[i][2]) assert.ok(official.includes(id), `${r.label}: ${id}`);
    for (const id of [...EXPECTED[i][0], ...EXPECTED[i][1].map((x) => x.split(" ")[0])]) assert.ok(builtin.includes(id), `${r.label}: ${id}`);
  });
  for (const f of ["br-co-15", "br-de-15"]) assert.ok(fs.existsSync(new URL(`./rules/de/${f}.html`, import.meta.url)), f);
});

test("the edits keep byte lengths, and the plain PDF has no attachment", async () => {
  const pdf = new Uint8Array([...new TextEncoder().encode("%PDF-1.7 factur-x.xml")]);
  assert.equal(sameLength(pdf, "factur-x.xml", "rechnung.xml").length, pdf.length);
  assert.throws(() => sameLength(pdf, "factur-x.xml", "x.xml"), /differ in length/);
  await assert.rejects(extractEmbeddedInvoice(plainPdf()), /no embedded invoice file/);
  const sizes = rows.slice(1, 7).map((r) => r.pdf.length);
  assert.ok(sizes.every((s) => s === rows[0].pdf.length), String(sizes));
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
  assert.doesNotMatch(html, /ist gültig|garantiert|100 % konform|rechtssicher/);
  assert.match(html, /Noch ist nichts zu kaufen/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["xrechnung-oder-zugferd.html", "e-rechnung-pruefen.html", "xrechnung-fehler.html", "build-xrechnung-fehler-page.mjs", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /zugferd-fehler\.html/, f);
  }
});

test("an edit changes only the edited bytes (font streams with 0x80-0x9F survive)", () => {
  const original = rows[0].pdf;
  const renamed = sameLength(original, "factur-x.xml", "rechnung.xml", { all: true });
  let changed = 0;
  for (let i = 0; i < original.length; i++) if (original[i] !== renamed[i]) changed++;
  assert.ok(original.some((b) => b >= 0x80 && b <= 0x9f), "the PDF has bytes in 0x80-0x9F");
  assert.ok(changed > 0 && changed <= 8 * 4, String(changed));
});
