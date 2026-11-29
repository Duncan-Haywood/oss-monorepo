// xrechnung-fehler.html: written by build-xrechnung-fehler-page.mjs from the KoSIT rule sets the
// checker runs, with the measured table of xrechnung-fehler-bench.mjs. A KoSIT update that adds a
// code without a German explanation, or a creator or checker change that moves a measured result,
// fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { DE, MEASURED, collect, family, renderPage, tidy } from "./build-xrechnung-fehler-page.mjs";
import { CASES, caseTable } from "./xrechnung-fehler-bench.mjs";

const html = fs.readFileSync(new URL("./xrechnung-fehler.html", import.meta.url), "utf8");
const rows = await caseTable();
const show = (c) => [...c.blocking, ...c.other].join(", ") || "keine";

test("the committed page is what build-xrechnung-fehler-page.mjs writes (run it after a rule rebuild)", () => {
  assert.equal(html, renderPage());
});

test("every KoSIT code has a German explanation and an anchor, and no explanation is stale", () => {
  const codes = collect().map((r) => r.code);
  assert.ok(codes.length >= 60, `only ${codes.length} codes`);
  for (const c of codes) {
    assert.ok(Object.hasOwn(DE, c) && DE[c], `${c}: no German explanation in DE`);
    assert.ok(html.includes(`<tr id="r-${c}">`), c);
    assert.notEqual(family(c), undefined);
  }
  for (const c of Object.keys(DE)) assert.ok(codes.includes(c), `${c}: explained but not in the rule sets`);
});

test("tidy drops the code head and KoSIT's empty value slots", () => {
  assert.equal(tidy('[BR-DE-15] Das Element "Buyer reference" (BT-10) muss übermittelt werden.'), 'Das Element "Buyer reference" (BT-10) muss übermittelt werden.');
  assert.equal(tidy("[BR-DEX-04] Any scheme identifier in MUST be coded"), "Any scheme identifier MUST be coded");
});

test("the bench cases and the page's table are the same list", () => {
  assert.deepEqual(CASES.map((c) => c[1]), MEASURED.map((m) => m[0]));
  for (const [anchor] of CASES.slice(1)) assert.ok(html.includes(`id="r-${anchor}"`), anchor);
});

test("the built-in checks give what the page says", () => {
  rows.forEach((r, i) => assert.equal(show(r.result.builtin), MEASURED[i][2], r.label));
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => assert.equal(show(r.result.official), MEASURED[i][1], r.label));
  // Each case triggers the code it is filed under.
  rows.slice(1).forEach((r) => assert.ok(show(r.result.official).includes(r.anchor), r.label));
});

test("carries the disclaimer, makes no price claim, FAQPage schema matches the visible questions", () => {
  assert.match(html, /<strong>Ohne Gewähr \(no warranty\)\.<\/strong>/);
  assert.match(html, /not legal, tax, financial, or accounting advice/);
  assert.doesNotMatch(html, /[€$]\s?\d/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.mainEntity.length, 4);
  for (const q of schema.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}</p>`), q.name);
  }
});

test("linked from the German pages, the checker and the Germany page, in the sitemap and llms.txt", () => {
  for (const f of ["index.html", "e-rechnung-pruefen.html", "xrechnung-erstellen.html", "germany-e-invoice-mandate.html", "llms.txt"]) {
    assert.match(fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), /xrechnung-fehler\.html/, f);
  }
  const sitemap = fs.readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8");
  assert.match(sitemap, /<loc>[^<]*xrechnung-fehler\.html<\/loc>/);
  for (const url of sitemap.match(/<url>.*?<\/url>/gs)) assert.equal(url.match(/<loc>/g).length, 1, url);
});
