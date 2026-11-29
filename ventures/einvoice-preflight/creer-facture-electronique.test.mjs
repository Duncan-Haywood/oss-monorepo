// The French creator page, « Créer une facture électronique »: its form carries every id
// create-form.mjs reads, its examples are create-examples-fr.mjs's, and every measured figure is
// bound to creer-facture-electronique-bench.mjs, so a change to the creator that moves a result
// fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { generateInvoice } from "./generate.mjs";
import { FR_EXAMPLES, draftFor } from "./create-examples-fr.mjs";
import { messageFr, pathFr } from "./create-messages-fr.mjs";
import { exampleTable } from "./creer-facture-electronique-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("creer-facture-electronique.html");
const form = read("create-form.mjs");
const rows = await exampleTable();
const official = rows[0].result.official !== null;

test("French page with the disclaimer, the local-only claim and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<title>Créer une facture électronique/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /never uploaded/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /sponsors\/Duncan-Haywood/);
  const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
  assert.ok(description.length <= 160, `description is ${description.length} characters`);
});

test("the page imports only modules that exist, and links only to pages that exist", () => {
  for (const m of html.matchAll(/from "\.\/([\w.-]+\.mjs)"/g)) read(m[1]);
  for (const m of html.matchAll(/href="([\w-]+\.html)"/g)) read(m[1]);
});

test("every element id the shared form reads is on the French page (except the Croatian ones)", () => {
  const ids = new Set([...form.matchAll(/\$\("([\w]+)"\)/g)].map((m) => m[1]));
  const optional = new Set(["hrSection", "issue_time", "process", "operator_name", "operator_oib"]);
  for (const id of ids) if (!optional.has(id)) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const k of ["seller", "buyer", "payment"]) assert.match(html, new RegExp(`<div class="grid" id="${k}">`));
  for (const code of ["PMD", "PMT", "AAB"]) assert.match(html, new RegExp(`id="note_${code}"`));
  assert.match(html, /<option value="france">/);
});

test("the example picker lists create-examples-fr.mjs, in order and with the same labels", () => {
  const picker = html.match(/<select id="exampleCase">([\s\S]*?)<\/select>/)[1];
  const options = [...picker.matchAll(/<option value="(\w+)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(options, Object.entries(FR_EXAMPLES).map(([k, ex]) => [k, ex.label]));
});

test("every example's fields name an element on the page", () => {
  for (const ex of Object.values(FR_EXAMPLES)) {
    for (const id of Object.keys(ex.fields)) assert.match(html, new RegExp(`id="${id}"`), id);
    for (const part of ["seller", "buyer"]) for (const k of Object.keys(ex[part])) {
      if (ex[part][k]) assert.match(html.match(new RegExp(`<div class="grid" id="${part}">([\\s\\S]*?)</div>`))[1], new RegExp(`data-k="${k}"`), `${part}.${k}`);
    }
  }
});

test("every French example is created as CII and UBL with the France profile, no error, no warning", () => {
  for (const key of Object.keys(FR_EXAMPLES)) {
    for (const format of ["cii", "ubl"]) {
      const r = generateInvoice(draftFor(key), { format, profile: "france" });
      assert.ok(r.ok, `${key} ${format}: ${JSON.stringify(r.errors)}`);
      assert.deepEqual(r.warnings, [], `${key} ${format}`);
    }
  }
});

// The bug the bench found on 2026-11-29: a CII credit note named the original invoice (BT-25) but
// not its date (BT-26), which France's BR-FR-CO-05 rejects. UBL already wrote it.
test("a CII credit note carries the original invoice's date (BT-26)", () => {
  const cii = generateInvoice(draftFor("avoir"), { format: "cii", profile: "france" }).xml;
  assert.match(cii, /<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>F-2026-0101<\/ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" format="102">20261102<\/qdt:DateTimeString><\/ram:FormattedIssueDateTime><\/ram:InvoiceReferencedDocument>/);
  const ubl = generateInvoice(draftFor("avoir"), { format: "ubl", profile: "france" }).xml;
  assert.match(ubl, /<cbc:IssueDate>2026-11-02<\/cbc:IssueDate>/);
  // With no date given, the reference is written as before.
  const undated = generateInvoice({ ...draftFor("avoir"), original_invoice_date: "" }, { format: "cii", profile: "en16931" }).xml;
  assert.match(undated, /<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>F-2026-0101<\/ram:IssuerAssignedID><\/ram:InvoiceReferencedDocument>/);
});

test("the built-in checks find nothing in any of the 18 files", () => {
  assert.equal(rows.length, 18);
  for (const r of rows) assert.deepEqual([...r.result.builtin.blocking, ...r.result.builtin.other], [], `${r.key} ${r.format}`);
});

test("the official rules, when installed, find nothing in any of the 18 files, as the page's table says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.deepEqual([...r.result.official.blocking, ...r.result.official.other], [], `${r.key} ${r.format}`);
  const table = html.match(/<table class="data" id="bench">([\s\S]*?)<\/table>/)[1];
  for (const key of Object.keys(FR_EXAMPLES)) {
    const tr = table.match(new RegExp(`<tr data-key="${key}">([\\s\\S]*?)</tr>`))[1];
    assert.equal([...tr.matchAll(/<td>sans erreur<\/td>/g)].length, 3, key);
  }
});

test("the sizes the page states hold", () => {
  const xml = rows.filter((r) => !r.format.includes("PDF")).map((r) => r.bytes);
  const pdf = rows.filter((r) => r.format.includes("PDF")).map((r) => r.bytes);
  assert.ok(Math.min(...xml) >= 4550 && Math.max(...xml) < 8150, `xml ${Math.min(...xml)}..${Math.max(...xml)}`);
  assert.ok(Math.min(...pdf) >= 43500 && Math.max(...pdf) < 49500, `pdf ${Math.min(...pdf)}..${Math.max(...pdf)}`);
  assert.match(html, /Les fichiers XML pèsent de 4,6 à 8,1 ko, les PDF de 44 à 49 ko\./);
});

test("the French form shows the creator's messages in French", () => {
  const drafts = [
    {},
    { seller: { name: "S", country: "F" }, buyer: { country: "FR" }, lines: [{ description: "", quantity: 0, unit_price: -1, tax_percent: 0, tax_category: "AE" }] },
    { number: "F 1 avec espaces", issue_date: "2026-11-02", due_date: "2026-11-01", seller: { name: "S", city: "Lyon", country: "FR", legal_id: "12345678200010" }, buyer: { name: "K", country: "FR", legal_id: "98765432400017" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "S" }], charges: [{ amount: 0 }], allowances: [{ amount: 1, tax_percent: 20 }], prepaid: 999, document_type: "credit_note" },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "Lyon", country: "FR", legal_id: "123456781" }, buyer: { name: "K", country: "FR", legal_id: "12345" }, lines: [{ description: "x", unit_price: 1, tax_percent: 7, tax_category: "E" }] },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "Lyon", country: "FR", vat_id: "FR11123456782" }, buyer: { name: "K", country: "DE", vat_id: "DE136695976" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "K", tax_reason: "ic" }], delivery_address: { street: "x" } },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "Lyon", country: "FR", vat_id: "11123456782" }, buyer: { name: "K", country: "FR" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "O" }, { description: "y", unit_price: 1, tax_percent: 20 }] },
  ];
  let seen = 0;
  for (const profile of ["france", "en16931"]) {
    for (const d of drafts) {
      for (const format of ["cii", "ubl"]) {
        const r = generateInvoice(d, { format, profile });
        for (const m of [...r.errors, ...r.warnings]) {
          seen++;
          assert.notEqual(messageFr(m.message), m.message, `no French text for: ${m.message}`);
          assert.doesNotMatch(pathFr(m.path), /\b(seller|buyer|lines|name|city|legal_id|billing_mode)\b/, m.path);
        }
      }
    }
  }
  assert.ok(seen > 40, `only ${seen} messages exercised`);
});

// Strip tags until nothing changes, so no tag-shaped text can survive a single pass (CodeQL alert same rule as #1542).
const plain = (s) => {
  let prev;
  do {
    prev = s;
    s = s.replace(/<[^>]+>/g, "");
  } while (s !== prev);
  return s;
};

test("plain() strips tags, nested brackets included", () => {
  assert.equal(plain("a <b>bold</b> c"), "a bold c");
  assert.equal(plain("<p>x<<br>y</p>"), "xy");
});

test("the FAQ in the JSON-LD is the FAQ on the page", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(\{"@context": ?"https:\/\/schema\.org", ?"@type": ?"FAQPage"[\s\S]*?)<\/script>/)[1]);
  const faq = html.match(/<section id="faq">([\s\S]*?)<\/section>/)[1];
  const visible = [...faq.matchAll(/<h3>([^<]+)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [m[1], plain(m[2])]);
  assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visible);
});

// A credit note that cites the invoice but not its date fails BR-FR-CO-05 (fatal) on a platform; the
// France profile warns before writing it, in French on this page (added 2026-11-29, PR #20270).
test("the France profile warns, in French, on a credit note that cites an invoice without its date", () => {
  const undated = generateInvoice({ ...draftFor("avoir"), original_invoice_date: "" }, { format: "cii", profile: "france" });
  assert.ok(undated.ok);
  const w = undated.warnings.find((x) => x.path === "original_invoice_date");
  assert.ok(w, JSON.stringify(undated.warnings));
  assert.match(w.message, /BR-FR-CO-05/);
  assert.match(messageFr(w.message), /^Sur un avoir, la date de la facture corrigée/);
  // Dated, or under plain EN 16931, no such warning.
  assert.ok(!generateInvoice(draftFor("avoir"), { format: "cii", profile: "france" }).warnings.some((x) => x.path === "original_invoice_date"));
  assert.ok(!generateInvoice({ ...draftFor("avoir"), original_invoice_date: "" }, { format: "cii", profile: "en16931" }).warnings.some((x) => x.path === "original_invoice_date"));
});
