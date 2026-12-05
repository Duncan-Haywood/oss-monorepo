// INV-067 (free edition, ported from einvoice-pro 2026-11-30): ZUGFeRD MINIMUM / BASIC WL between businesses in Germany is not an E-Rechnung (BMF).
import assert from "node:assert/strict";
import test from "node:test";
import { inspectGermanEInvoiceProfile } from "./de-profile.mjs";
import { preflightDocuments } from "./report.mjs";

const cii = ({ guideline = "urn:factur-x.eu:1p0:minimum", seller = "DE", sellerVat = "DE136695976", buyer = "DE" } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${guideline}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>RE-2026-001</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">20261126</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        <ram:Name>Beispiel Verkäufer GmbH</ram:Name>
        ${seller ? `<ram:PostalTradeAddress><ram:CountryID>${seller}</ram:CountryID></ram:PostalTradeAddress>` : ""}
        ${sellerVat ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${sellerVat}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>Beispiel Käufer GmbH</ram:Name>${buyer ? `<ram:PostalTradeAddress><ram:CountryID>${buyer}</ram:CountryID></ram:PostalTradeAddress>` : ""}</ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery/>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:TaxBasisTotalAmount>100.00</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">19.00</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>119.00</ram:GrandTotalAmount>
        <ram:DuePayableAmount>119.00</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`;

async function rules(xml, profile = "") {
  const r = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0];
  return r.errors.filter((e) => e.rule === "INV-067");
}

test("a German MINIMUM and a German BASIC WL file get the warning, on any profile option", async () => {
  for (const guideline of ["urn:factur-x.eu:1p0:minimum", "urn:factur-x.eu:1p0:basicwl", "urn:zugferd.de:2p0:minimum"]) {
    for (const profile of ["", "xrechnung"]) {
      const found = await rules(cii({ guideline }), profile);
      assert.equal(found.length, 1, `${guideline} ${profile}`);
      assert.equal(found[0].severity, "warning");
      assert.match(found[0].message, /sonstige Rechnung/);
    }
  }
  assert.match((await rules(cii({ guideline: "urn:factur-x.eu:1p0:basicwl" })))[0].message, /BASIC WL/);
});

test("no warning for EN 16931, XRechnung, a foreign seller or a buyer shown abroad", async () => {
  assert.equal((await rules(cii({ guideline: "urn:cen.eu:en16931:2017" }))).length, 0);
  assert.equal((await rules(cii({ guideline: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0" }))).length, 0);
  assert.equal((await rules(cii({ seller: "FR", sellerVat: "FR00000000000", buyer: "FR" }))).length, 0);
  assert.equal((await rules(cii({ buyer: "AT" }))).length, 0);
});

test("the buyer's country may be absent (MINIMUM has no buyer address); the seller's VAT prefix stands in for its country", async () => {
  assert.equal((await rules(cii({ buyer: "" }))).length, 1);
  assert.equal(inspectGermanEInvoiceProfile({ specification_id: "urn:factur-x.eu:1p0:minimum", supplier: { vat_id: "de 136 695 976" }, customer: {} }).length, 1);
  assert.equal(inspectGermanEInvoiceProfile({ specification_id: "urn:factur-x.eu:1p0:minimum", supplier: {}, customer: {} }).length, 0);
  assert.equal(inspectGermanEInvoiceProfile({ specification_id: "urn:factur-x.eu:1p0:minimum", supplier: { country: "DE" }, customer: { vat_id: "ATU12345678" } }).length, 0);
});

test("a warning: the file still passes, and the error-code page lists the rule", async () => {
  const { readFileSync } = await import("node:fs");
  const r = (await preflightDocuments([{ name: "x.xml", source: cii() }])).reports[0];
  assert.ok(r.errors.some((e) => e.rule === "INV-067"));
  assert.ok(r.errors.filter((e) => e.rule === "INV-067").every((e) => e.severity === "warning"));
  const page = readFileSync(new URL("./what-does-this-e-invoice-error-code-mean.html", import.meta.url), "utf8");
  assert.match(page, /<code>INV-067<\/code>/);
});
