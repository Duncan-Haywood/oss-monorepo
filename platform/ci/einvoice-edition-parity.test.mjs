// The paid edition grew from ventures/einvoice-preflight (LICENSE, point 1) and
// both still ship checks.mjs. On 2026-11-30 a red-team run found INV-004
// accepting "E1R" in both copies: a core-check fix must land in each. This test
// feeds both editions the same header and arithmetic defects and asserts they
// report the same core rules, so a fix made in one copy alone fails CI.
// It lives in platform/ci because each edition's own workflow checks out only
// its directory; unwired_checks.py runs this suite on every pull request.
// It compares only rules both editions define the same way; the paid edition's
// own additions (XRechnung third-party payments, the German profile, the
// pre-1900 year warning) are outside these inputs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkInvoice as paid } from "../../ventures/einvoice-pro/apps/einvoice-preflight/checks.mjs";
import { checkInvoice as free } from "../../ventures/einvoice-preflight/checks.mjs";

const VALID = {
  invoice_number: "INV-1",
  issue_date: "2026-08-24",
  currency: "EUR",
  supplier: { id: "S1", name: "Supplier" },
  customer: { id: "C1", name: "Customer" },
  lines: [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 200 }],
  totals: { net: 200, tax: 38, gross: 238 },
};

const CASES = {
  valid: () => {},
  "currency digit": (v) => { v.currency = "E1R"; },
  "currency accent": (v) => { v.currency = "ÉUR"; },
  "currency space": (v) => { v.currency = "E R"; },
  "currency lower": (v) => { v.currency = "eur"; },
  "currency long": (v) => { v.currency = "EURO"; },
  "currency missing": (v) => { delete v.currency; },
  "number blank": (v) => { v.invoice_number = " "; },
  "issue date bad": (v) => { v.issue_date = "2026-02-30"; },
  "due before issue": (v) => { v.due_date = "2026-08-23"; },
  "due date bad": (v) => { v.due_date = "23.08.2026"; },
  "supplier id missing": (v) => { delete v.supplier.id; },
  "customer name blank": (v) => { v.customer.name = ""; },
  "no lines": (v) => { v.lines = []; },
  "line not object": (v) => { v.lines = [7]; },
  "free line": (v) => { v.lines.push({ description: "Sample", quantity: 1, unit_price: 0, tax_percent: 19, net: 0 }); },
  "negative price": (v) => { v.lines[0].unit_price = -1; },
  "quantity text": (v) => { v.lines[0].quantity = "two"; },
  "tax over 100": (v) => { v.lines[0].tax_percent = 101; },
  "line net wrong": (v) => { v.lines[0].net = 199; },
  "net total wrong": (v) => { v.totals.net = 199; },
  "tax total wrong": (v) => { v.totals.tax = 0; v.totals.gross = 200; },
  "gross wrong": (v) => { v.totals.gross = 200; },
  "prepaid over gross": (v) => { v.totals.prepaid = 300; },
  "credit balance": (v) => { v.totals.prepaid = 300; v.totals.due = -62; },
  "credit balance rounding": (v) => { v.totals.prepaid = 300; v.totals.rounding = 0.01; v.totals.due = -61.99; },
  "due wrong": (v) => { v.totals.prepaid = 38; v.totals.due = 100; },
  // Red team 2026-12-06: tax.mjs (INV-070) is shared too; a breakdown row's own
  // exemption_reason_code saying VATEX-EU-AE under category E warns in both editions.
  "reverse-charge code on an E breakdown row": (v) => {
    Object.assign(v.lines[0], { tax_percent: 0, tax_category: "E", tax_reason: "Exempt" });
    v.tax_breakdown = [{ tax_category: "E", tax_percent: 0, taxable: 200, tax: 0, exemption_reason_code: "VATEX-EU-AE" }];
    v.totals = { net: 200, tax: 0, gross: 200 };
  },
};

const rules = (check, invoice) => [...new Set(check(invoice).map((e) => e.rule))].sort();

for (const [name, mutate] of Object.entries(CASES)) {
  test(`free and paid editions agree on core checks: ${name}`, () => {
    const invoice = JSON.parse(JSON.stringify(VALID));
    mutate(invoice);
    assert.deepEqual(rules(paid, structuredClone(invoice)), rules(free, structuredClone(invoice)));
  });
}
