// INV-080: BT-106/107/108 against the lines and header rows (BR-CO-10/11/12).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { inspectDocumentTotals } from "./doctotals.mjs";
import { checkInvoice } from "./checks.mjs";
import { parseUblInvoice } from "./ubl.mjs";
import { looksLikeCii, parseCiiInvoice } from "./cii.mjs";

const rules = (findings) => findings.filter((f) => f.rule === "INV-080");
const example = (name) => readFileSync(new URL(`./examples/${name}`, import.meta.url), "utf8");
const parse = (xml) => (looksLikeCii(xml) ? parseCiiInvoice(xml) : parseUblInvoice(xml));

const base = (extra = {}) => ({
  source_format: "ubl",
  lines: [{ net: 100 }, { net: "50.25" }],
  totals: { line_total: 150.25, ...extra.totals },
  ...(extra.adjustments ? { adjustments: extra.adjustments } : {}),
});

test("BT-106 equal to the summed line nets passes", () => {
  assert.deepEqual(inspectDocumentTotals(base()), []);
});

test("a stale BT-106 is INV-080 with the sum to write (BR-CO-10)", () => {
  const found = inspectDocumentTotals({ ...base(), totals: { line_total: 150 } });
  assert.equal(found.length, 1);
  assert.equal(found[0].path, "/totals/line_total");
  assert.match(found[0].message, /150\.00.*150\.25.*BR-CO-10/);
  assert.match(found[0].fix, /150\.25/);
});

test("BT-106 is not judged when a line net is unreadable (INV-012 reports the line)", () => {
  const invoice = { ...base(), lines: [{ net: 100 }, { net: "" }], totals: { line_total: 1 } };
  assert.deepEqual(inspectDocumentTotals(invoice), []);
});

test("a non-numeric BT-106 is reported", () => {
  const found = inspectDocumentTotals({ ...base(), totals: { line_total: "abc" } });
  assert.equal(found.length, 1);
  assert.match(found[0].message, /not a number/);
});

test("allowance and charge totals equal to the header rows pass", () => {
  const invoice = base({
    totals: { allowance_total: 15, charge_total: 7.5 },
    adjustments: [{ kind: "allowance", amount: 10 }, { kind: "allowance", amount: 5 }, { kind: "charge", amount: 7.5 }],
  });
  assert.deepEqual(inspectDocumentTotals(invoice), []);
});

test("a wrong allowance total is BR-CO-11, a wrong charge total BR-CO-12", () => {
  const invoice = base({
    totals: { allowance_total: 10, charge_total: 9 },
    adjustments: [{ kind: "allowance", amount: 10 }, { kind: "allowance", amount: 5 }, { kind: "charge", amount: 7.5 }],
  });
  const found = inspectDocumentTotals(invoice);
  assert.deepEqual(found.map((f) => f.path), ["/totals/allowance_total", "/totals/charge_total"]);
  assert.match(found[0].message, /BR-CO-11/);
  assert.match(found[0].fix, /15\.00/);
  assert.match(found[1].message, /BR-CO-12/);
});

test("an allowance total with no allowance row is reported", () => {
  const found = inspectDocumentTotals(base({ totals: { allowance_total: 5 } }));
  assert.equal(found.length, 1);
  assert.match(found[0].message, /no document-level allowance/);
  assert.equal(inspectDocumentTotals(base({ totals: { allowance_total: 0 } })).length, 0);
});

test("a UBL file with a header allowance and no BT-107 is reported; JSON input is not", () => {
  const rows = { adjustments: [{ kind: "allowance", amount: 10 }] };
  const found = inspectDocumentTotals(base(rows));
  assert.equal(found.length, 1);
  assert.match(found[0].message, /no sum of allowances \(BT-107\).*BR-CO-11/);
  assert.deepEqual(inspectDocumentTotals({ ...base(rows), source_format: undefined }), []);
});

test("a missing CII charge total is not judged (logistics charges may count in it)", () => {
  const invoice = { ...base({ adjustments: [{ kind: "charge", amount: 4 }] }), source_format: "cii" };
  assert.deepEqual(inspectDocumentTotals(invoice), []);
});

test("every clean UBL and CII example passes INV-080", () => {
  const dir = new URL("./examples/", import.meta.url);
  const clean = readdirSync(dir).filter((name) => name.endsWith(".xml") && !name.includes("defects"));
  let read = 0;
  for (const name of clean) {
    let invoice;
    try {
      invoice = parse(readFileSync(new URL(name, dir), "utf8"));
    } catch {
      continue; // a national format (FA(3), FatturaPA, ...) these readers do not take
    }
    if (!invoice || (invoice.source_format !== "ubl" && invoice.source_format !== "cii")) continue;
    read += 1;
    assert.deepEqual(rules(checkInvoice(invoice)), [], name);
  }
  assert.ok(read >= 10, `read ${read} examples`);
});

test("a UBL example with BT-106 changed fails INV-080 through checkInvoice", () => {
  const xml = example("ubl-invoice.xml");
  const invoice = parseUblInvoice(xml);
  assert.ok(typeof invoice.totals.line_total === "number");
  const stale = xml.replace(/(<cac:LegalMonetaryTotal>[\s\S]*?<cbc:LineExtensionAmount[^>]*>)([^<]+)/, (_, head, value) => `${head}${(Number(value) + 1).toFixed(2)}`);
  assert.notEqual(stale, xml);
  const found = rules(checkInvoice(parseUblInvoice(stale)));
  assert.equal(found.length, 1);
  assert.equal(found[0].path, "/totals/line_total");
});

test("a CII example with LineTotalAmount changed fails INV-080 through checkInvoice", () => {
  const xml = example("xrechnung-cii-invoice.xml");
  const invoice = parseCiiInvoice(xml);
  assert.ok(invoice.totals.line_total !== undefined);
  const stale = xml.replace(/(<ram:SpecifiedTradeSettlementHeaderMonetarySummation>[\s\S]*?<ram:LineTotalAmount>)([^<]+)/, (_, head, value) => `${head}${(Number(value) + 1).toFixed(2)}`);
  assert.notEqual(stale, xml);
  const found = rules(checkInvoice(parseCiiInvoice(stale)));
  assert.equal(found.length, 1);
  assert.equal(found[0].path, "/totals/line_total");
});
