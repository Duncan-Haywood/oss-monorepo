// The German "E-Rechnung Pflicht 2027" page and its rule engine (pflicht-2027.mjs).
// The table on the page is generated from the engine; this test fails when they drift, and
// pins each rule to the BMF sentence it rests on (quoted on the page).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { eRechnungRegel, entscheidungsTabelle, FORMATE, VERDICT_TEXT, GRENZE_2027 } from "./pflicht-2027.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-pflicht-2027.html");
const inland = (o) => eRechnungRegel({ empfaenger: "inland", ...o });

test("2025 and 2026: everyone may still send paper; a PDF only with consent", () => {
  for (const jahr of [2025, 2026]) {
    for (const vorjahresumsatz of [0, 5_000_000]) {
      const r = inland({ jahr, vorjahresumsatz });
      assert.equal(r.pflicht, false);
      assert.deepEqual(r.formate, { eRechnung: "ja", papier: "ja", pdf: "zustimmung", edi: "zustimmung" });
    }
  }
});

test("2027 turns on the 2026 Gesamtumsatz: 800,000 euro is still inside, a euro more is not", () => {
  assert.equal(GRENZE_2027, 800000);
  assert.equal(inland({ jahr: 2027, vorjahresumsatz: 800000 }).pflicht, false);
  const over = inland({ jahr: 2027, vorjahresumsatz: 800000.01 });
  assert.equal(over.pflicht, true);
  assert.deepEqual(over.formate, { eRechnung: "ja", papier: "nein", pdf: "nein", edi: "zustimmung" });
  assert.equal(inland({ jahr: 2027 }).ok, false, "2027 needs the turnover");
  assert.equal(inland({ jahr: 2027, vorjahresumsatz: -1 }).ok, false);
  assert.equal(inland({ jahr: 2027, vorjahresumsatz: "" }).ok, false);
});

test("from 2028 no paper, PDF or non-e-invoice EDI, whatever the turnover", () => {
  for (const jahr of [2028, 2029]) {
    const r = inland({ jahr, vorjahresumsatz: 10 });
    assert.equal(r.pflicht, true);
    assert.deepEqual(r.formate, { eRechnung: "ja", papier: "nein", pdf: "nein", edi: "nein" });
  }
});

test("exceptions: Kleinunternehmer and invoices up to 250 euro, but not under § 13b", () => {
  assert.equal(inland({ jahr: 2028, kleinunternehmer: true }).pflicht, false);
  assert.equal(inland({ jahr: 2028, kleinunternehmer: true, p13b: true }).pflicht, false);
  assert.equal(inland({ jahr: 2028, kleinbetrag: true }).pflicht, false);
  const b = inland({ jahr: 2028, kleinbetrag: true, p13b: true });
  assert.equal(b.pflicht, true);
  assert.match(b.hinweis.join(" "), /13b/);
  // § 13b alone, without the small amount, changes nothing.
  assert.deepEqual(inland({ jahr: 2026, p13b: true }).formate, inland({ jahr: 2026 }).formate);
});

test("private customers and customers abroad are outside the German B2B mandate", () => {
  for (const empfaenger of ["privat", "ausland"]) {
    const r = eRechnungRegel({ jahr: 2028, empfaenger });
    assert.equal(r.pflicht, false);
    assert.equal(r.formate.papier, "ja");
  }
});

test("bad input is refused, not guessed", () => {
  assert.equal(eRechnungRegel({ jahr: 2024, empfaenger: "inland" }).ok, false);
  assert.equal(eRechnungRegel({ jahr: 2030, empfaenger: "inland" }).ok, false);
  assert.equal(eRechnungRegel({ jahr: 2027.5, empfaenger: "inland" }).ok, false);
  assert.equal(eRechnungRegel({ jahr: 2026, empfaenger: "mars" }).ok, false);
});

test("the table on the page is the engine's table", () => {
  const rows = entscheidungsTabelle();
  assert.equal(rows.length, 8);
  for (const r of rows) {
    assert.ok(r.out.ok, r.label);
    const tr = `<tr><th scope="row">${r.label}</th>${FORMATE.map((k) => `<td class="${r.out.formate[k]}">${VERDICT_TEXT[r.out.formate[k]]}</td>`).join("")}</tr>`;
    assert.ok(html.includes(tr), `row missing or changed: ${r.label}`);
  }
  assert.equal((html.match(/<tr><th scope="row">/g) || []).length, rows.length);
});

test("the page quotes the BMF sentences the rules rest on, with its sources", () => {
  assert.match(html, /können sich alle Rechnungsaussteller dafür entscheiden, statt einer E‑Rechnung eine sonstige Rechnung auszustellen/);
  assert.match(html, /Bei einem Vorjahresumsatz des Rechnungsausstellers bis 800\.000 Euro verlängert sich diese Frist noch bis zum Ablauf des Jahres 2027/);
  assert.match(html, /EDI‑Verfahren, das nicht ohnehin die Voraussetzungen an eine E‑Rechnung erfüllt/);
  assert.match(html, /nur verwendet werden, wenn der Empfänger diesem Format zustimmt/);
  assert.match(html, /bundesfinanzministerium\.de\/Content\/DE\/FAQ\/e-rechnung\.html/);
  assert.match(html, /ustdv_1980\/__33\.html/);
  assert.match(html, /ustdv_1980\/__34a\.html/);
});

test("German page with the disclaimer, licence line, FAQ JSON-LD matching the visible FAQ and local-only usage count", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.doesNotMatch(html, /Leitweg-ID\. Maßgeblich/, "footer copied from the Leitweg page unchanged");
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  const faq = html.slice(html.indexOf('<section id="faq">'));
  for (const q of ld.mainEntity) {
    assert.ok(faq.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(faq.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /recordUsage\(usageStorage\(\), false, "erechnung_pflicht_checked"\)/);
  assert.doesNotMatch(html, /fetch\(/, "nothing is sent anywhere");
  const title = html.match(/<title>(.*?)<\/title>/)[1];
  assert.ok(title.length <= 60, `title ${title.length} chars`);
});
