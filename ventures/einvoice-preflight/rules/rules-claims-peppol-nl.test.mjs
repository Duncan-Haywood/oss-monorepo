// Peppol Netherlands (NL-R) rule pages: their claims under the official Peppol rules.
// Split out of rules.test.mjs (2026-12-05) so the official-rule runs, once that suite's one
// 50-second file, spread over the test runner's workers; the shared fixtures are in claims-kit.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { byId, engine, example, fired, part, runPlain, rules } from "./claims-kit.mjs";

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
