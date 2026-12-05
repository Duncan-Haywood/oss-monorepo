// Peppol batch 2 rule pages: their claims under the official OpenPeppol rules.
// Split out of rules.test.mjs (2026-12-05) so the official-rule runs, once that suite's one
// 50-second file, spread over the test runner's workers; the shared fixtures are in claims-kit.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { byId, engine, example, part, runPlain, rules } from "./claims-kit.mjs";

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
