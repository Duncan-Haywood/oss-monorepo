import { test } from "node:test";
import assert from "node:assert/strict";
import { checkInvoice } from "./checks.mjs";
import { inspectTaxBreakdown } from "./breakdown.mjs";
import { taxGroups } from "./linenet.mjs";
import { parseUblInvoice } from "./ubl.mjs";

function invoice(overrides = {}) {
  return {
    invoice_number: "INV-1",
    issue_date: "2026-08-24",
    currency: "EUR",
    supplier: { id: "S1", name: "Supplier GmbH" },
    customer: { id: "C1", name: "Customer GmbH" },
    lines: [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 200 }],
    totals: { net: 200, tax: 38, gross: 238 },
    ...overrides,
  };
}

function mixed(overrides = {}) {
  return invoice({
    lines: [
      { description: "Consulting", quantity: 2, unit_price: 100, tax_percent: 19, net: 200 },
      { description: "Books", quantity: 1, unit_price: 100, tax_percent: 7, net: 100 },
    ],
    totals: { net: 300, tax: 45, gross: 345 },
    tax_breakdown: [
      { tax_percent: 19, taxable: 200, tax: 38 },
      { tax_percent: 7, taxable: 100, tax: 7 },
    ],
    ...overrides,
  });
}

const UBL_MIXED = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
 xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
 xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>INV-MIX</cbc:ID><cbc:IssueDate>2026-08-24</cbc:IssueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID>S1</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>Supplier</cbc:Name></cac:PartyName></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID>C1</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>Customer</cbc:Name></cac:PartyName></cac:Party></cac:AccountingCustomerParty>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">45</cbc:TaxAmount>
    <cac:TaxSubtotal><cbc:TaxableAmount>200</cbc:TaxableAmount><cbc:TaxAmount>38</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent></cac:TaxCategory>
    </cac:TaxSubtotal>
    <cac:TaxSubtotal><cbc:TaxableAmount>100</cbc:TaxableAmount><cbc:TaxAmount>7</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>AA</cbc:ID><cbc:Percent>7</cbc:Percent></cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:InvoiceLine><cbc:InvoicedQuantity>2</cbc:InvoicedQuantity><cbc:LineExtensionAmount>200</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Consulting</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount>100</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
  <cac:InvoiceLine><cbc:InvoicedQuantity>1</cbc:InvoicedQuantity><cbc:LineExtensionAmount>100</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Books</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>AA</cbc:ID><cbc:Percent>7</cbc:Percent></cac:ClassifiedTaxCategory></cac:Item>
    <cac:Price><cbc:PriceAmount>100</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount>300</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>345</cbc:TaxInclusiveAmount></cac:LegalMonetaryTotal>
</Invoice>`;

test("single rate without breakdown is ok", () => {
  assert.deepEqual(inspectTaxBreakdown(invoice()), []);
});

test("mixed rates without breakdown is INV-037", () => {
  const doc = mixed();
  delete doc.tax_breakdown;
  const findings = inspectTaxBreakdown(doc);
  assert.deepEqual(findings.map((item) => item.rule), ["INV-037"]);
  assert.equal(findings[0].path, "/tax_breakdown");
});

test("matching breakdown is ok", () => {
  assert.deepEqual(inspectTaxBreakdown(mixed()), []);
  assert.deepEqual(checkInvoice(mixed()), []);
});

test("zero row without a line (zero-amount header charge) is ok; a non-zero one is INV-038", () => {
  const rows = (extra) => [
    { tax_percent: 19, taxable: 200, tax: 38 },
    { tax_percent: 7, taxable: 100, tax: 7 },
    extra,
  ];
  assert.deepEqual(inspectTaxBreakdown(mixed({ tax_breakdown: rows({ tax_percent: 0, taxable: 0, tax: 0 }) })), []);
  const findings = inspectTaxBreakdown(mixed({ tax_breakdown: rows({ tax_percent: 0, taxable: 50, tax: 0 }) }));
  assert.deepEqual(findings.map((item) => item.rule), ["INV-038"]);
});

test("wrong taxable is INV-038", () => {
  const findings = inspectTaxBreakdown(mixed({
    tax_breakdown: [
      { tax_percent: 19, taxable: 150, tax: 28.5 },
      { tax_percent: 7, taxable: 100, tax: 7 },
    ],
  }));
  assert.ok(findings.some((item) => item.rule === "INV-038" && item.path === "/tax_breakdown/0/taxable"));
});

test("tax not equal to rate is INV-038", () => {
  const findings = inspectTaxBreakdown(mixed({
    tax_breakdown: [
      { tax_percent: 19, taxable: 200, tax: 20 },
      { tax_percent: 7, taxable: 100, tax: 7 },
    ],
  }));
  assert.ok(findings.some((item) => item.path === "/tax_breakdown/0/tax"));
});

test("missing rate row is INV-038", () => {
  const findings = inspectTaxBreakdown(mixed({
    tax_breakdown: [{ tax_percent: 19, taxable: 200, tax: 38 }],
  }));
  assert.ok(findings.some((item) => item.message.includes("missing a row")));
});

test("findings do not echo line text", () => {
  const doc = mixed();
  delete doc.tax_breakdown;
  doc.lines[0].description = "SECRET-LINE";
  const findings = inspectTaxBreakdown(doc);
  assert.ok(findings.every((item) => !item.message.includes("SECRET-LINE") && !item.fix.includes("SECRET-LINE")));
});

test("checkInvoice flags mixed without breakdown", () => {
  const doc = mixed();
  delete doc.tax_breakdown;
  assert.ok(checkInvoice(doc).some((item) => item.rule === "INV-037"));
});

test("UBL mixed maps and passes", () => {
  const mapped = parseUblInvoice(UBL_MIXED);
  assert.equal(mapped.tax_breakdown.length, 2);
  assert.equal(mapped.tax_breakdown[0].tax_percent, 19);
  assert.equal(mapped.tax_breakdown[1].tax_percent, 7);
  assert.equal(mapped.tax_breakdown[0].tax_category, "S");
  assert.deepEqual(checkInvoice(mapped), []);
});

test("UBL mixed without subtotals is INV-037", () => {
  const source = UBL_MIXED.replace(
    `<cac:TaxSubtotal><cbc:TaxableAmount>200</cbc:TaxableAmount><cbc:TaxAmount>38</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent></cac:TaxCategory>
    </cac:TaxSubtotal>
    <cac:TaxSubtotal><cbc:TaxableAmount>100</cbc:TaxableAmount><cbc:TaxAmount>7</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>AA</cbc:ID><cbc:Percent>7</cbc:Percent></cac:TaxCategory>
    </cac:TaxSubtotal>
`,
    "",
  );
  const mapped = parseUblInvoice(source);
  assert.equal(mapped.tax_breakdown, undefined);
  assert.ok(checkInvoice(mapped).some((item) => item.rule === "INV-037"));
});

// Red team 2026-11-30: guards for three escaped mutants (row and invoice shape
// checks, the 100 % upper bound).
test("a breakdown row that is a string or an array is reported, not read", () => {
  for (const bad of ["19%", [19, 200, 38]]) {
    const found = inspectTaxBreakdown(mixed({ tax_breakdown: [{ tax_percent: 19, taxable: 200, tax: 38 }, bad] }));
    assert.ok(found.some((f) => f.rule === "INV-038" && /row 2 is not an object/.test(f.message)), JSON.stringify(found));
  }
});

test("a 100 % breakdown row is a valid percentage", () => {
  const found = inspectTaxBreakdown(invoice({
    lines: [{ description: "Duty", quantity: 1, unit_price: 100, tax_percent: 100, net: 100 }],
    totals: { net: 100, tax: 100, gross: 200 },
    tax_breakdown: [{ tax_percent: 100, taxable: 100, tax: 100 }],
  }));
  assert.ok(!found.some((f) => /percentage is missing or invalid/.test(f.message)), JSON.stringify(found));
});

test("a non-object invoice gives no breakdown findings instead of throwing", () => {
  for (const bad of ["invoice", 42, true]) assert.deepEqual(inspectTaxBreakdown(bad), []);
});

// A line whose net cannot be read, or that names no VAT rate, has no tax group to
// join: an unreadable 7% line must not open an empty 7% group (which would then
// demand a 7% breakdown row), and a rateless line must not open a group keyed null.
test("taxGroups skips lines with an unreadable net or no VAT rate", () => {
  const { groups } = taxGroups({
    lines: [
      { quantity: 2, unit_price: 50, tax_percent: 19 },
      { quantity: "two", unit_price: 10, tax_percent: 7 },
      { quantity: 1, unit_price: 30 },
    ],
  });
  assert.deepEqual([...groups.keys()], ["19"]);
  assert.equal(groups.get("19").taxable, 100);
});

// A line with an unreadable VAT rate is INV-011's to report. The tax total cannot be
// judged without that rate, so INV-018 must not also fire and advise "Set tax total
// to 0.00" on an invoice whose 38.00 is right (red team, 2026-12-06).
test("an unreadable line rate is reported once, not again as INV-018", () => {
  for (const tax_percent of ["19%", "abc", 150]) {
    const rules = checkInvoice(invoice({
      lines: [{ description: "Work", quantity: 2, unit_price: 100, tax_percent, net: 200 }],
    })).map((f) => f.rule);
    assert.ok(rules.includes("INV-011"), `${tax_percent}: INV-011`);
    assert.ok(!rules.includes("INV-018"), `${tax_percent}: no INV-018`);
  }
  // The same for a line whose quantity or unit price cannot be read: its net is not
  // summed, so the net and tax totals are not judged ("Set net total to 0.00").
  for (const [field, value, rule] of [["quantity", "two", "INV-009"], ["unit_price", "x", "INV-010"], ["unit_price", -100, "INV-010"]]) {
    const rules = checkInvoice(invoice({
      lines: [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 200, [field]: value }],
    })).map((f) => f.rule);
    assert.ok(rules.includes(rule), `${field}=${value}: ${rule}`);
    assert.ok(!rules.includes("INV-014") && !rules.includes("INV-018"), `${field}=${value}: ${rules}`);
  }
});
