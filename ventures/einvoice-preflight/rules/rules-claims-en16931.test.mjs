// Core-field, allowance/charge/period/payee/item and code-list rule pages: their claims under the
// official EN 16931 rules.
// Split out of rules.test.mjs (2026-12-05) so the official-rule runs, once that suite's one
// 50-second file, spread over the test runner's workers; the shared fixtures are in claims-kit.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { SOURCES, langsOf, official, officialChecks } from "./build.mjs";
import { byId, engine, example, runPlain, rules } from "./claims-kit.mjs";

test("core-field pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  assert.deepEqual([...(await hits(ubl))], [], "the plain EN 16931 UBL base is clean");
  assert.deepEqual([...(await hits(cii))], [], "the CII base is clean");
  const coreC = rules.filter((r) => r.file === "en16931-c.json").map((r) => r.id).sort();
  assert.deepEqual(coreC, ["BR-01", "BR-02", "BR-03", "BR-04", "BR-05", "BR-06", "BR-07", "BR-08", "BR-09", "BR-10", "BR-11", "BR-12", "BR-13", "BR-14", "BR-15", "BR-21", "BR-22", "BR-23", "BR-24", "BR-25", "BR-26"]);
  // Each mutation fires its rule, and exactly the companions its page names.
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const sellerAddr = /<cac:PostalAddress>\s*<cbc:StreetName>[\s\S]*?<\/cac:PostalAddress>/;
  const buyerAddr = /<cac:PostalAddress>\s*<cbc:CityName>Hamburg[\s\S]*?<\/cac:PostalAddress>/;
  await expect(ubl.replace(/<cbc:CustomizationID>.*?<\/cbc:CustomizationID>/, "<cbc:CustomizationID> </cbc:CustomizationID>"), ["BR-01"], "BR-01: spaces only");
  await expect(ubl.replace("<cbc:ID>INV-2026-0042</cbc:ID>", "<cbc:ID></cbc:ID>"), ["BR-02"], "BR-02");
  await expect(ubl.replace("<cbc:IssueDate>2026-08-24</cbc:IssueDate>", ""), ["BR-03"], "BR-03");
  await expect(ubl.replace("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>", ""), ["BR-04"], "BR-04");
  await expect(ubl.replace("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", ""), ["BR-05"], "BR-05");
  // BR-06 and BR-07 fire although cac:PartyName still names the party.
  const noSellerReg = ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName></cac:PartyLegalEntity>", "");
  assert.match(noSellerReg, /<cac:PartyName><cbc:Name>Supplier GmbH<\/cbc:Name><\/cac:PartyName>/);
  await expect(noSellerReg, ["BR-06"], "BR-06 with PartyName present");
  await expect(ubl.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG</cbc:RegistrationName></cac:PartyLegalEntity>", ""), ["BR-07"], "BR-07 with PartyName present");
  // UBL: a missing address is BR-08 (BR-10) alone; CII adds BR-09 (BR-11).
  await expect(ubl.replace(sellerAddr, ""), ["BR-08"], "UBL BR-08 alone");
  await expect(ubl.replace(buyerAddr, ""), ["BR-10"], "UBL BR-10 alone");
  await expect(cii.replace("<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>", ""), ["BR-08", "BR-09"], "CII BR-08 with BR-09");
  await expect(cii.replace("<ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>", ""), ["BR-10", "BR-11"], "CII BR-10 with BR-11");
  await expect(ubl.replace("<cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>\n      </cac:PostalAddress>\n      <cac:PartyTaxScheme>", "</cac:PostalAddress>\n      <cac:PartyTaxScheme>"), ["BR-09"], "BR-09");
  await expect(ubl.replace("<cbc:CityName>Hamburg</cbc:CityName>\n        <cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country>", "<cbc:CityName>Hamburg</cbc:CityName>"), ["BR-11"], "BR-11");
  // The snippets' addresses and countries put back make the file clean again.
  await expect(ubl.replace(sellerAddr, byId.get("BR-08").ubl), [], "BR-08 snippet");
  await expect(ubl.replace(buyerAddr, byId.get("BR-10").ubl), [], "BR-10 snippet");
  // CII BR-03 counts only a date with format="102".
  await expect(cii.replace('<udt:DateTimeString format="102">', "<udt:DateTimeString>"), ["BR-03"], "CII date without format");
  await expect(cii.replace(/<ram:IssueDateTime>[\s\S]*?<\/ram:IssueDateTime>/, byId.get("BR-03").cii), [], "BR-03 CII snippet");
  // Totals: each missing amount also breaks the sum rule its page names; a missing group is BR-CO-15 only.
  const tot = (el) => ubl.replace(new RegExp(`<cbc:${el} currencyID="EUR">[^<]*</cbc:${el}>`), "");
  await expect(tot("LineExtensionAmount"), ["BR-12", "BR-CO-10", "BR-CO-13"], "BR-12");
  await expect(tot("TaxExclusiveAmount"), ["BR-13", "BR-CO-13", "BR-CO-15"], "BR-13");
  await expect(tot("TaxInclusiveAmount"), ["BR-14", "BR-CO-15", "BR-CO-16"], "BR-14");
  await expect(tot("PayableAmount"), ["BR-15", "BR-CO-16"], "BR-15");
  await expect(ubl.replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, ""), ["BR-CO-15"], "no LegalMonetaryTotal: none of BR-12 to BR-15");
  await expect(cii.replace(/<ram:DuePayableAmount>.*?<\/ram:DuePayableAmount>/, ""), ["BR-15", "BR-CO-16"], "CII BR-15");
  // The totals snippet is the base invoice's totals with nothing prepaid.
  await expect(ubl.replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, byId.get("BR-12").ubl), [], "totals snippet");
  // Lines.
  const line1 = /<cac:InvoiceLine>\s*<cbc:ID>1<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>/;
  await expect(ubl.replace("<cbc:ID>1</cbc:ID>\n    <cbc:InvoicedQuantity", "<cbc:ID></cbc:ID>\n    <cbc:InvoicedQuantity"), ["BR-21"], "BR-21");
  await expect(ubl.replace('<cbc:InvoicedQuantity unitCode="HUR">2</cbc:InvoicedQuantity>', ""), ["BR-22", "BR-23"], "BR-22 brings BR-23");
  await expect(ubl.replace('<cbc:InvoicedQuantity unitCode="HUR">2</cbc:InvoicedQuantity>', "<cbc:InvoicedQuantity>2</cbc:InvoicedQuantity>"), ["BR-23"], "BR-23");
  await expect(ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>', ""), ["BR-24", "BR-CO-10", "BR-S-08"], "BR-24 breaks BR-CO-10 and the VAT breakdown");
  await expect(ubl.replace("<cbc:Name>Consulting</cbc:Name>", "<cbc:Name> </cbc:Name>"), ["BR-25"], "BR-25: spaces only");
  await expect(ubl.replace('<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>', ""), ["BR-26", "BR-27"], "BR-26 brings BR-27");
  await expect(ubl.replace(line1, byId.get("BR-21").ubl), [], "line snippet");
  const ciiLine = /<ram:IncludedSupplyChainTradeLineItem>[\s\S]*?<\/ram:IncludedSupplyChainTradeLineItem>/;
  // The CII line snippet is a 19% line; on the reverse-charge CII base, check it fires none of this batch's rules.
  const ciiLineHits = await hits(cii.replace(ciiLine, byId.get("BR-21").cii));
  for (const id of coreC) assert.ok(!ciiLineHits.has(id), `${id} on the CII line snippet`);
});

test("allowance, charge, period, payee and item pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchD = rules.filter((r) => r.file === "en16931-d.json").map((r) => r.id).sort();
  assert.deepEqual(batchD, ["BR-17", "BR-29", "BR-30", "BR-31", "BR-32", "BR-33", "BR-36", "BR-37", "BR-38", "BR-41", "BR-42", "BR-43", "BR-44", "BR-48", "BR-55", "BR-64", "BR-65", "BR-CO-11", "BR-CO-12", "BR-CO-20"]);
  // The UBL base with one document-level allowance or charge on the 19% rate, and its totals redone.
  const totals = (x, t) => x
    .replace('<cbc:TaxAmount currencyID="EUR">48.50</cbc:TaxAmount>', `<cbc:TaxAmount currencyID="EUR">${t.tax}</cbc:TaxAmount>`)
    .replace('<cbc:TaxableAmount currencyID="EUR">200.00</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">38.00</cbc:TaxAmount>', `<cbc:TaxableAmount currencyID="EUR">${t.base19}</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">${t.vat19}</cbc:TaxAmount>`)
    .replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, t.lmt);
  const docAc = (snippet, t) => totals(ubl.replace("<cac:TaxTotal>", `${snippet}\n  <cac:TaxTotal>`), t);
  const A = { tax: "39.00", base19: "150.00", vat19: "28.50", lmt: byId.get("BR-CO-11").ubl };
  const C = { tax: "52.30", base19: "220.00", vat19: "41.80", lmt: byId.get("BR-CO-12").ubl };
  const allow = byId.get("BR-31").ubl;
  const charge = byId.get("BR-36").ubl;
  for (const id of ["BR-32", "BR-33"]) assert.equal(byId.get(id).ubl, allow, `${id} shares the allowance snippet`);
  for (const id of ["BR-37", "BR-38"]) assert.equal(byId.get(id).ubl, charge, `${id} shares the charge snippet`);
  // The allowance and charge snippets, with the BR-CO-11 and BR-CO-12 totals snippets, make a clean invoice.
  await expect(docAc(allow, A), [], "allowance + BR-CO-11 totals snippets");
  await expect(docAc(charge, C), [], "charge + BR-CO-12 totals snippets");
  const noAmount = (s) => s.replace(/\n\s*<cbc:Amount currencyID="EUR">[^<]*<\/cbc:Amount>/, "");
  const noCat = (s) => s.replace(/\n\s*<cac:TaxCategory>[\s\S]*?<\/cac:TaxCategory>/, "");
  const noReason = (s) => s.replace(/\n\s*<cbc:AllowanceChargeReasonCode>[^<]*<\/cbc:AllowanceChargeReasonCode>\n\s*<cbc:AllowanceChargeReason>[^<]*<\/cbc:AllowanceChargeReason>/, "");
  // BR-31/BR-36: a missing amount also breaks the sum and the breakdown of its rate.
  await expect(docAc(noAmount(allow), A), ["BR-31", "BR-CO-11", "BR-S-08"], "BR-31");
  await expect(docAc(noAmount(charge), C), ["BR-36", "BR-CO-12", "BR-S-08"], "BR-36");
  // A percentage and base alone do not satisfy BR-31.
  await expect(docAc(noAmount(allow).replace("</cbc:AllowanceChargeReason>", '</cbc:AllowanceChargeReason>\n  <cbc:MultiplierFactorNumeric>25</cbc:MultiplierFactorNumeric>\n  <cbc:BaseAmount currencyID="EUR">200.00</cbc:BaseAmount>'), A), ["BR-31", "BR-CO-11", "BR-S-08"], "BR-31 with percentage and base");
  // BR-32/BR-37: no category, or a category without the VAT tax scheme.
  await expect(docAc(noCat(allow), A), ["BR-32", "BR-S-08"], "BR-32");
  await expect(docAc(noCat(charge), C), ["BR-37", "BR-S-08"], "BR-37");
  await expect(docAc(charge.replace("\n    <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>", ""), C), ["BR-37"], "BR-37 without the tax scheme");
  // BR-33/BR-38 always come with BR-CO-21/BR-CO-22; an empty reason passes; BR-CO-05/06 never fire.
  await expect(docAc(noReason(allow), A), ["BR-33", "BR-CO-21"], "BR-33");
  await expect(docAc(noReason(charge), C), ["BR-38", "BR-CO-22"], "BR-38");
  await expect(docAc(noReason(allow).replace("</cbc:ChargeIndicator>", "</cbc:ChargeIndicator><cbc:AllowanceChargeReason></cbc:AllowanceChargeReason>"), A), [], "BR-33 passes an empty reason");
  await expect(docAc(allow.replace(">95<", ">104<"), A), [], "BR-CO-05: code 104 with the text Discount passes");
  await expect(docAc(charge.replace(">FC<", ">95<"), C), ["BR-CL-20"], "an allowance code on a charge is BR-CL-20");
  for (const set of SOURCES.en16931.sets) {
    const tests = new Map();
    for (const p of JSON.parse(fs.readFileSync(new URL(`../plain/${set}.json`, import.meta.url), "utf8")).patterns) for (const r of p.rules) for (const c of r.checks) if (/^BR-CO-0[5-8]$/.test(c.id)) tests.set(c.id, c.test);
    assert.deepEqual([...tests.keys()].sort(), ["BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08"], set);
    for (const [id, t] of tests) assert.equal(t.trim(), "true()", `${id} in ${set} is always true`);
  }
  // BR-CO-11/12: a sum left at zero or out, and a discount entered in the totals only.
  await expect(docAc(allow, { ...A, lmt: A.lmt.replace(">50.00</cbc:AllowanceTotalAmount>", ">0.00</cbc:AllowanceTotalAmount>") }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11 at zero");
  await expect(docAc(allow, { ...A, lmt: A.lmt.replace(/\n\s*<cbc:AllowanceTotalAmount[^>]*>[^<]*<\/cbc:AllowanceTotalAmount>/, "") }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11 left out");
  await expect(totals(ubl, { tax: "48.50", base19: "200.00", vat19: "38.00", lmt: ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0].replace('<cbc:AllowanceTotalAmount currencyID="EUR">0.00', '<cbc:AllowanceTotalAmount currencyID="EUR">50.00') }), ["BR-CO-11", "BR-CO-13"], "BR-CO-11: totals only");
  await expect(docAc(charge, { ...C, lmt: C.lmt.replace(">20.00</cbc:ChargeTotalAmount>", ">0.00</cbc:ChargeTotalAmount>") }), ["BR-CO-12", "BR-CO-13"], "BR-CO-12 at zero");
  // Line allowances and charges (line 1: 2 x 100.00 less or plus 20.00).
  const line1 = /<cac:InvoiceLine>\s*<cbc:ID>1<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>/;
  const tail = ubl.match(line1)[0].match(/<cac:Item>[\s\S]*<\/cac:InvoiceLine>/)[0];
  const lineWith = (snippet, lineNet, t) => totals(ubl.replace(line1, snippet.replace(/\n\s*<!--[^>]*-->\n<\/cac:InvoiceLine>/, `\n    ${tail}`)), t)
    .replace('<cbc:LineExtensionAmount currencyID="EUR">350.00</cbc:LineExtensionAmount>', `<cbc:LineExtensionAmount currencyID="EUR">${lineNet}</cbc:LineExtensionAmount>`);
  const lmtFor = (net, vat) => ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0]
    .replace('<cbc:TaxExclusiveAmount currencyID="EUR">350.00', `<cbc:TaxExclusiveAmount currencyID="EUR">${net}`)
    .replace('<cbc:TaxInclusiveAmount currencyID="EUR">398.50', `<cbc:TaxInclusiveAmount currencyID="EUR">${(Number(net) + Number(vat)).toFixed(2)}`)
    .replace('<cbc:PayableAmount currencyID="EUR">300.00', `<cbc:PayableAmount currencyID="EUR">${(Number(net) + Number(vat) - 98.5).toFixed(2)}`);
  const LA = { tax: "44.70", base19: "180.00", vat19: "34.20", lmt: lmtFor("330.00", "44.70") };
  const LC = { tax: "52.30", base19: "220.00", vat19: "41.80", lmt: lmtFor("370.00", "52.30") };
  const la = byId.get("BR-41").ubl;
  const lc = byId.get("BR-43").ubl;
  assert.equal(byId.get("BR-42").ubl, la);
  assert.equal(byId.get("BR-44").ubl, lc);
  await expect(lineWith(la, "330.00", LA), [], "line allowance snippet");
  await expect(lineWith(lc, "370.00", LC), [], "line charge snippet");
  await expect(lineWith(noAmount(la), "330.00", LA), ["BR-41"], "BR-41");
  await expect(lineWith(noReason(la), "330.00", LA), ["BR-42", "BR-CO-23"], "BR-42");
  await expect(lineWith(noAmount(lc), "370.00", LC), ["BR-43"], "BR-43");
  await expect(lineWith(noReason(lc), "370.00", LC), ["BR-44", "BR-CO-24"], "BR-44");
  // Plain EN 16931 does not check that the line net amount was reduced (Peppol R120 does).
  const notReduced = lineWith(la, "350.00", { tax: "48.50", base19: "200.00", vat19: "38.00", lmt: ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0] }).replace('<cbc:LineExtensionAmount currencyID="EUR">180.00</cbc:LineExtensionAmount>', '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>');
  await expect(notReduced, [], "line allowance not subtracted: no EN 16931 rule fires");
  await expect(lineWith(la.replace("</cbc:Amount>", '</cbc:Amount>\n    <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>'), "330.00", LA), ["UBL-CR-558"], "a VAT category on a line allowance is UBL-CR-558");
  // Periods.
  const ip = (s, e) => ubl.replace("<cac:AccountingSupplierParty>", `<cac:InvoicePeriod><cbc:StartDate>${s}</cbc:StartDate><cbc:EndDate>${e}</cbc:EndDate></cac:InvoicePeriod>\n  <cac:AccountingSupplierParty>`);
  await expect(ubl.replace("<cac:AccountingSupplierParty>", `${byId.get("BR-29").ubl}\n  <cac:AccountingSupplierParty>`), [], "BR-29 snippet");
  await expect(ip("2026-08-31", "2026-08-01"), ["BR-29"], "BR-29");
  await expect(ip("2026-08-01", "2026-08-01"), [], "BR-29: one day passes");
  await expect(ip("01.08.2026", "31.08.2026"), ["XML-VALUE-01"], "BR-29: a German date is a value error");
  await expect(ip("2026-08-01T00:00:00", "2026-08-31"), ["XML-VALUE-01"], "BR-29: a date with a time is a value error");
  const ciiPeriod = (s, e) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${byId.get("BR-29").cii.replace(/20260801(.*)20260831/s, `${s}$1${e}`)}`);
  await expect(ciiPeriod("20260801", "20260831"), [], "BR-29 CII snippet");
  await expect(ciiPeriod("20260831", "20260801"), ["BR-29"], "BR-29 CII");
  const linePeriod = (p) => ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${p}\n    <cac:Item>`);
  await expect(linePeriod("<cac:InvoicePeriod><cbc:StartDate>2026-08-01</cbc:StartDate><cbc:EndDate>2026-08-31</cbc:EndDate></cac:InvoicePeriod>"), [], "BR-30 period ok");
  await expect(linePeriod("<cac:InvoicePeriod><cbc:StartDate>2026-08-31</cbc:StartDate><cbc:EndDate>2026-08-01</cbc:EndDate></cac:InvoicePeriod>"), ["BR-30"], "BR-30");
  await expect(linePeriod("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "an empty line period is BR-CO-20");
  // BR-17: the payee needs a PartyName/Name that is not the seller's; UBL adds UBL-SR-19 to -21.
  const payee = (p) => ubl.replace("<cac:PaymentMeans>", `${p}\n  <cac:PaymentMeans>`);
  const SR = ["UBL-SR-19", "UBL-SR-20", "UBL-SR-21"];
  await expect(payee(byId.get("BR-17").ubl), [], "BR-17 snippet");
  await expect(payee("<cac:PayeeParty><cac:PartyIdentification><cbc:ID>12345</cbc:ID></cac:PartyIdentification></cac:PayeeParty>"), ["BR-17", ...SR], "BR-17 identifier only");
  await expect(payee("<cac:PayeeParty><cac:PartyName><cbc:Name>Supplier GmbH</cbc:Name></cac:PartyName></cac:PayeeParty>"), ["BR-17", ...SR], "BR-17 payee is the seller");
  await expect(payee("<cac:PayeeParty><cac:PartyLegalEntity><cbc:RegistrationName>Factor Bank AG</cbc:RegistrationName></cac:PartyLegalEntity></cac:PayeeParty>"), ["BR-17", "UBL-CR-275", ...SR], "BR-17 name in PartyLegalEntity");
  const ciiPayee = (n) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:PayeeTradeParty>${n}</ram:PayeeTradeParty>`);
  await expect(ciiPayee("<ram:Name>Factor Bank AG</ram:Name>"), [], "BR-17 CII");
  await expect(ciiPayee("<ram:Name>Supplier GmbH</ram:Name>"), ["BR-17"], "BR-17 CII payee is the seller");
  await expect(ciiPayee("<ram:ID>12345</ram:ID>"), ["BR-17"], "BR-17 CII identifier only");
  // BR-48: UBL adds BR-CO-17 and BR-S-09; CII alone; the CII snippet is the base's breakdown.
  await expect(ubl.replace("<cbc:ID>S</cbc:ID>\n        <cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", "<cbc:ID>S</cbc:ID>\n        <cac:TaxScheme>"), ["BR-48", "BR-CO-17", "BR-S-09"], "BR-48 UBL");
  await expect(ubl.replace("<cbc:Percent>7</cbc:Percent>\n        <cac:TaxScheme>", "<cbc:Percent></cbc:Percent>\n        <cac:TaxScheme>"), ["XML-VALUE-01"], "BR-48: an empty rate is a value error");
  const ciiTax = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  await expect(cii.replace(ciiTax, byId.get("BR-48").cii), [], "BR-48 CII snippet");
  await expect(cii.replace(ciiTax, byId.get("BR-48").cii.replace(/\n\s*<ram:RateApplicablePercent>0<\/ram:RateApplicablePercent>/, "")), ["BR-48"], "BR-48 CII");
  await expect(ubl.replace(/<cac:TaxSubtotal>\s*<cbc:TaxableAmount currencyID="EUR">150.00[\s\S]*?<\/cac:TaxSubtotal>/, byId.get("BR-48").ubl), [], "BR-48 UBL snippet");
  // BR-55: a date alone fails (with UBL-SR-07); an empty number passes in UBL, fails in CII.
  const billing = (r) => ubl.replace("<cac:AccountingSupplierParty>", `${r}\n  <cac:AccountingSupplierParty>`);
  await expect(billing(byId.get("BR-55").ubl), [], "BR-55 snippet");
  await expect(billing("<cac:BillingReference><cac:InvoiceDocumentReference><cbc:IssueDate>2026-08-01</cbc:IssueDate></cac:InvoiceDocumentReference></cac:BillingReference>"), ["BR-55", "UBL-SR-07"], "BR-55 date only");
  await expect(billing("<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID></cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>"), [], "BR-55: an empty number passes in UBL");
  const ciiRef = (r) => cii.replace("<ram:SpecifiedTradePaymentTerms>", `${r}\n      <ram:SpecifiedTradePaymentTerms>`);
  await expect(ciiRef("<ram:InvoiceReferencedDocument><ram:IssuerAssignedID></ram:IssuerAssignedID></ram:InvoiceReferencedDocument>"), ["BR-55"], "BR-55: an empty number fails in CII");
  await expect(ciiRef(byId.get("BR-55").cii.replace(/qdt:/g, "udt:")), [], "BR-55 CII snippet");
  // BR-64/BR-65 and the code-list rules a written-out name fails instead.
  const item = (x) => ubl.replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name>${x}`);
  await expect(item('<cac:StandardItemIdentification><cbc:ID schemeID="0160">4012345000016</cbc:ID></cac:StandardItemIdentification>'), [], "BR-64 ok");
  await expect(item("<cac:StandardItemIdentification><cbc:ID>4012345000016</cbc:ID></cac:StandardItemIdentification>"), ["BR-64"], "BR-64");
  await expect(item('<cac:StandardItemIdentification><cbc:ID schemeID="GTIN">4012345000016</cbc:ID></cac:StandardItemIdentification>'), ["BR-CL-21"], "GTIN as a word is BR-CL-21");
  await expect(cii.replace("<ram:SpecifiedTradeProduct><ram:Name>", "<ram:SpecifiedTradeProduct><ram:GlobalID>4012345000016</ram:GlobalID><ram:Name>"), ["BR-64", "CII-SR-046"], "BR-64 CII");
  await expect(item('<cac:CommodityClassification><cbc:ItemClassificationCode listID="STI">72224000</cbc:ItemClassificationCode></cac:CommodityClassification>'), [], "BR-65 ok");
  await expect(item("<cac:CommodityClassification><cbc:ItemClassificationCode>72224000</cbc:ItemClassificationCode></cac:CommodityClassification>"), ["BR-65"], "BR-65");
  await expect(item('<cac:CommodityClassification><cbc:ItemClassificationCode listID="CPV">72224000</cbc:ItemClassificationCode></cac:CommodityClassification>'), ["BR-CL-13"], "CPV as a word is BR-CL-13");
});

// The code-list pages (rules/data/en16931-cl.json): each claim about what fails and what passes.
test("code-list pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  assert.deepEqual(rules.filter((r) => r.file === "en16931-cl.json").map((r) => r.id).sort(), ["BR-CL-03", "BR-CL-04", "BR-CL-05", "BR-CL-06", "BR-CL-07", "BR-CL-08", "BR-CL-10", "BR-CL-11", "BR-CL-13", "BR-CL-15", "BR-CL-16", "BR-CL-17", "BR-CL-18", "BR-CL-19", "BR-CL-20", "BR-CL-21", "BR-CL-22", "BR-CL-24", "BR-CL-25", "BR-CL-26"]);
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
  // Part 2 (2026-12-05, br-cl-pages-part-2): BR-CL-07, -08, -13, -15, -19, -20, -21, -26.
  const item = (x) => ubl.replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name>${x}`);
  const ciiProduct = (x) => cii.replace("<ram:Name>Software integration hours</ram:Name>", `<ram:Name>Software integration hours</ram:Name>${x}`);
  // BR-CL-07: AEP and ZZZ pass, PO, CPV and lower case fail, no scheme passes; CII the same.
  const obj = (s) => top(`<cac:AdditionalDocumentReference><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>PRJ-2026-17</cbc:ID><cbc:DocumentTypeCode>130</cbc:DocumentTypeCode></cac:AdditionalDocumentReference>`);
  for (const s of ["AEP", "AWV", "ZZZ", null]) await expect(obj(s), [], `BR-CL-07 ${s}`);
  for (const s of ["PO", "CPV", "aep"]) await expect(obj(s), ["BR-CL-07"], `BR-CL-07 ${s}`);
  await expect(top(byId.get("BR-CL-07").ubl), [], "BR-CL-07 snippet");
  const ciiRef = (x) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>${x}`);
  await expect(ciiRef(byId.get("BR-CL-07").cii), [], "BR-CL-07 CII snippet");
  await expect(ciiRef(byId.get("BR-CL-07").cii.replace(">AEP<", ">PO<")), ["BR-CL-07"], "BR-CL-07 CII PO");
  // BR-CL-08: UBL reads the first two # anywhere in the note, and only three characters between them.
  const note = (x) => ubl.replace("<cbc:DocumentCurrencyCode>", `<cbc:Note>${x}</cbc:Note>\n  <cbc:DocumentCurrencyCode>`);
  for (const x of ["#AAI#Delivery to gate 3.", "#REG#Text", "#AAIX#Text", "No subject"]) await expect(note(x), [], `BR-CL-08 ${x}`);
  for (const x of ["#XYZ#Text", "#aai#Text", "Batch #A1B# delivered"]) await expect(note(x), ["BR-CL-08"], `BR-CL-08 ${x}`);
  const ciiNote = (x) => cii.replace("</ram:IssueDateTime>", `</ram:IssueDateTime>${x}`);
  await expect(ciiNote(byId.get("BR-CL-08").cii), [], "BR-CL-08 CII snippet");
  for (const c of ["XYZ", "aai"]) await expect(ciiNote(byId.get("BR-CL-08").cii.replace(">AAI<", `>${c}<`)), ["BR-CL-08"], `BR-CL-08 CII ${c}`);
  // BR-CL-13: codes pass, common names and lower case fail; both snippets pass.
  const cls = (l) => item(`<cac:CommodityClassification><cbc:ItemClassificationCode listID="${l}">72224000-1</cbc:ItemClassificationCode></cac:CommodityClassification>`);
  for (const l of ["STI", "HS", "TST", "ZZZ"]) await expect(cls(l), [], `BR-CL-13 ${l}`);
  for (const l of ["CPV", "UNSPSC", "sti"]) await expect(cls(l), ["BR-CL-13"], `BR-CL-13 ${l}`);
  await expect(item(byId.get("BR-CL-13").ubl), [], "BR-CL-13 snippet");
  await expect(ciiProduct(byId.get("BR-CL-13").cii), [], "BR-CL-13 CII snippet");
  await expect(ciiProduct(byId.get("BR-CL-13").cii.replace('"STI"', '"CPV"')), ["BR-CL-13"], "BR-CL-13 CII CPV");
  // BR-CL-15: XI and 1A pass; UK, EL, XK, DEU and de fail.
  const origin = (c) => item(`<cac:OriginCountry><cbc:IdentificationCode>${c}</cbc:IdentificationCode></cac:OriginCountry>`);
  for (const c of ["GB", "GR", "XI", "1A"]) await expect(origin(c), [], `BR-CL-15 ${c}`);
  for (const c of ["UK", "EL", "XK", "DEU", "de"]) await expect(origin(c), ["BR-CL-15"], `BR-CL-15 ${c}`);
  await expect(item(byId.get("BR-CL-15").ubl), [], "BR-CL-15 snippet");
  await expect(ciiProduct(byId.get("BR-CL-15").cii), [], "BR-CL-15 CII snippet");
  await expect(ciiProduct(byId.get("BR-CL-15").cii.replace(">GB<", ">UK<")), ["BR-CL-15"], "BR-CL-15 CII UK");
  // BR-CL-19/20 (pages and snippets tested below, with BR-CO-20): a zero-amount allowance or charge leaves the sums alone. ZZZ is a charge code only;
  // 95 an allowance code only; no code at all passes both (the reason text carries it).
  const ac = (ind, code) => ubl.replace("<cac:TaxTotal>", `<cac:AllowanceCharge><cbc:ChargeIndicator>${ind}</cbc:ChargeIndicator>${code === null ? "" : `<cbc:AllowanceChargeReasonCode>${code}</cbc:AllowanceChargeReasonCode>`}<cbc:AllowanceChargeReason>Text</cbc:AllowanceChargeReason><cbc:Amount currencyID="EUR">0.00</cbc:Amount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:AllowanceCharge>\n  <cac:TaxTotal>`);
  for (const c of ["95", "100", "64", null]) await expect(ac("false", c), [], `BR-CL-19 ${c}`);
  for (const c of ["FC", "ZZZ", "SKONTO", "095"]) await expect(ac("false", c), ["BR-CL-19"], `BR-CL-19 ${c}`);
  for (const c of ["FC", "SAA", "ZZZ", null]) await expect(ac("true", c), [], `BR-CL-20 ${c}`);
  for (const c of ["95", "fc", "FRACHT"]) await expect(ac("true", c), ["BR-CL-20"], `BR-CL-20 ${c}`);
  // BR-CL-21: 0160 passes and so does 0088 (only the list is checked); names, 160 and 9930 fail.
  const std = (s) => item(`<cac:StandardItemIdentification><cbc:ID schemeID="${s}">4006381333931</cbc:ID></cac:StandardItemIdentification>`);
  for (const s of ["0160", "0088"]) await expect(std(s), [], `BR-CL-21 ${s}`);
  for (const s of ["GTIN", "EAN", "160", "9930"]) await expect(std(s), ["BR-CL-21"], `BR-CL-21 ${s}`);
  await expect(item(byId.get("BR-CL-21").ubl), [], "BR-CL-21 snippet");
  await expect(cii.replace("<ram:SpecifiedTradeProduct>", `<ram:SpecifiedTradeProduct>${byId.get("BR-CL-21").cii}`), [], "BR-CL-21 CII snippet");
  await expect(cii.replace("<ram:SpecifiedTradeProduct>", `<ram:SpecifiedTradeProduct>${byId.get("BR-CL-21").cii.replace('"0160"', '"GTIN"')}`), ["BR-CL-21"], "BR-CL-21 CII GTIN");
  // BR-CL-26: 0088 passes, no scheme passes; GLN, 88 and 9930 fail.
  const loc = (s) => ubl.replace("<cac:PaymentMeans>", `<cac:Delivery><cac:DeliveryLocation><cbc:ID${s === null ? "" : ` schemeID="${s}"`}>4012345000009</cbc:ID></cac:DeliveryLocation></cac:Delivery>\n  <cac:PaymentMeans>`);
  for (const s of ["0088", null]) await expect(loc(s), [], `BR-CL-26 ${s}`);
  for (const s of ["GLN", "88", "9930"]) await expect(loc(s), ["BR-CL-26"], `BR-CL-26 ${s}`);
  await expect(ubl.replace("<cac:PaymentMeans>", `${byId.get("BR-CL-26").ubl}\n  <cac:PaymentMeans>`), [], "BR-CL-26 snippet");
  const shipTo = (x) => cii.replace("<ram:ApplicableHeaderTradeDelivery/>", `<ram:ApplicableHeaderTradeDelivery>${x}</ram:ApplicableHeaderTradeDelivery>`);
  await expect(shipTo(byId.get("BR-CL-26").cii), [], "BR-CL-26 CII snippet");
  await expect(shipTo(byId.get("BR-CL-26").cii.replace('"0088"', '"GLN"')), ["BR-CL-26"], "BR-CL-26 CII GLN");
});

// BR-CL-19/20 (allowance and charge reason codes) and BR-CO-20 (line period): each claim on their pages.
test("allowance and charge reason-code pages and the line-period page hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  // Zero amounts keep every total as it was, so only the reason rules can fire.
  const tax = '<cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>';
  const ac = (charge, inner, withTax = true) => `<cac:AllowanceCharge><cbc:ChargeIndicator>${charge}</cbc:ChargeIndicator>${inner}<cbc:Amount currencyID="EUR">0.00</cbc:Amount>${withTax ? tax : ""}</cac:AllowanceCharge>`;
  const code = (c) => `<cbc:AllowanceChargeReasonCode>${c}</cbc:AllowanceChargeReasonCode>`;
  const doc = (x) => ubl.replace("  <cac:TaxTotal>", `  ${x}\n  <cac:TaxTotal>`);
  const lineAnchor = '<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>';
  const line = (x) => ubl.replace(lineAnchor, `${lineAnchor}${x}`);
  // BR-CL-19: the list's codes pass (95, 64, 100, padded with spaces); a charge code, a word, a leading zero fail.
  for (const c of ["95", "64", "100", "105", " 95 "]) await expect(doc(ac("false", code(c))), [], `BR-CL-19 ${c}`);
  for (const c of ["FC", "Discount", "SKONTO", "095"]) await expect(doc(ac("false", code(c))), ["BR-CL-19"], `BR-CL-19 ${c}`);
  await expect(line(ac("false", code("FC"), false)), ["BR-CL-19"], "BR-CL-19 on a line");
  const price = '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>';
  const priceFc = ubl.replace(price, '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount><cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReasonCode>FC</cbc:AllowanceChargeReasonCode><cbc:Amount currencyID="EUR">0.00</cbc:Amount><cbc:BaseAmount currencyID="EUR">100.00</cbc:BaseAmount></cac:AllowanceCharge></cac:Price>');
  assert.ok((await hits(priceFc)).includes("BR-CL-19"), "BR-CL-19 reads a price allowance in UBL");
  // BR-CL-20: FC, PC, SAA, ABL, ABK, ZZZ pass; lower case, an allowance code and a word fail.
  for (const c of ["FC", "PC", "SAA", "ABL", "ABK", "ZZZ"]) await expect(doc(ac("true", code(c))), [], `BR-CL-20 ${c}`);
  for (const c of ["fc", "95", "Freight"]) await expect(doc(ac("true", code(c))), ["BR-CL-20"], `BR-CL-20 ${c}`);
  await expect(line(ac("true", code("95"), false)), ["BR-CL-20"], "BR-CL-20 on a line");
  // Text alone is enough (the code is optional), and a mismatched code and text are not checked (BR-CO-05).
  await expect(doc(ac("false", "<cbc:AllowanceChargeReason>Discount</cbc:AllowanceChargeReason>")), [], "allowance text only");
  await expect(doc(ac("true", "<cbc:AllowanceChargeReason>Freight</cbc:AllowanceChargeReason>")), [], "charge text only");
  await expect(doc(ac("false", `${code("95")}<cbc:AllowanceChargeReason>Freight</cbc:AllowanceChargeReason>`)), [], "BR-CO-05 is not tested");
  // The twins: no reason at all fires the BR-33/38/42/44 page rule and its BR-CO twin together.
  await expect(doc(ac("false", "")), ["BR-33", "BR-CO-21"], "BR-33 + BR-CO-21");
  await expect(doc(ac("true", "")), ["BR-38", "BR-CO-22"], "BR-38 + BR-CO-22");
  await expect(line(ac("false", "", false)), ["BR-42", "BR-CO-23"], "BR-42 + BR-CO-23");
  await expect(line(ac("true", "", false)), ["BR-44", "BR-CO-24"], "BR-44 + BR-CO-24");
  // The pages' snippets carry real amounts (the totals then differ), but no code-list finding.
  for (const id of ["BR-CL-19", "BR-CL-20"]) assert.deepEqual((await hits(doc(byId.get(id).ubl))).filter((r) => r.startsWith("BR-CL") || r.startsWith("BR-3") || r.startsWith("BR-CO-2")), [], `${id} snippet`);
  // CII: the same lists.
  const cAc = (charge, c) => `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>${charge}</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>0.00</ram:ActualAmount><ram:ReasonCode>${c}</ram:ReasonCode><ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`;
  const cDoc = (x) => cii.replace("      <ram:SpecifiedTradePaymentTerms>", `      ${x}\n      <ram:SpecifiedTradePaymentTerms>`);
  await expect(cDoc(cAc("false", "95")), [], "CII allowance 95");
  await expect(cDoc(cAc("false", "FC")), ["BR-CL-19"], "CII allowance FC");
  await expect(cDoc(cAc("true", "FC")), [], "CII charge FC");
  await expect(cDoc(cAc("true", "95")), ["BR-CL-20"], "CII charge 95");
  // BR-CO-20: an empty period or one with only a description code fails; a start, an end, or both pass.
  await expect(line("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "BR-CO-20 empty");
  await expect(line("<cac:InvoicePeriod><cbc:DescriptionCode>35</cbc:DescriptionCode></cac:InvoicePeriod>"), ["BR-CO-20", "UBL-CR-523"], "BR-CO-20 code only");
  await expect(line("<cac:InvoicePeriod><cbc:StartDate>2026-08-01</cbc:StartDate></cac:InvoicePeriod>"), [], "BR-CO-20 start");
  await expect(line("<cac:InvoicePeriod><cbc:EndDate>2026-08-31</cbc:EndDate></cac:InvoicePeriod>"), [], "BR-CO-20 end");
  await expect(line(byId.get("BR-CO-20").ubl), [], "BR-CO-20 snippet");
  const cPeriod = (x) => cii.replace("        </ram:ApplicableTradeTax>\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>", `        </ram:ApplicableTradeTax>\n        ${x}\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>`);
  await expect(cPeriod("<ram:BillingSpecifiedPeriod></ram:BillingSpecifiedPeriod>"), ["BR-CO-20"], "BR-CO-20 CII empty");
  await expect(cPeriod(byId.get("BR-CO-20").cii), [], "BR-CO-20 CII snippet");
});

test("decimal (BR-DEC) pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => [...new Set((await runPlain(xml)).findings.map((f) => f.rule))].sort();
  const expect = async (xml, ids, label) => assert.deepEqual(await hits(xml), [...ids].sort(), label);
  const R = (s, a, b) => { assert.ok(s.includes(a), `anchor missing: ${a}`); return s.replace(a, b); };
  const decF = rules.filter((r) => r.file === "en16931-f.json").map((r) => r.id);
  // Every BR-DEC rule in the official set has a page (BR-DEC-23 is in en16931.json).
  const all = new Set();
  for (const set of SOURCES.en16931.sets) for (const id of officialChecks(set).keys()) if (id.startsWith("BR-DEC-")) all.add(id);
  assert.deepEqual([...all].filter((id) => !byId.has(id)).sort(), []);
  assert.equal(decF.length, 20);
  // Totals: a trailing zero (same value, so no sum rule breaks) fires the rule and UBL-DT-01.
  const tot = { "BR-DEC-09": ["LineExtensionAmount", "350.00"], "BR-DEC-10": ["AllowanceTotalAmount", "0.00"], "BR-DEC-11": ["ChargeTotalAmount", "0.00"],
    "BR-DEC-12": ["TaxExclusiveAmount", "350.00"], "BR-DEC-14": ["TaxInclusiveAmount", "398.50"], "BR-DEC-16": ["PrepaidAmount", "98.50"],
    "BR-DEC-17": ["PayableRoundingAmount", "0.00"], "BR-DEC-18": ["PayableAmount", "300.00"],
    "BR-DEC-19": ["TaxableAmount", "200.00"], "BR-DEC-20": ["TaxAmount", "38.00"] };
  for (const [id, [el, v]] of Object.entries(tot)) await expect(R(ubl, `<cbc:${el} currencyID="EUR">${v}<`, `<cbc:${el} currencyID="EUR">${v}0<`), [id, "UBL-DT-01"], `${id} trailing zero`);
  await expect(R(cii, "<ram:LineTotalAmount>250.00</ram:LineTotalAmount>\n        <ram:AllowanceTotalAmount>", "<ram:LineTotalAmount>250.000</ram:LineTotalAmount>\n        <ram:AllowanceTotalAmount>"), ["BR-DEC-09"], "CII BR-DEC-09 counts characters");
  await expect(R(cii, "<ram:BasisAmount>250.00</ram:BasisAmount>", "<ram:BasisAmount>250.000</ram:BasisAmount>"), ["BR-DEC-19"], "CII BR-DEC-19");
  await expect(R(cii, "<ram:CalculatedAmount>0.00</ram:CalculatedAmount>", "<ram:CalculatedAmount>0.000</ram:CalculatedAmount>"), ["BR-DEC-20"], "CII BR-DEC-20");
  // BR-DEC-13: never fires in UBL (UBL-DT-01 does); in CII it compares values, so 0.000 passes and 0.005 fails.
  await expect(R(ubl, '<cbc:TaxAmount currencyID="EUR">48.50<', '<cbc:TaxAmount currencyID="EUR">48.500<'), ["UBL-DT-01"], "UBL BR-DEC-13 silent, trailing zero");
  await expect(R(ubl, '<cbc:TaxAmount currencyID="EUR">48.50<', '<cbc:TaxAmount currencyID="EUR">48.505<'), ["BR-CO-14", "BR-CO-15", "UBL-DT-01"], "UBL BR-DEC-13 silent, real third decimal");
  const ciiTax = (v) => R(cii, '<ram:TaxTotalAmount currencyID="EUR">0.00<', `<ram:TaxTotalAmount currencyID="EUR">${v}<`);
  await expect(ciiTax("0.000"), [], "CII BR-DEC-13 passes 0.000");
  await expect(ciiTax("0.005"), ["BR-CO-14", "BR-DEC-13"], "CII BR-DEC-13 fails 0.005");
  // BR-DEC-15: the same, for the VAT total in the accounting currency.
  const ubl15 = (v) => R(R(ubl, "<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", "<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode><cbc:TaxCurrencyCode>CHF</cbc:TaxCurrencyCode>"), "</cac:TaxTotal>", `</cac:TaxTotal>\n  <cac:TaxTotal><cbc:TaxAmount currencyID="CHF">${v}</cbc:TaxAmount></cac:TaxTotal>`);
  await expect(ubl15("45.65"), [], "UBL BT-111 snippet values");
  await expect(ubl15("45.6482"), ["UBL-DT-01"], "UBL BR-DEC-15 silent");
  const cii15 = (v) => R(R(cii, "<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", "<ram:TaxCurrencyCode>CHF</ram:TaxCurrencyCode><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>"), '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>', `<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount><ram:TaxTotalAmount currencyID="CHF">${v}</ram:TaxTotalAmount>`);
  await expect(cii15("45.640"), [], "CII BR-DEC-15 passes a trailing zero");
  await expect(cii15("45.6482"), ["BR-DEC-15"], "CII BR-DEC-15 fails a real third decimal");
  await expect(R(cii, "<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", "<ram:TaxCurrencyCode>CHF</ram:TaxCurrencyCode><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>"), ["BR-53", "BR-DEC-15"], "CII BR-DEC-15 also fires with BT-6 and no BT-111");
  // Allowances and charges: the snippets pass the decimal rules; a third decimal in amount or base fires its rule.
  const docAc = (x) => R(ubl, "<cac:TaxTotal>", `${x}\n  <cac:TaxTotal>`);
  const lineAc = (x) => R(ubl, "<cac:Item>", `${x}\n    <cac:Item>`);
  const dec = (ids) => ids.filter((id) => id.startsWith("BR-DEC") || id === "UBL-DT-01");
  const cases = [["BR-DEC-01", "BR-DEC-02", docAc], ["BR-DEC-05", "BR-DEC-06", docAc], ["BR-DEC-24", "BR-DEC-25", lineAc], ["BR-DEC-27", "BR-DEC-28", lineAc]];
  for (const [amt, base, put] of cases) {
    for (const id of [amt, base]) assert.deepEqual(dec(await hits(put(byId.get(id).ubl))), [], `${id} snippet`);
    const s = byId.get(amt).ubl;
    const am = s.match(/<cbc:Amount currencyID="EUR">([\d.]+)</)[1];
    const bm = s.match(/<cbc:BaseAmount currencyID="EUR">([\d.]+)</)[1];
    assert.deepEqual(dec(await hits(put(s.replace(`>${am}<`, `>${am}0<`)))), [amt, "UBL-DT-01"], `${amt} fires`);
    assert.deepEqual(dec(await hits(put(s.replace(`>${bm}<`, `>${bm}0<`)))), [base, "UBL-DT-01"], `${base} fires`);
  }
  // The totals and VAT-breakdown snippets put back make the file clean.
  await expect(R(ubl, ubl.match(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/)[0], byId.get("BR-DEC-09").ubl), [], "totals snippet");
  await expect(R(cii, cii.match(/<ram:SpecifiedTradeSettlementHeaderMonetarySummation>[\s\S]*?<\/ram:SpecifiedTradeSettlementHeaderMonetarySummation>/)[0], byId.get("BR-DEC-09").cii.replace(/350\.00/g, "250.00").replace(/48\.50/g, "0.00").replace(/398\.50/g, "250.00").replace(/98\.50/g, "0.00").replace(/300\.00/g, "250.00")), [], "CII totals snippet, the base invoice's figures");
  // The worked examples in the text are right: 3 % of 1234.56, 10 % of 28.88, 2.5 % of 123.45, 19 % of 255.29, a third of 398.50.
  const r2 = (x) => (Math.round(x * 100) / 100).toFixed(2);
  assert.equal(r2(1234.56 * 0.03), "37.04"); assert.equal(r2(7 * 4.125 + 1e-9), "28.88"); assert.equal(r2(28.88 * 0.1), "2.89");
  assert.equal(r2(123.45 * 0.025), "3.09"); assert.equal(r2(123.45 - 3.09), "120.36"); assert.equal(r2(123.45 + 3.09), "126.54");
  assert.equal(r2(255.29 * 0.19), "48.51"); assert.equal((255.29 * 0.19).toFixed(4), "48.5051"); assert.equal(r2(398.5 / 3), "132.83");
  assert.equal((48.5 * 0.9412).toFixed(4), "45.6482"); assert.equal((1234.56 * 0.03).toFixed(4), "37.0368"); assert.equal((123.45 * 0.025).toFixed(5), "3.08625");
});

test("tax representative, VAT breakdown, card, currency, delivery and BR-CO pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchF = rules.filter((r) => r.file === "en16931-g.json").map((r) => r.id).sort();
  assert.deepEqual(batchF, ["BR-18", "BR-19", "BR-20", "BR-28", "BR-45", "BR-46", "BR-47", "BR-51", "BR-52", "BR-53", "BR-54", "BR-56", "BR-57",
    "BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08", "BR-CO-21", "BR-CO-22", "BR-CO-23", "BR-CO-24"]);
  // With this batch every BR and BR-CO rule of the core set has a page (the VAT-category, BR-CL and BR-DEC ones not all yet).
  const core = new Set();
  for (const set of SOURCES.en16931.sets) for (const id of officialChecks(set).keys()) if (/^BR-(\d+|CO-\d+)$/.test(id)) core.add(id);
  const ids = new Set(rules.map((r) => r.id));
  assert.deepEqual([...core].filter((id) => !ids.has(id)).sort(), [], "a core BR-nn or BR-CO rule has no page");

  // Seller tax representative (BR-18, -19, -20, -56): the snippet is clean in both syntaxes; each gap fires what its page says.
  const rep = byId.get("BR-18");
  for (const id of ["BR-19", "BR-20", "BR-56"]) { assert.equal(byId.get(id).ubl, rep.ubl, `${id} shares the UBL snippet`); assert.equal(byId.get(id).cii, rep.cii, `${id} shares the CII snippet`); }
  const uRep = (s) => ubl.replace("<cac:PaymentMeans>", `${s}\n  <cac:PaymentMeans>`);
  const cRep = (s) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>\n      ${s}`);
  await expect(uRep(rep.ubl), [], "tax representative UBL snippet");
  await expect(cRep(rep.cii), [], "tax representative CII snippet");
  await expect(uRep(rep.ubl.replace("<cbc:Name>Tax Rep SARL</cbc:Name>", "<cbc:Name> </cbc:Name>")), ["BR-18"], "BR-18: spaces only");
  await expect(cRep(rep.cii.replace("<ram:Name>Tax Rep SARL</ram:Name>", "")), ["BR-18"], "BR-18 CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:PostalAddress>[\s\S]*?<\/cac:PostalAddress>/, "")), ["BR-19"], "BR-19 alone in UBL");
  await expect(cRep(rep.cii.replace(/\n\s*<ram:PostalTradeAddress>[\s\S]*?<\/ram:PostalTradeAddress>/, "")), ["BR-19", "BR-20"], "BR-19 with BR-20 in CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:Country>.*<\/cac:Country>/, "")), ["BR-20"], "BR-20");
  await expect(uRep(rep.ubl.replace("<cbc:IdentificationCode>FR</cbc:IdentificationCode>", "<cbc:IdentificationCode></cbc:IdentificationCode>")), ["BR-20", "BR-CL-14"], "BR-20: an empty code also fails BR-CL-14");
  await expect(cRep(rep.cii.replace(/\n\s*<ram:CountryID>FR<\/ram:CountryID>/, "")), ["BR-20"], "BR-20 CII");
  await expect(uRep(rep.ubl.replace(/\n\s*<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/, "")), ["BR-56"], "BR-56");
  await expect(uRep(rep.ubl.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>FC</cbc:ID>")), ["BR-56"], "BR-56: another tax scheme");
  await expect(uRep(rep.ubl.replace("<cbc:CompanyID>FR61954506077</cbc:CompanyID>", "<cbc:CompanyID></cbc:CompanyID>")), ["BR-CO-09"], "UBL: an empty number passes BR-56, fails BR-CO-09");
  await expect(cRep(rep.cii.replace('schemeID="VA">FR61954506077', 'schemeID="FC">FR61954506077')), ["BR-56"], "BR-56 CII: schemeID FC");
  await expect(cRep(rep.cii.replace('schemeID="VA">FR61954506077', 'schemeID="VA">')), ["BR-56", "BR-CO-09"], "BR-56 CII: empty");

  // BR-28: a negative gross price fails; zero passes; EN 16931 does not check gross less discount against net.
  const p1 = '<cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>';
  const gross = byId.get("BR-28");
  await expect(ubl.replace(p1, gross.ubl), [], "BR-28 UBL snippet");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">-120.00<")), ["BR-28"], "BR-28");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">0.00<")), [], "BR-28: zero passes");
  await expect(ubl.replace(p1, gross.ubl.replace(">120.00<", ">150.00<")), [], "BR-28 page: 150.00 less 20.00 next to 100.00 passes EN 16931");
  const ciiAgreement = /<ram:SpecifiedLineTradeAgreement>[\s\S]*?<\/ram:SpecifiedLineTradeAgreement>/;
  await expect(cii.replace(ciiAgreement, gross.cii), [], "BR-28 CII snippet");
  await expect(cii.replace(ciiAgreement, gross.cii.replace(">30.00<", ">-30.00<")), ["BR-28"], "BR-28 CII");
  for (const set of ["peppol-ubl"]) {
    const ids = new Set();
    for (const p of JSON.parse(fs.readFileSync(new URL(`../plain/${set}.json`, import.meta.url), "utf8")).patterns) for (const r of p.rules) for (const c of r.checks) if (/Gross price - Allowance amount/.test(c.text)) ids.add(c.id);
    assert.deepEqual([...ids], ["PEPPOL-EN16931-R046"], "the Peppol rule the BR-28 page names");
  }

  // VAT breakdown (BR-45, -46, -47): the companions differ by syntax as the pages say.
  const bd = byId.get("BR-45");
  for (const id of ["BR-46", "BR-47"]) { assert.equal(byId.get(id).ubl, bd.ubl); assert.equal(byId.get(id).cii, bd.cii); }
  const sub19 = /<cac:TaxSubtotal>\s*<cbc:TaxableAmount currencyID="EUR">200.00[\s\S]*?<\/cac:TaxSubtotal>/;
  const ciiTax = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const uBd = (f) => ubl.replace(sub19, f(bd.ubl));
  const cBd = (f) => cii.replace(ciiTax, f(bd.cii));
  await expect(uBd((s) => s), [], "breakdown UBL snippet");
  await expect(cBd((s) => s), [], "breakdown CII snippet");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:TaxableAmount[^\n]*/, "")), ["BR-45", "BR-CO-17", "BR-S-08", "BR-S-09"], "BR-45 UBL");
  await expect(cBd((s) => s.replace(/\n\s*<ram:BasisAmount>[^\n]*/, "")), ["BR-45", "BR-AE-08"], "BR-45 CII");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:TaxAmount[^\n]*/, "")), ["BR-46", "BR-CO-14", "BR-CO-17", "BR-S-09"], "BR-46 UBL");
  await expect(cBd((s) => s.replace(/\n\s*<ram:CalculatedAmount>[^\n]*/, "")), ["BR-46", "BR-AE-09", "BR-CO-17"], "BR-46 CII: a 0.00 amount left out");
  await expect(uBd((s) => s.replace(/\n\s*<cbc:ID>S<\/cbc:ID>/, "")), ["BR-47"], "BR-47 UBL");
  await expect(uBd((s) => s.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>GST</cbc:ID>")), ["BR-47", "BR-48", "BR-CO-17"], "BR-47 UBL: another tax scheme");
  await expect(uBd((s) => s.replace("<cac:TaxScheme><cbc:ID>VAT</cbc:ID>", "<cac:TaxScheme><cbc:ID>vat</cbc:ID>")), [], "BR-47 UBL: vat in lower case passes");
  await expect(cBd((s) => s.replace(/\n\s*<ram:CategoryCode>AE<\/ram:CategoryCode>/, "")), ["BR-47", "BR-AE-01"], "BR-47 CII");

  // BR-51: at most 10 characters, masked or not; the last four digits pass.
  const card = byId.get("BR-51");
  const uCard = (pan) => ubl.replace(/<cac:PaymentMeans>[\s\S]*?<\/cac:PaymentMeans>/, card.ubl.replace(">1111<", `>${pan}<`));
  await expect(uCard("1111"), [], "BR-51 UBL snippet");
  await expect(uCard("4111111111111111"), ["BR-51"], "BR-51 full number");
  await expect(uCard("411111******1111"), ["BR-51"], "BR-51 masked number");
  await expect(uCard("4111111111"), [], "BR-51: 10 characters pass");
  const cCard = (pan) => cii.replace(/<ram:SpecifiedTradeSettlementPaymentMeans>[\s\S]*?<\/ram:SpecifiedTradeSettlementPaymentMeans>/, card.cii.replace(">1111<", `>${pan}<`));
  await expect(cCard("1111"), [], "BR-51 CII snippet");
  await expect(cCard("4111111111111111"), ["BR-51"], "BR-51 CII");
  assert.ok(card.en.meaning.includes("BT-87") && card.terms.includes("BT-87"), "the card number is BT-87");
  // The two syntaxes disagree, as the page says: UBL warns and names BT-87, CII is fatal and names BT-97.
  assert.deepEqual(["en16931-ubl", "en16931-cii"].map((set) => { const c = officialChecks(set).get("BR-51")[0]; return [c.flag, c.text.match(/\(BT-\d+\)/)[0]]; }), [["warning", "(BT-87)"], ["fatal", "(BT-97)"]]);

  // BR-52: an empty or missing reference fails.
  const adr = byId.get("BR-52");
  const uAdr = (s) => ubl.replace("<cac:AccountingSupplierParty>", `${s}\n  <cac:AccountingSupplierParty>`);
  await expect(uAdr(adr.ubl), [], "BR-52 UBL snippet");
  await expect(uAdr(adr.ubl.replace("<cbc:ID>Timesheet-2026-08</cbc:ID>", "<cbc:ID></cbc:ID>")), ["BR-52"], "BR-52 empty");
  await expect(uAdr(adr.ubl.replace(/\n\s*<cbc:ID>Timesheet-2026-08<\/cbc:ID>/, "")), ["BR-52"], "BR-52 missing");
  await expect(cRep(adr.cii), [], "BR-52 CII snippet");
  await expect(cRep(adr.cii.replace("Timesheet-2026-08", "")), ["BR-52"], "BR-52 CII empty");

  // BR-53: UBL accepts a tax currency equal to the invoice currency; CII refuses it, and adds BR-DEC-15 when the amount is missing.
  const tc = byId.get("BR-53");
  const [, uCode, uTotal] = tc.ubl.match(/^(<cbc:TaxCurrencyCode>.*<\/cbc:TaxCurrencyCode>)[\s\S]*?(<cac:TaxTotal>[\s\S]*<\/cac:TaxTotal>)$/);
  const withCode = (code) => ubl.replace("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>", `<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>\n  ${code}`);
  await expect(withCode(uCode), ["BR-53"], "BR-53 UBL");
  await expect(withCode(uCode).replace("</cac:TaxTotal>", `</cac:TaxTotal>\n  ${uTotal}`), [], "BR-53 UBL snippet");
  await expect(withCode("<cbc:TaxCurrencyCode>EUR</cbc:TaxCurrencyCode>"), [], "BR-53 UBL: the invoice currency passes");
  const cCode = (code) => cii.replace("<ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>", `${code}\n      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>`);
  await expect(cCode("<ram:TaxCurrencyCode>PLN</ram:TaxCurrencyCode>"), ["BR-53", "BR-DEC-15"], "BR-53 CII with BR-DEC-15");
  await expect(cCode("<ram:TaxCurrencyCode>EUR</ram:TaxCurrencyCode>"), ["BR-53"], "BR-53 CII: the invoice currency fails");
  await expect(cCode("<ram:TaxCurrencyCode>PLN</ram:TaxCurrencyCode>").replace('<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>', '<ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount>\n        <ram:TaxTotalAmount currencyID="PLN">0.00</ram:TaxTotalAmount>'), [], "BR-53 CII: both totals");
  assert.match(tc.cii, /<ram:TaxTotalAmount currencyID="EUR">[\s\S]*<ram:TaxTotalAmount currencyID="PLN">/);

  // BR-54: both elements needed; an empty value passes; CII adds CII-SR-072.
  const at = byId.get("BR-54");
  const uAt = (s) => ubl.replace('</cac:ClassifiedTaxCategory>\n    </cac:Item>\n    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00', `</cac:ClassifiedTaxCategory>\n      ${s}\n    </cac:Item>\n    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00`);
  await expect(uAt(at.ubl), [], "BR-54 UBL snippet");
  await expect(uAt(at.ubl.replace(/\n\s*<cbc:Value>Black<\/cbc:Value>/, "")), ["BR-54"], "BR-54 no value");
  await expect(uAt(at.ubl.replace(/\n\s*<cbc:Name>Colour<\/cbc:Name>/, "")), ["BR-54"], "BR-54 no name");
  await expect(uAt(at.ubl.replace("<cbc:Value>Black</cbc:Value>", "<cbc:Value></cbc:Value>")), [], "BR-54: an empty value passes");
  const cAt = (s) => cii.replace("<ram:Name>Software integration hours</ram:Name>", `<ram:Name>Software integration hours</ram:Name>${s}`);
  await expect(cAt(at.cii), [], "BR-54 CII snippet");
  await expect(cAt(at.cii.replace(/\n\s*<ram:Value>Black<\/ram:Value>/, "")), ["BR-54", "CII-SR-072"], "BR-54 CII with CII-SR-072");

  // BR-57: UBL checks only the element; CII also an empty code; a ship-to party without an address passes.
  const dl = byId.get("BR-57");
  const uDel = (s) => ubl.replace("<cac:PaymentMeans>", `${s}\n  <cac:PaymentMeans>`);
  await expect(uDel(dl.ubl), [], "BR-57 UBL snippet");
  await expect(uDel(dl.ubl.replace(/\n\s*<cac:Country>.*<\/cac:Country>/, "")), ["BR-57"], "BR-57");
  await expect(uDel(dl.ubl.replace("<cbc:IdentificationCode>DE</cbc:IdentificationCode>", "<cbc:IdentificationCode></cbc:IdentificationCode>")), ["BR-CL-14"], "BR-57 page: UBL empty code is BR-CL-14");
  const cDel = (s) => cii.replace("<ram:ApplicableHeaderTradeDelivery/>", s);
  await expect(cDel(dl.cii), [], "BR-57 CII snippet");
  await expect(cDel(dl.cii.replace(/\n\s*<ram:CountryID>DE<\/ram:CountryID>/, "")), ["BR-57"], "BR-57 CII");
  await expect(cDel(dl.cii.replace("<ram:CountryID>DE</ram:CountryID>", "<ram:CountryID></ram:CountryID>")), ["BR-57", "BR-CL-14"], "BR-57 CII empty code");
  await expect(cDel(dl.cii.replace(/\n\s*<ram:PostalTradeAddress>[\s\S]*?<\/ram:PostalTradeAddress>/, "")), [], "BR-57 CII: no address passes");

  // BR-CO-20: an empty line period fails, one date passes; the snippet is clean in both syntaxes.
  const lp = byId.get("BR-CO-20");
  const uLp = (s) => ubl.replace('<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cac:Item>', `<cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    ${s}\n    <cac:Item>`);
  await expect(uLp(lp.ubl), [], "BR-CO-20 UBL snippet");
  await expect(uLp("<cac:InvoicePeriod></cac:InvoicePeriod>"), ["BR-CO-20"], "BR-CO-20");
  await expect(uLp(lp.ubl.replace(/\n\s*<cbc:EndDate>.*<\/cbc:EndDate>/, "")), [], "BR-CO-20: a start date alone passes");
  const cLp = (s) => cii.replace("<ram:SpecifiedTradeSettlementLineMonetarySummation>", `${s}\n        <ram:SpecifiedTradeSettlementLineMonetarySummation>`);
  await expect(cLp(lp.cii), [], "BR-CO-20 CII snippet");
  await expect(cLp("<ram:BillingSpecifiedPeriod></ram:BillingSpecifiedPeriod>"), ["BR-CO-20"], "BR-CO-20 CII");

  // BR-CO-05 to -08 never fire (the allowance test above asserts their test is true()); each names the rule that does,
  // and BR-CO-21 to -24 share their twins' snippets (their firing together is asserted in the allowance test above).
  const twins = { "BR-CO-05": "BR-33", "BR-CO-06": "BR-36", "BR-CO-07": "BR-41", "BR-CO-08": "BR-43", "BR-CO-21": "BR-33", "BR-CO-22": "BR-38", "BR-CO-23": "BR-42", "BR-CO-24": "BR-44" };
  for (const [id, twin] of Object.entries(twins)) {
    assert.equal(byId.get(id).ubl, byId.get(twin).ubl, `${id} shows ${twin}'s UBL snippet`);
    assert.equal(byId.get(id).cii, byId.get(twin).cii, `${id} shows ${twin}'s CII snippet`);
  }
  for (const id of ["BR-CO-05", "BR-CO-06", "BR-CO-07", "BR-CO-08"]) for (const lang of langsOf(byId.get(id))) assert.match(byId.get(id)[lang].meaning, /true\(\)/, `${id}/${lang} says the test is true()`);
});
