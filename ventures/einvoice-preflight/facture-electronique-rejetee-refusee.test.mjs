// The French rejected/refused page: its reason-code table is bound to FNFE-MPE's own rule tests
// (plain/cdar-fr.json, BR-FR-CDV-CL-09_MDT-113_<status>), so a new FNFE release that changes a list
// fails here before the page goes wrong. eval/cdar-reason-matrix.mjs ran the same lists through the
// rules (459 runs, 2026-12-01); this test reads the lists from the tests without running them.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { readCdar } from "./cdar.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-electronique-rejetee-refusee.html");
const rules = JSON.parse(read("plain/cdar-fr.json"));

const lists = {};
let general = [];
let b2gMessage = [];
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== "object") return;
  const m = /^BR-FR-CDV-CL-09_MDT-113_(\w+)$/.exec(o.id || "");
  if (m && o.test) lists[m[1]] = [...o.test.matchAll(/\(\.\) = '([A-Z0-9_]+)'/g)].map((x) => x[1]);
  const codesInText = () => o.text.split(":").slice(-1)[0].match(/[A-Z][A-Z0-9_]{3,}/g);
  if (o.id === "BR-FR-CDV-CL-09_MDT-113") general = codesInText();
  if (o.id === "BR-FR-CDV-CL-09_MDT-113_210B2G") b2gMessage = codesInText();
  Object.values(o).forEach(walk);
};
walk(rules.patterns);

const rows = [...html.matchAll(/<tr id="m-([A-Z0-9_]+)"><td><code>\1<\/code><\/td><td>(.*?)<\/td><td data-statuts="([^"]*)">/g)]
  .map(([, code, label, statuts]) => ({ code, label, statuts: statuts ? statuts.split(" ") : [] }));

test("French page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("each status's accepted codes on the page are exactly the ones FNFE's rule test accepts", () => {
  for (const s of ["213", "210", "207", "206", "208", "210B2G"]) {
    const onPage = rows.filter((r) => r.statuts.includes(s)).map((r) => r.code).sort();
    assert.deepEqual(onPage, [...lists[s]].sort(), s);
  }
  assert.equal(general.length, 51);
  assert.ok(html.includes("51 codes × 9 statuts, 459 essais"));
  assert.match(html, new RegExp(`<tr id="s-213">.*?<td>${lists["213"].length}</td>`));
  assert.match(html, new RegExp(`<tr id="s-210">.*?<td>${lists["210"].length} \\(${lists["210B2G"].length} en B2G\\)</td>`));
  assert.match(html, new RegExp(`<tr id="s-207">.*?<td>${lists["207"].length}</td>`));
  assert.match(html, new RegExp(`<tr id="s-501">.*?<td>${lists["501"].length}</td>`));
  for (const c of [...lists["501"], ...lists["200"], ...lists["221"]]) assert.ok(html.includes(`<code>${c}</code>`), c);
});

test("the CONTACT_ACHTR finding still holds: named by the B2G message, accepted by no status", () => {
  assert.ok(general.includes("CONTACT_ACHTR"));
  assert.ok(b2gMessage.includes("CONTACT_ACHTR"));
  assert.equal(b2gMessage.length, 21);
  assert.equal(lists["210B2G"].length, 20);
  for (const list of Object.values(lists)) assert.ok(!list.includes("CONTACT_ACHTR"));
  assert.deepEqual(rows.find((r) => r.code === "CONTACT_ACHTR").statuts, []);
});

test("TX_TVA_ERR is not a platform rejection reason, as the page says", () => {
  assert.ok(!lists["213"].includes("TX_TVA_ERR"));
  assert.ok(lists["210"].includes("TX_TVA_ERR") && lists["207"].includes("TX_TVA_ERR"));
  assert.ok(lists["213"].filter((c) => c.startsWith("REJ_")).length === 7);
  assert.ok(Object.entries(lists).every(([s, l]) => s === "213" || !l.some((c) => c.startsWith("REJ_"))));
  assert.deepEqual(Object.entries(lists).filter(([, l]) => l.includes("JUSTIF_ABS")).map(([s]) => s), ["208"]);
});

test("labels marked * are FNFE's own example text; no label is invented for a code the sources do not name", () => {
  const ex = ["UC2_F202500004_02-CDV-213_Rejetee.xml", "UC4_F202500006_04-CDV-207_En_litige.xml"].map((f) =>
    readCdar(fs.readFileSync(new URL(`./fixtures/fr-fnfe/cdar/${f}`, import.meta.url))).refs[0]);
  assert.equal(ex[0].status, "213");
  assert.deepEqual(ex[0].reasons[0].code, "DOUBLON");
  assert.equal(ex[1].reasons[0].code, "TX_TVA_ERR");
  for (const r of rows.filter((x) => x.label.endsWith(" *"))) {
    const fnfe = ex.flatMap((e) => e.reasons).find((x) => x.code === r.code);
    assert.ok(fnfe, r.code);
    // FNFE's example spells "réçue"; the page corrects the accent only.
    assert.equal(r.label.slice(0, -2), fnfe.text.trim().replace("réçue", "reçue"), r.code);
  }
  for (const c of ["REJ_SEMAN", "REJ_UNI", "DEST_INC", "CONTACT_ACHTR", "AUTRE"]) {
    assert.equal(rows.find((r) => r.code === c).label, "<em>pas de libellé dans les sources lues</em>", c);
  }
});

test("no validity guarantee, no price, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /garantit|certifiée? conforme|sera acceptée/i);
  assert.match(html, /Nous ne sommes pas une plateforme agréée/);
  assert.match(html, /Rien n'est encore en vente/);
  assert.match(html, /Nous n'avons pas comparé ces listes avec les messages d'une vraie plateforme/);
});

test("every page it links exists", () => {
  for (const [, f] of html.matchAll(/href="((?:rules\/fr\/)?[\w-]+\.html)(?:#[\w-]*)?"/g)) {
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

test("linked from the French checker page, the BR-FR codes page, the France guide, the sitemap and llms.txt", () => {
  for (const f of ["verifier-facture-electronique.html", "br-fr-error-codes.html", "france-e-invoice-mandate.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /facture-electronique-rejetee-refusee\.html/, f);
  }
});
