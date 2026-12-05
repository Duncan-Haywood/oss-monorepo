// INV-075 in the paid edition (ported 2026-12-01 with the free checker's steuerfrei-bench.mjs
// finding): a VATEX-looking exemption reason code that EN 16931's BR-CL-22 does not list.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { VATEX_CODES } from "./vatex-codes.mjs";
import { inspectExemptionReasonCodes } from "./tax.mjs";
import { checkInvoice } from "./checks.mjs";

test("the VATEX list matches BR-CL-22 in the compiled official rules", () => {
  const rules = fs.readFileSync(new URL("./plain/en16931-ubl.json", import.meta.url), "utf8");
  const at = rules.indexOf('"id":"BR-CL-22"');
  assert.ok(at > 0);
  const m = /contains\(' (.*?) '/.exec(rules.slice(at, at + 20000));
  assert.deepEqual([...VATEX_CODES].sort(), m[1].split(/\s+/).filter(Boolean).sort());
});

test("INV-075 flags a made-up code, once, and leaves listed and national codes alone", () => {
  assert.deepEqual(inspectExemptionReasonCodes({ lines: [{ tax_reason_code: "VATEX-EU-132-1C" }, { tax_reason_code: "N2.2" }] }), []);
  const f = inspectExemptionReasonCodes({ lines: [{ tax_reason_code: "VATEX-DE-4-14" }, { tax_reason_code: "VATEX-DE-4-14" }] });
  assert.deepEqual(f.map((x) => x.rule), ["INV-075"]);
});

test("checkInvoice reports INV-075 for a line's made-up code", () => {
  const out = checkInvoice({ lines: [{ description: "x", quantity: 1, unit_price: 10, tax_category: "E", tax_percent: 0, tax_reason: "steuerfrei", tax_reason_code: "VATEX-DE-4-14" }] });
  const all = JSON.stringify(out);
  assert.match(all, /INV-075/);
});
