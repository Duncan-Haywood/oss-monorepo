// The German "Leistungsdatum in der E-Rechnung" page: every measured row on it is bound to
// leistungsdatum-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. Also the built-in checks added with it (2026-12-01): INV-043
// on a reversed line period, INV-042 on an empty period, INV-075 on a malformed delivery date.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { VARIANTS, variantTable } from "./leistungsdatum-bench.mjs";
import { inspectSupplyDates } from "./period.mjs";
import { preflightDocuments } from "./report.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-leistungsdatum.html");
const rows = await variantTable();

test("German page with the disclaimer and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /FSL-1\.1-MIT/);
});

test("the built-in check gives the ids the page names", () => {
  const xr = [[], [], [], [], [], [], ["INV-043"], ["INV-042"], ["INV-043"], ["INV-075"], []];
  const zf = [[], [], [], [], [], [], ["INV-043"], ["INV-042"], ["INV-043"], ["INV-075"], []];
  assert.equal(rows.length, VARIANTS.length);
  assert.equal(rows.length, 11);
  rows.forEach((r, i) => {
    assert.deepEqual([...r.xrechnung.builtin.blocking].sort(), xr[i], r.label);
    assert.deepEqual([...r.zugferd.builtin.blocking].sort(), zf[i], r.label);
  });
  // No date at all: a warning as XRechnung (XR-014), nothing as ZUGFeRD.
  assert.deepEqual(rows[3].xrechnung.builtin.other, ["XR-014 (warning)"]);
  assert.deepEqual(rows[3].zugferd.builtin.other, []);
  for (const id of ["XR-014", "INV-043", "INV-042", "INV-075"]) assert.ok(html.includes(`(${id})`), id);
});

test("the official rules, when installed, give the ids the page names", { skip: rows[0].xrechnung.official === null && "slimdom/fontoxpath not installed" }, () => {
  const fatal = [[], [], [], [], [], [], ["BR-29"], ["BR-CO-19"], ["BR-30"], ["CII-DT-097"], []];
  rows.forEach((r, i) => {
    assert.deepEqual([...r.xrechnung.official.blocking].sort(), fatal[i], r.label);
    assert.deepEqual([...r.zugferd.official.blocking].sort(), fatal[i], r.label);
    assert.deepEqual(r.zugferd.official.other, [], r.label);
  });
  const info = ["BR-DE-TMP-32 (information)"];
  assert.deepEqual(rows[3].xrechnung.official.other, info);
  assert.deepEqual(rows[4].xrechnung.official.other, info);
  assert.deepEqual(rows[9].xrechnung.official.other, ["BR-TMP-7 (warning)"]);
  for (const i of [0, 1, 2, 5, 6, 7, 8, 10]) assert.deepEqual(rows[i].xrechnung.official.other, [], rows[i].label);
});

test("each row's label is on the page and every linked rule has a German page", () => {
  for (const [label] of VARIANTS) assert.ok(html.includes(`<td>${label}</td>`), label);
  for (const id of ["br-29", "br-30", "br-co-19", "br-de-tmp-32", "br-tmp-7"]) {
    assert.match(html, new RegExp(`href="rules/de/${id}\\.html"`));
    assert.ok(fs.existsSync(new URL(`./rules/de/${id}.html`, import.meta.url)), id);
  }
});

test("the invoice measured adds up", () => {
  assert.equal(Math.round(450 * 1.19 * 100) / 100, 535.5);
  assert.match(html, /450,00 Euro netto, 19 % Umsatzsteuer, 535,50 Euro brutto/);
  assert.match(html, /elfmal erzeugt/);
});

test("states the legal points with their sources", () => {
  assert.match(html, /gesetze-im-internet\.de\/ustg_1980\/__14\.html/);
  assert.match(html, /gesetze-im-internet\.de\/ustdv_1980\/__31\.html/);
  assert.match(html, /gesetze-im-internet\.de\/ustdv_1980\/__33\.html/);
  assert.match(html, /§ 14 Abs\. 4 Satz 1 Nr\. 6 UStG/);
  assert.match(html, /§ 31 Abs\. 4 UStDV/);
});

test("FAQPage schema matches the visible questions and answers", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(q.acceptedAnswer.text), q.name);
  }
});

test("no price claim, no validity claim, and the paid service is described as not on sale", () => {
  assert.doesNotMatch(html, /[$€]\s?\d/);
  assert.doesNotMatch(html, /ist gültig|rechtssicher|garantiert/);
  assert.match(html, /Noch ist nichts zu kaufen/);
});

test("linked from the German pages, the error-code table, the sitemap and llms.txt", () => {
  for (const f of ["e-rechnung-pflichtangaben.html", "e-rechnung-pruefen.html", "what-does-this-e-invoice-error-code-mean.html", "sitemap.xml", "llms.txt"]) {
    assert.match(read(f), /e-rechnung-leistungsdatum\.html/, f);
  }
});

// The new built-in checks, on JSON and on UBL as well as the CII the bench writes.
const base = () => ({ delivery_date: "2026-10-14", lines: [{ description: "x", quantity: 1, unit_price: 1, tax_percent: 19 }] });

test("inspectSupplyDates: malformed delivery date is INV-075, a good one is silent", () => {
  assert.deepEqual(inspectSupplyDates(base()), []);
  assert.deepEqual(inspectSupplyDates({ ...base(), delivery_date: "14.10.2026" }).map((f) => [f.rule, f.path]), [["INV-075", "/delivery_date"]]);
  assert.deepEqual(inspectSupplyDates({ ...base(), delivery_date: "2026-02-30" }).map((f) => f.rule), ["INV-075"]);
  assert.deepEqual(inspectSupplyDates(null), []);
});

test("inspectSupplyDates: line periods (BR-30, BR-CO-20)", () => {
  const withPeriod = (period) => ({ ...base(), lines: [base().lines[0], { ...base().lines[0], period }] });
  assert.deepEqual(inspectSupplyDates(withPeriod({ start: "2026-10-01", end: "2026-10-31" })), []);
  assert.deepEqual(inspectSupplyDates(withPeriod({ start: "2026-10-01" })), []);
  assert.deepEqual(inspectSupplyDates(withPeriod({ start: "2026-10-31", end: "2026-10-01" })).map((f) => [f.rule, f.path]), [["INV-043", "/lines/1/period/end"]]);
  assert.deepEqual(inspectSupplyDates(withPeriod({})).map((f) => [f.rule, f.path]), [["INV-042", "/lines/1/period"]]);
  assert.deepEqual(inspectSupplyDates(withPeriod({ end: "31.10.2026" })).map((f) => [f.rule, f.path]), [["INV-075", "/lines/1/period/end"]]);
  // Findings never repeat the dates.
  for (const f of inspectSupplyDates(withPeriod({ start: "2026-10-31", end: "2026-10-01" }))) assert.doesNotMatch(f.message, /2026/);
});

const UBL = (extra, lineExtra = "") => `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
<cbc:CustomizationID>urn:cen.eu:en16931:2017</cbc:CustomizationID>
<cbc:ID>WA-1</cbc:ID><cbc:IssueDate>2026-11-02</cbc:IssueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
${extra}
<cac:AccountingSupplierParty><cac:Party><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>DE136695976</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme><cac:PartyLegalEntity><cbc:RegistrationName>Muster GmbH</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
<cac:AccountingCustomerParty><cac:Party><cac:PostalAddress><cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyLegalEntity><cbc:RegistrationName>Kunde AG</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingCustomerParty>
<cac:TaxTotal><cbc:TaxAmount currencyID="EUR">85.50</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="EUR">450.00</cbc:TaxableAmount><cbc:TaxAmount currencyID="EUR">85.50</cbc:TaxAmount><cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
<cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="EUR">450.00</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="EUR">450.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">535.50</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">535.50</cbc:PayableAmount></cac:LegalMonetaryTotal>
<cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">450.00</cbc:LineExtensionAmount>${lineExtra}<cac:Item><cbc:Name>Wartung</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="EUR">450.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
</Invoice>`;

async function ublRules(xml) {
  const report = (await preflightDocuments([{ name: "x.xml", source: xml }], { profile: "" })).reports[0];
  return report.errors.filter((f) => ["INV-042", "INV-043", "INV-075"].includes(f.rule)).map((f) => `${f.rule} ${f.path}`);
}

test("UBL: the reader keeps line periods and empty periods for the same checks", async () => {
  assert.deepEqual(await ublRules(UBL("<cac:InvoicePeriod><cbc:StartDate>2026-10-01</cbc:StartDate><cbc:EndDate>2026-10-31</cbc:EndDate></cac:InvoicePeriod>")), []);
  assert.deepEqual(await ublRules(UBL("<cac:InvoicePeriod></cac:InvoicePeriod>")), ["INV-042 /period"]);
  // BG-14 with only the VAT point date code (BT-8) stays allowed.
  assert.deepEqual(await ublRules(UBL("<cac:InvoicePeriod><cbc:DescriptionCode>35</cbc:DescriptionCode></cac:InvoicePeriod>")), []);
  assert.deepEqual(await ublRules(UBL("", "<cac:InvoicePeriod><cbc:StartDate>2026-10-31</cbc:StartDate><cbc:EndDate>2026-10-01</cbc:EndDate></cac:InvoicePeriod>")), ["INV-043 /lines/0/period/end"]);
  assert.deepEqual(await ublRules(UBL("<cac:Delivery><cbc:ActualDeliveryDate>14.10.2026</cbc:ActualDeliveryDate></cac:Delivery>")), ["INV-075 /delivery_date"]);
});
