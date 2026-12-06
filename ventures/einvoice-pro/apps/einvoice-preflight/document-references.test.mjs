// BT-16 despatch advice (Lieferschein), BT-15 receiving advice, BT-12 contract and BT-11 project in the
// paid edition: the creator writes them, both readers read them back, and INV-090 flags one that is
// empty, a placeholder or over 70 characters. Ported 2026-12-06 from the free edition's
// e-rechnung-lieferschein.test.mjs (commit 6de8e45a8; its page, bench and viewer stay free-only).
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { parseCiiInvoice } from "./cii.mjs";
import { parseUblInvoice } from "./ubl.mjs";
import { checkInvoice } from "./checks.mjs";
import { generateInvoice } from "./generate.mjs";

const draft = () => JSON.parse(fs.readFileSync(new URL("./examples/draft-invoice.json", import.meta.url), "utf8"));
const ALL = { despatch_reference: "LS-1001", receiving_reference: "WE-55", contract_reference: "V-2026-3", project_reference: "BV-Hafenstr-12" };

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
      } else {
        // The CII schema needs a project name beside its ID.
        assert.match(made.xml, /<ram:SpecifiedProcuringProject><ram:ID>BV-Hafenstr-12<\/ram:ID><ram:Name>Projekt<\/ram:Name>/);
      }
      const parsed = (format === "ubl" ? parseUblInvoice : parseCiiInvoice)(made.xml);
      for (const [k, v] of Object.entries(ALL)) assert.equal(parsed[k], v, `${format} ${creditNote ? "credit" : "invoice"} ${k}`);
      assert.ok(!checkInvoice(parsed).some((f) => f.rule === "INV-090"));
    }
  }
});

test("a draft without the references writes none of them", () => {
  const made = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.ok(made.ok, JSON.stringify(made.errors));
  for (const el of ["ProjectReference", "ContractDocumentReference", "ReceiptDocumentReference"]) assert.ok(!made.xml.includes(`<cac:${el}>`), el);
});

test("INV-090: empty, placeholder and over-long references; absent ones stay silent", () => {
  const ruled = (inv) => checkInvoice(inv).filter((f) => f.rule === "INV-090").map((f) => f.path);
  const parsed = parseUblInvoice(generateInvoice(draft(), { format: "ubl", profile: "xrechnung" }).xml);
  assert.deepEqual(ruled(parsed), []);
  assert.deepEqual(ruled({ ...parsed, despatch_reference: "" }), ["/despatch_reference"]);
  assert.deepEqual(ruled({ ...parsed, contract_reference: "n/a" }), ["/contract_reference"]);
  assert.deepEqual(ruled({ ...parsed, project_reference: "x".repeat(71) }), ["/project_reference"]);
  assert.deepEqual(ruled({ ...parsed, receiving_reference: "WE-55" }), []);
  const placeholder = checkInvoice({ ...parsed, contract_reference: "n/a" }).find((f) => f.rule === "INV-090");
  assert.match(placeholder.message, /not a document number/);
});

test("an empty delivery note in a file is read as empty and flagged, in UBL and CII", () => {
  const ubl = generateInvoice({ ...draft(), despatch_reference: "LS-1001" }, { format: "ubl", profile: "xrechnung" }).xml
    .replace("<cbc:ID>LS-1001</cbc:ID>", "<cbc:ID></cbc:ID>");
  const cii = generateInvoice({ ...draft(), despatch_reference: "LS-1001" }, { format: "cii", profile: "xrechnung" }).xml
    .replace("<ram:IssuerAssignedID>LS-1001</ram:IssuerAssignedID>", "<ram:IssuerAssignedID></ram:IssuerAssignedID>");
  for (const parsed of [parseUblInvoice(ubl), parseCiiInvoice(cii)]) {
    assert.equal(parsed.despatch_reference, "");
    assert.ok(checkInvoice(parsed).some((f) => f.rule === "INV-090" && f.path === "/despatch_reference"));
  }
});

test("the paid creator page has the BT-12 and BT-11 fields the form reads", () => {
  const html = fs.readFileSync(new URL("./create.html", import.meta.url), "utf8");
  for (const id of ["despatch_reference", "contract_reference", "project_reference"]) assert.match(html, new RegExp(`<input id="${id}">`));
  const codes = fs.readFileSync(new URL("./what-does-this-e-invoice-error-code-mean.html", import.meta.url), "utf8");
  assert.match(codes, /<tr><td><code>INV-090<\/code><\/td>/);
});
