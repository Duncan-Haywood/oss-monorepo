// The page e-rechnung-zahlungsbedingungen.html quotes zahlungsbedingungen-bench.mjs; these tests
// hold the bench, the built-in rule INV-079 and the page to what the page says.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VARIANTS, draft, variantTable } from "./zahlungsbedingungen-bench.mjs";
import { generateInvoice } from "./generate.mjs";
import { preflightDocuments } from "./report.mjs";

const rows = await variantTable();
const row = (start) => rows.find((r) => r.label.startsWith(start));
const ids = (c) => [...c.blocking, ...c.other.map((s) => s.split(" ")[0])];
const page = readFileSync(new URL("./e-rechnung-zahlungsbedingungen.html", import.meta.url), "utf8");

test("ten variants, one row each", () => {
  assert.equal(VARIANTS.length, 10);
  assert.equal(rows.length, 10);
});

test("a due date, payment terms or both: nothing to report", () => {
  for (const start of ["Fälligkeitsdatum (BT-9) und", "nur Fälligkeitsdatum", "nur Zahlungsbedingungen", "„sofort fällig“"]) {
    const r = row(start);
    assert.deepEqual(ids(r.xrechnung.builtin), [], start);
    assert.deepEqual(ids(r.zugferd.builtin), [], start);
  }
});

test("neither, a note only, or an empty terms element: INV-079 warns, nothing blocks", () => {
  for (const start of ["weder Fälligkeitsdatum noch", "weder noch, Zahlungsziel nur", "leere Zahlungsbedingung"]) {
    const r = row(start);
    for (const c of [r.xrechnung.builtin, r.zugferd.builtin]) {
      assert.deepEqual(c.blocking, [], start);
      assert.deepEqual(c.other, ["INV-079 (warning)"], start);
    }
  }
});

test("fully paid already: no amount due, so no INV-079", () => {
  const r = row("weder noch, aber schon vollständig bezahlt");
  assert.deepEqual(ids(r.xrechnung.builtin), []);
  assert.deepEqual(ids(r.zugferd.builtin), []);
});

test("a due date before the issue date or in German format is refused", () => {
  assert.deepEqual(row("Fälligkeitsdatum vor dem").xrechnung.builtin.blocking, ["INV-021"]);
  assert.deepEqual(row("Fälligkeitsdatum im deutschen").xrechnung.builtin.blocking, ["INV-020"]);
  assert.deepEqual(row("Fälligkeitsdatum im deutschen").zugferd.builtin.blocking, ["INV-020"]);
});

test("the official rules, when installed, pass every file with neither due date nor terms", { skip: rows[0].xrechnung.official === null && "slimdom/fontoxpath not installed" }, () => {
  for (const start of ["weder Fälligkeitsdatum noch", "weder noch, Zahlungsziel nur", "leere Zahlungsbedingung"]) {
    const r = row(start);
    assert.deepEqual(ids(r.xrechnung.official), [], start);
    assert.deepEqual(ids(r.zugferd.official), [], start);
  }
  assert.ok(ids(row("Fälligkeitsdatum im deutschen").zugferd.official).includes("CII-DT-097"));
});

test("INV-079 also reads UBL, and leaves a credit note alone", async () => {
  const ubl = (when) => generateInvoice(draft(when), { format: "ubl", profile: "xrechnung" }).xml;
  const rules = async (xml, profile = "xrechnung") => (await preflightDocuments([{ name: "x.xml", source: xml }], { profile })).reports[0].errors.map((e) => e.rule);
  assert.deepEqual(await rules(ubl({})), ["INV-079"]);
  assert.deepEqual(await rules(ubl({ due_date: "2026-12-02" })), []);
  assert.deepEqual(await rules(ubl({ terms: "Zahlbar sofort." })), []);
  const credit = generateInvoice({ ...draft({}), document_type: "credit_note", original_invoice: "RE-2026-1100" }, { format: "cii", profile: "en16931" });
  assert.ok(credit.ok && /<ram:TypeCode>381<\/ram:TypeCode>/.test(credit.xml));
  assert.ok(!(await rules(credit.xml, "")).includes("INV-079"));
});

test("the page names every variant, the rule and the bench", () => {
  for (const [label] of VARIANTS) assert.ok(page.includes(label.replace(/&/g, "&amp;")), `page lacks "${label}"`);
  for (const s of ["INV-079", "BR-CO-25", "zahlungsbedingungen-bench.mjs", "§ 14 Abs. 4 UStG"]) assert.ok(page.includes(s), s);
  assert.match(page, /<html lang="de">/);
});
