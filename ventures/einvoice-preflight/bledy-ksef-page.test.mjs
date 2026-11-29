// bledy-faktury-ksef.html: written by build-bledy-ksef-page.mjs from the FA(3) reader's rule ids and
// the measured table of bledy-ksef-bench.mjs. A reader change that adds a PL rule without a Polish
// line, or moves a measured result, fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { MEASURED, PL, emittedIds, renderPage, verdict } from "./build-bledy-ksef-page.mjs";
import { CASES, DUPLICATE, caseTable } from "./bledy-ksef-bench.mjs";

const html = fs.readFileSync(new URL("./bledy-faktury-ksef.html", import.meta.url), "utf8");
const rows = await caseTable();
const show = (c) => [...c.blocking, ...c.other].join(", ") || "brak";

test("the committed page is what build-bledy-ksef-page.mjs writes", () => {
  assert.equal(html, renderPage());
});

test("every PL rule the reader emits has a Polish line and an anchor, and none is stale", () => {
  const ids = emittedIds();
  assert.ok(ids.length >= 23, `only ${ids.length} ids`);
  for (const id of ids) {
    assert.ok(Object.hasOwn(PL, id), `${id}: no Polish line`);
    assert.ok(["schema", "send", "sums", "data"].includes(PL[id][0]), id);
    assert.ok(html.includes(`<tr id="r-${id}">`), id);
  }
  for (const id of Object.keys(PL)) assert.ok(ids.includes(id), `${id}: explained but not emitted`);
});

test("the bench cases and the page's table are the same list", () => {
  assert.deepEqual([...CASES.map((c) => c[1]), DUPLICATE[1]], MEASURED.map((m) => m[0]));
});

test("the reader gives what the page says, and each case triggers the rule it is filed under", () => {
  rows.forEach((r, i) => assert.equal(show(r.result), MEASURED[i][1], r.label));
  rows.slice(1).forEach((r) => assert.ok(show(r.result).split(", ").includes(r.anchor), r.label));
  // Every case but the valid one is blocked before sending.
  rows.slice(1).forEach((r) => assert.ok(r.result.blocking.length > 0, r.label));
});

test("a sums error is never called a KSeF refusal; schema and receipt errors are", () => {
  assert.equal(verdict("PL-005, PL-006"), "accepted");
  assert.equal(verdict("PL-006, PL-008, PL-015"), "refused");
  assert.equal(verdict("PL-009"), "data");
  for (const id of ["PL-005", "PL-006", "PL-007", "PL-008", "PL-023", "PL-024", "PL-025"]) assert.equal(PL[id][0], "sums", id);
});

test("carries the disclaimer and the unreviewed-Polish note, makes no price claim, FAQPage matches", () => {
  assert.match(html, /<html lang="pl">/);
  assert.match(html, /not legal, tax, financial, or accounting advice/);
  assert.match(html, /nie czytał go jeszcze rodzimy użytkownik języka/);
  assert.match(html, /nie odpowiedź KSeF/);
  assert.doesNotMatch(html, /(?:[€$]|zł|PLN)\s?\d/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.mainEntity.length, 4);
  for (const q of schema.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}</p>`), q.name);
  }
});

test("linked from the index and the Poland page, in the sitemap and llms.txt", () => {
  for (const f of ["index.html", "poland-ksef-e-invoice-mandate.html", "llms.txt"]) {
    assert.match(fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), /bledy-faktury-ksef\.html/, f);
  }
  const sitemap = fs.readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8");
  assert.match(sitemap, /<loc>[^<]*bledy-faktury-ksef\.html<\/loc>/);
  for (const url of sitemap.match(/<url>.*?<\/url>/gs)) assert.equal(url.match(/<loc>/g).length, 1, url);
});
