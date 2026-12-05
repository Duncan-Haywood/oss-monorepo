// The German "Abschlagsrechnung als E-Rechnung" page: every measured cell on it is bound to
// abschlagsrechnung-bench.mjs, so a creator or checker change that moves a result fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CODE_CASES, FINAL_CASES, PAID, codeTable, finalTable } from "./abschlagsrechnung-bench.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("abschlagsrechnung-e-rechnung.html");
const codes = await codeTable();
const finals = await finalTable();
const official = codes[0].result.official !== null;

const cell = (c) => {
  const all = [...c.blocking, ...c.other];
  if (!all.length) return "keine Meldung";
  if (c.blocking.length) return `abgewiesen: ${c.blocking.join(", ")}`;
  return `Warnung ${c.other.join(", ")}`;
};
const builtinCell = (c) => (c.blocking.length ? `Fehler ${c.blocking.join(", ")}` : "keine Meldung");
const tds = (row) => [...row.matchAll(/<td>(.*?)<\/td>/g)].map((m) => m[1]);
const de = (s) => Number(s).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

test("German page with the disclaimer, the licence line and no script", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /<strong>Ohne Gewähr \(no warranty\)\.<\/strong>/);
  assert.match(html, /not legal, tax, financial, or accounting advice/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/);
  assert.doesNotMatch(html, /[€$]\s?\d/);
});

test("the creator writes each code it is asked for, in UBL and CII", () => {
  for (const r of codes) assert.deepEqual(r.warnings, [], r.label);
  assert.equal(codes.length, CODE_CASES.length);
});

test("the code table is the measured result, built-in and official", () => {
  for (const code of ["380", "326", "875", "876", "877"]) {
    const row = html.match(new RegExp(`<tr data-code="${code}">(.*?)</tr>`))[1];
    const cells = tds(row).slice(1);
    const mine = codes.filter((r) => r.code === code);
    assert.equal(mine.length, 4);
    mine.forEach((r, i) => {
      // The page's cell names the official result; the built-in checks must agree with it or be silent.
      if (official) assert.equal(cells[i], cell(r.result.official), r.label);
      assert.deepEqual(r.result.builtin.blocking, [], `${r.label}: built-in refuses a code the official rules take`);
    });
  }
});

test("875 and 876 are no longer refused by the built-in checks (INV-032)", () => {
  for (const r of codes) assert.ok(!JSON.stringify(r.result.builtin).includes("INV-032"), r.label);
});

test("the final-invoice table is the measured result", () => {
  assert.equal(finals.length, FINAL_CASES.length);
  finals.forEach((r, i) => {
    const row = html.match(new RegExp(`<tr data-final="${i}">(.*?)</tr>`))[1];
    const [, prepaid, due, off, mine] = tds(row);
    assert.equal(prepaid, de(r.prepaid), r.label);
    assert.equal(due, de(r.due), r.label);
    if (official) assert.equal(off, cell(r.result.official), r.label);
    assert.equal(mine.replace(" (der Ersteller warnt)", ""), builtinCell(r.result.builtin), r.label);
    assert.equal(mine.includes("der Ersteller warnt"), r.warnings.includes("prepaid"), r.label);
  });
  assert.equal(PAID, 41650);
  assert.equal(finals[0].due, "17850.00");
});

test("the creator: type codes, several references, and refusals", () => {
  const d = JSON.parse(read("examples/draft-invoice.json"));
  const refs = [{ number: "AR-1", date: "2026-09-30" }, { number: "AR-2" }];
  const ubl = generateInvoice({ ...d, type_code: "877", prepaid: 100, preceding_invoices: refs }, { format: "ubl" });
  assert.ok(ubl.ok);
  assert.match(ubl.xml, /<cbc:InvoiceTypeCode>877<\/cbc:InvoiceTypeCode>/);
  assert.equal(ubl.xml.match(/<cac:BillingReference>/g).length, 2);
  assert.match(ubl.xml, /<cbc:ID>AR-1<\/cbc:ID><cbc:IssueDate>2026-09-30<\/cbc:IssueDate>/);
  const cii = generateInvoice({ ...d, type_code: "875", original_invoice: "AR-0", preceding_invoices: refs }, { format: "cii" });
  assert.match(cii.xml, /<ram:TypeCode>875<\/ram:TypeCode>/);
  assert.equal(cii.xml.match(/<ram:InvoiceReferencedDocument>/g).length, 3);
  assert.ok(!generateInvoice({ ...d, type_code: "383" }, { format: "ubl" }).ok);
  assert.ok(!generateInvoice({ ...d, document_type: "credit_note", type_code: "877" }, { format: "ubl" }).ok);
  assert.ok(!generateInvoice({ ...d, preceding_invoices: "AR-1" }, { format: "ubl" }).ok);
  const plain = generateInvoice(d, { format: "ubl" });
  assert.match(plain.xml, /<cbc:InvoiceTypeCode>380</);
  const bare = generateInvoice({ ...d, type_code: "877" }, { format: "ubl" });
  assert.ok(bare.ok && bare.warnings.some((w) => w.path === "prepaid"));
});

test("FAQPage schema matches the visible questions", () => {
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.mainEntity.length, 4);
  for (const q of schema.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});

test("linked from the German pages, the Germany page, in the sitemap and llms.txt", () => {
  for (const f of ["index.html", "gutschrift-e-rechnung.html", "xrechnung-erstellen.html", "germany-e-invoice-mandate.html", "llms.txt"]) {
    assert.match(read(f), /abschlagsrechnung-e-rechnung\.html/, f);
  }
  assert.match(read("sitemap.xml"), /<loc>[^<]*abschlagsrechnung-e-rechnung\.html<\/loc>/);
});
