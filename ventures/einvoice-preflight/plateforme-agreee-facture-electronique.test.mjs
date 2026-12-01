// The French certified-platform page: its counts are bound to plateformes-agreees-liste.json (read from the
// DGFiP's XLSX on 2026-12-01), so a refreshed count that is not carried to the page fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("plateforme-agreee-facture-electronique.html");
const data = JSON.parse(read("plateformes-agreees-liste.json"));

test("French page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the counts add up and the page prints them", () => {
  const months = Object.values(data.registered_by_month);
  assert.equal(months.reduce((a, b) => a + b, 0), data.operators);
  assert.equal(data.in_france + data.abroad, data.operators);
  const bySept = Object.entries(data.registered_by_month)
    .filter(([m]) => m <= "2026-08")
    .reduce((a, [, n]) => a + n, 0);
  assert.equal(bySept, data.registered_by_2026_09_01);
  for (const [label, n] of [
    ["Opérateurs sur la liste", data.operators],
    ["dont adresse en France", data.in_france],
    ["Immatriculés au plus tard le 1er septembre 2026", data.registered_by_2026_09_01],
  ]) assert.ok(html.includes(`<tr><td>${label}</td><td>${n}</td></tr>`), label);
  assert.match(html, new RegExp(`dont adresse hors de France [^<]*</td><td>${data.abroad}</td>`));
  assert.ok(html.includes(`<tr><td>décembre 2025</td><td>${data.registered_by_month["2025-12"]}</td></tr>`));
  assert.ok(html.includes(`<tr><td>novembre 2026</td><td>${data.registered_by_month["2026-11"]}</td></tr>`));
  for (const s of [html.match(/<title>([^<]*)/)[1], html.match(/name="description" content="([^"]*)/)[1]]) {
    assert.match(s, new RegExp(`\\b${data.operators}\\b`), s);
  }
});

test("its sources are the DGFiP pages, and the list is linked rather than copied", () => {
  assert.ok(html.includes(`href="${data.source_page}"`));
  assert.match(html, /href="https:\/\/www\.impots\.gouv\.fr\/facturation-electronique-et-plateformes-agreees"/);
  assert.match(html, /ne reproduisons pas la liste/);
  assert.doesNotMatch(html, /@[\w-]+\.\w/, "no operator contact address on the page");
});

test("no ranking, no price, no validity claim, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /meilleure? plateforme|nous recommandons|est valide|est conforme|garantit|certifiée? conforme/i);
  assert.match(html, /Nous ne classons ni ne recommandons aucun opérateur/);
  assert.match(html, /Nous ne sommes pas une plateforme agréée/);
  assert.match(html, /Rien n'est encore en vente/);
});

test("every page it links exists", () => {
  for (const [, f] of html.matchAll(/href="([\w-]+\.html)(?:#[\w-]*)?"/g)) {
    assert.ok(fs.existsSync(new URL(`./${f}`, import.meta.url)), f);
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

test("linked from the French checker page, the France guide, the sitemap and llms.txt", () => {
  for (const f of ["verifier-facture-electronique.html", "france-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /plateforme-agreee-facture-electronique\.html/, f);
  }
});
