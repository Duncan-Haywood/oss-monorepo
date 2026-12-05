// The paid pipeline's BMF kind of error on a German (XRechnung) file: the field the accountant's
// batch sorts by. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import test from "node:test";
import { generateInvoice } from "../generate.mjs";
import { readFileSync } from "node:fs";
import { bmfKind, checkInvoice } from "./check.mjs";

const draft = JSON.parse(readFileSync(new URL("../examples/draft-invoice.json", import.meta.url), "utf8"));
const xml = generateInvoice(draft, { format: "cii", profile: "xrechnung" }).xml;

test("a clean XRechnung is ok; only German files carry the field", async () => {
  const de = await checkInvoice({ name: "r.xml", source: xml }, { profile: "xrechnung" });
  assert.deepEqual(de.bmf, { kind: "ok", items: [] });
  const plain = await checkInvoice({ name: "r.xml", source: xml }, { profile: "" });
  assert.equal(plain.bmf, undefined);
});

test("no buyer reference is unbeachtlich, no seller VAT ID touches § 14 Abs. 4 Nr. 2", async () => {
  const noBt10 = xml.replace(/\s*<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/, "");
  assert.deepEqual((await checkInvoice({ name: "r.xml", source: noBt10 }, { profile: "xrechnung" })).bmf, { kind: "unbeachtlich", items: [] });
  const noVat = xml.replace(/\s*<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">[^<]*<\/ram:ID><\/ram:SpecifiedTaxRegistration>/, "");
  assert.notEqual(noVat, xml);
  const r = await checkInvoice({ name: "r.xml", source: noVat }, { profile: "xrechnung" });
  assert.equal(r.bmf.kind, "pflichtangabe");
  assert.ok(r.bmf.items.includes(2));
});

test("a file that cannot be read is a format error", () => {
  assert.deepEqual(bmfKind({ findings: [], readErrors: ["The file ends before the XML is complete"] }), { kind: "format", items: [] });
});
