// VAT category rule pages: their claims under the official EN 16931 rules.
// Split out of rules.test.mjs (2026-12-05) so the official-rule runs, once that suite's one
// 50-second file, spread over the test runner's workers; the shared fixtures are in claims-kit.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { byId, engine, example, runPlain, rules } from "./claims-kit.mjs";

test("VAT category pages' claims hold under the official EN 16931 rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const ubl0 = example.replace(XR, "urn:cen.eu:en16931:2017");
  const cii0 = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8");
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const expect = async (xml, ids, label) => assert.deepEqual([...(await hits(xml))].sort(), [...ids].sort(), label);
  const batchE = rules.filter((r) => r.file === "en16931-e.json").map((r) => r.id).sort();
  assert.equal(batchE.length, 32);
  // UBL: line 1 only (200.00), one breakdown entry, nothing prepaid; category, rates and reason as given.
  const REASON = { E: "Kleinunternehmer gemäß § 19 UStG", AE: "Reverse charge", K: "Intra-community supply", G: "Export outside the EU", O: "Not subject to VAT", Z: null, S: null };
  const ubl = (c, o = {}) => {
    const { pct = c === "O" ? null : c === "S" ? "19" : "0", reason = REASON[c], buyerVat = { AE: "DE123456789", K: "FR40303265045" }[c], sellerTax = c === "O" ? "none" : "vat", lineCat = c, linePct = pct, bdCat = c, extraBd = "", tax = c === "S" ? "38.00" : "0.00" } = o;
    const p = (v) => (v === null ? "" : `\n        <cbc:Percent>${v}</cbc:Percent>`);
    const r = reason === null ? "" : `\n        <cbc:TaxExemptionReason>${reason}</cbc:TaxExemptionReason>`;
    const gross = (200 + Number(tax)).toFixed(2);
    let x = ubl0.replace(/<cac:InvoiceLine>\s*<cbc:ID>2<\/cbc:ID>[\s\S]*?<\/cac:InvoiceLine>\s*/, "")
      .replace(/<cac:TaxTotal>[\s\S]*?<\/cac:TaxTotal>/, `<cac:TaxTotal>\n    <cbc:TaxAmount currencyID="EUR">${tax}</cbc:TaxAmount>\n    <cac:TaxSubtotal>\n      <cbc:TaxableAmount currencyID="EUR">200.00</cbc:TaxableAmount>\n      <cbc:TaxAmount currencyID="EUR">${tax}</cbc:TaxAmount>\n      <cac:TaxCategory>\n        <cbc:ID>${bdCat}</cbc:ID>${p(pct)}${r}\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n      </cac:TaxCategory>\n    </cac:TaxSubtotal>${extraBd}\n  </cac:TaxTotal>`)
      .replace(/<cac:LegalMonetaryTotal>[\s\S]*?<\/cac:LegalMonetaryTotal>/, `<cac:LegalMonetaryTotal>\n    <cbc:LineExtensionAmount currencyID="EUR">200.00</cbc:LineExtensionAmount>\n    <cbc:TaxExclusiveAmount currencyID="EUR">200.00</cbc:TaxExclusiveAmount>\n    <cbc:TaxInclusiveAmount currencyID="EUR">${gross}</cbc:TaxInclusiveAmount>\n    <cbc:PayableAmount currencyID="EUR">${gross}</cbc:PayableAmount>\n  </cac:LegalMonetaryTotal>`)
      .replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, `<cac:ClassifiedTaxCategory>\n        <cbc:ID>${lineCat}</cbc:ID>${p(linePct)}\n        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n      </cac:ClassifiedTaxCategory>`);
    if (buyerVat) x = x.replace("<cac:PartyLegalEntity><cbc:RegistrationName>Customer AG", `<cac:PartyTaxScheme><cbc:CompanyID>${buyerVat}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>\n      <cac:PartyLegalEntity><cbc:RegistrationName>Customer AG`);
    if (sellerTax !== "vat") x = x.replace(/<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyTaxScheme>/, sellerTax === "fc" ? "<cac:PartyTaxScheme><cbc:CompanyID>201/123/45678</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>" : "");
    if (c === "O" || o.legalId) x = x.replace("<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName>", "<cbc:RegistrationName>Supplier GmbH</cbc:RegistrationName><cbc:CompanyID>HRB 12345</cbc:CompanyID>");
    if (c === "K") x = x.replace("<cac:PaymentMeans>", "<cac:Delivery><cbc:ActualDeliveryDate>2026-08-20</cbc:ActualDeliveryDate><cac:DeliveryLocation><cac:Address><cac:Country><cbc:IdentificationCode>FR</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation></cac:Delivery>\n  <cac:PaymentMeans>");
    return x;
  };
  // CII: the reverse-charge base (one 250.00 line) switched to another category.
  const cii = (c) => {
    let x = cii0.replaceAll("<ram:CategoryCode>AE</ram:CategoryCode>", `<ram:CategoryCode>${c}</ram:CategoryCode>`);
    x = REASON[c] === null ? x.replace("<ram:ExemptionReason>Reverse charge</ram:ExemptionReason>\n", "") : x.replace(">Reverse charge</ram:ExemptionReason>", `>${REASON[c]}</ram:ExemptionReason>`);
    if (c === "O") x = x.replace(/<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">[^<]*<\/ram:ID><\/ram:SpecifiedTaxRegistration>/g, "").replaceAll("<ram:RateApplicablePercent>0</ram:RateApplicablePercent>", "").replace("<ram:Name>Supplier GmbH</ram:Name>", "<ram:Name>Supplier GmbH</ram:Name><ram:SpecifiedLegalOrganization><ram:ID>HRB 12345</ram:ID></ram:SpecifiedLegalOrganization>");
    if (c === "K") x = x.replace("<ram:ApplicableHeaderTradeDelivery/>", '<ram:ApplicableHeaderTradeDelivery><ram:ShipToTradeParty><ram:PostalTradeAddress><ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">20260820</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent></ram:ApplicableHeaderTradeDelivery>');
    return x;
  };
  const P = { E: "BR-E", AE: "BR-AE", K: "BR-IC", G: "BR-G", O: "BR-O", Z: "BR-Z" };
  const CATS = Object.keys(P);
  const ublBd = /<cac:TaxSubtotal>[\s\S]*?<\/cac:TaxSubtotal>/;
  const ciiBd = /<ram:ApplicableTradeTax>\s*<ram:CalculatedAmount>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const ciiLine = /<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>[\s\S]*?<\/ram:ApplicableTradeTax>/;
  const ublBase = (x, v) => x.replace('<cbc:TaxableAmount currencyID="EUR">200.00', `<cbc:TaxableAmount currencyID="EUR">${v}`);
  const ciiBase = (x, v) => x.replace("<ram:BasisAmount>250.00", `<ram:BasisAmount>${v}`);
  const sub = (c) => `\n    <cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">0.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">0.00</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${c}</cbc:ID><cbc:Percent>${c === "S" ? 19 : 0}</cbc:Percent>${REASON[c] ? "<cbc:TaxExemptionReason>x</cbc:TaxExemptionReason>" : ""}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`;
  for (const c of CATS) {
    await expect(ubl(c), [], `${c}: UBL base is clean`);
    await expect(cii(c), [], `${c}: CII base is clean`);
    // Breakdown snippets (01, 08, 09, 10) and line snippets (05) put back make the file clean.
    for (const n of ["01", "08", "09", "10"]) {
      const r = byId.get(`${P[c]}-${n}`);
      if (!r || r.file !== "en16931-e.json") continue;
      await expect(ubl(c).replace(ublBd, r.ubl.replace("<cac:TaxTotal>", "").replace(/<\/cac:TaxTotal>|<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>\s*(?=<cac:TaxSubtotal>)/g, "")), [], `${r.id} UBL snippet`);
      await expect(cii(c).replace(ciiBd, r.cii), [], `${r.id} CII snippet`);
    }
    const r05 = byId.get(`${P[c]}-05`);
    if (r05 && r05.file === "en16931-e.json") {
      await expect(ubl(c).replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, r05.ubl), [], `${r05.id} UBL snippet`);
      await expect(cii(c).replace(ciiLine, `<ram:SpecifiedLineTradeSettlement>${r05.cii}`), [], `${r05.id} CII snippet`);
    }
    // 08: UBL exact; CII under 1.00 passes except for O, which is exact.
    await expect(ublBase(ubl(c), "199.99"), [`${P[c]}-08`], `${c}-08 UBL 0.01 off`);
    await expect(ciiBase(cii(c), "249.50"), c === "O" ? ["BR-O-08"] : [], `${c}-08 CII 0.50 off`);
    await expect(ciiBase(cii(c), "249.01"), c === "O" ? ["BR-O-08"] : [], `${c}-08 CII 0.99 off`);
    await expect(ciiBase(cii(c), "249.00"), [`${P[c]}-08`], `${c}-08 CII 1.00 off`);
    // 09: a tax amount brings BR-CO-17 and BR-CO-15 (totals raised too) or BR-CO-14 (breakdown only).
    await expect(ubl(c).replace(/<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>/g, '<cbc:TaxAmount currencyID="EUR">38.00</cbc:TaxAmount>'), [`${P[c]}-09`, "BR-CO-15", "BR-CO-17"], `${c}-09 UBL, both amounts`);
    await expect(ubl(c).replace(/(<cac:TaxSubtotal>[\s\S]*?)<cbc:TaxAmount currencyID="EUR">0.00/, '$1<cbc:TaxAmount currencyID="EUR">38.00'), [`${P[c]}-09`, "BR-CO-14", "BR-CO-17"], `${c}-09 UBL, breakdown only`);
    // A wrong category in the breakdown: the category's own -01 (BR-E-01 already has a page); a reason left on S is BR-S-10.
    await expect(ubl(c, { bdCat: "S", reason: null, pct: "0", linePct: c === "O" ? null : "0" }), [`${P[c]}-01`, "BR-S-01", "BR-S-08"], `${c}-01 UBL no entry`);
    if (c !== "O" && c !== "Z") await expect(ubl(c, { bdCat: "S" }), [`${P[c]}-01`, "BR-S-01", "BR-S-08", "BR-S-10"], `${c}-01 UBL, S entry keeps the reason`);
    if (c !== "O") {
      // Two entries of the category fail -01 and -08; an entry with no line of the category: UBL -08, CII -01 and -08.
      await expect(ubl(c, { extraBd: sub(c) }), [`${P[c]}-01`, `${P[c]}-08`], `${c}-01 two entries`);
      await expect(ubl(c, { lineCat: "S", linePct: "19" }), [`${P[c]}-08`, "BR-S-01"], `${c} entry without a line, UBL`);
      await expect(cii(c).replace(new RegExp(`(<ram:SpecifiedLineTradeSettlement>\\s*<ram:ApplicableTradeTax>\\s*<ram:TypeCode>VAT</ram:TypeCode>\\s*)<ram:CategoryCode>${c}</ram:CategoryCode>`), "$1<ram:CategoryCode>S</ram:CategoryCode>"), [`${P[c]}-01`, `${P[c]}-08`, "BR-S-01", "BR-S-05"], `${c} entry without a line, CII`);
      // 05: rate 19 or no rate on the line; the same rate in the breakdown adds BR-CO-17.
      await expect(ubl(c, { linePct: "19" }), [`${P[c]}-05`], `${c}-05 rate 19`);
      await expect(ubl(c, { linePct: null }), [`${P[c]}-05`], `${c}-05 no rate`);
      await expect(ubl(c, { pct: "19" }), [`${P[c]}-05`, "BR-CO-17"], `${c}-05 rate 19 on line and breakdown`);
      await expect(cii(c).replace(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>[\s\S]*?)<ram:RateApplicablePercent>0<\/ram:RateApplicablePercent>/, "$1"), [`${P[c]}-05`], `${c}-05 CII no rate`);
    }
    // 10 (and E-10, AE-10): a code alone passes, an empty element passes, none fails.
    if (c !== "Z") {
      await expect(ubl(c, { reason: null }), [`${P[c]}-10`], `${c}-10 no reason`);
      await expect(ubl(c, { reason: "" }), [], `${c}-10 empty reason passes`);
      await expect(cii(c).replace(/<ram:ExemptionReason>[^<]*<\/ram:ExemptionReason>/, "<ram:ExemptionReason></ram:ExemptionReason>"), [], `${c}-10 CII empty reason passes`);
    }
  }
  // 02: a tax number (FC) satisfies E-02 and Z-02 but then BR-CO-26 wants BT-29/BT-30; G-02 and IC-02 want the VAT number.
  for (const c of ["E", "Z", "G", "K", "AE"]) await expect(ubl(c, { sellerTax: "none" }), [{ AE: "BR-AE-02", K: "BR-IC-02" }[c] ?? `${P[c]}-02`, "BR-CO-26"], `${c}: no seller tax id`);
  await expect(ubl("E", { sellerTax: "fc" }), ["BR-CO-26"], "E-02: FC passes, BR-CO-26 remains");
  await expect(ubl("E", { sellerTax: "fc", legalId: true }), [], "E-02: FC + legal id is clean");
  await expect(ubl("G", { sellerTax: "fc", legalId: true }), ["BR-G-02"], "G-02: FC alone fails");
  const sellerTaxUbl = /<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyLegalEntity>/;
  for (const id of ["BR-E-02", "BR-Z-02"]) await expect(ubl(id === "BR-E-02" ? "E" : "Z").replace(sellerTaxUbl, byId.get(id).ubl), [], `${id} UBL snippet`);
  await expect(ubl("G").replace(/<cac:PartyTaxScheme>\s*<cbc:CompanyID>DE136695976[\s\S]*?<\/cac:PartyTaxScheme>/, byId.get("BR-G-02").ubl), [], "BR-G-02 UBL snippet");
  const sellerCii = /<ram:PostalTradeAddress><ram:CountryID>DE<\/ram:CountryID><\/ram:PostalTradeAddress>\s*<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">DE136695976<\/ram:ID><\/ram:SpecifiedTaxRegistration>/;
  for (const [id, c] of [["BR-E-02", "E"], ["BR-Z-02", "Z"], ["BR-G-02", "G"]]) {
    const s = byId.get(id).cii;
    await expect(cii(c).replace(sellerCii, id === "BR-G-02" ? `<ram:PostalTradeAddress><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>${s}` : s), [], `${id} CII snippet`);
  }
  await expect(cii("G").replace(sellerCii, byId.get("BR-E-02").cii), ["BR-G-02"], "G-02 CII: FC fails");
  // O-02: any of the seller's or the buyer's VAT number fails; the snippet's seller party is clean.
  await expect(ubl("O", { sellerTax: "vat" }), ["BR-O-02"], "O-02 seller VAT");
  await expect(ubl("O", { buyerVat: "DE123456789" }), ["BR-O-02"], "O-02 buyer VAT");
  const addr = ubl("O").match(/<cac:PostalAddress>\s*<cbc:StreetName>[\s\S]*?<\/cac:PostalAddress>/)[0];
  await expect(ubl("O").replace(/<cac:AccountingSupplierParty>[\s\S]*?<\/cac:AccountingSupplierParty>/, byId.get("BR-O-02").ubl.replace("<!-- no cac:PartyTaxScheme with the VAT scheme -->", addr)), [], "BR-O-02 UBL snippet");
  await expect(cii("O").replace(/<ram:SellerTradeParty>[\s\S]*?<\/ram:SellerTradeParty>/, byId.get("BR-O-02").cii), [], "BR-O-02 CII snippet");
  // O-05: a rate of 0 fails.
  await expect(ubl("O", { linePct: "0" }), ["BR-O-05"], "O-05 rate 0");
  await expect(ubl("O", { linePct: "0", pct: "0" }), ["BR-O-05"], "O-05 rate 0 on line and breakdown");
  // O-11/O-12: an S entry beside O; an S line under an O breakdown (UBL with O-08, CII with O-01 and O-11).
  await expect(ubl("O", { extraBd: sub("S") }), ["BR-O-11", "BR-S-01", "BR-S-08"], "O-11 UBL");
  await expect(ubl("O", { lineCat: "S", linePct: "19" }), ["BR-O-08", "BR-O-12", "BR-S-01", "BR-S-02"], "O-12 UBL");
  await expect(cii("O").replace(/(<ram:SpecifiedLineTradeSettlement>\s*<ram:ApplicableTradeTax>\s*<ram:TypeCode>VAT<\/ram:TypeCode>\s*)<ram:CategoryCode>O<\/ram:CategoryCode>/, "$1<ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>19</ram:RateApplicablePercent>"), ["BR-O-01", "BR-O-08", "BR-O-11", "BR-O-12", "BR-S-01", "BR-S-02"], "O-11 + O-12 CII");
  await expect(ubl("O").replace(/<cac:TaxTotal>[\s\S]*?<\/cac:TaxTotal>/, byId.get("BR-O-11").ubl), [], "BR-O-11 UBL snippet");
  await expect(ubl("O").replace(/<cac:ClassifiedTaxCategory>[\s\S]*?<\/cac:ClassifiedTaxCategory>/, byId.get("BR-O-12").ubl), [], "BR-O-12 UBL snippet");
  // S-10: a text, a code or an empty element on an S entry fails; the snippet is clean.
  await expect(ubl("S"), [], "S base is clean");
  await expect(ubl("S", { reason: "USt 19 %" }), ["BR-S-10"], "S-10 text");
  await expect(ubl("S", { reason: "" }), ["BR-S-10"], "S-10 empty element");
  await expect(ubl("S", { reason: "x" }).replace(/<cbc:TaxExemptionReason>x<\/cbc:TaxExemptionReason>/, "<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>"), ["BR-S-10"], "S-10 code");
  await expect(ubl("S", { reason: "x" }).replace(ublBd, byId.get("BR-S-10").ubl), [], "BR-S-10 snippet");
});
