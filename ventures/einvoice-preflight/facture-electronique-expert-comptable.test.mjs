// The French accountants' page: its table and its counts are bound to expert-comptable-bench.mjs,
// which reruns the five French benches, so a change to the creator, the built-in rules or the official
// rules that moves a case fails here until the page is updated.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { counts, gather, rulesCell, SEEN_FR, SOURCES } from "./expert-comptable-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-electronique-expert-comptable.html");
const rows = await gather();
const official = rows.every((r) => r.official !== null);
const pageRows = [...html.matchAll(/<tr><td><a href="([^"]*)">([^<]*)<\/a><\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => m.slice(1));

test("French page with the disclaimer, the licence line and short metadata", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.ok(html.match(/<title>(.*?)<\/title>/)[1].length <= 70);
  assert.ok(html.match(/<meta name="description" content="([^"]*)"/)[1].length <= 160);
});

test("every picked case is on the page, in the bench's order, linked to its own page", () => {
  assert.equal(rows.length, 42);
  assert.deepEqual(pageRows.map((r) => r[2]), rows.map((r) => r.label));
  rows.forEach((r, i) => {
    assert.equal(pageRows[i][0], r.page, r.label);
    assert.equal(pageRows[i][1], r.name, r.label);
    assert.ok(fs.existsSync(new URL(`./${r.page}`, import.meta.url)), r.page);
  });
  for (const s of SOURCES) assert.ok(html.includes(`href="${s.page}"`), s.page);
});

test("who sees each case and the rule column are what the checks report", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.equal(pageRows[i][3], SEEN_FR[r.seen], r.label);
    assert.equal(pageRows[i][4], rulesCell(r), r.label);
  });
});

test("the counts the page states hold", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  const { all } = counts(rows);
  assert.deepEqual(all, { officielle: 28, integree: 1, avertissement: 2, aucune: 11, total: 42 });
  for (const s of ["42 erreurs", "en rejettent 28", "Les 14 autres passent : 11 sans aucun message", "<strong>28 rejetées</strong>", "<strong>1 signalée par notre contrôle seulement</strong>", "<strong>2 avec un simple avertissement</strong>", "<strong>11 qui passent toutes les règles</strong>", "ces 11 erreurs ont passé toutes les règles"]) {
    assert.ok(html.includes(s), s);
  }
});

test("the review list names exactly the cases that pass every rule", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  const silent = rows.filter((r) => r.seen === "aucune").map((r) => r.label);
  assert.deepEqual(silent, [
    "B1 (biens seuls) au lieu de M1 pour fourniture et pose",
    "option pour les débits non codée (BT-8 absent)",
    "BT-8 à 72 (encaissements) alors que l'entreprise a opté",
    "adresse de livraison absente (BT-75 à BT-80)",
    "pays de livraison seul (BT-80, sans rue ni ville)",
    "Annulation par une facture (380) aux montants négatifs, sans référence",
    "TVA à 20 % facturée quand même (catégorie S)",
    "retenue de garantie de 5 % saisie comme remise sur la facture",
    "Acompte ni déduit ni cité : le prix total redemandé",
    "Facture d'acompte citée, rien de déduit",
    "Acompte déduit pour son montant HT seulement (3 600,00)",
  ]);
  const warned = Object.fromEntries(rows.filter((r) => r.seen === "avertissement").map((r) => [r.label, r.warnings]));
  assert.deepEqual(warned, {
    "Avoir (381) aux montants négatifs (double négatif)": ["INV-066"],
    "exonérée (E) au lieu de AE, mention « Autoliquidation »": ["INV-070"],
  });
  assert.deepEqual(rows.filter((r) => r.seen === "integree").map((r) => [r.label, r.builtin]), [["SIREN du client absent (BT-47)", ["FR-004"]]]);
});

test("the amounts quoted for the final invoice are the bench's", async () => {
  const { finalTable } = await import("./facture-acompte-bench.mjs");
  const due = Object.fromEntries((await finalTable()).map((r) => [r.label, r.due]));
  assert.equal(due["Acompte ni déduit ni cité : le prix total redemandé"], "14400.00");
  assert.equal(due["Facture d'acompte citée, rien de déduit"], "14400.00");
  assert.equal(due["Acompte déduit pour son montant HT seulement (3 600,00)"], "10800.00");
  assert.equal(due["Facture de solde sur le prix total, acompte TTC déduit (BT-113), facture d'acompte citée avec sa date (BT-25, BT-26), UBL"], "10080.00");
  for (const s of ["14 400,00 au lieu de 10 080,00", "3 600,00 déduits au lieu des 4 320,00 payés : 720,00 de trop"]) assert.ok(html.includes(s), s);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.ok(ld.mainEntity.length >= 5);
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});

test("no price, no validity guarantee, and the paid service is not on sale", () => {
  const text = html.replace(/<style>.*?<\/style>/s, "");
  assert.doesNotMatch(text, /[$€]\s?\d|\d\s?€/);
  assert.doesNotMatch(text, /garanti[e]? conforme|100 ?%|certifié/);
  assert.match(html, /pas une attestation de validité/);
  assert.match(html, /Rien n'est encore en vente/);
});

test("linked from the French pages, the sitemap and llms.txt", () => {
  for (const f of ["verifier-facture-electronique.html", "nouvelles-mentions-obligatoires-facture-2026.html", "facture-electronique-rejetee-refusee.html", "facture-acompte-electronique.html", "facture-electronique-micro-entrepreneur.html", "avoir-facture-electronique.html", "llms.txt"]) {
    assert.match(read(f), /facture-electronique-expert-comptable\.html/, f);
  }
  assert.match(read("sitemap.xml"), /<\/url>\s*<url>\s*<loc>[^<]*facture-electronique-expert-comptable\.html<\/loc>\s*<\/url>/);
});
