// The German "Lieferschein in der E-Rechnung" page: every measured row on it is bound to
// lieferschein-bench.mjs, so a change to the creator, the readers or the checker that moves a result
// fails here until the page is updated. The page has one official column per syntax and one
// built-in column, so the built-in result must be the same in UBL and CII.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { lieferscheinTable, pageCells, VARIANTS } from "./lieferschein-bench.mjs";
import { parseCiiInvoice } from "./cii.mjs";
import { parseUblInvoice } from "./ubl.mjs";
import { checkInvoice } from "./checks.mjs";
import { generateInvoice } from "./generate.mjs";
import { renderInvoiceHtml as renderInvoice } from "./viewer.mjs";
import { draftFor } from "./create-examples-de.mjs";

const html = fs.readFileSync(new URL("./e-rechnung-lieferschein.html", import.meta.url), "utf8");
const rows = await lieferscheinTable();
const official = rows[0].official !== null;
const ubl = rows.filter((r) => r.format === "ubl");
const cii = rows.filter((r) => r.format === "cii");
const UBL_ONLY = "Gutschrift: Projekt als ProjectReference";
const draft = () => JSON.parse(fs.readFileSync(new URL("./examples/draft-invoice.json", import.meta.url), "utf8"));
const ALL = { despatch_reference: "LS-1001", receiving_reference: "WE-55", contract_reference: "V-2026-3", project_reference: "BV-Hafenstr-12" };

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tr = (label) => html.match(new RegExp(`<tr><td>${esc(label)}</td><td>([^<]*)</td><td>([^<]*)</td><td>([^<]*)</td></tr>`));

test("German page with the disclaimer, the licence line, links that exist and the page's own counts", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, new RegExp(`Wir haben ${VARIANTS.length} Schreibweisen gemessen`));
  assert.match(html, new RegExp(`${VARIANTS.length} Schreibweisen gemessen; eine leere Lieferscheinnummer`));
  for (const [, f] of html.matchAll(/href="([a-z0-9-]+\.html)"/g)) assert.ok(fs.existsSync(new URL(`./${f}`, import.meta.url)), f);
  assert.equal(html.match(/<tbody>.*?<\/tbody>/s)[0].match(/<tr>/g).length, VARIANTS.length);
});

test("no variant is refused by the creator, and the built-in result is the same in UBL and CII", () => {
  assert.equal(ubl.length, VARIANTS.length);
  assert.equal(cii.length, VARIANTS.length - 1);
  assert.ok(!cii.some((r) => r.label === UBL_ONLY));
  for (const r of rows) assert.equal(r.refused, undefined, `${r.format} ${r.label}: ${r.refused}`);
  for (const c of cii) assert.deepEqual(pageCells(c)[1], pageCells(ubl.find((r) => r.label === c.label))[1], `built-in: ${c.label}`);
});

test("each row's built-in cell is the measured result; only the empty number is flagged, by INV-090", () => {
  for (const r of ubl) {
    const row = tr(r.label);
    assert.ok(row, `row missing: ${r.label}`);
    assert.equal(row[3], pageCells(r)[1], r.label);
  }
  assert.equal(tr(UBL_ONLY)[2], "–");
  const flagged = ubl.filter((r) => pageCells(r)[1] !== "keine Meldung");
  assert.deepEqual(flagged.map((r) => [r.label, pageCells(r)[1]]), [["Lieferscheinnummer leer", "abgewiesen: INV-090"]]);
});

test("the official rules, when installed, give what the page says, per syntax", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of ubl) assert.equal(tr(r.label)[1], pageCells(r)[0], `UBL ${r.label}`);
  for (const r of cii) assert.equal(tr(r.label)[2], pageCells(r)[0], `CII ${r.label}`);
  // The prose: UBL-SR-03 is the only official rejection; the line-level number only warns.
  const rejected = rows.filter((r) => pageCells(r)[0].startsWith("abgewiesen"));
  assert.deepEqual(rejected.map((r) => [r.format, r.label, pageCells(r)[0]]), [["ubl", "zwei Lieferscheine in einer Rechnung", "abgewiesen: UBL-SR-03"]]);
});

test("the creator writes BT-16, BT-15, BT-12 and BT-11 and both readers read them back, invoice and credit note", () => {
  for (const format of ["ubl", "cii"]) {
    for (const creditNote of [false, true]) {
      const d = { ...draft(), ...ALL };
      if (creditNote) Object.assign(d, { document_type: "credit_note", original_invoice: "RE-2026-000", original_invoice_date: "2026-10-01" });
      const made = generateInvoice(d, { format, profile: "xrechnung" });
      assert.ok(made.ok, JSON.stringify(made.errors));
      if (format === "ubl") {
        // A UBL credit note has no ProjectReference: BT-11 is a document reference typed 50.
        assert.equal(made.xml.includes("<cac:ProjectReference>"), !creditNote);
        assert.equal(made.xml.includes("<cbc:DocumentTypeCode>50</cbc:DocumentTypeCode>"), creditNote);
      }
      const parsed = (format === "ubl" ? parseUblInvoice : parseCiiInvoice)(made.xml);
      for (const [k, v] of Object.entries(ALL)) assert.equal(parsed[k], v, `${format} ${creditNote ? "credit" : "invoice"} ${k}`);
      assert.ok(!checkInvoice(parsed).some((f) => f.rule === "INV-090"));
    }
  }
});

test("INV-090: empty, placeholder and over-long references; absent ones stay silent", () => {
  const ruled = (inv) => checkInvoice(inv).filter((f) => f.rule === "INV-090").map((f) => f.path);
  const parsed = parseUblInvoice(generateInvoice(draft(), { format: "ubl", profile: "xrechnung" }).xml);
  assert.deepEqual(ruled(parsed), []);
  assert.deepEqual(ruled({ ...parsed, despatch_reference: "" }), ["/despatch_reference"]);
  assert.deepEqual(ruled({ ...parsed, contract_reference: "n/a" }), ["/contract_reference"]);
  assert.deepEqual(ruled({ ...parsed, project_reference: "x".repeat(71) }), ["/project_reference"]);
  assert.deepEqual(ruled({ ...parsed, receiving_reference: "WE-55" }), []);
});

test("the viewer shows the four references in German and French", () => {
  const parsed = parseCiiInvoice(generateInvoice({ ...draft(), ...ALL }, { format: "cii", profile: "xrechnung" }).xml);
  const de = renderInvoice(parsed, { lang: "de" });
  for (const [label, v] of [["Lieferschein", "LS-1001"], ["Wareneingang", "WE-55"], ["Vertrag", "V-2026-3"], ["Projekt", "BV-Hafenstr-12"]]) {
    assert.ok(de.includes(`<dt>${label}</dt><dd>${v}</dd>`), label);
  }
  assert.ok(renderInvoice(parsed, { lang: "fr" }).includes("<dt>Bon de livraison</dt><dd>LS-1001</dd>"));
});

test("the § 13b example puts the Bauvorhaben in BT-11, not in the order number", () => {
  const d = draftFor("bauleistung", "2026-12-06");
  assert.equal(d.order_reference, "");
  assert.equal(d.project_reference, "Bauvorhaben Hafenstraße 8");
  const made = generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  assert.ok(made.ok, JSON.stringify(made.errors));
  assert.match(made.xml, /<cac:ProjectReference><cbc:ID>Bauvorhaben Hafenstraße 8<\/cbc:ID><\/cac:ProjectReference>/);
  assert.doesNotMatch(made.xml, /<cac:OrderReference>/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});
