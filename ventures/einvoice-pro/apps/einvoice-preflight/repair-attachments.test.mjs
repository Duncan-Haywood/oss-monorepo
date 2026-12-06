import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeBase64 } from "./repair-attachments.mjs";
import { repairUbl } from "./repair-ubl.mjs";
import { repairCii } from "./repair-cii.mjs";
import { parseUblInvoice } from "./ubl.mjs";
import { parseCiiInvoice } from "./cii.mjs";
import { checkInvoice } from "./checks.mjs";

const ex = (n) => readFileSync(new URL(`./examples/${n}`, import.meta.url), "utf8");
const b64 = (s) => Buffer.from(s, "latin1").toString("base64");
const PDF = b64("%PDF-1.4\n%%EOF\n");
const JPEG = b64("\xff\xd8\xff\xe0\x00\x10JFIF\x00");
const ZIP = b64("PK\u0003\u0004\u0014\u0000word/document.xml");
const attRules = (r) => r.filter((e) => ["INV-073", "INV-074"].includes(e.rule)).map((e) => `${e.rule}${e.severity === "warning" ? "w" : ""}`);

// An XRechnung UBL invoice with the given AdditionalDocumentReference blocks.
const ubl = (refs) => ex("ubl-invoice.xml").replace("<cac:AccountingSupplierParty>", `${refs}<cac:AccountingSupplierParty>`);
const uref = (id, attrs, content) => `<cac:AdditionalDocumentReference><cbc:ID>${id}</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject${attrs}>${content}</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`;
const cii = (refs) => ex("cii-invoice.xml").replace("</ram:ApplicableHeaderTradeAgreement>", `${refs}</ram:ApplicableHeaderTradeAgreement>`);

test("a file whose attachments are right comes back byte for byte", () => {
  const src = ubl(uref("Stundenzettel-KW47", ' mimeCode="application/pdf" filename="stundenzettel.pdf"', PDF));
  const r = repairUbl(src);
  assert.equal(r.xml, src);
  assert.equal(r.repaired, false);
  assert.deepEqual(attRules(r.remaining), []);
});

test("a MIME code written wrong is rewritten; a signature wins over the code", () => {
  const src = ubl(
    uref("A-1", ' mimeCode="application/PDF" filename="a.pdf"', PDF)
    + uref("A-2", ' mimeCode="image/jpg" filename="b.jpg"', JPEG)
    + uref("A-3", ' mimeCode="image/png" filename="c.png"', JPEG)
    + uref("A-4", ' filename="d.pdf"', PDF),
  );
  assert.deepEqual(attRules(checkInvoice(parseUblInvoice(src))), ["INV-073", "INV-073", "INV-074w", "INV-073"]);
  const r = repairUbl(src);
  assert.deepEqual(r.changes.map((c) => [c.path, c.from, c.to]), [
    ["/attachments/0/mime", "application/PDF", "application/pdf"],
    ["/attachments/1/mime", "image/jpg", "image/jpeg"],
    ["/attachments/2/mime", "image/png", "image/jpeg"],
    ["/attachments/3/mime", null, "application/pdf"],
  ]);
  assert.deepEqual(attRules(r.remaining), []);
  assert.ok(r.xml.includes(`<cbc:EmbeddedDocumentBinaryObject filename="d.pdf" mimeCode="application/pdf">${PDF}<`));
  assert.ok(r.before.some((e) => e.rule === "INV-073"), "before is read from the original file");
});

test("duplicate and case-only names get a suffix; a missing name comes from the reference", () => {
  const src = ubl(
    uref("Stundenzettel KW47", ' mimeCode="application/pdf" filename="zettel.pdf"', PDF)
    + uref("Stundenzettel KW48", ' mimeCode="application/pdf" filename="zettel.pdf"', PDF)
    + uref("Stundenzettel KW49", ' mimeCode="application/pdf" filename="Zettel.pdf"', PDF)
    + uref("Aufmaß/1", ' mimeCode="application/pdf"', PDF),
  );
  const r = repairUbl(src);
  assert.deepEqual(r.changes.map((c) => [c.path, c.to]), [
    ["/attachments/1/filename", "zettel-2.pdf"],
    ["/attachments/2/filename", "Zettel-3.pdf"],
    ["/attachments/3/filename", "Aufma-1.pdf"],
  ]);
  assert.deepEqual(attRules(r.remaining), []);
});

test("base64 in a near form is rewritten as plain base64; unreadable text is left and said", () => {
  const urlSafe = b64("\xff\xd8\xff\xfe>>?").replace(/\+/g, "-").replace(/\//g, "_");
  assert.equal(normalizeBase64(`data:application/pdf;base64,${PDF}`), PDF);
  assert.equal(normalizeBase64(PDF.replace(/=+$/, "")), PDF);
  assert.equal(Buffer.from(normalizeBase64(urlSafe), "base64").toString("latin1"), "\xff\xd8\xff\xfe>>?");
  assert.equal(normalizeBase64("not base64!"), null);
  const src = ubl(uref("A-1", ' mimeCode="application/pdf" filename="a.pdf"', `data:application/pdf;base64,${PDF}`) + uref("A-2", ' mimeCode="application/pdf" filename="b.pdf"', "kaputt!"));
  const r = repairUbl(src);
  assert.deepEqual(r.changes.map((c) => c.path), ["/attachments/0/content"]);
  assert.ok(r.skipped.some((s) => /"b\.pdf" is not base64/.test(s)));
  assert.deepEqual(attRules(r.remaining), ["INV-074w"]);
});

test("a ZIP container, a missing reference and a non-EN 16931 file are never guessed", () => {
  const r = repairUbl(ubl(uref("A-1", ' mimeCode="application/msword" filename="a.docx"', ZIP) + uref("", ' mimeCode="application/pdf" filename="b.pdf"', PDF)));
  assert.equal(r.repaired, false);
  assert.ok(r.skipped.some((s) => /ZIP container/.test(s)));
  assert.deepEqual(attRules(r.remaining), ["INV-073", "INV-073"]);
  const zatca = ubl(uref("QR", ' mimeCode="text/plain"', "YQ==")).replace(/<cbc:CustomizationID>[^<]*</, "<cbc:CustomizationID>reporting:1.0<");
  assert.equal(repairUbl(zatca).xml, zatca);
});

test("attachment and amount repairs land together", () => {
  const src = ex("ubl-invoice-with-defects.xml").replace(/<cac:AccountingSupplierParty>/, `${uref("A-1", ' mimeCode="image/jpg" filename="a.jpg"', JPEG)}<cac:AccountingSupplierParty>`);
  const r = repairUbl(src);
  assert.deepEqual(r.changes.map((c) => c.path), ["/attachments/0/mime", "/tax_breakdown/0/tax", "/totals/tax", "/totals/gross"]);
});

test("CII: TypeCode 916 is added in schema order, with the MIME code and a duplicate name fixed", () => {
  const src = cii(
    `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>Stundenzettel-KW47</ram:IssuerAssignedID><ram:Name>Stundenzettel</ram:Name><ram:AttachmentBinaryObject mimeCode="application/PDF" filename="s.pdf">${PDF}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument>`
    + `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>Stundenzettel-KW48</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:AttachmentBinaryObject mimeCode="application/pdf" filename="s.pdf">${PDF}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument>`
    + `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>OBJ-1</ram:IssuerAssignedID><ram:TypeCode>130</ram:TypeCode></ram:AdditionalReferencedDocument>`,
  );
  const r = repairCii(src);
  assert.deepEqual(r.changes.map((c) => [c.path, c.to]), [
    ["/attachments/0/mime", "application/pdf"],
    ["/attachments/1/filename", "s-2.pdf"],
    ["/attachments/0/type_code", "916"],
  ]);
  assert.ok(r.xml.includes("<ram:IssuerAssignedID>Stundenzettel-KW47</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>"));
  const after = parseCiiInvoice(r.xml);
  assert.deepEqual(after.attachments.map((a) => [a.type_code, a.mime, a.filename]), [["916", "application/pdf", "s.pdf"], ["916", "application/pdf", "s-2.pdf"]]);
  assert.deepEqual(attRules(r.remaining), []);
});

test("CII: a document with another TypeCode keeps it", () => {
  const src = cii(`<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>X-1</ram:IssuerAssignedID><ram:TypeCode>751</ram:TypeCode><ram:AttachmentBinaryObject mimeCode="application/pdf" filename="x.pdf">${PDF}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument>`);
  const r = repairCii(src);
  assert.equal(r.xml, src);
  assert.ok(r.skipped.some((s) => /TypeCode 751/.test(s)));
});
