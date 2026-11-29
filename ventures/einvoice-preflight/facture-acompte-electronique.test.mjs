// The French "Facture d'acompte électronique" page: every measured cell on it is bound to
// facture-acompte-bench.mjs, so a creator or checker change that moves a result fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CODE_CASES, DEPOSIT, FINAL_CASES, codeTable, finalTable, frDraft, refusal } from "./facture-acompte-bench.mjs";
import { generateInvoice } from "./generate.mjs";
import { inspectFrenchProfile } from "./profile.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("facture-acompte-electronique.html");
const codes = await codeTable();
const finals = await finalTable();
const official = codes[0].result.official !== null;

const cell = (c) => {
  if (c.blocking.length) return `rejetée : ${c.blocking.map((r) => r.replace(/_BT-\d+$/, "")).join(", ")}`;
  if (c.other.length) return `avertissement ${c.other.join(", ")}`;
  return "aucun message";
};
const builtinCell = (c) => (c.blocking.length ? `erreur ${c.blocking.join(", ")}` : "aucun message");
const tds = (row) => [...row.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
const fr = (s) => Number(s).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[  ]/g, " ");
const row = (attr) => html.match(new RegExp(`<tr ${attr}>(.*?)</tr>`))[1];

test("French page with the disclaimer, the licence line and no script", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<strong>Sans garantie \(no warranty\)\.<\/strong>/);
  assert.match(html, /not legal, tax, financial, or accounting advice/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
  assert.doesNotMatch(html, /[€$]\s?\d/);
});

test("the code table is the measured result", () => {
  for (const code of ["380", "386", "326", "875", "877"]) {
    const [, ubl, cii, creator] = tds(row(`data-code="${code}"`));
    const mine = codes.filter((r) => r.code === code && r.profile === "france" && r.format !== "pdf");
    assert.equal(mine.length, 2, code);
    const [u, c] = mine;
    if (official) {
      assert.equal(ubl, cell(u.result.official), u.label);
      assert.equal(cii, cell(c.result.official), c.label);
    }
    assert.equal(creator === "écrit le fichier", u.refused === null, code);
    // The built-in checks now agree with BR-FR-04 (FR-010), both ways.
    assert.deepEqual(u.result.builtin.blocking, u.refused ? ["FR-010"] : [], u.label);
    assert.deepEqual(c.result.builtin.blocking, c.refused ? ["FR-010"] : [], c.label);
  }
  const pdf = codes.find((r) => r.format === "pdf");
  if (official) assert.equal(cell(pdf.result.official), "aucun message");
  assert.equal(codes.length, CODE_CASES.length);
});

test("386 to a German buyer: official warnings, and our XR-007 is stricter (as the page says)", () => {
  const xr = codes.find((r) => r.profile === "xrechnung");
  const pe = codes.find((r) => r.profile === "peppol");
  if (official) {
    assert.deepEqual(xr.result.official, { blocking: [], other: ["BR-DE-17 (warning)"] });
    assert.deepEqual(pe.result.official, { blocking: [], other: ["DE-R-017 (warning)"] });
  }
  assert.deepEqual(xr.result.builtin.blocking, ["XR-007"]);
  assert.deepEqual(xr.warnings, ["type_code"]);
  assert.match(html, /XR-007 de cet outil est ici plus strict/);
});

test("the final-invoice table is the measured result", () => {
  assert.equal(finals.length, FINAL_CASES.length);
  finals.forEach((r, i) => {
    if (r.format === "pdf") {
      if (official) assert.equal(cell(r.result.official), "aucun message");
      assert.deepEqual(r.result.builtin.blocking, []);
      return;
    }
    const [, vat, prepaid, due, off, mine] = tds(row(`data-final="${i}"`));
    assert.equal(vat, fr(r.vat), r.label);
    assert.equal(prepaid, fr(r.prepaid), r.label);
    assert.equal(due, fr(r.due), r.label);
    if (official) assert.equal(off, cell(r.result.official), r.label);
    assert.equal(mine.replace(" (le créateur avertit)", ""), builtinCell(r.result.builtin), r.label);
    assert.equal(mine.includes("le créateur avertit"), r.warnings.length > 0, r.label);
  });
  assert.equal(DEPOSIT.gross, 4320);
  assert.equal(finals[0].due, "10080.00");
  assert.equal(finals[3].due, "10080.00");
});

test("the creator: 386 written, German codes refused under France with the fix", () => {
  const dep = generateInvoice(frDraft("deposit"), { format: "cii", profile: "france" });
  assert.ok(dep.ok);
  assert.match(dep.xml, /<ram:TypeCode>386<\/ram:TypeCode>/);
  for (const code of ["326", "875", "876", "877"]) assert.match(refusal(Object.assign(frDraft("final"), { type_code: code })), /BR-FR-04.*386/, code);
  // Outside the France profile, 875 is still written (abschlagsrechnung-e-rechnung.html).
  const d = JSON.parse(read("examples/draft-invoice.json"));
  assert.ok(generateInvoice({ ...d, type_code: "875" }, { format: "ubl" }).ok);
  assert.ok(generateInvoice({ ...d, type_code: "386" }, { format: "ubl", profile: "peppol" }).ok);
  const both = generateInvoice(Object.assign(frDraft("deposit"), { prepaid: 100 }), { format: "ubl", profile: "france" });
  assert.ok(both.warnings.some((w) => w.path === "prepaid"));
});

test("FR-010 mirrors BR-FR-04's list", () => {
  const ids = (code) => inspectFrenchProfile({ document_code: code, supplier: {}, customer: {} }).map((f) => f.rule).filter((r) => r === "FR-010");
  for (const ok of ["380", "381", "384", "386", "389", "393", "500", "501", "502", "503", "261", "262", "396", "471", "472", "473"]) assert.deepEqual(ids(ok), [], ok);
  for (const bad of ["326", "875", "876", "877", "383", "751"]) assert.deepEqual(ids(bad), ["FR-010"], bad);
});

test("FAQPage schema matches the visible questions", () => {
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.mainEntity.length, 4);
  for (const q of schema.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});

test("the French form offers 386, and the page is linked, in the sitemap and llms.txt", () => {
  assert.match(read("creer-facture-electronique.html"), /<option value="386">Facture d'acompte \(386\)<\/option>/);
  for (const f of ["creer-facture-electronique.html", "verifier-facture-electronique.html", "france-e-invoice-mandate.html", "llms.txt"]) {
    assert.match(read(f), /facture-acompte-electronique\.html/, f);
  }
  assert.match(read("sitemap.xml"), /<loc>[^<]*facture-acompte-electronique\.html<\/loc>/);
});
