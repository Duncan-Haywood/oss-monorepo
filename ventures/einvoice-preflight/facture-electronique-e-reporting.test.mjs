// The French e-reporting page: every row of its table is bound to ereporting-bench.mjs, so a change
// to the Flux 10 reader, the gap checks or the official set that moves a result fails here until the
// page is updated. The built-in column always runs; the official column needs
// `npm i --no-save slimdom fontoxpath` (skipped otherwise, as in flux10.test.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, ereportingTable, pageRow } from "./ereporting-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-electronique-e-reporting.html");
const rows = await ereportingTable();
const official = rows[0].official !== null;
const mistakes = rows.filter((r) => !r.label.startsWith("fichier correct"));

test("French page with the disclaimer, the licence line and no frequency table", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
  // The frequencies are not copied (the decree text was not read); the page must say where they are.
  assert.match(html, /41 septies J à P de l'annexe IV au CGI/);
  assert.doesNotMatch(html, /tous les dix jours|par décade/);
});

test("the FAQ structured data is the visible FAQ", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const visible = html.split('<section id="faq">')[1];
  for (const q of ld.mainEntity) {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    assert.ok(visible.includes(`<h3>${esc(q.name)}</h3>`), q.name);
    assert.ok(visible.includes(`<p>${esc(q.acceptedAnswer.text)}</p>`), q.name);
  }
});

test("the three example files raise nothing, built-in or official", () => {
  for (const r of rows.slice(0, 3)) {
    assert.deepEqual(r.builtin, [], r.label);
    if (official) assert.deepEqual(r.official, [], r.label);
  }
});

test("every mistake is caught by one side or the other, and the page counts them", () => {
  assert.equal(CASES.length, 19);
  assert.equal(mistakes.length, 16);
  assert.match(html, /16 erreurs courantes/);
  for (const r of mistakes) assert.ok(r.builtin.length || r.official === null || r.official.length, r.label);
});

test("each table row on the page is the measured result", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) {
    const p = pageRow(r);
    const row = `<tr><td>${p.label}</td><td>${p.official}</td><td>${p.own}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
  const refused = mistakes.filter((r) => r.official.length).length;
  const through = mistakes.filter((r) => !r.official.length);
  assert.equal(refused, 10);
  assert.equal(through.length, 6);
  assert.match(html, /10 sont refusées, 6 passent sans un mot/);
  assert.match(html, /Six erreurs passent pourtant/);
  // Each one the official set lets through is flagged by the built-in checks.
  for (const r of through) assert.ok(r.builtin.length, r.label);
});

test("built-in column alone (no official rules installed) still matches the page", () => {
  for (const r of rows) {
    const own = r.builtin.length ? r.builtin.join(", ") : "rien";
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>`) && html.includes(`</td><td>${own}</td></tr>`), r.label);
  }
});

test("a file with both a transactions and a payments report is read, not thrown (2026-12-01)", () => {
  const both = rows.find((r) => r.label.startsWith("transactions et encaissements"));
  assert.ok(both, "the both-reports case is in the bench");
  assert.deepEqual(both.builtin, []);
  if (official) assert.deepEqual(both.official, ["G6.29"]);
});
