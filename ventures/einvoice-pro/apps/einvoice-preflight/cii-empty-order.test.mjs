// The CII reader keeps a present but empty purchase order reference (BT-13) as "", so INV-048
// flags it as the UBL reader already did; found by the free edition's bestellnummer-bench.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { parseCiiInvoice } from "./cii.mjs";
import { checkInvoice } from "./checks.mjs";
import { generateInvoice } from "./generate.mjs";

test("CII: an empty BuyerOrderReferencedDocument ID is flagged INV-048, a missing one is not", () => {
  const d = JSON.parse(fs.readFileSync(new URL("./examples/draft-invoice.json", import.meta.url), "utf8"));
  const xml = generateInvoice(d, { format: "cii", profile: "xrechnung" }).xml;
  const empty = xml.replace(/<ram:IssuerAssignedID>PO-77<\/ram:IssuerAssignedID>/, "<ram:IssuerAssignedID></ram:IssuerAssignedID>");
  assert.notEqual(empty, xml);
  const parsed = parseCiiInvoice(empty);
  assert.equal(parsed.order_reference, "");
  assert.ok(checkInvoice(parsed).some((f) => f.rule === "INV-048"));
  const none = parseCiiInvoice(xml.replace(/\s*<ram:BuyerOrderReferencedDocument>.*?<\/ram:BuyerOrderReferencedDocument>/, ""));
  assert.equal("order_reference" in none, false);
  assert.ok(!checkInvoice(parseCiiInvoice(xml)).some((f) => f.rule === "INV-048"));
});
