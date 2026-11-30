// Ported 2026-11-30 from the free edition (port-generate-creator): the creator's invoice type codes
// (BT-3: 326, 386, 875-877), several preceding invoices (BT-25 repeated), the France refusals of
// BR-FR-04, and the 1 September 2026 French mentions (deliver-to address with its name, VAT on
// debits as BT-8, the buyer's SIREN). The assertions are the free edition's
// abschlagsrechnung-e-rechnung, facture-acompte-electronique and
// nouvelles-mentions-obligatoires-facture-2026 tests, with their bench drafts copied in.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { generateInvoice, FR_REQUIRED_NOTES } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const notes = Object.entries(FR_REQUIRED_NOTES).map(([subject, text]) => ({ subject, text }));

// facture-acompte-bench.mjs: a deposit (386) or the final invoice (380) for one joinery job.
function frDraft(kind) {
  const deposit = kind === "deposit";
  return {
    type_code: deposit ? "386" : "380",
    number: deposit ? "FA-2026-0041" : "F-2026-0118",
    issue_date: deposit ? "2026-10-05" : "2026-11-20",
    delivery_date: deposit ? "2026-10-05" : "2026-11-18",
    currency: "EUR",
    order_reference: "Devis D-2026-112",
    billing_mode: "B1",
    notes,
    seller: {
      name: "Menuiserie Exemple SARL", street: "3 place Bellecour", postal_code: "69002", city: "Lyon", country: "FR",
      vat_id: "FR46222222226", legal_id: "222222226", endpoint: { scheme: "0225", id: "222222226" },
      contact: { name: "Claire Exemple", phone: "+33 4 12 34 56 78", email: "factures@menuiserie-exemple.example" },
    },
    buyer: {
      name: "Atelier Exemple SARL", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR",
      vat_id: "FR14987654324", legal_id: "987654324", endpoint: { scheme: "0225", id: "987654324" },
    },
    payment: { iban: "FR7630006000011234567890189", account_name: "Menuiserie Exemple SARL" },
    lines: deposit
      ? [{ description: "Acompte de 30 % sur le devis D-2026-112", quantity: 1, unit: "C62", unit_price: 3600, tax_percent: 20 }]
      : [{ description: "Fourniture et pose de 6 fenêtres PVC, devis D-2026-112", quantity: 6, unit: "C62", unit_price: 2000, tax_percent: 20 }],
  };
}
const refusal = (d) => { const r = generateInvoice(d, { format: "ubl", profile: "france" }); return r.ok ? null : r.errors[0].message; };

// mentions-2026-bench.mjs: windows supplied and fitted (M1), delivered to the building site.
function mentionsDraft() {
  return {
    number: "F-2026-0412", issue_date: "2026-11-20", due_date: "2026-12-20", delivery_date: "2026-11-18", currency: "EUR",
    billing_mode: "M1", vat_on_debits: true, notes,
    seller: {
      name: "Menuiserie Exemple SARL", street: "12 rue des Lilas", postal_code: "69003", city: "Lyon", country: "FR",
      legal_id: "123456782", vat_id: "FR11123456782", endpoint: { scheme: "0225", id: "123456782" },
    },
    buyer: {
      name: "Atelier Exemple SAS", street: "4 avenue de la République", postal_code: "75011", city: "Paris", country: "FR",
      legal_id: "987654324", vat_id: "FR14987654324", endpoint: { scheme: "0225", id: "987654324" },
    },
    delivery_address: { name: "Chantier Les Tilleuls", street: "8 chemin des Vignes", postal_code: "69570", city: "Dardilly", country: "FR" },
    payment: { iban: "FR7630006000011234567890189" },
    lines: [
      { description: "Fenêtre PVC 120 x 100, double vitrage", quantity: 4, unit: "pieces", unit_price: 480, tax_percent: 20 },
      { description: "Pose et réglage", quantity: 6, unit: "hours", unit_price: 55, tax_percent: 20 },
    ],
  };
}

test("type codes, several references, and refusals", () => {
  const d = JSON.parse(read("examples/draft-invoice.json"));
  const refs = [{ number: "AR-1", date: "2026-09-30" }, { number: "AR-2" }];
  const ubl = generateInvoice({ ...d, type_code: "877", prepaid: 100, preceding_invoices: refs }, { format: "ubl" });
  assert.ok(ubl.ok, JSON.stringify(ubl.errors));
  assert.match(ubl.xml, /<cbc:InvoiceTypeCode>877<\/cbc:InvoiceTypeCode>/);
  assert.equal(ubl.xml.match(/<cac:BillingReference>/g).length, 2);
  assert.match(ubl.xml, /<cbc:ID>AR-1<\/cbc:ID><cbc:IssueDate>2026-09-30<\/cbc:IssueDate>/);
  const cii = generateInvoice({ ...d, type_code: "875", original_invoice: "AR-0", preceding_invoices: refs }, { format: "cii" });
  assert.match(cii.xml, /<ram:TypeCode>875<\/ram:TypeCode>/);
  assert.equal(cii.xml.match(/<ram:InvoiceReferencedDocument>/g).length, 3);
  assert.ok(!generateInvoice({ ...d, type_code: "383" }, { format: "ubl" }).ok);
  assert.ok(!generateInvoice({ ...d, document_type: "credit_note", type_code: "877" }, { format: "ubl" }).ok);
  assert.ok(!generateInvoice({ ...d, preceding_invoices: "AR-1" }, { format: "ubl" }).ok);
  assert.match(generateInvoice(d, { format: "ubl" }).xml, /<cbc:InvoiceTypeCode>380</);
  const bare = generateInvoice({ ...d, type_code: "877" }, { format: "ubl" });
  assert.ok(bare.ok && bare.warnings.some((w) => w.path === "prepaid"));
});

test("France: 386 written, the German codes refused with the fix (BR-FR-04)", () => {
  const dep = generateInvoice(frDraft("deposit"), { format: "cii", profile: "france" });
  assert.ok(dep.ok, JSON.stringify(dep.errors));
  assert.match(dep.xml, /<ram:TypeCode>386<\/ram:TypeCode>/);
  for (const code of ["326", "875", "876", "877"]) assert.match(refusal(Object.assign(frDraft("final"), { type_code: code })), /BR-FR-04.*386/, code);
  const d = JSON.parse(read("examples/draft-invoice.json"));
  assert.ok(generateInvoice({ ...d, type_code: "875" }, { format: "ubl" }).ok);
  assert.ok(generateInvoice({ ...d, type_code: "386" }, { format: "ubl", profile: "peppol" }).ok);
  const both = generateInvoice(Object.assign(frDraft("deposit"), { prepaid: 100 }), { format: "ubl", profile: "france" });
  assert.ok(both.warnings.some((w) => w.path === "prepaid"));
});

test("France final invoice: BT-113 and BT-25 asked for together", () => {
  const named = generateInvoice({ ...frDraft("final"), preceding_invoices: [{ number: "FA-2026-0041", date: "2026-10-05" }] }, { format: "ubl", profile: "france" });
  assert.ok(named.ok && named.warnings.some((w) => w.path === "prepaid"));
  const paid = generateInvoice({ ...frDraft("final"), prepaid: 4320 }, { format: "ubl", profile: "france" });
  assert.ok(paid.ok && paid.warnings.some((w) => w.path === "preceding_invoices"));
  const both = generateInvoice({ ...frDraft("final"), prepaid: 4320, preceding_invoices: [{ number: "FA-2026-0041", date: "2026-10-05" }] }, { format: "ubl", profile: "france" });
  assert.ok(both.ok, JSON.stringify(both.errors));
  assert.deepEqual(both.warnings.map((w) => w.path).filter((p) => p === "prepaid" || p === "preceding_invoices"), []);
});

test("the 2026 French mentions in CII and UBL", () => {
  const cii = generateInvoice(mentionsDraft(), { format: "cii", profile: "france" });
  assert.equal(cii.ok, true, JSON.stringify(cii.errors));
  assert.match(cii.xml, /<ram:BuyerTradeParty>[\s\S]*?<ram:ID schemeID="0002">987654324<\/ram:ID>/);
  assert.match(cii.xml, /<ram:BusinessProcessSpecifiedDocumentContextParameter>\s*<ram:ID>M1<\/ram:ID>/);
  assert.match(cii.xml, /<ram:CategoryCode>S<\/ram:CategoryCode>\s*<ram:DueDateTypeCode>5<\/ram:DueDateTypeCode>\s*<ram:RateApplicablePercent>/);
  assert.match(cii.xml, /<ram:ShipToTradeParty><ram:Name>Chantier Les Tilleuls<\/ram:Name><ram:PostalTradeAddress><ram:PostcodeCode>69570<\/ram:PostcodeCode><ram:LineOne>8 chemin des Vignes<\/ram:LineOne><ram:CityName>Dardilly<\/ram:CityName><ram:CountryID>FR<\/ram:CountryID>/);
  const ubl = generateInvoice(mentionsDraft(), { format: "ubl", profile: "france" });
  assert.equal(ubl.ok, true);
  assert.match(ubl.xml, /<cac:InvoicePeriod>\s*<cbc:DescriptionCode>3<\/cbc:DescriptionCode>\s*<\/cac:InvoicePeriod>/);
  assert.match(ubl.xml, /<cac:DeliveryLocation><cac:Address><cbc:StreetName>8 chemin des Vignes<\/cbc:StreetName><cbc:CityName>Dardilly<\/cbc:CityName><cbc:PostalZone>69570<\/cbc:PostalZone><cac:Country><cbc:IdentificationCode>FR<\/cbc:IdentificationCode><\/cac:Country><\/cac:Address><\/cac:DeliveryLocation><cac:DeliveryParty><cac:PartyName><cbc:Name>Chantier Les Tilleuls<\/cbc:Name>/);
  assert.match(ubl.xml, /<cac:PartyLegalEntity>[\s\S]*?<cbc:CompanyID schemeID="0002">987654324<\/cbc:CompanyID>/);
});

test("France: a SIRET as the buyer's SIREN, a bare delivery address, a non-boolean VAT on debits", () => {
  const d = mentionsDraft(); d.buyer.legal_id = "98765432400019";
  const r = generateInvoice(d, { format: "cii", profile: "france" });
  assert.equal(r.ok, false);
  assert.match(r.errors.find((e) => e.path === "buyer.legal_id").message, /use 987654324/);
  const e = mentionsDraft(); e.delivery_address = { country: "FR" };
  assert.ok(generateInvoice(e, { format: "cii", profile: "france" }).errors.some((x) => x.path === "delivery_address"));
  const f = mentionsDraft(); f.vat_on_debits = "oui";
  assert.ok(generateInvoice(f, { format: "cii", profile: "france" }).errors.some((x) => x.path === "vat_on_debits"));
  const g = mentionsDraft(); g.delivery_country = "BE";
  assert.ok(generateInvoice(g, { format: "cii", profile: "france" }).errors.some((x) => x.path === "delivery_country"));
});

test("the paid edition's line discounts still work beside the ported fields", () => {
  const d = mentionsDraft();
  d.lines[0].allowances = [{ reason: "Remise", percent: 10 }];
  const r = generateInvoice(d, { format: "ubl", profile: "france" });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.match(r.xml, /<cbc:AllowanceChargeReason>Remise<\/cbc:AllowanceChargeReason>/);
  assert.match(r.xml, /<cbc:LineExtensionAmount currencyID="EUR">1728\.00<\/cbc:LineExtensionAmount>/);
});
