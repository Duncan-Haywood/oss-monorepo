// Rules from the IRS TY2025 IRIS template formatting guidelines for the 1099-NEC and 1099-MISC
// (irs.gov/pub/irs-efile/ty2025-template-formatting-guidelines.zip, read 2026-12-01), and the pre-2026
// MISC reporting amounts from irs.gov/pub/irs-prior/i1099mec--2025.pdf. Each test pins a defect the
// re-audit of 2026-12-01 found open (portfolio/quality/audits/2026-12-01-irs-iris-1099-csv-check-reaudit.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, repair, toCsv, TEMPLATE_NEC, TEMPLATE_MISC, itinProblem } from "./calc.mjs";

const base = { "Form Type": "1099-NEC", "Tax Year": "2025", "Payer TIN Type": "EIN", "Payer Taxpayer ID Number": "12-3456780", "Payer Name Type": "B",
  "Payer Business or Entity Name Line 1": "Acme", "Payer Country": "US", "Payer Address Line 1": "1 A St", "Payer City/Town": "Austin", "Payer State/Province/Territory": "TX",
  "Payer ZIP/Postal Code": "78701", "Recipient TIN Type": "SSN", "Recipient Taxpayer ID Number": "412-34-5678", "Recipient Name Type": "I", "Recipient First Name": "Jo",
  "Recipient Last Name (Surname)": "Doe", "Recipient Country": "US", "Recipient Address Line 1": "2 B St", "Recipient City/Town": "Dallas",
  "Recipient State/Province/Territory": "TX", "Recipient ZIP/Postal Code": "75201", "Box 1 - Nonemployee Compensation": "1000.00" };
const file = (cols, o) => toCsv([cols, cols.map((c) => ({ ...base, ...o })[c] ?? "")]);
const loud = (cols, o) => validate(file(cols, o)).findings.filter((f) => f.severity !== "info").map((f) => f.code);
const nec = (o) => loud(TEMPLATE_NEC, o);
const misc = (o) => loud(TEMPLATE_MISC, { "Form Type": "1099-MISC", "Box 1 - Nonemployee Compensation": "", ...o });
const BOX2 = TEMPLATE_NEC.find((c) => c.startsWith("Box 2 -"));
const BOX7 = TEMPLATE_MISC.find((c) => c.startsWith("Box 7 -"));
const CFSF = "Combined Federal/State Filing (CF/SF)";

test("the base row is clean", () => assert.deepEqual(nec({}), []));

test("NEC: Box 1 blank with Box 2 checked is a valid record (column AL: 'Box 1 must be filled in or Box 2 must be checked')", () => {
  assert.deepEqual(nec({ "Box 1 - Nonemployee Compensation": "", [BOX2]: "Y" }), []);
  assert.ok(nec({ "Box 1 - Nonemployee Compensation": "", [BOX2]: "N" }).includes("no-amount"));
  assert.deepEqual(misc({ [BOX7]: "Y" }), []);
});

test("check boxes take one character, Y or N", () => {
  assert.ok(nec({ [BOX2]: "Yes" }).includes("flag-value"));
  assert.ok(!nec({ [BOX2]: "n" }).includes("flag-value"));
});

test("CF/SF is a comma-separated state list, as in the guidelines' own example \"AL,CA,DE\"", () => {
  assert.deepEqual(nec({ [CFSF]: "AL,CA,DE" }), []);
  assert.deepEqual(nec({ [CFSF]: "al, ca" }), [], "not case sensitive; spaces are removed");
  assert.ok(nec({ [CFSF]: "Y" }).includes("cfsf"), "a Y/N value is not a state list");
  assert.ok(nec({ [CFSF]: "AL,AL" }).includes("cfsf"), "duplicates are not allowed");
  assert.ok(nec({ [CFSF]: "AL,Texas" }).includes("cfsf"));
  // The safe fixes keep the list in one quoted cell.
  const fixed = repair(file(TEMPLATE_NEC, { [CFSF]: "AL,CA" })).text;
  assert.ok(fixed.includes('"AL,CA"'));
});

test("business name line 1 allows - # ( ) & ' and not . , /", () => {
  const biz = (n) => nec({ "Recipient Name Type": "B", "Recipient First Name": "", "Recipient Last Name (Surname)": "", "Recipient TIN Type": "EIN", "Recipient Taxpayer ID Number": "45-6789012", "Recipient Business or Entity Name Line 1": n });
  assert.deepEqual(biz("Sam #7 (East) & Son's"), []);
  for (const n of ["Acme, Inc", "Acme Inc.", "A/B Supply"]) assert.ok(biz(n).includes("field-chars"), n);
  assert.ok(biz("A".repeat(41)).includes("field-length"));
  assert.ok(biz("Acme  Supply").includes("field-spaces"));
});

test("line 2 also allows / and %", () => {
  assert.deepEqual(nec({ "Recipient Business or Entity Name Line 2": "C/O 50% Partner" }), []);
});

test("person names: letters, spaces and hyphens, at most 20", () => {
  assert.deepEqual(nec({ "Recipient First Name": "Mary-Jo Ann" }), []);
  assert.ok(nec({ "Recipient Last Name (Surname)": "O'Brien" }).includes("field-chars"));
  assert.ok(nec({ "Recipient First Name": "J0" }).includes("field-chars"));
  assert.ok(nec({ "Recipient Last Name (Surname)": "A".repeat(21) }).includes("field-length"));
  assert.ok(nec({ "Payer Name Type": "I", "Payer Business or Entity Name Line 1": "", "Payer First Name": "Al", "Payer Last Name (Surname)": "St. John" }).includes("field-chars"));
});

test("address lines: at most 35, letters, digits, spaces, - and /; city letters and spaces", () => {
  assert.ok(nec({ "Recipient Address Line 1": "1".repeat(36) }).includes("field-length"));
  assert.deepEqual(nec({ "Recipient Address Line 1": "1".repeat(35) }), []);
  assert.ok(nec({ "Recipient Address Line 1": "12 Maple St. #4" }).includes("field-chars"));
  assert.deepEqual(nec({ "Recipient Address Line 1": "12-14 Maple St Unit 1/2" }), []);
  assert.ok(nec({ "Recipient City/Town": "St. Louis" }).includes("field-chars"));
  assert.ok(nec({ "Payer Address Line 1": "PO Box 5, Dept 9" }).includes("field-chars"));
});

test("ZIP: digits only, exactly 5, 9 or 12; the safe fixes drop a ZIP+4 dash", () => {
  assert.ok(nec({ "Recipient ZIP/Postal Code": "75201-1234" }).includes("zip-dash"));
  assert.deepEqual(nec({ "Recipient ZIP/Postal Code": "752011234" }), []);
  assert.deepEqual(nec({ "Recipient ZIP/Postal Code": "752011234567" }), []);
  assert.ok(nec({ "Recipient ZIP/Postal Code": "7520112" }).includes("zip"));
  assert.ok(nec({ "Payer ZIP/Postal Code": "78701-0001" }).includes("payer-zip"));
  const r = repair(file(TEMPLATE_NEC, { "Recipient ZIP/Postal Code": "75201-1234" }));
  assert.ok(r.text.includes(",752011234,"));
});

test("Payer TIN Type is SSN or EIN only (column C)", () => {
  assert.ok(nec({ "Payer TIN Type": "ITIN", "Payer Taxpayer ID Number": "912-70-1234" }).includes("payer-tin-type"));
  assert.ok(!nec({ "Payer TIN Type": "SSN", "Payer Taxpayer ID Number": "412-34-5678" }).includes("payer-tin-type"));
});

test("Recipient TIN Type takes the six listed values; a blank TIN is allowed but flagged", () => {
  assert.ok(nec({ "Recipient TIN Type": "NONE" }).includes("tin-type"));
  assert.deepEqual(nec({ "Recipient TIN Type": "UND", "Recipient Taxpayer ID Number": "412345678" }), []);
  const blank = validate(file(TEMPLATE_NEC, { "Recipient TIN Type": "", "Recipient Taxpayer ID Number": "" })).findings;
  assert.ok(!blank.some((f) => f.severity === "error"), "the template does not require a recipient TIN");
  const w = blank.find((f) => f.code === "recipient-tin-blank");
  assert.ok(w && /backup withholding/.test(w.detail) && /no federal tax withheld/.test(w.detail));
});

test("UND is not read as an SSN with a blank type", () => {
  const all = validate(file(TEMPLATE_NEC, { "Recipient TIN Type": "UND", "Recipient Taxpayer ID Number": "912345678" })).findings.map((f) => f.code);
  assert.ok(!all.includes("tin-type-blank") && !all.includes("recipient-ssn"));
});

test("Office Code is 4 digits; account number at most 20 and not a TIN", () => {
  assert.ok(nec({ "Office Code": "12a" }).includes("office-code"));
  assert.deepEqual(nec({ "Office Code": "0042", "Form Account Number": "AA1234" }), []);
  assert.ok(nec({ "Form Account Number": "A".repeat(21) }).includes("account-number"));
  assert.ok(nec({ "Form Account Number": "412345678" }).includes("account-number"));
});

test("pre-2026 MISC: box 12 and box 15 report from $600 (2025 instructions), not from the first cent", () => {
  for (const box of ["Box 12 - Section 409A deferrals", "Box 15 - Nonqualified deferred compensation"]) {
    assert.ok(misc({ [box]: "599.00" }).includes("below-threshold"), box);
    assert.ok(!misc({ [box]: "600.00" }).includes("below-threshold"), box);
  }
});

test("ITIN middle digits 94-99 are valid, 93 is not (closes a mutation that survived)", () => {
  assert.equal(itinProblem("912941234"), null);
  assert.equal(itinProblem("912991234"), null);
  assert.match(itinProblem("912931234"), /outside/);
  assert.match(itinProblem("912891234"), /outside/);
});
