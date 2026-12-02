// SEPA direct debit (payment means 59, BG-19), 2026-12-01: the creator writes the mandate reference
// (BT-89), creditor identifier (BT-90) and the customer's IBAN (BT-91) in UBL and CII; both readers
// read them back; INV-079 refuses a creditor ID or debited IBAN with bad check digits and warns on a
// 59 without the three details. The paid edition carries the same file.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { creditorIdOk, inspectDirectDebit } from "./iban.mjs";
import { generateInvoice } from "./generate.mjs";
import { preflightDocuments } from "./report.mjs";

const draft = () => JSON.parse(readFileSync(new URL("./examples/draft-invoice.json", import.meta.url), "utf8"));
const DEBIT = { means: "59", mandate_reference: "MANDAT-0815", creditor_id: "DE98ZZZ09999999999", debited_iban: "DE89370400440532013000" };

test("creditor identifier check digits: the Bundesbank test number passes, a typo does not", () => {
  assert.equal(creditorIdOk("DE98ZZZ09999999999"), true);
  assert.equal(creditorIdOk("de98 zzz 0999 9999 999"), true); // spacing and case as typed
  assert.equal(creditorIdOk("DE98ZZZ09999999990"), false); // one digit wrong
  assert.equal(creditorIdOk("DE97ZZZ09999999999"), false); // check digits wrong
  assert.equal(creditorIdOk("DE98ZZZ0999999999"), false); // a German national part is 11 characters
  assert.equal(creditorIdOk("DE98ABC09999999999"), true); // the business code is not in the check
  assert.equal(creditorIdOk(""), false);
  assert.equal(creditorIdOk(42), false);
});

test("INV-079: typos are blocking, missing details on a 59 are a warning, other means are left alone", () => {
  assert.deepEqual(inspectDirectDebit({ payment: { ...DEBIT, mandate: "M" } }), []);
  const typos = inspectDirectDebit({ payment: { mandate: "M", creditor_id: "DE98ZZZ09999999990", debited_iban: "DE89370400440532013001" } });
  assert.deepEqual(typos.map((f) => [f.rule, f.path, f.severity]), [["INV-079", "/payment/creditor_id", undefined], ["INV-079", "/payment/debited_iban", undefined]]);
  const missing = inspectDirectDebit({ payment: { means: "59" } });
  assert.equal(missing.length, 1);
  assert.equal(missing[0].severity, "warning");
  assert.match(missing[0].message, /mandate reference \(BT-89\).*creditor identifier \(BT-90\).*IBAN \(BT-91\)/);
  assert.deepEqual(inspectDirectDebit({ payment: { means: "58", iban: "DE02120300000000202051" } }), []);
  assert.deepEqual(inspectDirectDebit({}), []);
  assert.deepEqual(inspectDirectDebit(null), []);
});

for (const format of ["ubl", "cii"]) {
  test(`creator writes a direct debit in ${format.toUpperCase()} without the seller's IBAN, and the reader reads it back`, async () => {
    const d = draft();
    d.payment = { ...DEBIT };
    const r = generateInvoice(d, { format, profile: "xrechnung" });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.deepEqual(r.warnings || [], []);
    assert.ok(!r.xml.includes("DE02120300000000202051"), "the seller's own IBAN is left out (BR-DE-25-b)");
    if (format === "ubl") {
      assert.match(r.xml, /<cbc:PaymentMeansCode>59<\/cbc:PaymentMeansCode>/);
      assert.match(r.xml, /<cac:PaymentMandate>\s*<cbc:ID>MANDAT-0815<\/cbc:ID>\s*<cac:PayerFinancialAccount><cbc:ID>DE89370400440532013000<\/cbc:ID>/);
      assert.match(r.xml, /<cbc:ID schemeID="SEPA">DE98ZZZ09999999999<\/cbc:ID>/);
    } else {
      assert.match(r.xml, /<ram:CreditorReferenceID>DE98ZZZ09999999999<\/ram:CreditorReferenceID>/);
      assert.match(r.xml, /<ram:PayerPartyDebtorFinancialAccount><ram:IBANID>DE89370400440532013000<\/ram:IBANID>/);
      assert.match(r.xml, /<ram:DirectDebitMandateID>MANDAT-0815<\/ram:DirectDebitMandateID>/);
    }
    const report = (await preflightDocuments([{ name: `x.${format}.xml`, source: r.xml }], { profile: "xrechnung" })).reports[0];
    assert.deepEqual(report.errors.filter((f) => f.rule === "INV-079"), []);
    const typo = r.xml.replace("DE98ZZZ09999999999", "DE98ZZZ09999999990");
    const bad = (await preflightDocuments([{ name: `y.${format}.xml`, source: typo }], { profile: "xrechnung" })).reports[0];
    assert.deepEqual(bad.errors.filter((f) => f.rule === "INV-079").map((f) => f.path), ["/payment/creditor_id"]);
  });
}

test("creator: 59 is assumed from a mandate reference, typos are refused, missing details warned", () => {
  const d = draft();
  d.payment = { mandate_reference: "M-1", creditor_id: "DE98ZZZ09999999999", debited_iban: "DE89370400440532013000" };
  const r = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  assert.equal(r.ok, true);
  assert.match(r.xml, /<ram:TypeCode>59<\/ram:TypeCode>/);
  d.payment = { means: "59", creditor_id: "DE98ZZZ09999999990", debited_iban: "DE89370400440532013001" };
  const bad = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.map((e) => e.path), ["payment.creditor_id", "payment.debited_iban"]);
  assert.deepEqual(bad.warnings.map((w) => w.path), ["payment.mandate_reference"]);
  d.payment = { means: "59" };
  const bare = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  assert.deepEqual(bare.warnings.map((w) => w.path), ["payment.mandate_reference", "payment.creditor_id", "payment.debited_iban"]);
  // a plain transfer is unchanged
  const plain = generateInvoice(draft(), { format: "cii", profile: "xrechnung" });
  assert.match(plain.xml, /<ram:TypeCode>58<\/ram:TypeCode>/);
  assert.ok(!plain.xml.includes("CreditorReferenceID"));
});
