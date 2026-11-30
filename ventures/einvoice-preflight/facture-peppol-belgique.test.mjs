import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import { MISTAKES, frenchTable } from "./peppol-belgique-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-peppol-belgique.html");
// Strip tags until nothing changes, so no tag-shaped text survives a single pass.
const plain = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/<[^>]+>/g, "");
  } while (s !== prev);
  return s;
};

test("French page with the disclaimer, the licence line and a short title", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /Free to use and source available/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /sans relecture par un locuteur natif/);
  const title = html.match(/<title>(.*?)<\/title>/)[1];
  assert.ok(title.length <= 70, title);
});

// Table rows in page order (= bench order) and what the bench must print for them.
const ROWS = [
  ["aucune erreur", [], [], []],
  ["BE devant", ["INV-041"], ["PEPPOL-COMMON-R043"], ["PEPPOL-COMMON-R043"]],
  ["points", ["INV-041"], ["PEPPOL-COMMON-R043"], ["PEPPOL-COMMON-R043"]],
  ["zéro initial", ["INV-041"], ["PEPPOL-COMMON-R043"], ["PEPPOL-COMMON-R043"]],
  ["faute de frappe dans l'adresse", ["INV-041"], ["PEPPOL-COMMON-R043"], ["PEPPOL-COMMON-R043"]],
  ["numéro de TVA", ["INV-023"], [], ["PEPPOL-COMMON-R062 (warning)"]],
  ["ni référence", ["PP-005"], ["PEPPOL-EN16931-R003"], ["PEPPOL-EN16931-R003"]],
  ["communication structurée avec", ["INV-031"], [], []],
  ["onze chiffres", ["INV-031"], [], []],
  ["IBAN", ["INV-025"], [], []],
];

const hasOfficial = (() => {
  try {
    const req = createRequire(import.meta.url);
    req.resolve("slimdom");
    req.resolve("fontoxpath");
    return true;
  } catch {
    return false;
  }
})();

test("the bench measures what the page's table says", { timeout: 120_000 }, async () => {
  assert.equal(MISTAKES.length, ROWS.length);
  const rows = await frenchTable();
  for (const [i, [key, builtin, official, next]] of ROWS.entries()) {
    const r = rows[i];
    assert.ok(r.label.includes(key), `${r.label} ~ ${key}`);
    assert.equal(r.refused, undefined, r.label);
    assert.deepEqual(r.builtin.blocking, builtin, `${r.label} built-in`);
    assert.deepEqual(r.builtin.other, [], `${r.label} built-in informational`);
    if (!hasOfficial) continue;
    const fmt = (c) => [...c.blocking, ...c.other];
    assert.deepEqual(fmt(r.official), official, `${r.label} 3.0.22`);
    assert.deepEqual(fmt(r.next), next, `${r.label} 3.1.0`);
  }
});

test("the page's table cells say the same", () => {
  const body = html.split("Mesuré : les erreurs")[1].split("</table>")[0];
  const trs = [...body.matchAll(/<tr><td>(.*?)<\/tr>/g)].map((m) => plain(m[1]));
  assert.equal(trs.length, ROWS.length);
  for (const [i, [key, builtin, official, next]] of ROWS.entries()) {
    const cell = trs[i];
    assert.ok(cell.includes(key), `${cell} ~ ${key}`);
    for (const id of [...builtin, ...official, ...next]) assert.ok(cell.includes(id.replace(" (warning)", "")), `${cell}: ${id}`);
    const silent = [builtin, official, next].filter((c) => !c.length).length;
    assert.equal((cell.match(/aucun message/g) ?? []).length, silent, cell);
  }
  assert.match(html, /PEPPOL-COMMON-R062, avertissement/);
});

test("the example structured communications on the page have the check digits the page says", async () => {
  const { classifyBelgianStructured } = await import("./remittance.mjs");
  assert.equal(classifyBelgianStructured("+++123/4567/89002+++"), "ok");
  assert.equal(classifyBelgianStructured("+++123/4567/89020+++"), "checksum");
  assert.equal(classifyBelgianStructured("+++123/4567/8900+++"), "length");
});

const DEADLINES = new URL("../einvoice-pro/apps/einvoice-site/content/deadlines.mjs", import.meta.url);

test("the Belgian dates and rules are the deadline file's own French sentences, with its sources", { skip: !fs.existsSync(DEADLINES) && "einvoice-site not in this checkout" }, async () => {
  const { COUNTRIES, SOURCES } = await import(DEADLINES.href);
  const countries = Array.isArray(COUNTRIES) ? COUNTRIES : Object.values(COUNTRIES);
  const be = countries.find((c) => c.key === "be");
  for (const d of be.deadlines) assert.ok(html.includes(d.text.fr), `deadline ${d.date}`);
  for (const r of be.rules.filter((x) => x.source === "beVatMeasures" || x.source === "beWho")) assert.ok(html.includes(r.text.fr), r.source);
  for (const key of ["beWho", "beTolerance", "beToleranceEnd", "beVatMeasures"]) {
    assert.ok(html.includes(`href="${SOURCES[key].url}"`), key);
    assert.equal(SOURCES[key].checked, "2026-11-27", key);
  }
});

test("its links open the checker with the Peppol rules preset; every rule it links has a French page", () => {
  assert.match(html, /href="\.\/\?profil=peppol#drop"/);
  const links = [...html.matchAll(/href="rules\/fr\/([\w-]+)\.html"/g)].map((m) => m[1]);
  assert.ok(links.length >= 10);
  for (const s of links) assert.ok(fs.existsSync(new URL(`./rules/fr/${s}.html`, import.meta.url)), s);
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
  assert.doesNotMatch(plain(html.split("</head>")[1]), /(?<!qu'une )facture est (juridiquement )?valable|garanti\b|100 ?%/);
  assert.match(html, /Rien n'est encore en vente/);
});

test("linked from the checker, the English and Dutch Belgium pages, the sitemap and llms.txt", () => {
  for (const f of ["index.html", "belgium-e-invoice-mandate.html", "peppol-factuur-controleren.html"]) assert.match(read(f), /href="facture-peppol-belgique\.html"/, f);
  assert.match(read("peppol-factuur-controleren.html"), /hreflang="fr-BE" href="[^"]*facture-peppol-belgique\.html"/);
  assert.match(read("sitemap.xml"), /<loc>[^<]*facture-peppol-belgique\.html<\/loc>/);
  assert.match(read("llms.txt"), /facture-peppol-belgique\.html/);
});
