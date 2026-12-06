import { test } from "node:test";
import assert from "node:assert/strict";
import { checkInvoice } from "./checks.mjs";
import { inspectGermanVatRates, inspectOutOfScopeMix, inspectTaxExemption, looksLikeExemptionCategory, normalizeTaxCategory } from "./tax.mjs";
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

function zeroLine(overrides = {}) {
  return {
    description: "Intra-community",
    quantity: 1,
    unit_price: 200,
    tax_percent: 0,
    net: 200,
    ...overrides,
  };
}

const UBL_ZERO = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
 xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
 xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>INV-ZERO</cbc:ID><cbc:IssueDate>2026-08-24</cbc:IssueDate><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party><cac:PartyIdentification><cbc:ID>S1</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>Supplier</cbc:Name></cac:PartyName></cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID>C1</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>Customer</cbc:Name></cac:PartyName></cac:Party></cac:AccountingCustomerParty>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">0</cbc:TaxAmount>
    <cac:TaxSubtotal><cbc:TaxableAmount>200</cbc:TaxableAmount><cbc:TaxAmount>0</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>K</cbc:ID><cbc:Percent>0</cbc:Percent>
        <cbc:TaxExemptionReasonCode>VATEX-EU-IC</cbc:TaxExemptionReasonCode>
        <cbc:TaxExemptionReason>Intra-community supply</cbc:TaxExemptionReason>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:InvoiceLine><cbc:InvoicedQuantity>1</cbc:InvoicedQuantity><cbc:LineExtensionAmount>200</cbc:LineExtensionAmount>
    <cac:Item><cbc:Name>Work</cbc:Name>
      <cac:ClassifiedTaxCategory><cbc:ID>K</cbc:ID><cbc:Percent>0</cbc:Percent>
        <cbc:TaxExemptionReasonCode>VATEX-EU-IC</cbc:TaxExemptionReasonCode>
        <cbc:TaxExemptionReason>Intra-community supply</cbc:TaxExemptionReason>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price><cbc:PriceAmount>200</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
  <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount>200</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>200</cbc:TaxInclusiveAmount></cac:LegalMonetaryTotal>
</Invoice>`;

test("normalize category IDs", () => {
  assert.equal(normalizeTaxCategory(" k "), "K");
  assert.equal(normalizeTaxCategory("AE"), "AE");
  assert.equal(normalizeTaxCategory(""), null);
});

test("exemption categories", () => {
  for (const code of ["E", "AE", "K", "G", "O", "Z", "e"]) {
    assert.equal(looksLikeExemptionCategory(code), true, code);
  }
  assert.equal(looksLikeExemptionCategory("S"), false);
});

test("taxed line needs no reason", () => {
  assert.deepEqual(inspectTaxExemption(invoice()), []);
});

test("zero percent without reason is INV-035", () => {
  const findings = inspectTaxExemption(invoice({
    lines: [zeroLine()],
    totals: { net: 200, tax: 0, gross: 200 },
  }));
  assert.deepEqual(findings.map((item) => item.rule), ["INV-035"]);
  assert.equal(findings[0].path, "/lines/0/tax_reason");
  assert.ok(!findings[0].message.includes("Intra-community"));
});

test("line reason or code passes", () => {
  assert.deepEqual(inspectTaxExemption(invoice({
    lines: [zeroLine({ tax_reason: "Intra-community supply" })],
    totals: { net: 200, tax: 0, gross: 200 },
  })), []);
  assert.deepEqual(inspectTaxExemption(invoice({
    lines: [zeroLine({ tax_reason_code: "VATEX-EU-IC" })],
    totals: { net: 200, tax: 0, gross: 200 },
  })), []);
});

test("document reason covers zero lines", () => {
  assert.deepEqual(inspectTaxExemption(invoice({
    tax_exemption_reason: "Intra-community supply",
    lines: [zeroLine()],
    totals: { net: 200, tax: 0, gross: 200 },
  })), []);
});

test("empty reason is INV-036 and does not echo", () => {
  const findings = inspectTaxExemption(invoice({
    lines: [zeroLine({ tax_reason: "   " })],
    totals: { net: 200, tax: 0, gross: 200 },
  }));
  assert.ok(findings.some((item) => item.rule === "INV-036"));
  assert.ok(findings.some((item) => item.rule === "INV-035"));
  assert.ok(findings.every((item) => !item.message.includes("Intra-community")));
});

test("zero percent fails preflight without reason", () => {
  const errors = checkInvoice(invoice({
    lines: [zeroLine()],
    totals: { net: 200, tax: 0, gross: 200 },
  }));
  assert.ok(errors.some((item) => item.rule === "INV-035"));
});

test("UBL zero-rated maps reason and stays clean", () => {
  const mapped = parseUblInvoice(UBL_ZERO);
  assert.equal(mapped.lines[0].tax_percent, 0);
  assert.equal(mapped.lines[0].tax_category, "K");
  assert.equal(mapped.lines[0].tax_reason_code, "VATEX-EU-IC");
  assert.equal(mapped.tax_exemption_reason_code, "VATEX-EU-IC");
  assert.deepEqual(checkInvoice(mapped), []);
});

test("UBL zero-rated without reason is INV-035", () => {
  const source = UBL_ZERO
    .replaceAll("<cbc:TaxExemptionReasonCode>VATEX-EU-IC</cbc:TaxExemptionReasonCode>", "")
    .replaceAll("<cbc:TaxExemptionReason>Intra-community supply</cbc:TaxExemptionReason>", "");
  const errors = checkInvoice(parseUblInvoice(source));
  assert.ok(errors.some((item) => item.rule === "INV-035"));
  assert.ok(errors.every((item) => !item.message.includes("VATEX")));
  assert.ok(errors.every((item) => !item.message.includes("Intra-community")));
});

test("a zero-rated (category Z) line needs no exemption reason; an exempt (E) one does", () => {
  const doc = (tax_category) => ({ lines: [{ description: "Goods", quantity: 1, unit_price: 10, tax_percent: 0, net: 10, tax_category }] });
  assert.deepEqual(inspectTaxExemption(doc("Z")), []);
  assert.deepEqual(inspectTaxExemption(doc("E")).map((f) => f.rule), ["INV-035"]);
});

// Red team 2026-11-30: a non-object invoice (a string pasted as JSON) must not throw.
test("inspectTaxExemption returns no findings for a non-object invoice", () => {
  for (const bad of ["invoice", 42, true, []]) assert.deepEqual(inspectTaxExemption(bad), []);
});

// Red team 2026-11-30: INV-070 (reverse-charge wording with no AE) fired on
// wording that says the opposite ("no reverse charge") and on an intra-EU supply
// of goods coded K with VATEX-EU-IC, telling the user to recode a correct K as AE.
test("INV-070 stays silent on negated reverse-charge wording", async () => {
  const { inspectReverseChargeCategory } = await import("./tax.mjs");
  const row = (category, reason, code) => ({ lines: [{ tax_category: category, tax_percent: 0, tax_reason: reason, tax_reason_code: code }] });
  for (const reason of [
    "Export outside the EU, no reverse charge",
    "Not subject to reverse charge",
    "Kein Reverse-Charge, steuerfreie Ausfuhr",
    "Exonération, pas d'autoliquidation",
    "Reverse charge: not applicable",
    "Geen btw verlegd",
  ]) assert.deepEqual(inspectReverseChargeCategory(row("E", reason)), [], reason);
  // Unnegated wording still warns, including after an earlier clause with "no".
  for (const reason of ["No VAT charged. Reverse charge", "Reverse charge applies", "Autoliquidation - art. 283-2 du CGI"]) {
    assert.equal(inspectReverseChargeCategory(row("E", reason))[0]?.rule, "INV-070", reason);
  }
});

// Red team 2026-12-03: the negation after the phrase had to follow it directly, so
// a copula ("reverse charge is not applicable", "Reverse-Charge ist nicht anwendbar",
// "l'autoliquidation ne s'applique pas") read as an affirmation and told the seller
// of an exempt (E) line to recode it as AE.
test("INV-070 stays silent when a copula sits between the phrase and its negation", async () => {
  const { inspectReverseChargeCategory } = await import("./tax.mjs");
  const row = (reason) => ({ lines: [{ tax_category: "E", tax_percent: 0, tax_reason: reason }] });
  for (const reason of [
    "Exempt under Art. 132; reverse charge is not applicable",
    "Reverse charge is N/A",
    "Reverse-Charge ist nicht anwendbar",
    "Reverse-Charge findet keine Anwendung",
    "Reverse-Charge entfällt",
    "L'autoliquidation ne s'applique pas",
    "Autoliquidation n'est pas applicable",
    "Btw verlegd is niet van toepassing",
    "Inversión del sujeto pasivo no aplica",
  ]) assert.deepEqual(inspectReverseChargeCategory(row(reason)), [], reason);
  // A negation that belongs to another noun in the next clause does not cancel the mention.
  for (const reason of ["Reverse charge: VAT not applicable", "Reverse charge, VAT is not applicable", "Reverse charge applies; VAT n/a"]) {
    assert.equal(inspectReverseChargeCategory(row(reason))[0]?.rule, "INV-070", reason);
  }
});

test("INV-070 trusts an explicit non-AE VATEX code over loose reverse-charge wording", async () => {
  const { inspectReverseChargeCategory } = await import("./tax.mjs");
  const k = (reason, code) => ({
    lines: [{ tax_category: "K", tax_percent: 0, net: 100 }],
    tax_breakdown: [{ tax_category: "K", tax_percent: 0, taxable: 100, tax: 0, exemption_reason: reason, tax_reason_code: code }],
  });
  assert.deepEqual(inspectReverseChargeCategory(k("Intra-community supply - reverse charge", "VATEX-EU-IC")), []);
  assert.deepEqual(inspectReverseChargeCategory(k("Livraison intracommunautaire, autoliquidation", "vatex-eu-ic")), []);
  // With no code, or with the AE code itself, the wording still decides.
  assert.equal(inspectReverseChargeCategory(k("Reverse charge", ""))[0]?.rule, "INV-070");
  assert.equal(inspectReverseChargeCategory(k("Reverse charge", "VATEX-EU-AE"))[0]?.rule, "INV-070");
  // The document-level reason follows the same rule.
  assert.deepEqual(inspectReverseChargeCategory({ lines: [{ tax_category: "K" }], tax_exemption_reason: "Intra-EU supply, reverse charge", tax_exemption_reason_code: "VATEX-EU-IC" }), []);
});

// Red team 2026-12-06: a VAT breakdown row's own code field (exemption_reason_code, BT-121 as
// the JSON input names it) saying VATEX-EU-AE under category E passed with no warning, because
// INV-070 read the row's reason text and tax_reason_code but not that field.
test("INV-070 reads a breakdown row's exemption_reason_code", async () => {
  const { inspectReverseChargeCategory } = await import("./tax.mjs");
  const invoice = (code) => ({
    lines: [{ tax_category: "E", tax_percent: 0, net: 100 }],
    tax_breakdown: [{ tax_category: "E", tax_percent: 0, taxable: 100, tax: 0, exemption_reason_code: code }],
  });
  const [warning] = inspectReverseChargeCategory(invoice("VATEX-EU-AE"));
  assert.equal(warning?.rule, "INV-070");
  assert.equal(warning?.path, "/tax_breakdown/0/tax_category");
  assert.deepEqual(inspectReverseChargeCategory(invoice("VATEX-EU-132-1C")), []);
});

// Red team 2026-12-06: two escaped mutants in tax.mjs.
test("INV-084: one O line next to exactly one other category is flagged (BR-O-11)", () => {
  const two = { lines: [{ tax_category: "O" }, { tax_category: "S" }] };
  assert.deepEqual(inspectOutOfScopeMix(two).map((f) => f.rule), ["INV-084"]);
  assert.deepEqual(inspectOutOfScopeMix({ lines: [{ tax_category: "O" }, { tax_category: "O" }] }), []);
});

test("INV-078: 16 % is a German rate only for supplies from July to December 2020", () => {
  const at = (date) => inspectGermanVatRates({
    supplier: { country: "DE" }, issue_date: date,
    lines: [{ tax_category: "S", tax_percent: 16 }],
  }).map((f) => f.rule);
  assert.deepEqual(at("2020-09-15"), []);
  assert.deepEqual(at("2021-03-01"), ["INV-078"]);
  assert.deepEqual(at("2020-06-30"), ["INV-078"]);
});
