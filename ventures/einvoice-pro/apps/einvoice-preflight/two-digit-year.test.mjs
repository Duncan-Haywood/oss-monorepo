// A two-digit year typed into a date box (Chrome keeps "26" as 0026) must be refused, not
// written into an invoice. Before this, the invoice creator (create.html -> generateInvoice)
// accepted an issue, due, delivery or period date of 0026-05-01 and wrote
// <cbc:IssueDate>0026-05-01</cbc:IssueDate>, and the India IRN tool hashed the financial year
// as "26-27" (red team 2026-11-29, the open 2026-11-28 sweep carried into bet #3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateInvoice } from "./generate.mjs";
import { financialYear } from "./india.mjs";
import { normaliseDate } from "./pro/fixes.mjs";

const typos = ["0026-05-01", "0002-05-01", "0202-05-01", "1026-05-01"];

const draft = (over) => ({
  document_type: "invoice", number: "INV-1", issue_date: "2026-05-01", currency: "EUR",
  seller: { name: "Seller GmbH", street: "Hauptstr. 1", city: "Berlin", postcode: "10115", country: "DE", vat_id: "DE123456789" },
  buyer: { name: "Buyer SARL", street: "1 rue X", city: "Paris", postcode: "75001", country: "FR", vat_id: "FR12345678901" },
  lines: [{ description: "Work", quantity: "1", unit_price: "100", vat_category: "S", vat_rate: "19" }],
  ...over,
});
const paths = (r) => r.errors.map((e) => e.path);

test("the invoice creator refuses a year before 1900 in every date field", () => {
  for (const t of typos) {
    assert.ok(paths(generateInvoice(draft({ issue_date: t }), { format: "ubl", profile: "en16931" })).includes("issue_date"), `issue ${t}`);
    assert.ok(paths(generateInvoice(draft({ due_date: t }), { format: "ubl", profile: "en16931" })).includes("due_date"), `due ${t}`);
    assert.ok(paths(generateInvoice(draft({ delivery_date: t }), { format: "ubl", profile: "en16931" })).includes("delivery_date"), `delivery ${t}`);
    assert.ok(paths(generateInvoice(draft({ period: { start: t, end: "2026-05-31" } }), { format: "ubl", profile: "en16931" })).includes("period"), `period ${t}`);
  }
  for (const ok of ["2026-05-01", "1999-12-31"]) {
    assert.ok(!paths(generateInvoice(draft({ issue_date: ok, due_date: "2027-01-01" }), { format: "ubl", profile: "en16931" })).includes("issue_date"), ok);
  }
});

test("the India financial year refuses a two-digit year instead of hashing '26-27'", () => {
  for (const t of typos) assert.equal(financialYear(t), null, t);
  assert.equal(financialYear("2026-05-01"), "2026-27");
  assert.equal(financialYear("1999-12-31"), "1999-00");
});

test("the date-format fix never writes a year before 1900", () => {
  for (const t of [...typos, "01.05.0026", "05/13/0026"]) assert.equal(normaliseDate(t, "iso").ok, false, t);
  assert.deepEqual(normaliseDate("01.05.2026", "iso"), { ok: true, value: "2026-05-01" });
});
