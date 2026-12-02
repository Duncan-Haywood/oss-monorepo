// The French "facture électronique dans le BTP" page: every measured row on it is bound to
// facture-btp-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. Also INV-070 (a reverse-charge reason under another category) and the
// French trade units the creator reads ("ens", "fft", "m.l.", and "ml" and "u" refused as ambiguous).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, NET, caseTable, draft } from "./facture-btp-bench.mjs";
import { generateInvoice } from "./generate.mjs";
import { inspectReverseChargeCategory } from "./tax.mjs";
import { inspectUnitCodes, suggestUnitCode } from "./units.mjs";
import { messageFr } from "./create-messages-fr.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-electronique-btp.html");
const rows = await caseTable();
const key = (list) => [...new Set(list)].sort().join(",");

// [creator refusal paths, built-in blocking, built-in other, official blocking].
const EXPECTED = [
  ["", [], [], []],
  ["lines[0].tax_reason,lines[1].tax_reason,lines[2].tax_reason", [], [], []],
  ["", [], [], []],
  ["lines[0].tax_reason,lines[1].tax_reason,lines[2].tax_reason", ["INV-035"], [], ["BR-AE-10"]],
  ["", [], [], []],
  ["buyer.vat_id", ["FR-004", "INV-068"], [], ["BR-AE-02"]],
  ["", [], [], []],
  ["lines[0].tax_percent,lines[1].tax_percent,lines[2].tax_percent", ["INV-018", "INV-038"], [], ["BR-AE-05", "BR-CO-17"]],
  ["", [], ["INV-070 (warning)"], []],
  ["", ["INV-069"], [], ["BR-CL-23"]],
  ["lines[1].unit", ["INV-069"], [], ["BR-CL-23"]],
  ["", ["INV-069"], [], ["BR-CL-23"]],
  ["", ["INV-069"], [], ["BR-CL-23"]],
  ["", [], [], []],
  ["", [], [], []],
];
// The page's cells, in order: [creator, official, built-in].
const CELLS = [
  ["écrit le fichier", "aucun message", "aucun message"],
  ["refuse (mention en texte manquante)", "aucun message", "aucun message"],
  ["écrit le fichier", "aucun message", "aucun message"],
  ["refuse (mention en texte manquante)", "rejetée : <a href=\"rules/fr/br-ae-10.html\">BR-AE-10</a>", "erreur INV-035"],
  ["écrit le fichier", "aucun message", "aucun message"],
  ["refuse (identifiant du client)", "rejetée : <a href=\"rules/fr/br-ae-02.html\">BR-AE-02</a>", "erreur INV-068, FR-004"],
  ["écrit le fichier", "aucun message", "aucun message"],
  ["refuse (taux)", "rejetée : <a href=\"rules/fr/br-ae-05.html\">BR-AE-05</a>, <a href=\"rules/fr/br-co-17.html\">BR-CO-17</a>", "erreur INV-018, INV-038"],
  ["écrit le fichier", "aucun message", "avertissement INV-070"],
  ["écrit le code HUR", "rejetée : <a href=\"rules/fr/br-cl-23.html\">BR-CL-23</a>", "erreur INV-069, propose HUR"],
  ["refuse, demande MTR ou MLT", "rejetée : <a href=\"rules/fr/br-cl-23.html\">BR-CL-23</a>", "erreur INV-069, propose MTR ou MLT"],
  ["écrit le code SET", "rejetée : <a href=\"rules/fr/br-cl-23.html\">BR-CL-23</a>", "erreur INV-069, propose SET"],
  ["écrit le code LS", "rejetée : <a href=\"rules/fr/br-cl-23.html\">BR-CL-23</a>", "erreur INV-069, propose LS"],
  ["écrit le fichier", "aucun message", "aucun message"],
  ["écrit le fichier", "aucun message", "aucun message"],
];

test("French page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the example is the subcontractor's invoice the page describes: AE, 3,328 euro net, no VAT, units as codes", () => {
  const g = generateInvoice(draft(), { format: "ubl", profile: "france" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  assert.deepEqual(g.warnings, []);
  assert.equal(NET, 3328);
  assert.match(g.xml, /<cbc:TaxExclusiveAmount currencyID="EUR">3328\.00</);
  assert.match(g.xml, /<cbc:TaxAmount currencyID="EUR">0\.00</);
  assert.match(g.xml, /<cbc:TaxExemptionReasonCode>VATEX-EU-AE</);
  for (const code of ["HUR", "MTR", "LS"]) assert.match(g.xml, new RegExp(`unitCode="${code}"`), code);
  assert.match(html, /3 328,00 euros HT, sans TVA/);
  assert.match(html, /diminue le montant HT de 166,40 euros/);
  assert.equal((NET * 0.05).toFixed(2), "166.40");
});

test("every case runs both checks on a file, and the cases are those the page lists", () => {
  assert.equal(rows.length, CASES.length);
  assert.equal(rows.length, EXPECTED.length);
  assert.equal(rows.length, CELLS.length);
  for (const r of rows) assert.ok(r.xml && r.result, r.label);
});

test("the creator refuses what the page says it refuses, and warns on none", () => {
  rows.forEach((r, i) => {
    assert.equal(key(r.refused), EXPECTED[i][0], r.label);
    assert.deepEqual(r.warned, [], r.label);
    assert.equal(CELLS[i][0].startsWith("refuse"), EXPECTED[i][0] !== "", r.label);
  });
});

test("the built-in checks give what the page says", () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.builtin.blocking].sort(), EXPECTED[i][1], r.label);
    assert.deepEqual(r.result.builtin.other, EXPECTED[i][2], r.label);
  });
});

test("the official rules, when installed, give what the page says", { skip: rows[0].result.official === null && "slimdom/fontoxpath not installed" }, () => {
  rows.forEach((r, i) => {
    assert.deepEqual([...r.result.official.blocking].sort(), EXPECTED[i][3], r.label);
    assert.deepEqual(r.result.official.other, [], r.label);
  });
});

test("each table row on the page is the measured result", () => {
  rows.forEach((r, i) => {
    const [creator, official, builtin] = CELLS[i];
    assert.ok(html.includes(`<tr><td>${r.label}</td><td>${creator}</td><td>${official}</td><td>${builtin}</td></tr>`), r.label);
    for (const id of EXPECTED[i][3]) assert.ok(official.includes(id), `${r.label}: ${id}`);
    for (const id of [...EXPECTED[i][1], ...EXPECTED[i][2].map((x) => x.split(" ")[0])]) assert.ok(builtin.includes(id), `${r.label}: ${id}`);
  });
  for (const f of ["br-ae-02", "br-ae-05", "br-ae-10", "br-cl-23", "br-co-17"]) {
    assert.ok(fs.existsSync(new URL(`./rules/fr/${f}.html`, import.meta.url)), f);
  }
});

test("the unit cases carry the abbreviation, and the creator does what the page says with it", () => {
  const unitRows = rows.filter((r) => r.label.includes(" écrit"));
  assert.equal(unitRows.length, 4);
  for (const [abbr, code] of [["h", "HUR"], ["ens", "SET"], ["forfait", "LS"]]) {
    assert.equal(suggestUnitCode(abbr), code, abbr);
    assert.ok(unitRows.some((r) => r.xml.includes(`unitCode="${abbr}"`)), abbr);
  }
  for (const [abbr, code] of [["fft", "LS"], ["m.l.", "MTR"], ["ensemble", "SET"], ["unité", "C62"]]) assert.equal(suggestUnitCode(abbr), code, abbr);
  // "u" is a unité in French and an uur in Dutch (e-factuur-bouw-medecontractant.html): asked, not guessed.
  assert.equal(suggestUnitCode("ml"), "");
  assert.equal(suggestUnitCode("u"), "");
  const ml = rows.find((r) => r.label.includes("« ml »"));
  assert.match(ml.refusedText[0].message, /MTR if it is a linear metre.*MLT if it is a millilitre/);
  assert.match(messageFr(ml.refusedText[0].message), /« ml » ambiguë : écrivez MTR s'il s'agit de mètres linéaires, MLT s'il s'agit de millilitres/);
  const [f] = inspectUnitCodes({ lines: [{ unit_code: "ml" }] });
  assert.match(f.fix, /MTR .* MLT/);
  assert.match(messageFr('Unknown unit "Eimer". Use a UN/ECE code (C62 piece, HUR hour, DAY, MON, KGM...) or hours/days/pieces.'), /Unité inconnue « Eimer »/);
  const proto = generateInvoice({ ...draft(), lines: [{ description: "x", quantity: 1, unit: "constructor", unit_price: 1, tax_percent: 20 }] }, { format: "ubl", profile: "france" });
  assert.equal(proto.ok, false);
  assert.match(proto.errors[0].message, /Unknown unit "constructor"\. Use a UN\/ECE code/);
});

test("INV-070: a reverse-charge reason with no AE anywhere is a warning; AE present, or no such words, is silent", () => {
  const line = (category, reason, code) => ({ tax_category: category, tax_percent: 0, tax_reason: reason, tax_reason_code: code });
  for (const reason of ["Autoliquidation", "Reverse charge", "Steuerschuldnerschaft des Leistungsempfängers", "§ 13b UStG", "Btw verlegd", "Inversione contabile", "Odwrotne obciążenie"]) {
    const [f] = inspectReverseChargeCategory({ lines: [line("E", reason)] });
    assert.equal(f?.rule, "INV-070", reason);
    assert.equal(f.severity, "warning");
    assert.equal(f.path, "/lines/0/tax_category");
  }
  assert.equal(inspectReverseChargeCategory({ lines: [line("O", "", "VATEX-EU-AE")] })[0].rule, "INV-070");
  assert.equal(inspectReverseChargeCategory({ lines: [{ tax_category: "E" }], tax_breakdown: [{ tax_category: "E", exemption_reason: "Autoliquidation" }] })[0].path, "/tax_breakdown/0/tax_category");
  assert.equal(inspectReverseChargeCategory({ lines: [{ tax_category: "E" }], tax_exemption_reason: "Reverse charge" })[0].path, "/tax_exemption_reason");
  assert.deepEqual(inspectReverseChargeCategory({ lines: [line("AE", "Autoliquidation"), line("E", "Autoliquidation")] }), []);
  assert.deepEqual(inspectReverseChargeCategory({ lines: [line("E", "Exonération de TVA, art. 261 du CGI")] }), []);
  assert.deepEqual(inspectReverseChargeCategory({ lines: [{ tax_category: "S", tax_percent: 20 }] }), []);
  for (const bad of [null, [], "x", { lines: "x" }, { lines: [null, 3, []] }]) assert.deepEqual(inspectReverseChargeCategory(bad), []);
});

test("INV-070 reads CII files too", async () => {
  const { preflightDocuments } = await import("./report.mjs");
  const d = draft();
  d.lines = d.lines.map((l) => ({ ...l, tax_category: "E", tax_reason_code: "" }));
  const g = generateInvoice(d, { format: "cii", profile: "france" });
  assert.ok(g.ok, JSON.stringify(g.errors));
  const rep = (await preflightDocuments([{ name: "x.xml", source: g.xml }], { profile: "france" })).reports[0];
  assert.deepEqual(rep.errors.map((e) => `${e.rule} ${e.severity}`), ["INV-070 warning"]);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  assert.equal(ld.mainEntity.length, 5);
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, no script, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /est valide|conformité garantie|garantit la conformité|100 % conforme/);
  assert.match(html, /Rien n'est encore en vente/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
});

test("linked from the French pages, the France mandate page, the error-code page, the sitemap and llms.txt", () => {
  for (const f of ["creer-facture-electronique.html", "facture-acompte-electronique.html", "france-e-invoice-mandate.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /facture-electronique-btp\.html/, f);
  }
  assert.match(read("what-does-this-e-invoice-error-code-mean.html"), /<code>INV-070<\/code>/);
});

// Red team 2026-11-30: an intra-EU supply coded K + VATEX-EU-IC whose reason text says
// "reverse charge" is not a miscoding, in UBL or CII; a bare "reverse charge" under K still warns.
test("INV-070 trusts VATEX-EU-IC in UBL and CII files", async () => {
  const { preflightDocuments } = await import("./report.mjs");
  for (const format of ["ubl", "cii"]) {
    for (const [reason, code, want] of [["Intra-community supply - reverse charge", "VATEX-EU-IC", []], ["Reverse charge", "", ["INV-070 warning"]]]) {
      // Both parties are in France here, so INV-077 (2026-12-01) also warns that a K supply
      // carries the buyer's VAT ID from the seller's own country; this test is about INV-070.
      const d = draft();
      d.lines = d.lines.map((l) => ({ ...l, tax_category: "K", tax_percent: 0, tax_reason: reason, tax_reason_code: code }));
      const g = generateInvoice(d, { format, profile: "france" });
      assert.ok(g.ok, JSON.stringify(g.errors));
      const rep = (await preflightDocuments([{ name: "x.xml", source: g.xml }], { profile: "france" })).reports[0];
      assert.deepEqual(rep.errors.map((e) => `${e.rule} ${e.severity}`).filter((r) => r !== "INV-077 warning"), want, `${format} ${reason}`);
      assert.ok(rep.errors.some((e) => e.rule === "INV-077" && e.severity === "warning" && /own country prefix \(FR\)/.test(e.message)), `${format} ${reason}`);
    }
  }
});
