import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { official } from "./build.mjs";
import { byId, engine, example, rules, runPlain } from "./claims-harness.mjs";

// What the BR-FR pages say fires, and what they say passes, on FNFE's own example invoice
// (fixtures/fr-fnfe/uc1-en16931-ubl.xml) with one thing changed; the engine as above.
test("BR-FR pages' claims hold on FNFE's example invoice under the official French rules", { skip: engine }, async () => {
  const base = fs.readFileSync(new URL("../fixtures/fr-fnfe/uc1-en16931-ubl.xml", import.meta.url), "utf8").replace(/^\uFEFF/, "");
  const code = (id) => id.match(/^(BR-FR-(?:[A-Z]+-)?\d+)/)?.[1] || id;
  const fr = async (xml) => [...new Set((await runPlain(xml, { profile: "france" })).findings.filter((f) => f.source === "cius-fr-schematron").map((f) => code(f.rule)))].sort();
  const b2b = (x) => x.replace("<cbc:Note>#REG#", "<cbc:Note>#BAR#B2B</cbc:Note>\n<cbc:Note>#REG#");
  const buyerEndpoint = (x, v) => x.replace('<cbc:EndpointID schemeID="0225">200000008<', `<cbc:EndpointID ${v}<`);
  const notes = base.replace(/<cbc:Note>#(?:PMD|PMT|AAB)#[^<]*<\/cbc:Note>/g, "");
  assert.deepEqual(await fr(base), []);
  assert.deepEqual(await fr(notes), ["BR-FR-05"]);
  assert.deepEqual(await fr(notes.replace("<cbc:DocumentCurrencyCode>", `${byId.get("BR-FR-05").ubl}\n<cbc:DocumentCurrencyCode>`)), [], "the BR-FR-05 snippet passes");
  assert.deepEqual(await fr(base.replace("<cbc:ID>F202500003</cbc:ID>", "<cbc:ID>FA 2026.001</cbc:ID>")), ["BR-FR-01", "BR-FR-02"]);
  assert.deepEqual(await fr(base.replace("<cbc:ProfileID>S1<", "<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0<")), ["BR-FR-08"]);
  // BR-FR-11 only with the BAR B2B note; BR-FR-21 then needs scheme 0225 and the buyer's SIREN first.
  const noSiren = (x) => x.replace('<cbc:CompanyID schemeID="0002">200000008</cbc:CompanyID>', "");
  assert.deepEqual(await fr(noSiren(base)), []);
  assert.deepEqual(await fr(noSiren(b2b(base))), ["BR-FR-11"]);
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="EM">ap@client.example')), ["BR-FR-21"]);
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">100000009')), ["BR-FR-21"], "another company's SIREN");
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">200000008_FACTURES')), [], "a suffix after the SIREN passes");
  assert.deepEqual(await fr(buyerEndpoint(b2b(base), 'schemeID="0225">20000000800013')), [], "the SIRET starts with the SIREN, so it passes");
  assert.deepEqual(await fr(base.replace(/<cbc:EndpointID schemeID="0225">200000008<\/cbc:EndpointID>/, "")), ["BR-FR-12"]);
  // BR-FR-CO-07: a due date before the invoice date, except on an already-paid framework (then CO-09's terms).
  const early = base.replace("<cbc:DueDate>2025-07-31<", "<cbc:DueDate>2025-06-30<");
  assert.deepEqual(await fr(early), ["BR-FR-CO-07"]);
  assert.deepEqual(await fr(early.replace("<cbc:ProfileID>S1<", "<cbc:ProfileID>S2<")), ["BR-FR-CO-09"]);
  assert.deepEqual(await fr(base.replace("<cbc:InvoiceTypeCode>380<", "<cbc:InvoiceTypeCode>384<")), ["BR-FR-CO-04"]);
});

// BR-TMP and BR-DEX pages (2026-11-29): what each page says fires, and what it says passes, on the
// XRechnung example invoices with one thing changed, under the official rules (engine as above).
test("BR-TMP and BR-DEX pages' claims hold under the official XRechnung rules", { skip: engine }, async () => {
  const XR = "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
  const EXT = `${XR}#conformant#urn:xeinkauf.de:kosit:extension:xrechnung_3.0`;
  const CVD = `${XR}#compliant#urn:xeinkauf.de:kosit:xrechnung:cvd_0.9`;
  const cii = fs.readFileSync(new URL("../examples/cii-invoice.xml", import.meta.url), "utf8").replace("<ram:ID>urn:cen.eu:en16931:2017</ram:ID>", `<ram:ID>${XR}</ram:ID>`);
  const hits = async (xml) => new Set((await runPlain(xml)).findings.map((f) => f.rule));
  const has = async (xml, id) => (await hits(xml)).has(id);
  const ublDoc = (inner) => example.replace("<cac:AccountingSupplierParty>", `${inner}\n  <cac:AccountingSupplierParty>`);
  const ciiDoc = (inner) => cii.replace("</ram:BuyerTradeParty>", `</ram:BuyerTradeParty>\n${inner}`);
  const uri = (u) => ublDoc(`<cac:AdditionalDocumentReference><cbc:ID>LS-1</cbc:ID><cac:Attachment><cac:ExternalReference><cbc:URI>${u}</cbc:URI></cac:ExternalReference></cac:Attachment></cac:AdditionalDocumentReference>`);
  // BR-TMP-2: a scheme and a colon; the page's snippets pass in both syntaxes.
  assert.ok(!(await has(ublDoc(byId.get("BR-TMP-2").ubl), "BR-TMP-2")));
  assert.ok(!(await has(ciiDoc(byId.get("BR-TMP-2").cii), "BR-TMP-2")));
  for (const u of ["ftp://example.com/x", "urn:isbn:123"]) assert.ok(!(await has(uri(u), "BR-TMP-2")), u);
  for (const u of ["www.example.com/x.pdf", "//example.com/x", "C:\\Belege\\x.pdf", " https://example.com/x", ""]) assert.ok(await has(uri(u), "BR-TMP-2"), JSON.stringify(u));
  assert.ok(await has(ublDoc("<cac:AdditionalDocumentReference><cbc:ID>LS-1</cbc:ID><cac:Attachment><cac:ExternalReference/></cac:Attachment></cac:AdditionalDocumentReference>"), "BR-TMP-2"), "no URI at all");
  assert.ok(!(await has(ciiDoc("<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:URIID>www.example.com/x</ram:URIID><ram:TypeCode>130</ram:TypeCode></ram:AdditionalReferencedDocument>"), "BR-TMP-2")), "CII: only type 916");
  // BR-TMP-3: compared as written; a unit code only on the net price passes; one base quantity passes.
  const price = (g, n) => cii.replace("<ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount></ram:NetPriceProductTradePrice>", `<ram:GrossPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${g}</ram:GrossPriceProductTradePrice><ram:NetPriceProductTradePrice><ram:ChargeAmount>25.00</ram:ChargeAmount>${n}</ram:NetPriceProductTradePrice>`);
  const bq = (q, u = "H87") => `<ram:BasisQuantity${u ? ` unitCode="${u}"` : ""}>${q}</ram:BasisQuantity>`;
  assert.ok(!(await has(cii.replace(/<ram:SpecifiedLineTradeAgreement>[\s\S]*?<\/ram:SpecifiedLineTradeAgreement>/, byId.get("BR-TMP-3").cii), "BR-TMP-3")), "the snippet passes");
  assert.ok(await has(price(bq("1"), bq("1.0")), "BR-TMP-3"), "1 and 1.0 differ");
  assert.ok(await has(price(bq("1", "C62"), bq("1")), "BR-TMP-3"), "different unit codes");
  assert.ok(!(await has(price(bq("1", ""), bq("1")), "BR-TMP-3")), "a unit code on the net price only passes");
  assert.ok(!(await has(price("", bq("100")), "BR-TMP-3")), "no gross base quantity: the rule does not apply");
  // BR-TMP-4 and -5: warnings, with CII-SR-475 and -476 beside them; the snippets pass.
  const two = await hits(ciiDoc("<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode><ram:Name>x</ram:Name><ram:Name>y</ram:Name></ram:AdditionalReferencedDocument>"));
  assert.ok(two.has("BR-TMP-4") && two.has("CII-SR-475"), [...two].join(","));
  const pdf = '<ram:AttachmentBinaryObject mimeCode="application/pdf" filename="a.pdf">JVBERi0xLjcK</ram:AttachmentBinaryObject>';
  const twoFiles = await hits(ciiDoc(`<ram:AdditionalReferencedDocument><ram:IssuerAssignedID>A</ram:IssuerAssignedID><ram:TypeCode>916</ram:TypeCode>${pdf}${pdf}</ram:AdditionalReferencedDocument>`));
  assert.ok(twoFiles.has("BR-TMP-5") && twoFiles.has("CII-SR-476"), [...twoFiles].join(","));
  for (const id of ["BR-TMP-4", "BR-TMP-5"]) {
    const got = await hits(ciiDoc(byId.get(id).cii));
    assert.ok(!got.has("BR-TMP-4") && !got.has("BR-TMP-5"), `${id} snippet: ${[...got].join(",")}`);
    assert.equal(official(byId.get(id)).flag, "warning", id);
  }
  // BR-TMP-6: time zone, time and German date warn; surrounding spaces do not.
  const issue = (v) => example.replace("<cbc:IssueDate>2026-08-24<", `<cbc:IssueDate>${v}<`);
  for (const v of ["2026-08-24+02:00", "2026-08-24Z", "2026-08-24T00:00:00", "24.08.2026"]) assert.ok(await has(issue(v), "BR-TMP-6"), v);
  assert.ok(!(await has(issue(" 2026-08-24 "), "BR-TMP-6")));
  // BR-TMP-7: any format but 102, or none, warns; hyphens under 102 also fail CII-DT-097.
  const due = (attr, v) => cii.replace('<udt:DateTimeString format="102">20260923', `<udt:DateTimeString${attr}>${v}`);
  for (const [a, v] of [[' format="610"', "202609"], [' format="616"', "202639"], ["", "20260923"]]) assert.ok(await has(due(a, v), "BR-TMP-7"), `${a} ${v}`);
  const dashes = await hits(due(' format="102"', "2026-09-23"));
  assert.ok(dashes.has("BR-TMP-7") && dashes.has("CII-DT-097"), [...dashes].join(","));
  // BR-TMP-CVD-01: only in the CVD extension; CVD and HS pass, lower case and unknown schemes fail.
  const cvd = (l, id = CVD) => example.replace(`${XR}<`, `${id}<`).replace("<cbc:Name>Consulting</cbc:Name>", `<cbc:Name>Consulting</cbc:Name><cac:CommodityClassification><cbc:ItemClassificationCode listID="${l}">M3</cbc:ItemClassificationCode></cac:CommodityClassification>`);
  for (const l of ["CVD", "HS"]) assert.ok(!(await has(cvd(l), "BR-TMP-CVD-01")), l);
  for (const l of ["cvd", "XYZ"]) assert.ok(await has(cvd(l), "BR-TMP-CVD-01"), l);
  assert.ok(!(await has(cvd("XYZ", XR), "BR-TMP-CVD-01")), "not outside the CVD extension");
  // BR-DEX-01: only in the extension; image/jpg and text/xml fail; application/xml passes it but not BR-CL-24.
  const att = (m, id = EXT) => ublDoc(`<cac:AdditionalDocumentReference><cbc:ID>A</cbc:ID><cac:Attachment><cbc:EmbeddedDocumentBinaryObject mimeCode="${m}" filename="x">QUJD</cbc:EmbeddedDocumentBinaryObject></cac:Attachment></cac:AdditionalDocumentReference>`).replace(`${XR}<`, `${id}<`);
  for (const m of ["image/jpg", "text/xml", "application/octet-stream", "text/plain"]) assert.ok(await has(att(m), "BR-DEX-01"), m);
  assert.ok(!(await has(att("image/jpg", XR), "BR-DEX-01")), "not outside the extension");
  const xml = await hits(att("application/xml"));
  assert.ok(!xml.has("BR-DEX-01") && xml.has("BR-CL-24"), [...xml].join(","));
  const snip = await hits(ublDoc(byId.get("BR-DEX-01").ubl).replace(`${XR}<`, `${EXT}<`));
  assert.ok(!snip.has("BR-DEX-01") && !snip.has("BR-CL-24"), [...snip].join(","));
  // BR-DEX-09: the page's example (398.50 - 98.50 + 50.00 = 350.00) passes it, and BR-CO-16 then fires.
  const ext = example.replace(`${XR}<`, `${EXT}<`);
  const tpp = byId.get("BR-DEX-09").ubl.match(/<cac:PrepaidPayment>[\s\S]*?<\/cac:PrepaidPayment>/)[0];
  const withTpp = (payable) => ext.replace("<cac:LegalMonetaryTotal>", `${tpp}\n  <cac:LegalMonetaryTotal>`).replace(">300.00</cbc:PayableAmount>", `>${payable}</cbc:PayableAmount>`);
  const ok = await hits(withTpp("350.00"));
  assert.ok(!ok.has("BR-DEX-09") && ok.has("BR-CO-16"), [...ok].join(","));
  assert.ok(await has(withTpp("300.00"), "BR-DEX-09"), "without the third-party payment the due is short");
  // BR-DEX-15: ParentLineID in an extension CII file; a plain XRechnung CII gets CII-SR-036 only.
  const parent = (x) => x.replace("<ram:LineID>1</ram:LineID>", "<ram:LineID>1</ram:LineID><ram:ParentLineID>0</ram:ParentLineID>");
  assert.ok(await has(parent(cii.replace(`${XR}<`, `${EXT}<`)), "BR-DEX-15"));
  const plain = await hits(parent(cii));
  assert.ok(!plain.has("BR-DEX-15") && plain.has("CII-SR-036"), [...plain].join(","));
});

// Peppol batch 2 (2026-11-30, data/peppol-b.json): every claim the pages make about what fires and
// what passes, on the example invoices made Peppol BIS (and Belgian, for the UBL one), under the
// official OpenPeppol rules (engine as above).
