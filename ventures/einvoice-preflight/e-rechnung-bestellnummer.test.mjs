// The German "Bestellnummer in der E-Rechnung" page: every measured row on it is bound to
// bestellnummer-bench.mjs, so a change to the creator or the checker that moves a result fails here
// until the page is updated. UBL and CII share one row on the page, so both must give the same result.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { bestellnummerTable, pageCells, VARIANTS } from "./bestellnummer-bench.mjs";
import { parseCiiInvoice } from "./cii.mjs";
import { checkInvoice } from "./checks.mjs";
import { generateInvoice } from "./generate.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-bestellnummer.html", import.meta.url), "utf8");
const rows = await bestellnummerTable();
const official = rows[0].official !== null;
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");
const UBL_ONLY = "nur BT-14, in UBL ohne ID";

const tr = (label) => html.match(new RegExp(`<tr><td>${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</td><td>([^<]*)</td><td>([^<]*)</td></tr>`));

test("German page with the disclaimer, the licence line and the page's own counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Schreibweisen gemessen: nur eine leere`));
  for (const f of ["leitweg-id-pruefen", "xrechnung-anzeigen", "xrechnung-erstellen", "e-rechnung-pruefen"]) {
    assert.ok(fs.existsSync(new URL(`./${f}.html`, import.meta.url)), f);
  }
});

test("no variant is refused by the creator, and UBL and CII give the same result", () => {
  assert.equal(ubl.length, VARIANTS.length);
  assert.equal(cii.length, VARIANTS.length - 1);
  assert.ok(!cii.some((r) => r.label === UBL_ONLY));
  for (const r of rows) assert.equal(r.refused, undefined, `${r.format} ${r.label}: ${r.refused}`);
  for (const c of cii) assert.deepEqual(pageCells(c)[1], pageCells(ubl.find((r) => r.label === c.label))[1], `built-in: ${c.label}`);
});

test("each row's built-in cell is the measured result", () => {
  for (const r of ubl) {
    const row = tr(r.label);
    assert.ok(row, `row missing: ${r.label}`);
    assert.equal(row[2], pageCells(r)[1], r.label);
  }
  // The page's prose: only the empty number is flagged, by INV-048.
  const flagged = ubl.filter((r) => pageCells(r)[1] !== "keine Meldung");
  assert.deepEqual(flagged.map((r) => [r.label, pageCells(r)[1]]), [["Bestellnummer leer", "abgewiesen: INV-048"]]);
});

test("the official rules, when installed, give what the page says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const c of cii) assert.deepEqual(pageCells(c), pageCells(ubl.find((r) => r.label === c.label)), `CII vs UBL: ${c.label}`);
  for (const r of ubl) assert.equal(tr(r.label)[1], pageCells(r)[0], r.label);
  // No official rule refuses any of the variants.
  assert.deepEqual(ubl.filter((r) => pageCells(r)[0] !== "keine Meldung").map((r) => r.label), []);
});

test("CII: an empty BuyerOrderReferencedDocument ID is flagged INV-048, as in UBL", () => {
  const d = JSON.parse(fs.readFileSync(new URL("./examples/draft-invoice.json", import.meta.url), "utf8"));
  const xml = generateInvoice(d, { format: "cii", profile: "xrechnung" }).xml;
  const empty = xml.replace("<ram:IssuerAssignedID>PO-77</ram:IssuerAssignedID>", "<ram:IssuerAssignedID> </ram:IssuerAssignedID>");
  assert.notEqual(empty, xml);
  const parsed = parseCiiInvoice(empty);
  assert.equal(parsed.order_reference, "");
  assert.ok(checkInvoice(parsed).some((f) => f.rule === "INV-048"));
  // No order document at all stays "no order reference", not an empty one.
  const none = parseCiiInvoice(xml.replace(/\s*<ram:BuyerOrderReferencedDocument>.*?<\/ram:BuyerOrderReferencedDocument>/, ""));
  assert.equal("order_reference" in none, false);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});
