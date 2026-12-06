// The German "Lieferadresse in der E-Rechnung" page: every measured row on it is bound to
// lieferadresse-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. UBL and CII share one row on the page, so both must give the same result.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { lieferadresseTable, pageCells, VARIANTS } from "./lieferadresse-bench.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-lieferadresse.html", import.meta.url), "utf8");
const rows = await lieferadresseTable();
const official = rows[0].official !== null;
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");

const tr = (label) => html.match(new RegExp(`<tr><td>${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</td><td>([^<]*)</td><td>([^<]*)</td></tr>`));

test("German page with the disclaimer, the licence line and the page's own counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Schreibweisen gemessen: sechs weisen`));
  for (const f of ["br-de-10", "br-de-11", "br-cl-14", "e-rechnung-leistungsdatum", "e-rechnung-handwerker", "e-rechnung-steuerfrei", "xrechnung-erstellen"]) {
    const path = f.startsWith("br-") ? `rules/de/${f}.html` : `${f}.html`;
    assert.ok(fs.existsSync(new URL(`./${path}`, import.meta.url)), path);
    assert.ok(html.includes(`href="${path}"`), path);
  }
});

test("no variant is refused by the creator, and UBL and CII give the same result", () => {
  assert.equal(ubl.length, VARIANTS.length);
  for (const r of rows) assert.equal(r.refused, undefined, `${r.format} ${r.label}: ${r.refused}`);
  ubl.forEach((r, i) => assert.deepEqual(pageCells(cii[i])[1], pageCells(r)[1], `built-in: ${r.label}`));
});

test("each row's built-in cell is the measured result", () => {
  for (const r of ubl) {
    const row = tr(r.label);
    assert.ok(row, `row missing: ${r.label}`);
    assert.equal(row[2], pageCells(r)[1], r.label);
  }
  // The page's prose: five address mistakes get XR-017 or XR-018; the GLN scheme is left to the official rules.
  const flagged = ubl.filter((r) => pageCells(r)[1] !== "keine Meldung").map((r) => r.label);
  assert.equal(flagged.length, 5);
  assert.ok(!flagged.some((l) => l.startsWith("GLN")));
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  ubl.forEach((r, i) => {
    assert.deepEqual(pageCells(cii[i]), pageCells(r), `CII vs UBL: ${r.label}`);
    assert.equal(tr(r.label)[1], pageCells(r)[0], r.label);
  });
  // Six wrong forms refused; the four correct forms, the free-text note and the site as buyer address pass.
  const refused = ubl.filter((r) => pageCells(r)[0] !== "keine Meldung" || pageCells(r)[1] !== "keine Meldung");
  assert.equal(refused.length, 6);
  for (const label of ["nur als Freitext in der Bemerkung", "Baustelle statt Käufer als Rechnungsadresse"]) {
    assert.deepEqual(pageCells(ubl.find((r) => r.label === label)), ["keine Meldung", "keine Meldung"], label);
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
