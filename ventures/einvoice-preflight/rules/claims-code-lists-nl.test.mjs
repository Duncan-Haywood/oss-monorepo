import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { official } from "./build.mjs";
import { byId, engine, example, fired, part, rules, runPlain } from "./claims-harness.mjs";

// The code-list pages (rules/data/en16931-cl.json): each claim about what fails and what passes.
test("code-list pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  assert.deepEqual(rules.filter((r) => r.file === "en16931-cl.json").map((r) => r.id).sort(), ["BR-CL-03", "BR-CL-04", "BR-CL-05", "BR-CL-06", "BR-CL-10", "BR-CL-11", "BR-CL-16", "BR-CL-17", "BR-CL-18", "BR-CL-22", "BR-CL-24", "BR-CL-25"]);
  const top = (x) => ubl.replace("<cac:AccountingSupplierParty>", `${x}\n  <cac:AccountingSupplierParty>`);
  const after = (anchor) => (x) => ubl.replace(anchor, `${anchor}${x}`);
  const buyer = after('<cbc:EndpointID schemeID="0088">4098765000003</cbc:EndpointID>');
  const seller = after('<cbc:EndpointID schemeID="0088">4012345000009</cbc:EndpointID>');
  const buyerReg = after("<cbc:RegistrationName>Customer AG</cbc:RegistrationName>");
  const cur = (c) => ubl.replace(">EUR</cbc:DocumentCurrencyCode>", `>${c}</cbc:DocumentCurrencyCode>`);
  // BR-CL-03/04/05: lower case, a word and a withdrawn code fail; an empty currencyID fails.
  for (const c of ["eur", "Euro", "DEM"]) await expect(cur(c), ["BR-CL-04", "BR-CO-15"], `BR-CL-04 ${c}`);
  await expect(cii.replace(">EUR</ram:InvoiceCurrencyCode>", ">eur</ram:InvoiceCurrencyCode>"), ["BR-CL-04"], "BR-CL-04 CII");
  for (const c of ["€", ""]) await expect(ubl.replace('<cbc:TaxAmount currencyID="EUR">38.00', `<cbc:TaxAmount currencyID="${c}">38.00`), ["BR-CL-03"], `BR-CL-03 "${c}"`);
  await expect(after("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>")("<cbc:TaxCurrencyCode>Euro</cbc:TaxCurrencyCode>"), ["BR-53", "BR-CL-05"], "BR-CL-05 with BR-53 (the second VAT total)");
  // BR-CL-06: UBL takes 35, not CII's 29 or a date; CII refuses UBL's 35.
  const period = (c) => top(`<cac:InvoicePeriod><cbc:DescriptionCode>${c}</cbc:DescriptionCode></cac:InvoicePeriod>`);
  await expect(period("35"), [], "BR-CL-06 35 in UBL");
  for (const c of ["29", "2026-08-24"]) await expect(period(c), ["BR-CL-06"], `BR-CL-06 ${c} in UBL`);
  await expect(cii.replace("<ram:CategoryCode>AE</ram:CategoryCode>", "<ram:CategoryCode>AE</ram:CategoryCode><ram:DueDateTypeCode>35</ram:DueDateTypeCode>"), ["BR-CL-06", "CII-DT-058"], "BR-CL-06 35 in CII");
  // BR-CL-10: a word, an EAS-only code and SEPA on the buyer fail; SEPA on the seller, no scheme, and 0088 pass.
  const pid = (s, v = "4098765000003") => `<cac:PartyIdentification><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>${v}</cbc:ID></cac:PartyIdentification>`;
  for (const s of ["9930", "GLN", "SEPA"]) await expect(buyer(pid(s)), ["BR-CL-10"], `BR-CL-10 ${s} on the buyer`);
  await expect(seller(pid("SEPA", "DE98ZZZ09999999999")), [], "BR-CL-10 SEPA on the seller");
  await expect(buyer(pid(null)), [], "BR-CL-10 no scheme");
  await expect(buyer(byId.get("BR-CL-10").ubl), [], "BR-CL-10 snippet");
  // BR-CL-11: HRB and a VAT-number EAS code fail; no scheme and the snippet's 0002 pass.
  for (const s of ["HRB", "9957"]) await expect(buyerReg(`<cbc:CompanyID schemeID="${s}">12345</cbc:CompanyID>`), ["BR-CL-11"], `BR-CL-11 ${s}`);
  await expect(buyerReg("<cbc:CompanyID>HRB 12345</cbc:CompanyID>"), [], "BR-CL-11 no scheme");
  await expect(ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG</cbc:RegistrationName></cac:PartyLegalEntity>", byId.get("BR-CL-11").ubl), [], "BR-CL-11 snippet");
  // BR-CL-16: a leading zero and a word fail; the name attribute carries the words.
  for (const c of ["058", "SEPA"]) await expect(ubl.replace("<cbc:PaymentMeansCode>58<", `<cbc:PaymentMeansCode>${c}<`), ["BR-CL-16"], `BR-CL-16 ${c}`);
  await expect(cii.replace("<ram:TypeCode>58</ram:TypeCode>", "<ram:TypeCode>SEPA</ram:TypeCode>"), ["BR-CL-16"], "BR-CL-16 CII");
  await expect(ubl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, byId.get("BR-CL-16").ubl), [], "BR-CL-16 snippet");
  // BR-CL-17/18: AA (a UNCL 5305 code EN 16931 leaves out) and lower case fail.
  for (const c of ["AA", "s"]) await expect(ubl.replace("<cbc:ID>S</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>", `<cbc:ID>${c}</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>`), ["BR-CL-17"], `BR-CL-17 ${c}`);
  const line = ubl.match(/<cac:ClassifiedTaxCategory>\s*<cbc:ID>S<\/cbc:ID>/)[0];
  await expect(ubl.replace(line, line.replace(">S<", ">AA<")), ["BR-CL-18", "BR-S-08"], "BR-CL-18 AA (the S breakdown then lacks that line: BR-S-08)");
  // BR-CL-22: case is ignored; a shortened code fails (BR-S-10 fires for any reason on an S entry).
  const reason = (c) => ubl.replace("<cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", `<cbc:Percent>7</cbc:Percent><cbc:TaxExemptionReasonCode>${c}</cbc:TaxExemptionReasonCode>\n        <cac:TaxScheme>`);
  await expect(reason("vatex-eu-ae"), ["BR-S-10"], "BR-CL-22 ignores case");
  await expect(reason("AE"), ["BR-CL-22", "BR-S-10"], "BR-CL-22 AE");
  // BR-CL-24: letter for letter; the snippet's image/jpeg passes.
  const att = (m) => top(`<cac:AdditionalDocumentReference><cbc:ID>TS-1</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="${m}" filename="a">JVBERi0=</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`);
  for (const m of ["image/jpg", "application/PDF"]) await expect(att(m), ["BR-CL-24"], `BR-CL-24 ${m}`);
  await expect(top(byId.get("BR-CL-24").ubl), [], "BR-CL-24 snippet");
  // BR-CL-25: EM and 0204 pass; em and DE:VAT fail.
  const ep = (s, v) => ubl.replace('schemeID="0088">4098765000003', `schemeID="${s}">${v}`);
  await expect(ep("EM", "ap@example.com"), [], "BR-CL-25 EM");
  await expect(ep("0204", "04011000-12345-34"), [], "BR-CL-25 0204");
  for (const [s, v] of [["em", "ap@example.com"], ["DE:VAT", "DE123456789"]]) await expect(ep(s, v), ["BR-CL-25"], `BR-CL-25 ${s}`);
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
