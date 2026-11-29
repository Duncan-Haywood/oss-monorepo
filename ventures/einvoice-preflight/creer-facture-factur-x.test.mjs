// The French creator page, "Créer une facture Factur-X": its form carries every id create-form.mjs
// reads, its examples are create-examples-fr.mjs's, its messages are in French, and every measured
// figure is bound to creer-facture-factur-x-bench.mjs, so a change to the creator that moves a
// result fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { generateInvoice } from "./generate.mjs";
import { FR_EXAMPLES, draftFor } from "./create-examples-fr.mjs";
import { messageFr, pathFr } from "./create-messages-fr.mjs";
import { exampleTable } from "./creer-facture-factur-x-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("creer-facture-factur-x.html");
const form = read("create-form.mjs");
const rows = await exampleTable();
const official = rows[0].result.official !== null;

test("French page with the disclaimer, the local-only claim and the licence line", () => {
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<title>Créer une facture Factur-X/);
  assert.match(html, /Sans garantie \(no warranty\)/);
  assert.match(html, /ne constitue pas un conseil juridique, fiscal, financier ou comptable/);
  assert.match(html, /never uploaded/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /sponsors\/Duncan-Haywood/);
  assert.match(html, /Ce n'est pas une plateforme agréée/);
});

test("the page imports only modules that exist, and links only to pages that exist", () => {
  for (const m of html.matchAll(/from "\.\/([\w.-]+\.mjs)"/g)) read(m[1]);
  for (const m of html.matchAll(/href="([\w-]+\.html)"/g)) read(m[1]);
});

test("every element id the shared form reads is on the French page (except the HR section)", () => {
  const ids = new Set([...form.matchAll(/\$\("([\w]+)"\)/g)].map((m) => m[1]));
  const optional = new Set(["hrSection", "issue_time", "process", "operator_name", "operator_oib"]);
  for (const id of ids) if (!optional.has(id)) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const k of ["seller", "buyer", "payment"]) assert.match(html, new RegExp(`<div class="grid" id="${k}">`));
  for (const k of ["seller", "buyer"]) assert.match(html.match(new RegExp(`<div class="grid" id="${k}">([\\s\\S]*?)</div>`))[1], /data-k="legal_id"/, k);
  // Every profile offered makes a Factur-X PDF, so the Factur-X default never hits facturxProfile.
  const profiles = [...html.match(/<select id="profile">([\s\S]*?)<\/select>/)[1].matchAll(/value="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(profiles, ["france", "en16931"]);
});

test("every field an example sets exists on the page", () => {
  for (const [key, ex] of Object.entries(FR_EXAMPLES)) {
    for (const id of Object.keys(ex.fields)) assert.match(html, new RegExp(`id="${id}"`), `${key}: ${id}`);
    for (const root of ["seller", "buyer", "payment"]) {
      const grid = html.match(new RegExp(`<div class="grid" id="${root}">([\\s\\S]*?)</div>`))[1];
      for (const k of Object.keys(ex[root])) if (ex[root][k] !== "") assert.match(grid, new RegExp(`data-k="${k}"`), `${key}: ${root}.${k}`);
    }
  }
  const modes = [...html.match(/<select id="billing_mode">([\s\S]*?)<\/select>/)[1].matchAll(/value="(\w+)"/g)].map((m) => m[1]);
  for (const ex of Object.values(FR_EXAMPLES)) assert.ok(modes.includes(ex.fields.billing_mode), ex.fields.billing_mode);
});

test("the example picker lists create-examples-fr.mjs, in order and with the same labels", () => {
  const picker = html.match(/<select id="exampleCase">([\s\S]*?)<\/select>/)[1];
  const options = [...picker.matchAll(/<option value="(\w+)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(options, Object.entries(FR_EXAMPLES).map(([k, ex]) => [k, ex.label]));
});

test("every French example is created as CII and UBL with no error and no warning", () => {
  for (const key of Object.keys(FR_EXAMPLES)) {
    for (const format of ["cii", "ubl"]) {
      const r = generateInvoice(draftFor(key), { format, profile: "france" });
      assert.ok(r.ok, `${key} ${format}: ${JSON.stringify(r.errors)}`);
      assert.deepEqual(r.warnings, [], `${key} ${format}`);
    }
  }
});

// The bug the bench found on 2026-11-29: the CII writer dropped the preceding invoice's date
// (BT-26), so a French credit note in CII or Factur-X failed BR-FR-CO-05 while its UBL passed.
test("a credit note in CII carries the corrected invoice's number and date", () => {
  const cii = generateInvoice(draftFor("avoir"), { format: "cii", profile: "france" }).xml;
  assert.match(cii, /<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>F-2026-001<\/ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">20261102<\/qdt:DateTimeString><\/ram:FormattedIssueDateTime><\/ram:InvoiceReferencedDocument>/);
  assert.match(cii, /xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100"/);
  // Without a date: no qdt namespace and no empty date element, as before; France warns.
  const undated = generateInvoice({ ...draftFor("avoir"), original_invoice_date: "" }, { format: "cii", profile: "france" });
  assert.ok(undated.ok);
  assert.doesNotMatch(undated.xml, /qdt|FormattedIssueDateTime/);
  const w = undated.warnings.find((x) => x.path === "original_invoice_date");
  assert.match(w.message, /BR-FR-CO-05/);
  assert.match(messageFr(w.message), /^Sur un avoir, la date de la facture corrigée/);
  // An invoice, which names no preceding invoice, is unchanged.
  assert.doesNotMatch(generateInvoice(draftFor("services"), { format: "cii", profile: "france" }).xml, /qdt/);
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
    assert.equal([...tr.matchAll(/<td>aucun écart<\/td>/g)].length, 3, key);
  }
});

test("the sizes the page states hold", () => {
  const xml = rows.filter((r) => !r.format.includes("PDF")).map((r) => r.bytes);
  const pdf = rows.filter((r) => r.format.includes("PDF")).map((r) => r.bytes);
  assert.ok(Math.min(...xml) >= 4600 && Math.max(...xml) <= 7500, `xml ${Math.min(...xml)}..${Math.max(...xml)}`);
  assert.ok(Math.min(...pdf) >= 44000 && Math.max(...pdf) <= 48000, `pdf ${Math.min(...pdf)}..${Math.max(...pdf)}`);
  assert.match(html, /Les fichiers XML font de 4,6 à 7,5 ko, les PDF de 44 à 48 ko\./);
});

test("the French form shows the creator's messages in French", () => {
  const drafts = [
    {},
    { seller: { name: "S", country: "F" }, buyer: { country: "FR" }, lines: [{ description: "", quantity: 0, unit_price: -1, tax_percent: 0, tax_category: "AE" }] },
    { number: "F 1", issue_date: "2026-11-02", due_date: "2026-11-01", seller: { name: "S", city: "Lyon", country: "FR", legal_id: "12345678200010" }, buyer: { name: "K", country: "FR", legal_id: "12345678200010" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "S" }], charges: [{ amount: 0 }], allowances: [{ amount: 1, tax_percent: 20 }], prepaid: 999, document_type: "credit_note", billing_mode: "X9" },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "Lyon", country: "FR", legal_id: "123456789" }, buyer: { name: "K", country: "FR", legal_id: "12345" }, lines: [{ description: "x", unit_price: 1, tax_percent: 7, tax_category: "E" }], notes: [{ subject: "PM", text: "x" }] },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "Lyon", country: "FR", vat_id: "FR11123456782" }, buyer: { name: "K", country: "BE", vat_id: "BE0403170701" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "K", tax_reason: "ig" }] },
    { document_type: "credit_note", number: "A1", issue_date: "2026-11-02", original_invoice: "F1", seller: { name: "S", city: "Lyon", country: "FR", vat_id: "FR11123456782", legal_id: "123456782" }, buyer: { name: "K", country: "FR" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "O", tax_reason: "hors champ" }], delivery_address: { street: "", city: "" } },
  ];
  let seen = 0;
  for (const profile of ["france", "en16931"]) {
    for (const d of drafts) {
      const r = generateInvoice(d, { format: "cii", profile });
      for (const m of [...r.errors, ...r.warnings]) {
        seen++;
        assert.notEqual(messageFr(m.message), m.message, `no French text for: ${m.message}`);
        assert.doesNotMatch(pathFr(m.path), /\b(seller|buyer|lines|name|city|legal_id)\b/, m.path);
      }
    }
  }
  assert.ok(seen > 40, `only ${seen} messages exercised`);
});

test("the FAQ in the JSON-LD is the FAQ on the page", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?)<\/script>/)[1]);
  const faq = html.match(/<section id="faq">([\s\S]*?)<\/section>/)[1];
  const visible = [...faq.matchAll(/<h3>([^<]+)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, "")]);
  assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visible);
});
