// The creator's document types and delivery data, ported from the free edition on 2026-11-30
// (port-creator-doc-types): 326 and the construction codes 875-877 (XRechnung's BR-DE-17 list),
// the French facture d'acompte (386) and BR-FR-04's refusal of the others, a final invoice that
// names each earlier invoice (BG-3 repeated), VAT on debits (BT-8) and a deliver-to address
// (BG-15). Each written file is read back and run through the built-in checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateInvoice } from "./generate.mjs";
import { parseInvoiceSource } from "./report.mjs";
import { checkInvoice } from "./checks.mjs";

const draft = () => ({
  number: "AR-2026-004",
  issue_date: "2026-10-15",
  due_date: "2026-11-14",
  delivery_date: "2026-10-14",
  buyer_reference: "04011000-12345-03",
  seller: {
    name: "Muster Bau GmbH", street: "Hauptstrasse 1", city: "Berlin", postal_code: "10115", country: "DE",
    vat_id: "DE136695976", endpoint: { scheme: "EM", id: "billing@muster.example" },
    contact: { name: "Erika Muster", phone: "+49 30 123456", email: "billing@muster.example" },
  },
  buyer: { name: "Kunde AG", street: "Marktplatz 2", city: "Hamburg", postal_code: "20095", country: "DE", endpoint: { scheme: "EM", id: "ap@kunde.example" } },
  payment: { iban: "DE02 1203 0000 0000 2020 51", bic: "BYLADEM1001" },
  lines: [{ description: "Rohbau, 2. Abschlag", quantity: 1, unit: "pieces", unit_price: 10000, tax_percent: 19 }],
});

const blocking = (findings) => findings.filter((f) => !f.severity || f.severity === "error" || f.severity === "fatal");

for (const code of ["326", "875", "876", "877"]) {
  for (const format of ["ubl", "cii"]) {
    test(`${format}: type code ${code} is written and reads back with no blocking finding`, async () => {
      const out = generateInvoice({ ...draft(), type_code: code, ...(code === "876" || code === "877" ? { prepaid: 100, original_invoice: "AR-2026-003" } : {}) }, { format });
      assert.equal(out.ok, true, JSON.stringify(out.errors));
      assert.match(out.xml, format === "ubl" ? new RegExp(`<cbc:InvoiceTypeCode>${code}</cbc:InvoiceTypeCode>`) : new RegExp(`<ram:TypeCode>${code}</ram:TypeCode>`));
      const back = await parseInvoiceSource("x.xml", out.xml);
      assert.deepEqual(blocking(checkInvoice(back)).map((f) => f.rule), []);
    });
  }
}

test("a code the creator does not write is refused, and a credit note keeps 381", () => {
  assert.ok(generateInvoice({ ...draft(), type_code: "999" }).errors.some((e) => e.path === "type_code"));
  const credit = generateInvoice({ ...draft(), document_type: "credit_note", type_code: "875", original_invoice: "AR-1" });
  assert.ok(credit.errors.some((e) => e.path === "type_code"));
});

test("a final invoice (877) with nothing deducted and no earlier invoice warns", () => {
  const out = generateInvoice({ ...draft(), type_code: "877" });
  assert.equal(out.ok, true);
  assert.ok(out.warnings.some((w) => w.path === "prepaid"));
});

test("a final invoice names each progress invoice it settles (BG-3 repeated)", () => {
  const refs = [{ number: "AR-1", date: "2026-09-30" }, { number: "AR-2", date: "2026-10-31" }];
  const ubl = generateInvoice({ ...draft(), type_code: "877", prepaid: 100, preceding_invoices: refs }, { format: "ubl" });
  assert.equal(ubl.ok, true, JSON.stringify(ubl.errors));
  assert.equal(ubl.xml.match(/<cac:BillingReference>/g).length, 2);
  assert.match(ubl.xml, /<cbc:ID>AR-1<\/cbc:ID><cbc:IssueDate>2026-09-30<\/cbc:IssueDate>/);
  const cii = generateInvoice({ ...draft(), type_code: "875", original_invoice: "AR-0", preceding_invoices: refs }, { format: "cii" });
  assert.equal(cii.xml.match(/<ram:InvoiceReferencedDocument>/g).length, 3);
});

test("386 in XRechnung warns (BR-DE-17), and 386 with an amount already paid warns", () => {
  assert.ok(generateInvoice({ ...draft(), type_code: "386" }).warnings.some((w) => w.path === "type_code"));
  assert.ok(generateInvoice({ ...draft(), type_code: "386", prepaid: 50 }, { profile: "en16931" }).warnings.some((w) => w.path === "prepaid"));
});

test("VAT on debits writes BT-8: 3 in UBL, 5 in CII", () => {
  const ubl = generateInvoice({ ...draft(), vat_on_debits: true }, { format: "ubl" });
  assert.equal(ubl.ok, true, JSON.stringify(ubl.errors));
  assert.match(ubl.xml, /<cbc:DescriptionCode>3<\/cbc:DescriptionCode>/);
  const cii = generateInvoice({ ...draft(), vat_on_debits: true }, { format: "cii" });
  assert.match(cii.xml, /<ram:DueDateTypeCode>5<\/ram:DueDateTypeCode>/);
  assert.ok(generateInvoice({ ...draft(), vat_on_debits: "yes" }).errors.some((e) => e.path === "vat_on_debits"));
  assert.doesNotMatch(generateInvoice(draft(), { format: "ubl" }).xml, /DescriptionCode/);
});

test("a deliver-to address is written with its name and second street line", async () => {
  const delivery_address = { name: "Baustelle Nord", street: "Werftstrasse 9", street2: "Tor 3", city: "Kiel", postal_code: "24103", country: "DE" };
  const ubl = generateInvoice({ ...draft(), delivery_address }, { format: "ubl" });
  assert.equal(ubl.ok, true, JSON.stringify(ubl.errors));
  assert.match(ubl.xml, /<cbc:AdditionalStreetName>Tor 3<\/cbc:AdditionalStreetName>/);
  assert.match(ubl.xml, /<cac:DeliveryParty><cac:PartyName><cbc:Name>Baustelle Nord<\/cbc:Name>/);
  const cii = generateInvoice({ ...draft(), delivery_address }, { format: "cii" });
  assert.match(cii.xml, /<ram:ShipToTradeParty><ram:Name>Baustelle Nord<\/ram:Name>/);
  assert.match(cii.xml, /<ram:LineTwo>Tor 3<\/ram:LineTwo>/);
  const back = await parseInvoiceSource("x.xml", ubl.xml);
  assert.deepEqual(blocking(checkInvoice(back)).map((f) => f.rule), []);
});

test("a deliver-to address needs its country, and must agree with delivery_country", () => {
  assert.ok(generateInvoice({ ...draft(), delivery_address: { street: "Werftstrasse 9", city: "Kiel" } }).errors.some((e) => e.path === "delivery_address.country"));
  assert.ok(generateInvoice({ ...draft(), delivery_country: "FR", delivery_address: { street: "x", city: "Kiel", postal_code: "24103", country: "DE" } }).errors.some((e) => e.path === "delivery_country"));
});

test("XRechnung: an intra-EU supply to the buyer's country takes the buyer's address (BR-DE-10/11)", () => {
  const d = { ...draft(), buyer: { ...draft().buyer, country: "AT", city: "Wien", postal_code: "1010", vat_id: "ATU13585627" }, lines: [{ description: "Lieferung", quantity: 1, unit: "pieces", unit_price: 500, tax_percent: 0, tax_category: "K", tax_reason: "Innergemeinschaftliche Lieferung" }] };
  const out = generateInvoice(d, { format: "ubl" });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  assert.match(out.xml, /<cac:DeliveryLocation><cac:Address><cbc:StreetName>Marktplatz 2<\/cbc:StreetName><cbc:CityName>Wien<\/cbc:CityName><cbc:PostalZone>1010<\/cbc:PostalZone>/);
});

test("reverse charge (AE) takes the buyer's legal registration when there is no VAT ID (BR-AE-02)", () => {
  const ae = { ...draft(), lines: [{ description: "Trockenbau", quantity: 1, unit: "pieces", unit_price: 1000, tax_percent: 0, tax_category: "AE", tax_reason: "Steuerschuldnerschaft des Leistungsempfängers" }] };
  assert.ok(generateInvoice(ae).errors.some((e) => e.path === "buyer.vat_id"));
  const withLegal = generateInvoice({ ...ae, buyer: { ...ae.buyer, legal_id: "HRB12345" } });
  assert.ok(!withLegal.errors.some((e) => e.path === "buyer.vat_id"), JSON.stringify(withLegal.errors));
});
