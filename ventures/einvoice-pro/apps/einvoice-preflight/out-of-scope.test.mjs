// INV-076 in the paid edition (ported 2026-12-02 with the free checker's debours-bench.mjs
// finding): category O beside another VAT category (BR-O-11, BR-O-12), or with the seller's or
// buyer's VAT number (BR-O-02).
import assert from "node:assert/strict";
import test from "node:test";
import { inspectOutOfScopeCategory } from "./tax.mjs";
import { checkInvoice } from "./checks.mjs";

test("INV-076 flags O beside S and O with a VAT number, and leaves O alone without one", () => {
  const mixed = inspectOutOfScopeCategory({ supplier: { vat_id: "FR44111111118" }, lines: [{ tax_category: "S" }, { tax_category: "O" }] });
  assert.deepEqual(mixed.map((f) => f.path), ["/lines/1/tax_category", "/supplier/vat_id"]);
  assert.deepEqual(inspectOutOfScopeCategory({ supplier: {}, customer: {}, lines: [{ tax_category: "O" }] }), []);
  assert.deepEqual(inspectOutOfScopeCategory({ lines: [{ tax_category: "E" }, { tax_category: "S" }] }), []);
});

test("checkInvoice reports INV-076 for a débours line coded O beside fees", () => {
  const out = checkInvoice({
    supplier: { vat_id: "FR44111111118" },
    lines: [
      { description: "Honoraires", quantity: 1, unit_price: 950, tax_category: "S", tax_percent: 20 },
      { description: "Frais de greffe", quantity: 1, unit_price: 45.59, tax_category: "O", tax_percent: 0, tax_reason: "Débours" },
    ],
  });
  assert.match(JSON.stringify(out), /INV-076/);
});
