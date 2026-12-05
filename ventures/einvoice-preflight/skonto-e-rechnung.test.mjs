// The German "Skonto in der E-Rechnung" page: every measured row on it is bound to skonto-bench.mjs,
// so a change to the creator or the checker that moves a result fails here until the page is
// updated. UBL and CII share one row on the page, so both must give the same result.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { skontoTable, VARIANTS } from "./skonto-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("skonto-e-rechnung.html");
const rows = await skontoTable();
const official = rows[0].official !== null;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const shown = (terms) => esc(terms).replace(/\r\n/g, "␍↵").replace(/\n/g, "↵");
const BR = 'abgewiesen: <a href="rules/de/br-de-18.html">BR-DE-18</a>';
const XR = "Warnung XR-013 (Zeile wird nicht gelesen)";

/** label -> [official cell, built-in cell, creator cell], as the page shows them. */
function cells(label) {
  if (label.startsWith("richtig")) return ["keine Meldung", "keine Meldung", "besteht"];
  if (/führendes # fehlt|nur in Worten/.test(label)) return ["keine Meldung", XR, "besteht, mit Warnung XR-013"];
  if (label === "kein Zeilenumbruch am Ende") return [BR, "keine Meldung", "besteht (ergänzt den Umbruch)"];
  return [BR, "keine Meldung", "abgewiesen: BR-DE-18"];
}
const cellOf = {
  official: (ids) => (ids.length === 0 ? "keine Meldung" : ids.includes("BR-DE-18") ? BR : ids.join(", ")),
  creator: (ids, label) => (ids.length === 0 ? (label === "kein Zeilenumbruch am Ende" ? "besteht (ergänzt den Umbruch)" : "besteht")
    : ids.join(",") === "XR-013 (warning)" ? "besteht, mit Warnung XR-013" : ids.includes("BR-DE-18") ? "abgewiesen: BR-DE-18" : ids.join(", ")),
};

test("German page with the disclaimer, the licence line and the page's own claims", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  const refused = VARIANTS.filter(([l]) => cells(l)[0] === BR).length;
  assert.equal(refused, 9);
  assert.match(html, /Neun weist die offizielle Regel BR-DE-18 ab/);
  assert.ok(fs.existsSync(new URL("./rules/de/br-de-18.html", import.meta.url)));
});

test("UBL and CII give the same result for every variant", () => {
  const ubl = rows.filter((r) => r.format === "ubl");
  const cii = rows.filter((r) => r.format === "cii");
  assert.equal(ubl.length, VARIANTS.length);
  ubl.forEach((r, i) => {
    assert.deepEqual(cii[i].builtin, r.builtin, r.label);
    assert.deepEqual(cii[i].official, r.official, r.label);
    assert.deepEqual(cii[i].creator, r.creator, r.label);
  });
});

test("each table row on the page is the measured built-in result", () => {
  for (const r of rows) {
    const builtin = r.builtin.length === 0 ? "keine Meldung" : r.builtin.join(",") === "XR-013 (warning)" ? XR : r.builtin.join(", ");
    assert.equal(builtin, cells(r.label)[1], `${r.format} ${r.label}`);
  }
  for (const [label, terms] of VARIANTS) {
    const [o, b, c] = cells(label);
    const row = `<tr><td>${label}</td><td><code>${shown(terms)}</code></td><td>${o}</td><td>${b}</td><td>${c}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
});

test("the official rules and the creator's files, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) {
    assert.equal(cellOf.official(r.official.filter((id) => !r.builtin.includes(id))), cells(r.label)[0], `${r.format} ${r.label}: ${r.official}`);
    assert.equal(cellOf.creator(r.creator, r.label), cells(r.label)[2], `${r.format} ${r.label}: ${r.creator}`);
  }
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
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "xrechnung-fehler.html", "germany-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /skonto-e-rechnung\.html/, f);
  }
});
