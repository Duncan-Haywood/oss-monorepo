import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { SOURCES, byId, engine, example, officialChecks, rules, runPlain } from "./claims-harness.mjs";
import { langsOf } from "./build.mjs";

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
