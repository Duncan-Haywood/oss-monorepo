import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { parseCiiInvoice, looksLikeCii } from "./cii.mjs";
import { looksLikeXml } from "./ubl.mjs";
import { checkInvoice } from "./checks.mjs";
import { parseInvoiceSource } from "./report.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const example = (name) => readFileSync(path.join(HERE, "examples", name), "utf8");

test("the shipped CII example is recognised as CII XML", () => {
  const xml = example("cii-invoice.xml");
  assert.equal(looksLikeXml("cii-invoice.xml", xml), true);
  assert.equal(looksLikeCii(xml), true);
  assert.equal(looksLikeCii(example("ubl-invoice.xml")), false);
});

test("the shipped CII example maps to the same facts the CLI pins", () => {
  const invoice = parseCiiInvoice(example("cii-invoice.xml"));
  assert.equal(invoice.invoice_number, "INV-2026-0043");
  assert.equal(invoice.issue_date, "2026-08-24");
  assert.equal(invoice.due_date, "2026-09-23");
  assert.equal(invoice.currency, "EUR");
  assert.equal(invoice.document_type, "invoice");
  assert.equal(invoice.document_code, "380");
  assert.equal(invoice.supplier.name, "Supplier GmbH");
  assert.equal(invoice.supplier.vat_id, "DE136695976");
  assert.equal(invoice.customer.name, "Acheteur SARL");
  assert.equal(invoice.lines[0].description, "Software integration hours");
  assert.equal(invoice.lines[0].net, "250.00");
  assert.equal(invoice.tax_breakdown[0].tax_category, "AE");
  assert.equal(invoice.payment.iban, "DE02120300000000202051");
  assert.equal(invoice.payment.means, "58");
  assert.equal(invoice.payment.remittance, "INV-2026-0043");
  assert.equal(invoice.tax_exemption_reason, "Reverse charge");
  assert.equal(invoice.buyer_reference, "04011000-98765-21");
});

test("the shipped CII example is clean under the browser checks", () => {
  assert.deepEqual(checkInvoice(parseCiiInvoice(example("cii-invoice.xml"))), []);
});

test("a missing reverse-charge reason is INV-035, not a read error", () => {
  const source = example("cii-invoice.xml").replace(
    "<ram:ExemptionReason>Reverse charge</ram:ExemptionReason>",
    "",
  );
  const rules = new Set(checkInvoice(parseCiiInvoice(source)).map((finding) => finding.rule));
  assert.ok(rules.has("INV-035"), `expected INV-035, got ${[...rules].join(", ")}`);
});

test("UNTDID 381 is a credit note", () => {
  const source = example("cii-invoice.xml").replace("<ram:TypeCode>380</ram:TypeCode>", "<ram:TypeCode>381</ram:TypeCode>");
  assert.equal(parseCiiInvoice(source).document_type, "credit_note");
});

test("a DTD is refused before the tree is walked", () => {
  assert.throws(
    () => parseCiiInvoice(`<!DOCTYPE CrossIndustryInvoice [<!ENTITY x "x">]>${example("cii-invoice.xml")}`),
    /DTD|entity/i,
  );
});

test("unrelated XML is not silently treated as CII", () => {
  assert.equal(looksLikeCii("<Order><ID>1</ID></Order>"), false);
  assert.throws(() => parseCiiInvoice("<Order><ID>1</ID></Order>"), /CrossIndustryInvoice/);
});

test("parseInvoiceSource routes the shipped CII example through the CII reader", async () => {
  const invoice = await parseInvoiceSource("cii-invoice.xml", example("cii-invoice.xml"));
  assert.equal(invoice.invoice_number, "INV-2026-0043");
  assert.deepEqual(checkInvoice(invoice), []);
});

test("an EXTENDED SpecifiedLogisticsServiceCharge counts as a header charge", () => {
  const charge = "<ram:SpecifiedLogisticsServiceCharge><ram:Description>Freight</ram:Description><ram:AppliedAmount>40.00</ram:AppliedAmount>"
    + "<ram:AppliedTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:AppliedTradeTax>"
    + "</ram:SpecifiedLogisticsServiceCharge>";
  const source = example("cii-invoice.xml")
    .replace("</ram:SpecifiedTradeSettlementPaymentMeans>", `</ram:SpecifiedTradeSettlementPaymentMeans>${charge}`)
    .replace("<ram:BasisAmount>250.00</ram:BasisAmount>", "<ram:BasisAmount>290.00</ram:BasisAmount>")
    .replace("<ram:ChargeTotalAmount>0.00", "<ram:ChargeTotalAmount>40.00")
    .replace("<ram:TaxBasisTotalAmount>250.00", "<ram:TaxBasisTotalAmount>290.00")
    .replace("<ram:GrandTotalAmount>250.00", "<ram:GrandTotalAmount>290.00")
    .replace("<ram:DuePayableAmount>250.00", "<ram:DuePayableAmount>290.00");
  const invoice = parseCiiInvoice(source);
  assert.deepEqual(invoice.adjustments, [{ kind: "charge", amount: 40, tax_percent: 0, tax_category: "AE", reason: "Freight" }]);
  assert.deepEqual(checkInvoice(invoice), []);
  const without = source.replace(charge, "");
  assert.ok(checkInvoice(parseCiiInvoice(without)).length > 0, "dropping the charge must break the totals");
});

// Red-team guards, 2026-11-26: each of these reads was untested, so a mutant that
// dropped it passed the whole suite (prompts/runs/2026-11-26-session_01AcxTtHBXFeeEm4gswfK2oR.json).
test("a CrossIndustryInvoice in another namespace version is still routed to the CII reader", () => {
  const source = example("cii-invoice.xml").replaceAll("CrossIndustryInvoice:100", "CrossIndustryInvoice:99");
  assert.equal(looksLikeCii(source), true);
});

test("a seller endpoint with no schemeID is kept, so the missing scheme can be reported", () => {
  const source = example("cii-invoice.xml").replace(
    '<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE136695976',
    '<ram:URIUniversalCommunication><ram:URIID>seller@example.com</ram:URIID></ram:URIUniversalCommunication><ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE136695976',
  );
  assert.deepEqual(parseCiiInvoice(source).supplier.endpoint, { id: "seller@example.com", scheme: "" });
});

test("a header tax row that carries only a category code is still a breakdown row", () => {
  const source = example("cii-invoice.xml").replace(
    "<ram:SpecifiedTradePaymentTerms>",
    "<ram:ApplicableTradeTax><ram:CategoryCode>S</ram:CategoryCode></ram:ApplicableTradeTax><ram:SpecifiedTradePaymentTerms>",
  );
  const rows = parseCiiInvoice(source).tax_breakdown;
  assert.equal(rows.length, 2);
  assert.equal(rows[1].tax_category, "S");
});

test("the tax total is the TaxTotalAmount in the invoice currency, not the first one", () => {
  const xml = example("cii-invoice.xml");
  const before = parseCiiInvoice(xml.replace(
    '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>',
    '<ram:TaxTotalAmount currencyID="USD">9.99</ram:TaxTotalAmount><ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>',
  ));
  assert.equal(before.totals.tax, "0.00");
  // With none in the invoice currency, the first one is read rather than nothing.
  const only = parseCiiInvoice(xml.replace(
    '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>',
    '<ram:TaxTotalAmount currencyID="USD">9.99</ram:TaxTotalAmount>',
  ));
  assert.equal(only.totals.tax, "9.99");
});

test("document notes (BT-22) are read alongside the payment terms", () => {
  const source = example("cii-invoice.xml").replace(
    "<ram:TypeCode>380</ram:TypeCode>",
    "<ram:TypeCode>380</ram:TypeCode><ram:IncludedNote><ram:Content>Thanks</ram:Content></ram:IncludedNote>",
  );
  assert.deepEqual(parseCiiInvoice(source).notes, ["Thanks", "Reverse charge — VAT to be accounted for by the recipient"]);
});

test("a CII legal registration ID (BT-30) with no schemeID maps to an empty scheme, not \"undefined\"", () => {
  // Red team 2026-12-04: `attrs && attrs.schemeID` turned to `||` still passed every suite.
  const xml = example("nlcius-cii-invoice.xml");
  const withScheme = parseCiiInvoice(xml);
  assert.deepEqual(withScheme.supplier.legal_id, { id: "12345678", scheme: "0106" });
  const bare = parseCiiInvoice(xml.replace('<ram:ID schemeID="0106">12345678</ram:ID>', "<ram:ID>12345678</ram:ID>"));
  assert.deepEqual(bare.supplier.legal_id, { id: "12345678", scheme: "" });
});

test("BT-86, the BIC, is read from CII so INV-026 sees a malformed one (bankverbindung-bench.mjs)", async () => {
  const { generateInvoice } = await import("./generate.mjs");
  const draft = JSON.parse(example("draft-invoice.json"));
  const xml = generateInvoice(draft, { format: "cii", profile: "xrechnung" }).xml;
  const ok = parseCiiInvoice(xml);
  assert.equal(ok.payment.bic, "BYLADEM1001");
  assert.ok(!checkInvoice(ok).some((f) => f.rule === "INV-026"));
  const bad = parseCiiInvoice(xml.replace("<ram:BICID>BYLADEM1001</ram:BICID>", "<ram:BICID>BYLADEM10</ram:BICID>"));
  assert.ok(checkInvoice(bad).some((f) => f.rule === "INV-026"));
});

test("BT-26, the reversed invoice's date, is read as an ISO date, and only beside its BT-25", () => {
  // Red team 2026-12-03: `isoDate(d) && d` kept "20260801" raw, and `original || date`
  // set a date with no invoice number; neither failed a test. ubl.mjs gates it the same way.
  const ref = (id) => `</ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:InvoiceReferencedDocument>${id}`
    + `<ram:FormattedIssueDateTime><qdt:DateTimeString xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" format="102">20260801</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>`;
  const xml = example("cii-invoice.xml").replace("<ram:TypeCode>380</ram:TypeCode>", "<ram:TypeCode>381</ram:TypeCode>");
  const both = parseCiiInvoice(xml.replace("</ram:SpecifiedTradeSettlementHeaderMonetarySummation>",
    ref("<ram:IssuerAssignedID>INV-2026-0042</ram:IssuerAssignedID>")));
  assert.equal(both.original_invoice, "INV-2026-0042");
  assert.equal(both.original_invoice_date, "2026-08-01");
  const dateOnly = parseCiiInvoice(xml.replace("</ram:SpecifiedTradeSettlementHeaderMonetarySummation>", ref("")));
  assert.equal(dateOnly.original_invoice, undefined);
  assert.equal(dateOnly.original_invoice_date, undefined);
});
