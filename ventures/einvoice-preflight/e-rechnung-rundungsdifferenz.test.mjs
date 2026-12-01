// The German "Rundungsdifferenz in der E-Rechnung" page: every table row is bound to
// rundung-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. The figures in the text are computed from the four lines.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { figures, pageRow, rundungTable, variants } from "./rundung-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-rundungsdifferenz.html");
const rows = await rundungTable();
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");
const official = ubl[0].official !== null;
const de = (n) => n.toFixed(2).replace(".", ",");

test("German page with the disclaimer, the licence line and its counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.equal(variants().length, 15);
  assert.match(html, /15-mal anders gerundet/);
  assert.match(html, /15 Rundungsfehler gemessen/);
});

test("each table row on the page is the measured built-in result", () => {
  assert.equal(ubl.length, variants().length);
  for (let i = 0; i < ubl.length; i++) {
    const p = pageRow(ubl[i], cii[i]);
    assert.ok(html.includes(`<tr><td>${p.label}</td><td>${p.own}</td><td>`), p.label);
  }
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  let refused = 0;
  for (let i = 0; i < ubl.length; i++) {
    const p = pageRow(ubl[i], cii[i]);
    const row = `<tr><td>${p.label}</td><td>${p.own}</td><td>${p.official}</td></tr>`;
    assert.ok(html.includes(row), row);
    if (p.official !== "keine Meldung") refused++;
  }
  assert.equal(refused, 8);
  assert.match(html, /Acht Varianten weisen die offiziellen Regeln ab/);
  // The four deviations that pass every official rule.
  const passes = ubl.map((r, i) => pageRow(r, cii[i])).filter((p) => p.official === "keine Meldung" && p.own !== "keine Meldung");
  assert.equal(passes.length, 4, passes.map((p) => p.label).join("; "));
  assert.match(html, /Vier Abweichungen von der Norm kommen dagegen durch/);
});

test("a correct CII file with a rounding amount (BT-114) passes BR-CO-16 (fontoxpath double sum, fixed 2026-12-01)", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  const r = cii.find((x) => x.label.includes("mit Rundungsbetrag"));
  assert.deepEqual(r.official, []);
});

test("the figures in the text are the computed ones", () => {
  const F = figures();
  assert.deepEqual(F.prices, [55.4622, 4.1933, 7.5546, 12.1402]);
  assert.match(html, /\(55,4622, 4,1933, 7,5546 und 12,1402\)/);
  assert.equal(F.lineTotal, 186.04);
  assert.deepEqual(F.vat, [33.04, 0.85]);
  assert.equal(F.grand, F.shelf, "the correct file's gross total is the sum of the shelf prices");
  assert.match(html, new RegExp(`Nettosumme ${de(F.lineTotal)}, Steuer ${de(F.vat[0])} und ${de(F.vat[1])}, Bruttobetrag ${de(F.grand)}`));
  assert.match(html, new RegExp(`\\(${de(F.vatPerLine[0])} statt ${de(F.vat[0])}\\)`));
  assert.match(html, new RegExp(`\\(${de(F.vatTrunc[1])} statt ${de(F.vat[1])}\\)`));
  const recomputed = variants().find(([l]) => l === "Einzelpreis auf Cent gerundet, alles neu gerechnet")[1];
  assert.match(html, new RegExp(`zahlt ${recomputed.grand.replace(".", ",")} statt der ${de(F.shelf)}`));
  assert.match(html, new RegExp(`Bruttobetrag ${de(F.grand)}, Rundungsbetrag 0,02, Zahlbetrag 219,95`));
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

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-fehler.html", "skonto-e-rechnung.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-rundungsdifferenz\.html/, f);
  }
});
