import { test } from "node:test";
import assert from "node:assert/strict";
import { checkInvoice, flagDuplicateInvoiceNumbers, roundHalfUpToCents, wholeUnitTaxAgrees } from "./checks.mjs";

const VALID = {
  invoice_number: "INV-1",
  issue_date: "2026-08-24",
  currency: "EUR",
  supplier: { id: "S1", name: "Supplier" },
  customer: { id: "C1", name: "Customer" },
  lines: [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 200 }],
  totals: { net: 200, tax: 38, gross: 238 },
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

test("valid invoice passes", () => {
  assert.deepEqual(checkInvoice(VALID), []);
});

test("arithmetic defect is explained", () => {
  const invoice = clone(VALID);
  invoice.totals.gross = 200;
  const errors = checkInvoice(invoice);
  assert.ok(errors.some((error) => error.rule === "INV-017"));
  assert.ok(errors.some((error) => error.message.includes("net plus tax")));
  assert.equal(errors.find((error) => error.rule === "INV-017").path, "/totals/gross");
});

test("tax total must match line tax percentages", () => {
  const invoice = clone(VALID);
  invoice.totals.tax = 0;
  invoice.totals.gross = 200;
  const rules = new Set(checkInvoice(invoice).map((error) => error.rule));
  assert.ok(rules.has("INV-018"));
});

test("prepaid and due are optional and must balance", () => {
  const balanced = clone(VALID);
  balanced.totals.prepaid = 38;
  balanced.totals.due = 200;
  assert.deepEqual(checkInvoice(balanced), []);

  const wrongDue = clone(VALID);
  wrongDue.totals.prepaid = 38;
  wrongDue.totals.due = 238;
  const dueErrors = checkInvoice(wrongDue);
  assert.ok(dueErrors.some((error) => error.rule === "INV-029"));
  assert.equal(dueErrors.find((error) => error.rule === "INV-029").path, "/totals/due");

  const overpaid = clone(VALID);
  overpaid.totals.prepaid = 300;
  const prepaidErrors = checkInvoice(overpaid);
  assert.ok(prepaidErrors.some((error) => error.rule === "INV-028"));
  assert.equal(prepaidErrors.find((error) => error.rule === "INV-028").path, "/totals/prepaid");

  const unpaidMarkedPaid = clone(VALID);
  unpaidMarkedPaid.totals.due = 0;
  const remainingErrors = checkInvoice(unpaidMarkedPaid);
  assert.ok(remainingErrors.some((error) => error.rule === "INV-029"));
  assert.ok(remainingErrors.some((error) => error.message.includes("gross minus prepaid")));
});

test("tax total is worked out per rate on the summed taxable amount (BR-CO-17)", () => {
  const invoice = clone(VALID);
  invoice.lines = [
    { description: "A", quantity: 1, unit_price: 0.03, tax_percent: 19, net: 0.03 },
    { description: "B", quantity: 1, unit_price: 0.03, tax_percent: 19, net: 0.03 },
  ];
  invoice.totals = { net: 0.06, tax: 0.01, gross: 0.07 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("fractional quantity is not rounded before line calculation", () => {
  const invoice = clone(VALID);
  invoice.lines = [{ description: "Fabric", quantity: 1.25, unit_price: 10, tax_percent: 19, net: 12.5 }];
  invoice.totals = { net: 12.5, tax: 2.38, gross: 14.88 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("fractional tax percentage is not rounded before tax calculation", () => {
  const invoice = clone(VALID);
  invoice.lines[0].tax_percent = 19.5;
  invoice.totals = { net: 200, tax: 39, gross: 239 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("line net is required", () => {
  const invoice = clone(VALID);
  delete invoice.lines[0].net;
  const errors = checkInvoice(invoice);
  assert.ok(errors.some((error) => error.rule === "INV-012"));
  assert.ok(errors.some((error) => error.message.includes("missing")));
});

test("missing fields and bad date are not valid", () => {
  const rules = new Set(checkInvoice({ issue_date: "24/08/2026" }).map((error) => error.rule));
  assert.ok(rules.has("INV-001"));
  assert.ok(rules.has("INV-003"));
});

test("due date is optional but must be ISO and not before issue date", () => {
  const invoice = clone(VALID);
  invoice.due_date = "2026-08-23";
  let errors = checkInvoice(invoice);
  assert.ok(errors.some((error) => error.rule === "INV-021"));
  assert.equal(errors.find((error) => error.rule === "INV-021").path, "/due_date");

  invoice.due_date = "23/09/2026";
  errors = checkInvoice(invoice);
  assert.ok(errors.some((error) => error.rule === "INV-020"));
});

test("due date is accepted when on or after issue date", () => {
  const invoice = clone(VALID);
  invoice.due_date = "2026-08-24";
  assert.deepEqual(checkInvoice(invoice), []);
});

test("dates require extended ISO YYYY-MM-DD form", () => {
  const invoice = clone(VALID);
  invoice.issue_date = "20260824";
  invoice.due_date = "2026-W35-1";
  const rules = new Set(checkInvoice(invoice).map((error) => error.rule));
  assert.ok(rules.has("INV-003"));
  assert.ok(rules.has("INV-020"));
});

test("impossible calendar dates are rejected", () => {
  const invoice = clone(VALID);
  invoice.issue_date = "2026-02-30";
  assert.ok(checkInvoice(invoice).some((error) => error.rule === "INV-003"));
});

// Number() reads "+8", " 8" and "-001" as numbers, so a length-and-dash check
// alone let these through as valid dates; the Python mirror (date.fromisoformat)
// rejects every one.
const NOT_ISO = ["2026-+8-24", "2026- 8-24", "2026-08- 4", "2026-08-+4", "-001-08-24", "+202-08-24", "0000-08-24", "2026-\u0660\u0668-24"];

test("dates with signs, spaces or non-ASCII digits are not ISO dates", () => {
  for (const bad of NOT_ISO) {
    const invoice = clone(VALID);
    invoice.issue_date = bad;
    invoice.due_date = bad;
    const rules = new Set(checkInvoice(invoice).map((error) => error.rule));
    assert.ok(rules.has("INV-003"), `issue_date ${JSON.stringify(bad)}`);
    assert.ok(rules.has("INV-020"), `due_date ${JSON.stringify(bad)}`);
  }
});

test("a year below 100 is a real date, as in the Python mirror", () => {
  const invoice = clone(VALID);
  invoice.issue_date = "0050-08-24";
  invoice.due_date = "0050-09-23";
  const rules = new Set(checkInvoice(invoice).map((error) => error.rule));
  assert.ok(!rules.has("INV-003"));
  assert.ok(!rules.has("INV-020"));
  assert.ok(!rules.has("INV-021"));
});

test("non-object invoice fails with INV-001", () => {
  assert.equal(checkInvoice([]).length, 1);
  assert.equal(checkInvoice("nope")[0].rule, "INV-001");
});

test("duplicate invoice numbers are flagged without repeating the number", () => {
  const duplicates = flagDuplicateInvoiceNumbers([
    { name: "first.json", invoice: VALID },
    { name: "second.json", invoice: VALID },
  ]);
  assert.deepEqual([...duplicates].sort(), ["first.json", "second.json"]);
});

test("the same invoice number from different sellers is not a duplicate", () => {
  const other = { ...VALID, supplier: { id: "S2", name: "Other Supplier" } };
  const duplicates = flagDuplicateInvoiceNumbers([
    { name: "a.json", invoice: VALID },
    { name: "b.json", invoice: other },
    { name: "c.json", invoice: VALID },
  ]);
  assert.deepEqual([...duplicates].sort(), ["a.json", "c.json"]);
});

test("a negative quantity is a credit line, not an error", () => {
  const invoice = clone(VALID);
  invoice.lines = [
    { description: "Goods", quantity: 3, unit_price: 10, tax_percent: 19, net: 30 },
    { description: "Returned", quantity: -1, unit_price: 10, tax_percent: 19, net: -10 },
  ];
  invoice.totals = { net: 20, tax: 3.8, gross: 23.8 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("unit price keeps full precision and honours the price base quantity", () => {
  const invoice = clone(VALID);
  invoice.lines = [
    { description: "kWh", quantity: 16000, unit_price: 0.0088, tax_percent: 21, net: 140.8 },
    { description: "Box of 12", quantity: 2, unit_price: 441, price_base_quantity: 12, tax_percent: 21, net: 73.5 },
  ];
  invoice.totals = { net: 214.3, tax: 45.0, gross: 259.3 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("line allowances and charges are part of the line net", () => {
  const invoice = clone(VALID);
  invoice.lines = [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 190,
    adjustments: [{ kind: "allowance", amount: 15 }, { kind: "charge", amount: 5 }] }];
  invoice.totals = { net: 190, tax: 36.1, gross: 226.1 };
  assert.deepEqual(checkInvoice(invoice), []);
});

test("a wrong stated line net is reported once, not again in every total", () => {
  const invoice = clone(VALID);
  invoice.lines = [{ description: "Work", quantity: 2, unit_price: 100, tax_percent: 19, net: 150 }];
  invoice.totals = { net: 150, tax: 28.5, gross: 178.5 };
  invoice.source_format = "ubl"; // a parsed file: totals are summed from the stated line nets
  assert.deepEqual(checkInvoice(invoice).map((e) => e.rule), ["INV-012"]);
});

test("a buyer identifier is optional on a parsed UBL or CII file", () => {
  const invoice = clone(VALID);
  delete invoice.customer.id;
  assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-005"));
  invoice.source_format = "ubl";
  assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-005"), "name alone is not an identifier");
  invoice.customer.vat_id = "DE123456789";
  assert.equal(checkInvoice(invoice).some((e) => e.rule === "INV-005"), false);
});

test("HUF tax total may be rounded to whole forints", () => {
  const invoice = clone(VALID);
  invoice.currency = "HUF";
  invoice.lines = [{ description: "Work", quantity: 1, unit_price: 1001, tax_percent: 27, net: 1001 }];
  // 27% of 1001 = 270.27, stated as 270 in forints.
  invoice.totals = { net: 1001, tax: 270, gross: 1271 };
  assert.deepEqual(checkInvoice(invoice), []);
  invoice.totals = { net: 1001, tax: 271, gross: 1272 };
  assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-018"));
});

test("HUF credit note rounds its whole-forint tax away from zero, as a positive invoice does", () => {
  // Red team 2026-12-04: Math.round(-283.5) is -283, so -284 got INV-018 and -283 passed.
  const huf = (sign, tax) => ({
    ...clone(VALID),
    currency: "HUF",
    lines: [{ description: "Work", quantity: sign, unit_price: 1050, tax_percent: 27, net: sign * 1050 }],
    totals: { net: sign * 1050, tax, gross: sign * 1050 + tax },
  });
  // 27% of 1050 is 283.50.
  assert.deepEqual(checkInvoice(huf(1, 284)), []);
  assert.ok(checkInvoice(huf(1, 283)).some((e) => e.rule === "INV-018"));
  assert.deepEqual(checkInvoice(huf(-1, -284)), []);
  assert.ok(checkInvoice(huf(-1, -283)).some((e) => e.rule === "INV-018"));
  assert.equal(wholeUnitTaxAgrees("HUF", -270, -270.27), true);
  assert.equal(wholeUnitTaxAgrees("HUF", -271, -270.27), false);
});

test("line findings number lines from 1, as a person counts them", () => {
  // Red team 2026-12-04: `index - 1` in place of `index + 1` passed every test.
  const invoice = clone(VALID);
  invoice.lines = [
    { ...clone(VALID).lines[0] },
    { description: "", quantity: "x", unit_price: -1, tax_percent: 101, net: 0 },
  ];
  const messages = checkInvoice(invoice).filter((e) => e.path.startsWith("/lines/1")).map((e) => e.message);
  for (const rule of ["has no description", "quantity is invalid", "unit price is invalid", "tax percentage is invalid"]) {
    assert.ok(messages.includes(`Line 2 ${rule}.`), `${rule}: ${messages.join(" | ")}`);
  }
  invoice.lines = [null];
  assert.ok(checkInvoice(invoice).some((e) => e.message === "Line 1 is not an object."));
});

test("rounding helpers are symmetric in sign: a credit note rounds as its invoice does", () => {
  // Red team 2026-12-04 guard for the class: Math.round on a signed amount rounds
  // -x.5 toward zero and x.5 away from it. Sweep every half-cent and half-unit tie.
  for (let i = 0; i < 2000; i += 1) {
    const halfCent = (2 * i + 1) / 200;
    assert.equal(roundHalfUpToCents(-halfCent), -roundHalfUpToCents(halfCent), String(halfCent));
    const halfUnit = i + 0.5;
    const up = Math.ceil(halfUnit);
    assert.equal(wholeUnitTaxAgrees("HUF", up, halfUnit), true, String(halfUnit));
    assert.equal(wholeUnitTaxAgrees("HUF", -up, -halfUnit), true, String(-halfUnit));
    assert.equal(wholeUnitTaxAgrees("HUF", -up + 1, -halfUnit), false, String(-halfUnit));
  }
});

test("whole-unit tax rounding is not accepted outside HUF", () => {
  const invoice = clone(VALID);
  invoice.lines = [{ description: "Work", quantity: 1, unit_price: 1001, tax_percent: 27, net: 1001 }];
  invoice.totals = { net: 1001, tax: 270, gross: 1271 };
  assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-018"));
});

// Found by running the KoSIT XRechnung test suite.
const totalsCase = (totals) => checkInvoice({
  invoice_number: "T-1", issue_date: "2026-08-24", currency: "EUR",
  supplier: { id: "S1", name: "Supplier GmbH" }, customer: { id: "C1", name: "Customer GmbH" },
  lines: [{ description: "Work", quantity: 1, unit_price: 100, tax_percent: 19, net: 100 }],
  totals: { net: 100, tax: 19, gross: 119, ...totals },
}).map((e) => e.rule);

test("a payable rounding amount (BT-114) is part of the amount due", () => {
  assert.deepEqual(totalsCase({ due: 119.01, rounding: 0.01 }), []);
  assert.deepEqual(totalsCase({ due: 119, rounding: 0.01 }), ["INV-029"]);
});

test("prepayments above the gross give a stated credit balance, not an error", () => {
  assert.deepEqual(totalsCase({ prepaid: 150, due: -31 }), []);
  assert.deepEqual(totalsCase({ prepaid: 150, due: -20 }), ["INV-028", "INV-029"]);
  assert.deepEqual(totalsCase({ due: -5 }), ["INV-029"]);
});

test("half-cent VAT is rounded half up, not down by float noise (1.50 at 19% is 0.285 -> 0.29)", () => {
  assert.equal(roundHalfUpToCents(1.5 * 19 / 100), 0.29);
  assert.equal(roundHalfUpToCents(14.5 * 7 / 100), 1.02);
  assert.equal(roundHalfUpToCents(-1.5 * 19 / 100), -0.29);
});

test("amounts of 10^10 and more keep their cents (quality audit 2026-11-19: 12 significant digits cut them)", () => {
  assert.equal(roundHalfUpToCents(12345678901.23), 12345678901.23);
  assert.equal(roundHalfUpToCents(13703703580.37), 13703703580.37);
  assert.equal(roundHalfUpToCents(12345678901.23 * 11 / 100), 1358024679.14);
  const idr = { ...clone(VALID), currency: "IDR",
    lines: [{ description: "Work", quantity: 1, unit_price: 12345678901.23, tax_percent: 11, net: 12345678901.23 }],
    totals: { net: 12345678901.23, tax: 1358024679.14, gross: 13703703580.37 } };
  assert.deepEqual(checkInvoice(idr).filter((e) => e.severity !== "warning").map((e) => e.rule), []);
});

// Red team 2026-11-30: escaped mutants and a real defect in checks.mjs.
test("currency (BT-5) must be three ASCII letters, as ISO 4217 alpha-3 is", () => {
  for (const code of ["E1R", "ÉUR", "E R", "€UR"]) {
    const invoice = clone(VALID);
    invoice.currency = code;
    assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-004"), code);
  }
  for (const code of ["EUR", "HUF", "XCG"]) {
    const invoice = clone(VALID);
    invoice.currency = code;
    assert.ok(!checkInvoice(invoice).some((e) => e.rule === "INV-004"), code);
  }
});

test("a free line (unit price 0) is valid", () => {
  const invoice = clone(VALID);
  invoice.lines.push({ description: "Free sample", quantity: 1, unit_price: 0, tax_percent: 19, net: 0 });
  assert.deepEqual(checkInvoice(invoice), []);
});

test("a credit balance counts the rounding amount with its sign (BR-CO-16)", () => {
  assert.deepEqual(totalsCase({ prepaid: 150, rounding: 0.01, due: -30.99 }), []);
  assert.deepEqual(totalsCase({ prepaid: 150, rounding: 0.01, due: -31.01 }), ["INV-028", "INV-029"]);
});

test("prepaid above a gross below one unit is still reported", () => {
  const rules = checkInvoice({
    ...clone(VALID),
    lines: [{ description: "Work", quantity: 1, unit_price: 0.5, tax_percent: 0, net: 0.5 }],
    totals: { net: 0.5, tax: 0, gross: 0.5, prepaid: 0.8, due: 0 },
  }).map((e) => e.rule);
  assert.ok(rules.includes("INV-028"));
});

// Red team 2026-12-06: an unreadable or negative amount due was only caught by the
// "does not equal" arithmetic check, which needs a valid gross; with the gross also
// broken, the bad amount due went unreported.
test("an invalid or negative amount due is reported as invalid, even when the gross is broken too", () => {
  const due = (totals) => checkInvoice({ ...clone(VALID), totals: { ...VALID.totals, ...totals } })
    .filter((e) => e.rule === "INV-029");
  for (const bad of ["abc", -5]) {
    const found = due({ due: bad });
    assert.equal(found.length, 1, String(bad));
    assert.match(found[0].message, /missing or invalid/, String(bad));
    const withBrokenGross = due({ gross: "x", due: bad });
    assert.equal(withBrokenGross.length, 1, `gross broken, due ${bad}`);
    assert.match(withBrokenGross[0].message, /missing or invalid/);
  }
});

// Red team 2026-12-06: three escaped mutants and a real defect in checks.mjs.
test("a 100% tax rate is in range, above 100% is not (INV-011)", () => {
  const hundred = clone(VALID);
  hundred.lines[0].tax_percent = 100;
  hundred.totals = { net: 200, tax: 200, gross: 400 };
  assert.ok(!checkInvoice(hundred).some((e) => e.rule === "INV-011"));
  const over = clone(VALID);
  over.lines[0].tax_percent = 100.5;
  assert.ok(checkInvoice(over).some((e) => e.rule === "INV-011"));
});

test("a prepaid amount under one unit still counts against the amount due (INV-029)", () => {
  const invoice = clone(VALID);
  invoice.totals.prepaid = 0.5;
  invoice.totals.due = 237.5;
  assert.deepEqual(checkInvoice(invoice), []);
});

test("INV-082 leaves a parsed credit note alone when only its type code (381) says so", () => {
  const invoice = clone(VALID);
  invoice.source_format = "ubl";
  invoice.totals.due = 238;
  invoice.document_code = "381";
  assert.ok(!checkInvoice(invoice).some((e) => e.rule === "INV-082"));
  invoice.document_code = "380";
  assert.ok(checkInvoice(invoice).some((e) => e.rule === "INV-082"));
});

test("currency (BT-5) and VAT currency (BT-6) must be on the ISO 4217 list, not only shaped like it", () => {
  for (const code of ["XYZ", "BGN", "ANG", "HRK"]) {
    const invoice = clone(VALID);
    invoice.currency = code;
    const found = checkInvoice(invoice).find((e) => e.rule === "INV-004");
    assert.ok(found, code);
    assert.match(found.message, /ISO 4217/);
    const bt6 = clone(VALID);
    bt6.tax_currency = code;
    bt6.tax_amount_currencies = ["EUR", code];
    assert.ok(checkInvoice(bt6).some((e) => e.rule === "INV-071"), `BT-6 ${code}`);
  }
});

test("the built-in ISO 4217 list matches the official BR-CL-04 and BR-CL-05 lists", async () => {
  const { readFileSync } = await import("node:fs");
  const { ISO_4217_CODES } = await import("./currencies.mjs");
  for (const file of ["plain/en16931-cii.json", "plain/en16931-ubl.json"]) {
    const text = JSON.stringify(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")));
    for (const rule of ["BR-CL-04", "BR-CL-05"]) {
      const at = text.indexOf(`${rule}\\",\\"flag`) >= 0 ? text.indexOf(`${rule}\\",\\"flag`) : text.indexOf(`${rule}","flag`);
      assert.ok(at >= 0, `${file} ${rule}`);
      const list = text.slice(at, at + 3000).match(/contains\(' ([A-Z ]+) '/)[1].split(" ");
      assert.deepEqual([...ISO_4217_CODES].sort(), list.sort(), `${file} ${rule}`);
    }
  }
});
