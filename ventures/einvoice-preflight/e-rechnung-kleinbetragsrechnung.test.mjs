// The German "Kleinbetragsrechnung und E-Rechnung" page: every measured row on it is bound to
// kleinbetrag-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { VARIANTS, variantTable } from "./kleinbetrag-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-kleinbetragsrechnung.html");
const rows = await variantTable();

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the built-in check gives the ids the page names", () => {
  const xr = [[], ["INV-002"], ["INV-006", "XR-006"], ["XR-009"], [], ["XR-001"], ["XR-003"], ["INV-002", "INV-006", "XR-001", "XR-003", "XR-006", "XR-009"]];
  const zf = [[], ["INV-002"], ["INV-006"], [], [], [], [], ["INV-002", "INV-006"]];
  assert.equal(rows.length, VARIANTS.length);
  rows.forEach((r, i) => {
    assert.deepEqual([...r.xrechnung.builtin.blocking].sort(), xr[i], r.label);
    assert.deepEqual([...r.zugferd.builtin.blocking].sort(), zf[i], r.label);
  });
  for (const id of ["INV-002", "INV-006", "XR-009", "XR-001", "XR-003"]) assert.ok(html.includes(`(${id})`), id);
});

test("the official rules, when installed, give the ids the page names", { skip: rows[0].xrechnung.official === null && "slimdom/fontoxpath not installed" }, () => {
  const xr = [[], ["BR-02"], ["BR-07", "BR-10", "BR-11"], ["BR-CO-26", "BR-DE-16", "BR-S-02"], [], ["BR-DE-15"], ["BR-DE-1"],
    ["BR-02", "BR-07", "BR-10", "BR-11", "BR-CO-26", "BR-DE-1", "BR-DE-15", "BR-DE-16", "BR-S-02"]];
  const zf = [[], ["BR-02"], ["BR-07", "BR-10", "BR-11"], ["BR-CO-26", "BR-S-02"], [], [], [], ["BR-02", "BR-07", "BR-10", "BR-11", "BR-CO-26", "BR-S-02"]];
  rows.forEach((r, i) => {
    assert.deepEqual([...r.xrechnung.official.blocking].sort(), xr[i], r.label);
    assert.deepEqual([...r.zugferd.official.blocking].sort(), zf[i], r.label);
  });
  // The delivery date: an information message as XRechnung, nothing as ZUGFeRD.
  assert.deepEqual(rows[4].xrechnung.official.other, ["BR-DE-TMP-32 (information)"]);
  assert.deepEqual(rows[4].zugferd.official.other, []);
  // "neun Regeln" counts the fatal ones, plus the one information message; "sechs" the ZUGFeRD ones.
  const last = rows.at(-1);
  assert.equal(last.xrechnung.official.blocking.length, 9);
  assert.deepEqual(last.xrechnung.official.other, ["BR-DE-TMP-32 (information)"]);
  assert.match(html, /neun Regeln, alle oben genannten, dazu der Hinweis BR-DE-TMP-32/);
  assert.match(html, /als XRechnung an neun und als ZUGFeRD an sechs/);
  assert.equal(last.zugferd.official.blocking.length, 6);
  assert.match(html, /sechs Regeln, BR-02, BR-07, BR-10, BR-11, BR-CO-26, BR-S-02/);
});

test("each row's label is on the page and every linked rule has a German page", () => {
  for (const [label] of VARIANTS) assert.ok(html.includes(`<td>${label}</td>`), label);
  for (const id of ["br-02", "br-07", "br-10", "br-11", "br-co-26", "br-s-02", "br-de-16", "br-de-tmp-32", "br-de-15", "br-de-1"]) {
    assert.match(html, new RegExp(`href="rules/de/${id}\\.html"`));
    assert.ok(fs.existsSync(new URL(`./rules/de/${id}.html`, import.meta.url)), id);
  }
});

test("the invoice measured is a Kleinbetragsrechnung, and the worked 250 euro examples add up", () => {
  assert.ok(rows.length > 0);
  assert.match(html, /142,80 Euro/);
  assert.equal(Math.round(120 * 1.19 * 100) / 100, 142.8);
  assert.equal(Math.round(210 * 1.19 * 100) / 100, 249.9);
  assert.equal(Math.round(215 * 1.19 * 100) / 100, 255.85);
  assert.match(html, /210 Euro netto zuzüglich 19 % Umsatzsteuer \(249,90 Euro\)/);
  assert.match(html, /215 Euro netto \(255,85 Euro\)/);
});

test("states the legal points with their sources", () => {
  assert.match(html, /gesetze-im-internet\.de\/ustdv_1980\/__33\.html/);
  assert.match(html, /bundesfinanzministerium\.de\/Content\/DE\/FAQ\/e-rechnung\.html/);
  assert.match(html, /§§ 3c, 6a und 13b UStG/);
  assert.match(html, /1\. Januar 2025/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
});

test("linked from the German pages, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pruefen.html", "e-rechnung-pflicht-2027.html", "e-rechnung-kleinunternehmer.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-kleinbetragsrechnung\.html/, f);
  }
});
