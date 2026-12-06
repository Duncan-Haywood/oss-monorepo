import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { byId, engine, example, fired, official, part, rules, runPlain } from "./claims-harness.mjs";

// Peppol batch 2 (2026-11-30, data/peppol-b.json): every claim the pages make about what fires and
// what passes, on the example invoices made Peppol BIS (and Belgian, for the UBL one), under the
// official OpenPeppol rules (engine as above).
test("Peppol batch 2 pages' claims hold under the official Peppol rules", { skip: engine }, async () => {
  const PEPPOL = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const be = example.replace(`<cbc:CustomizationID>${XR}</cbc:CustomizationID>`, `<cbc:CustomizationID>${PEPPOL}</cbc:CustomizationID>\n  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`)
    .replaceAll("<cbc:IdentificationCode>DE<", "<cbc:IdentificationCode>BE<");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8")
    .replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${PEPPOL}</ram:ID>`)
    .replace("<rsm:ExchangedDocumentContext>", "<rsm:ExchangedDocumentContext><ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const has = async (xml, id) => (await hits(xml)).has(id);
  assert.deepEqual([...(await hits(be))], [], "the Belgian Peppol base invoice is clean");
  const peppolB = rules.filter((r) => r.file === "peppol-b.json").map((r) => r.id).sort();
  assert.deepEqual(peppolB, ["PEPPOL-COMMON-R043", "PEPPOL-EN16931-R002", "PEPPOL-EN16931-R040", "PEPPOL-EN16931-R041", "PEPPOL-EN16931-R042", "PEPPOL-EN16931-R044", "PEPPOL-EN16931-R061", "PEPPOL-EN16931-R110", "PEPPOL-EN16931-R111", "PEPPOL-EN16931-R130"]);

  // R002: UBL allows a second note only between two German parties; line notes do not count;
  // CII refuses two notes for every country, and one note with a subject code.
  const ublNotes = (n, x = be) => x.replace("<cbc:DocumentCurrencyCode>", `${n}\n  <cbc:DocumentCurrencyCode>`);
  assert.ok(await has(ublNotes("<cbc:Note>A</cbc:Note><cbc:Note>B</cbc:Note>"), "PEPPOL-EN16931-R002"));
  assert.ok(!(await has(ublNotes("<cbc:Note>A</cbc:Note><cbc:Note>B</cbc:Note>", be.replaceAll("<cbc:IdentificationCode>BE<", "<cbc:IdentificationCode>DE<")), "PEPPOL-EN16931-R002")), "two German parties");
  assert.ok(!(await has(ublNotes(byId.get("PEPPOL-EN16931-R002").ubl), "PEPPOL-EN16931-R002")), "the snippet's one note");
  assert.ok(!(await has(be.replace('<cbc:InvoicedQuantity unitCode="HUR">', '<cbc:Note>x</cbc:Note><cbc:InvoicedQuantity unitCode="HUR">').replace('<cbc:InvoicedQuantity unitCode="C62">', '<cbc:Note>y</cbc:Note><cbc:InvoicedQuantity unitCode="C62">'), "PEPPOL-EN16931-R002")), "line notes");
  const ciiNote = (n, x = cii) => x.replace("</ram:IssueDateTime>", `</ram:IssueDateTime>${n}`);
  const two = "<ram:IncludedNote><ram:Content>A</ram:Content></ram:IncludedNote><ram:IncludedNote><ram:Content>B</ram:Content></ram:IncludedNote>";
  assert.ok(await has(ciiNote(two), "PEPPOL-EN16931-R002"));
  assert.ok(await has(ciiNote(two, cii.replace("<ram:CountryID>FR</ram:CountryID>", "<ram:CountryID>DE</ram:CountryID>")), "PEPPOL-EN16931-R002"), "CII: no German exception");
  assert.ok(await has(ciiNote("<ram:IncludedNote><ram:Content>A</ram:Content><ram:SubjectCode>AAI</ram:SubjectCode></ram:IncludedNote>"), "PEPPOL-EN16931-R002"), "CII: one note with a subject code");
  const ciiSnippetNote = part(byId.get("PEPPOL-EN16931-R002").cii, "ram:IncludedNote");
  assert.ok(!(await has(ciiNote(ciiSnippetNote), "PEPPOL-EN16931-R002")), "the CII snippet's one note");

  // R040-R042 on a line allowance of the UBL invoice (line 1, 200.00) and a document allowance in CII.
  const lineAc = (pct, amt, base) => be.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReasonCode>95</cbc:AllowanceChargeReasonCode>${pct === null ? "" : `<cbc:MultiplierFactorNumeric>${pct}</cbc:MultiplierFactorNumeric>`}<cbc:Amount currencyID="EUR">${amt}</cbc:Amount>${base === null ? "" : `<cbc:BaseAmount currencyID="EUR">${base}</cbc:BaseAmount>`}</cac:AllowanceCharge>\n    <cac:Item>`);
  for (const amt of ["20.00", "20.02"]) assert.ok(!(await has(lineAc("10", amt, "200.00"), "PEPPOL-EN16931-R040")), amt);
  assert.ok(await has(lineAc("10", "20.03", "200.00"), "PEPPOL-EN16931-R040"), "over 0.02 off");
  assert.ok(await has(lineAc("0.1", "20.00", "200.00"), "PEPPOL-EN16931-R040"), "a fraction for a percentage");
  const only = await hits(lineAc(null, "20.00", null));
  assert.ok(!only.has("PEPPOL-EN16931-R040") && !only.has("PEPPOL-EN16931-R041") && !only.has("PEPPOL-EN16931-R042"), "the amount alone");
  assert.ok(await has(lineAc("10", "20.00", null), "PEPPOL-EN16931-R041"));
  assert.ok(await has(lineAc(null, "20.00", "200.00"), "PEPPOL-EN16931-R042"));
  const docAc = (inner) => cii.replace("<ram:ApplicableTradeTax>\n        <ram:CalculatedAmount>", `${inner}\n<ram:ApplicableTradeTax>\n        <ram:CalculatedAmount>`);
  const ac = (p, b, a = "25.00") => `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator>${p === null ? "" : `<ram:CalculationPercent>${p}</ram:CalculationPercent>`}${b === null ? "" : `<ram:BasisAmount>${b}</ram:BasisAmount>`}<ram:ActualAmount>${a}</ram:ActualAmount><ram:Reason>Discount</ram:Reason><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`;
  assert.ok(!(await has(docAc(ac("10", "250.00")), "PEPPOL-EN16931-R040")));
  assert.ok(await has(docAc(ac("10", "200.00")), "PEPPOL-EN16931-R040"));
  assert.ok(await has(docAc(ac("10", null)), "PEPPOL-EN16931-R041"));
  assert.ok(await has(docAc(ac(null, "250.00")), "PEPPOL-EN16931-R042"));

  // R044: a charge on the price, and False with a capital, fail; the snippet's price discount passes.
  const price = (inner) => be.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', `<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount>${inner}</cac:Price>`);
  const priceAc = (ind, base) => `<cac:AllowanceCharge><cbc:ChargeIndicator>${ind}</cbc:ChargeIndicator><cbc:Amount currencyID="EUR">10.00</cbc:Amount><cbc:BaseAmount currencyID="EUR">${base}</cbc:BaseAmount></cac:AllowanceCharge>`;
  assert.ok(await has(price(priceAc("true", "90.00")), "PEPPOL-EN16931-R044"));
  assert.ok(await has(price(priceAc("False", "110.00")), "PEPPOL-EN16931-R044"));
  const snippetPrice = await hits(be.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', byId.get("PEPPOL-EN16931-R044").ubl));
  assert.ok(!snippetPrice.has("PEPPOL-EN16931-R044") && !snippetPrice.has("PEPPOL-EN16931-R046"), [...snippetPrice].join(","));

  // R061: 49 and 59 need the mandate; an empty one is R008; the snippets pass (UBL and CII).
  const pm = (code, extra = "") => be.replace("<cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>", `<cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode>`).replace("<cac:PayeeFinancialAccount><cbc:ID>DE02120300000000202051</cbc:ID></cac:PayeeFinancialAccount>", extra);
  for (const code of ["49", "59"]) assert.ok(await has(pm(code), "PEPPOL-EN16931-R061"), code);
  const empty = await hits(pm("49", "<cac:PaymentMandate><cbc:ID/></cac:PaymentMandate>"));
  assert.ok(empty.has("PEPPOL-EN16931-R008"), [...empty].join(","));
  assert.ok(!(await has(be.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, byId.get("PEPPOL-EN16931-R061").ubl), "PEPPOL-EN16931-R061")), "UBL snippet");
  const ciiDd = cii.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, part(byId.get("PEPPOL-EN16931-R061").cii, "ram:SpecifiedTradeSettlementPaymentMeans"));
  assert.ok(await has(ciiDd, "PEPPOL-EN16931-R061"), "CII without the mandate in the payment terms");
  assert.ok(!(await has(ciiDd.replace("<ram:DueDateDateTime>", "<ram:DirectDebitMandateID>MANDATE-0042</ram:DirectDebitMandateID><ram:DueDateDateTime>"), "PEPPOL-EN16931-R061")), "CII snippet");

  // R110/R111: one day outside fails; inside passes; no header start (end) means no check.
  const per = (h, l) => be.replace("<cac:AccountingSupplierParty>", `${h}\n  <cac:AccountingSupplierParty>`).replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>${l}`);
  const P = (s, e) => `<cac:InvoicePeriod>${s ? `<cbc:StartDate>${s}</cbc:StartDate>` : ""}${e ? `<cbc:EndDate>${e}</cbc:EndDate>` : ""}</cac:InvoicePeriod>`;
  const aug = P("2026-08-01", "2026-08-31");
  assert.ok(await has(per(aug, P("2026-07-31", "2026-08-31")), "PEPPOL-EN16931-R110"));
  assert.ok(await has(per(aug, P("2026-08-01", "2026-09-01")), "PEPPOL-EN16931-R111"));
  const inside = await hits(per(aug, P("2026-08-05", "2026-08-20")));
  assert.ok(!inside.has("PEPPOL-EN16931-R110") && !inside.has("PEPPOL-EN16931-R111"), [...inside].join(","));
  assert.ok(!(await has(per(P(null, "2026-08-31"), P("2026-07-01", "2026-08-20")), "PEPPOL-EN16931-R110")), "no header start");
  assert.ok(!(await has(per(P("2026-08-01", null), P("2026-08-05", "2026-09-20")), "PEPPOL-EN16931-R111")), "no header end");
  assert.ok(!(await has(per(part(byId.get("PEPPOL-EN16931-R111").ubl, "cac:InvoicePeriod"), P("2026-08-01", "2026-09-30")), "PEPPOL-EN16931-R111")), "the widened period");

  // R130: another unit on the base quantity fails, the same unit or none passes.
  assert.ok(await has(price('<cbc:BaseQuantity unitCode="C62">1</cbc:BaseQuantity>'), "PEPPOL-EN16931-R130"));
  for (const bq of ['<cbc:BaseQuantity unitCode="HUR">1</cbc:BaseQuantity>', "<cbc:BaseQuantity>1</cbc:BaseQuantity>"]) assert.ok(!(await has(price(bq), "PEPPOL-EN16931-R130")), bq);
  const ciiBq = (where, u) => cii.replace("<ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount></ram:NetPriceProductTradePrice>", `<ram:GrossPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${where === "gross" ? `<ram:BasisQuantity unitCode="${u}">1</ram:BasisQuantity>` : ""}</ram:GrossPriceProductTradePrice><ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${where === "net" ? `<ram:BasisQuantity unitCode="${u}">1</ram:BasisQuantity>` : ""}</ram:NetPriceProductTradePrice>`);
  for (const where of ["gross", "net"]) {
    assert.ok(await has(ciiBq(where, "C62"), "PEPPOL-EN16931-R130"), `CII ${where}`);
    assert.ok(!(await has(ciiBq(where, "HUR"), "PEPPOL-EN16931-R130")), `CII ${where} same unit`);
  }

  // PEPPOL-COMMON-R043: the page's passing and failing examples, in the buyer's endpoint and in CII.
  const ep = (v, s = "0208") => be.replace('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>', `<cbc:EndpointID schemeID="${s}">${v}</cbc:EndpointID>`);
  assert.ok(!(await has(ep("0123456749"), "PEPPOL-COMMON-R043")), "0123456749");
  for (const v of ["0123.456.749", "BE0123456749", "123456749", "0123456789"]) assert.ok(await has(ep(v), "PEPPOL-COMMON-R043"), v);
  assert.ok(!(await has(ep("BE0123456749", "9925"), "PEPPOL-COMMON-R043")), "the VAT number under 9925");
  assert.ok(!(await has(be.replace('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>', byId.get("PEPPOL-COMMON-R043").ubl), "PEPPOL-COMMON-R043")), "UBL snippet");
  const ciiEp = (v) => cii.replace("<ram:Name>Acheteur SARL</ram:Name>", `<ram:Name>Acheteur SARL</ram:Name><ram:URIUniversalCommunication><ram:URIID schemeID="0208">${v}</ram:URIID></ram:URIUniversalCommunication>`);
  assert.ok(await has(ciiEp("0123.456.749"), "PEPPOL-COMMON-R043"));
  assert.ok(!(await has(ciiEp("0123456749"), "PEPPOL-COMMON-R043")));
  // The check digits as the page states them: 97 - (01234567 mod 97) = 49.
  assert.equal(97 - (1234567 % 97), 49);
});

test("Peppol Netherlands (NL-R) pages' claims hold under the official Peppol rules", { skip: engine }, async () => {
  const PEPPOL = "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  assert.deepEqual(rules.filter((r) => r.file === "peppol-nl.json").map((r) => r.id), ["NL-R-001", "NL-R-002", "NL-R-003", "NL-R-004", "NL-R-005", "NL-R-006", "NL-R-007", "NL-R-008", "NL-R-009"]);
  // A clean Dutch-to-Dutch Peppol invoice: both addresses complete, KVK numbers under 0106.
  const nl = example.replace(`<cbc:CustomizationID>${XR}</cbc:CustomizationID>`, `<cbc:CustomizationID>${PEPPOL}</cbc:CustomizationID>\n  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>`)
    .replaceAll("<cbc:IdentificationCode>DE<", "<cbc:IdentificationCode>NL<")
    .replace("<cbc:CityName>Hamburg</cbc:CityName>", "<cbc:StreetName>Kerkstraat 5</cbc:StreetName><cbc:CityName>Utrecht</cbc:CityName><cbc:PostalZone>3511 AB</cbc:PostalZone>")
    .replace("<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName>", '<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName><cbc:CompanyID schemeID="0106">12345678</cbc:CompanyID>')
    .replace("<cbc:RegistrationName>Customer AG</cbc:RegistrationName>", '<cbc:RegistrationName>Customer AG</cbc:RegistrationName><cbc:CompanyID schemeID="0106">87654321</cbc:CompanyID>');
  const hits = async (xml) => new Set(await fired(xml));
  const has = async (xml, id) => (await hits(xml)).has(id);
  assert.deepEqual([...(await hits(nl))], [], "the Dutch Peppol base invoice is clean");
  const buyerIn = (cc, x = nl) => x.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cbc:IdentificationCode>NL/, `$1<cbc:IdentificationCode>${cc}`);
  const sellerIn = (cc, x = nl) => x.replace("<cbc:IdentificationCode>NL", `<cbc:IdentificationCode>${cc}`);

  // 001: a CreditNote with no billing reference fails; the snippet fixes it; a German seller is not checked.
  const credit = nl.replace('<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"', '<CreditNote xmlns="urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2"').replace("</Invoice>", "</CreditNote>")
    .replace("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>", "<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>").replace(/<cbc:DueDate>.*<\/cbc:DueDate>\n/, "")
    .replaceAll("cac:InvoiceLine>", "cac:CreditNoteLine>").replaceAll("cbc:InvoicedQuantity", "cbc:CreditedQuantity");
  assert.ok(await has(credit, "NL-R-001"));
  assert.ok(!(await has(sellerIn("DE", credit), "NL-R-001")), "seller outside NL");
  assert.deepEqual([...(await hits(credit.replace("<cac:AccountingSupplierParty>", `${byId.get("NL-R-001").ubl}\n  <cac:AccountingSupplierParty>`)))], [], "UBL snippet");
  const PEPPOLP = "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8")
    .replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${PEPPOL}</ram:ID>`)
    .replace("<rsm:ExchangedDocumentContext>", `<rsm:ExchangedDocumentContext><ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>${PEPPOLP}</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>`)
    .replace("<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>", part(byId.get("NL-R-002").cii, "ram:PostalTradeAddress"));
  const ciiCredit = cii.replace("<ram:TypeCode>380</ram:TypeCode>", "<ram:TypeCode>381</ram:TypeCode>");
  assert.ok(await has(ciiCredit, "NL-R-001"), "CII 381");
  assert.ok(!(await has(ciiCredit.replace("</ram:SpecifiedTradeSettlementHeaderMonetarySummation>", `</ram:SpecifiedTradeSettlementHeaderMonetarySummation>${part(byId.get("NL-R-001").cii, "ram:InvoiceReferencedDocument")}`), "NL-R-001")), "CII snippet");
  assert.ok(!(await has(cii, "NL-R-002")), "CII snippet address");
  assert.ok(await has(cii.replace(/<ram:LineOne>.*?<\/ram:LineOne>/, ""), "NL-R-002"), "CII without LineOne");

  // 002: a missing street or post code fails, a second address line does not count, an empty element is R008.
  assert.ok(await has(nl.replace("<cbc:StreetName>Hauptstrasse 1</cbc:StreetName>", ""), "NL-R-002"));
  assert.ok(await has(nl.replace("<cbc:PostalZone>10115</cbc:PostalZone>", ""), "NL-R-002"));
  for (const alt of ["<cbc:AdditionalStreetName>Hauptstrasse 1</cbc:AdditionalStreetName>", "<cac:AddressLine><cbc:Line>Hauptstrasse 1</cbc:Line></cac:AddressLine>"]) {
    assert.ok(await has(nl.replace("<cbc:StreetName>Hauptstrasse 1</cbc:StreetName>", alt), "NL-R-002"), alt);
  }
  const emptyPc = await hits(nl.replace("<cbc:PostalZone>10115</cbc:PostalZone>", "<cbc:PostalZone></cbc:PostalZone>"));
  assert.ok(emptyPc.has("PEPPOL-EN16931-R008") && !emptyPc.has("NL-R-002"), [...emptyPc].join(","));
  assert.deepEqual([...(await hits(nl.replace(/<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, byId.get("NL-R-002").ubl)))], [], "UBL snippet");

  // 003: no scheme, 0208, a VAT number fail; 0190 passes; 9 digits under 0106 is COMMON-R054; leaving it out is not checked.
  const sellerId = (v) => nl.replace('<cbc:CompanyID schemeID="0106">12345678', v);
  for (const v of ["<cbc:CompanyID>12345678", '<cbc:CompanyID schemeID="0208">12345678', "<cbc:CompanyID>NL123456789B01"]) assert.ok(await has(sellerId(v), "NL-R-003"), v);
  assert.deepEqual([...(await hits(sellerId('<cbc:CompanyID schemeID="0190">00000001234567890000')))], [], "OIN");
  const nine = await hits(sellerId('<cbc:CompanyID schemeID="0106">123456789'));
  assert.equal((await runPlain(sellerId('<cbc:CompanyID schemeID="0106">123456789'))).findings.find((f) => f.rule === "PEPPOL-COMMON-R054")?.severity ?? null, "warning", "R054 is a warning");
  assert.ok(nine.has("PEPPOL-COMMON-R054") && !nine.has("NL-R-003"), [...nine].join(","));
  assert.ok(await has(sellerId('<cbc:CompanyID schemeID="0106">'), "NL-R-003"), "empty value");
  assert.ok(!(await has(nl.replace('<cbc:CompanyID schemeID="0106">12345678</cbc:CompanyID>', ""), "NL-R-003")), "no legal id at all");
  assert.ok(!(await has(nl.replace(/<cac:PartyLegalEntity>[\s\S]*?<\/cac:PartyLegalEntity>/, byId.get("NL-R-003").ubl), "NL-R-003")), "UBL snippet");

  // 004, 005: only a Dutch buyer is checked.
  const noStreet = nl.replace("<cbc:StreetName>Kerkstraat 5</cbc:StreetName>", "");
  assert.ok(await has(noStreet, "NL-R-004"));
  assert.ok(!(await has(buyerIn("BE", noStreet), "NL-R-004")), "Belgian buyer");
  const buyerId = nl.replace('<cbc:CompanyID schemeID="0106">87654321', '<cbc:CompanyID schemeID="0208">87654321');
  assert.ok(await has(buyerId, "NL-R-005"));
  assert.ok(!(await has(buyerIn("BE", buyerId), "NL-R-005")), "Belgian buyer");
  assert.ok(!(await has(nl.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cac:PartyLegalEntity>[\s\S]*?<\/cac:PartyLegalEntity>/, (_, h) => h + byId.get("NL-R-005").ubl), "NL-R-005")), "UBL snippet");
  assert.ok(!(await has(nl.replace(/(<cac:AccountingCustomerParty>[\s\S]*?)<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, (_, h) => h + byId.get("NL-R-004").ubl), "NL-R-004")), "UBL snippet 004");

  // 006: a Dutch representative with a city only fails; the snippet passes.
  const rep = byId.get("NL-R-006").ubl;
  const withRep = (r) => nl.replace("<cac:PaymentMeans>", `${r}\n  <cac:PaymentMeans>`);
  assert.ok(await has(withRep(rep.replace(/<cbc:StreetName>.*?<\/cbc:StreetName>/, "").replace(/<cbc:PostalZone>.*?<\/cbc:PostalZone>/, "")), "NL-R-006"));
  assert.deepEqual([...(await hits(withRep(rep)))], [], "UBL snippet");

  // 007: no payment means with an amount due fails, whatever the buyer's country; nothing due passes.
  const noPm = nl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>\n/, "");
  assert.ok(await has(noPm, "NL-R-007"));
  assert.ok(await has(buyerIn("BE", noPm), "NL-R-007"), "Belgian buyer");
  assert.ok(!(await has(noPm.replace('<cbc:PrepaidAmount currencyID="EUR">98.50<', '<cbc:PrepaidAmount currencyID="EUR">398.50<').replace('<cbc:PayableAmount currencyID="EUR">300.00<', '<cbc:PayableAmount currencyID="EUR">0.00<'), "NL-R-007")), "paid in full");

  // 008: the six codes pass (49 and 59 then need the mandate, R061); the rest fail; a Belgian buyer is not checked.
  const pm = (c, x = nl) => x.replace("<cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>", `<cbc:PaymentMeansCode>${c}</cbc:PaymentMeansCode>`);
  for (const c of ["30", "48", "49", "57", "58", "59"]) assert.ok(!(await has(pm(c), "NL-R-008")), c);
  for (const c of ["49", "59"]) assert.ok(await has(pm(c), "PEPPOL-EN16931-R061"), c);
  for (const c of ["1", "10", "31", "42", "97", "ZZZ"]) assert.ok(await has(pm(c), "NL-R-008"), c);
  assert.ok(!(await has(pm("31", buyerIn("BE")), "NL-R-008")), "Belgian buyer");
  const ciiNl = cii.replace("<ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>", "<ram:PostalTradeAddress><ram:PostcodeCode>3511 AB</ram:PostcodeCode><ram:LineOne>Kerkstraat 5</ram:LineOne><ram:CityName>Utrecht</ram:CityName><ram:CountryID>NL</ram:CountryID></ram:PostalTradeAddress>");
  assert.ok(!(await has(ciiNl, "NL-R-004")), "CII Dutch buyer with a full address");
  assert.ok(await has(ciiNl.replace("<ram:TypeCode>58</ram:TypeCode>", "<ram:TypeCode>31</ram:TypeCode>"), "NL-R-008"), "CII 31");
  assert.ok(!(await has(ciiNl.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, byId.get("NL-R-008").cii), "NL-R-008")), "CII snippet");

  // 009: an order line reference needs the document's order reference.
  const olr = nl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${part(byId.get("NL-R-009").ubl, "cac:OrderLineReference")}\n    <cac:Item>`);
  assert.ok(await has(olr, "NL-R-009"));
  assert.deepEqual([...(await hits(olr.replace("<cac:AccountingSupplierParty>", `${part(byId.get("NL-R-009").ubl, "cac:OrderReference")}\n  <cac:AccountingSupplierParty>`)))], [], "UBL snippet");
});
