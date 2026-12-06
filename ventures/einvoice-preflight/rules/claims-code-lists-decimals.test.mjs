import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { SOURCES, byId, engine, example, official, officialChecks, part, rules, runPlain } from "./claims-harness.mjs";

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
