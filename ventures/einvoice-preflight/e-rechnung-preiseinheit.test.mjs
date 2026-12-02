// The German "Preiseinheit in der E-Rechnung" page: every measured row on it is bound to
// preiseinheit-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. UBL and CII share one row on the page, so both must give the same result.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { pageCells, preiseinheitTable, VARIANTS } from "./preiseinheit-bench.mjs";
import { inspectBaseQuantity } from "./units.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-preiseinheit.html", import.meta.url), "utf8");
const rows = await preiseinheitTable();
const official = rows[0].official !== null;
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");

/** label -> the row as the page shows it (official cell, built-in cell). */
const tr = (label) => html.match(new RegExp(`<tr><td>${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</td><td>([^<]*)</td><td>([^<]*)</td></tr>`));

test("German page with the disclaimer, the licence line and the page's own counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Schreibweisen gemessen, die offiziellen Regeln`));
  for (const f of ["br-co-10", "br-s-08", "br-27", "br-cl-23", "e-rechnung-rabatt", "e-rechnung-handwerker"]) {
    const path = f.startsWith("br-") ? `rules/de/${f}.html` : `${f}.html`;
    assert.ok(fs.existsSync(new URL(`./${path}`, import.meta.url)), path);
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
  // The page's prose: the three correct forms pass, every wrong one gets a finding or a hint.
  ubl.forEach((r, i) => assert.equal(pageCells(r)[1] === "keine Meldung", i < 3, r.label));
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  ubl.forEach((r, i) => {
    assert.deepEqual(pageCells(cii[i]), pageCells(r), `CII vs UBL: ${r.label}`);
    assert.equal(tr(r.label)[1], pageCells(r)[0], r.label);
  });
  // Only the forgotten base quantity in the line net trips an official rule, and only in the sums.
  const refused = ubl.filter((r) => pageCells(r)[0] !== "keine Meldung");
  assert.deepEqual(refused.map((r) => r.label), ["Positionsbetrag ohne Basismenge gerechnet (5000,00)"]);
});

test("INV-081: a stray base quantity and a base unit unlike the quantity's, as warnings", () => {
  const line = { quantity: 400, unit_price: 0.125, price_base_quantity: 100, net: 50, unit_code: "C62", base_quantity_unit: "C62" };
  const [f] = inspectBaseQuantity({ lines: [line] });
  assert.equal(f.rule, "INV-081");
  assert.equal(f.severity, "warning");
  assert.match(f.message, /0\.50/);
  // Read with the base quantity, nothing to say; a base of 1 or none is the plain reading.
  assert.deepEqual(inspectBaseQuantity({ lines: [{ ...line, unit_price: 12.5 }] }), []);
  assert.deepEqual(inspectBaseQuantity({ lines: [{ ...line, price_base_quantity: 1 }] }), []);
  assert.deepEqual(inspectBaseQuantity({ lines: [{ ...line, price_base_quantity: undefined }] }), []);
  const units = inspectBaseQuantity({ lines: [{ ...line, unit_price: 12.5, base_quantity_unit: "KGM" }] });
  assert.equal(units.length, 1);
  assert.match(units[0].message, /KGM/);
  assert.deepEqual(inspectBaseQuantity({ lines: null }), []);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});
