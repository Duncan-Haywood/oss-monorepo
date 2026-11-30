import assert from "node:assert/strict";
import test from "node:test";
import { ALLOWED_MIME, base64Head, inspectAttachments } from "./attachments.mjs";
import { parseUblInvoice as parseUbl } from "./ubl.mjs";
import fs from "node:fs";

// The paid edition has no benches: the same stand-ins as the free edition's anhang-bench.mjs.
const PDF = Buffer.from("%PDF-1.4\n%%EOF\n", "latin1").toString("base64");
const ZIP = Buffer.from("PK\u0003\u0004\u0014\u0000word/document.xml", "latin1").toString("base64");
import { parseCiiInvoice as parseCii } from "./cii.mjs";

const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
const doc = (o = {}) => ({ syntax: "ubl", id: "A-1", embedded: true, mime: "application/pdf", filename: "a.pdf", content: PDF, ...o });
const run = (attachments, specification_id = XR) => inspectAttachments({ specification_id, attachments });
const rules = (f) => f.map((x) => `${x.rule}${x.severity === "warning" ? "w" : ""}`);

test("base64Head reads the first bytes and refuses text that is not base64", () => {
  assert.deepEqual(base64Head(PDF, 4), [0x25, 0x50, 0x44, 0x46]);
  assert.deepEqual(base64Head(`${PDF.slice(0, 8)}\n  ${PDF.slice(8)}`, 4), [0x25, 0x50, 0x44, 0x46]); // whitespace is allowed
  assert.equal(base64Head("abc!"), null);
  assert.equal(base64Head("abc"), null);
  assert.equal(base64Head(""), null);
});

test("a correct PDF, CSV and spreadsheet pass; a link without a file passes", () => {
  assert.deepEqual(run([doc(), doc({ id: "A-2", filename: "b.xlsx", mime: ALLOWED_MIME[4], content: ZIP }), doc({ id: "A-3", filename: "c.csv", mime: "text/csv", content: "YQ==" })]), []);
  assert.deepEqual(run([{ syntax: "ubl", id: "L-1", uri: "https://x.example/a.pdf", embedded: false }]), []);
});

test("INV-073 for each refusal the official rules make", () => {
  assert.deepEqual(rules(run([doc({ mime: "image/jpg" })])), ["INV-073"]);
  assert.match(run([doc({ mime: "image/jpg" })])[0].message, /image\/jpeg/);
  assert.match(run([doc({ mime: "application/PDF" })])[0].message, /lower case/);
  assert.deepEqual(rules(run([doc({ mime: null })])), ["INV-073"]);
  assert.deepEqual(rules(run([doc({ filename: null })])), ["INV-073"]);
  assert.deepEqual(rules(run([doc({ id: "" })])), ["INV-073"]);
  assert.deepEqual(rules(run([{ syntax: "ubl", id: "", uri: "https://x.example", embedded: false }])), ["INV-073"]);
  assert.deepEqual(rules(run([doc(), doc({ id: "A-2" })])), ["INV-073"]);
});

test("a repeated file name outside XRechnung, or one differing only in case, is a warning", () => {
  assert.deepEqual(rules(run([doc(), doc({ id: "A-2" })], "urn:cen.eu:en16931:2017")), ["INV-074w"]);
  assert.deepEqual(rules(run([doc(), doc({ id: "A-2", filename: "A.pdf" })])), ["INV-074w"]);
});

test("INV-074 for content no official rule opens", () => {
  assert.deepEqual(rules(run([doc({ content: "not base64!" })])), ["INV-074w"]);
  const mismatch = run([doc({ content: ZIP })]);
  assert.deepEqual(rules(mismatch), ["INV-074w"]);
  assert.match(mismatch[0].message, /ZIP container/);
  assert.deepEqual(rules(run([doc({ syntax: "cii", type_code: "" })])), ["INV-074w"]);
  assert.deepEqual(run([doc({ syntax: "cii", type_code: "916" })]), []);
});

test("not applied outside EN 16931, and the MIME list not applied to an extension", () => {
  assert.deepEqual(run([doc({ mime: "text/plain", filename: "qr", content: "YQ==" })], "reporting:1.0"), []); // ZATCA's QR
  assert.deepEqual(run([doc({ mime: "application/xml", filename: "a.xml", content: "PGEvPg==" })], "urn:cen.eu:en16931:2017#conformant#urn:xeinkauf.de:kosit:extension:xrechnung_3.0"), []);
  assert.deepEqual(rules(run([doc({ mime: "application/xml", filename: "a.xml", content: "PGEvPg==" })])), ["INV-073"]);
  assert.deepEqual(inspectAttachments({ specification_id: XR }), []);
});

test("the CII reader keeps BG-24 and skips the tender (50) and invoiced-object (130) references", () => {
  const xml = fs.readFileSync(new URL("./examples/cii-invoice.xml", import.meta.url), "utf8").replace("</ram:ApplicableHeaderTradeAgreement>",
    `<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>Stundenzettel-KW47</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>Stundenzettel</ram:Name><ram:AttachmentBinaryObject mimeCode="application/pdf" filename="stundenzettel-kw47.pdf">${PDF}</ram:AttachmentBinaryObject></ram:AdditionalReferencedDocument><ram:AdditionalReferencedDocument><ram:IssuerAssignedID>OBJ-1</ram:IssuerAssignedID><ram:TypeCode>130</ram:TypeCode></ram:AdditionalReferencedDocument></ram:ApplicableHeaderTradeAgreement>`);
  const inv = parseCii(xml);
  assert.deepEqual(inv.attachments, [{ syntax: "cii", id: "Stundenzettel-KW47", type_code: "916", uri: "", embedded: true, mime: "application/pdf", filename: "stundenzettel-kw47.pdf", content: PDF }]);
});

test("the UBL reader keeps AdditionalDocumentReference and skips DocumentTypeCode 130", async () => {
  const dir = new URL("./examples/", import.meta.url);
  const name = fs.readdirSync(dir).find((f) => f.endsWith(".xml") && /<Invoice\b/.test(fs.readFileSync(new URL(f, dir), "utf8")) && fs.readFileSync(new URL(f, dir), "utf8").includes("<cac:AccountingSupplierParty>"));
  let xml = fs.readFileSync(new URL(name, dir), "utf8");
  const refs = `<cac:AdditionalDocumentReference><cbc:ID>OBJ-1</cbc:ID><cbc:DocumentTypeCode>130</cbc:DocumentTypeCode></cac:AdditionalDocumentReference><cac:AdditionalDocumentReference><cbc:ID>Aufmass-1</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="text/csv" filename="aufmass.csv">YQ==</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`;
  xml = xml.replace("<cac:AccountingSupplierParty>", `${refs}<cac:AccountingSupplierParty>`);
  const inv = parseUbl(xml);
  assert.deepEqual(inv.attachments.filter((a) => a.id !== "OBJ-1" && a.id === "Aufmass-1"), [{ syntax: "ubl", id: "Aufmass-1", uri: "", embedded: true, mime: "text/csv", filename: "aufmass.csv", content: "YQ==" }]);
  assert.ok(!inv.attachments.some((a) => a.id === "OBJ-1"));
});
