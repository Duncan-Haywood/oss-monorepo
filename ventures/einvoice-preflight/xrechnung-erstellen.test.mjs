// The German creator page, "XRechnung erstellen": its form carries every id create-form.mjs reads,
// its examples are create-examples-de.mjs's, and every measured figure is bound to
// xrechnung-erstellen-bench.mjs, so a change to the creator that moves a result fails here.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { generateInvoice } from "./generate.mjs";
import { DE_EXAMPLES, draftFor } from "./create-examples-de.mjs";
import { messageDe, pathDe } from "./create-messages-de.mjs";
import { exampleTable, omissionTable } from "./xrechnung-erstellen-bench.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("xrechnung-erstellen.html");
const form = read("create-form.mjs");
const rows = await exampleTable();
const omissions = await omissionTable();
const official = rows[0].result.official !== null;

test("German page with the disclaimer, the local-only claim and the licence line", () => {
  assert.match(html, /<html lang="de">/);
  assert.match(html, /<title>XRechnung erstellen/);
  assert.match(html, /Ohne Gewähr \(no warranty\)/);
  assert.match(html, /keine Rechts-, Steuer-, Finanz- oder Buchhaltungsberatung/);
  assert.match(html, /never uploaded/);
  assert.match(html, /FSL-1\.1-MIT/);
  assert.match(html, /sponsors\/Duncan-Haywood/);
  assert.doesNotMatch(html, /href="README\.md"/);
});

test("the page imports only modules that exist", () => {
  for (const m of html.matchAll(/from "\.\/([\w.-]+\.mjs)"/g)) read(m[1]);
});

test("every element id the shared form reads is on the German page (except the HR and FR sections)", () => {
  const ids = new Set([...form.matchAll(/\$\("([\w]+)"\)/g)].map((m) => m[1]));
  const optional = new Set(["hrSection", "frSection", "exampleCase", "issue_time", "process", "operator_name", "operator_oib", "billing_mode", "vat_on_debits", "da_name", "da_street", "da_postal_code", "da_city", "da_country"]);
  for (const id of ids) if (!optional.has(id)) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const id of ["exampleCase"]) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const k of ["seller", "buyer", "payment"]) assert.match(html, new RegExp(`<div class="grid" id="${k}">`));
});

test("the example picker lists create-examples-de.mjs, in order and with the same labels", () => {
  const picker = html.match(/<select id="exampleCase">([\s\S]*?)<\/select>/)[1];
  const options = [...picker.matchAll(/<option value="(\w+)">([^<]+)<\/option>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(options, Object.entries(DE_EXAMPLES).map(([k, ex]) => [k, ex.label]));
});

test("every German example is created as XRechnung UBL and CII with no error and no warning", () => {
  for (const key of Object.keys(DE_EXAMPLES)) {
    for (const format of ["ubl", "cii"]) {
      const r = generateInvoice(draftFor(key), { format, profile: "xrechnung" });
      assert.ok(r.ok, `${key} ${format}: ${JSON.stringify(r.errors)}`);
      assert.deepEqual(r.warnings, [], `${key} ${format}`);
    }
  }
});

// The bug the bench found on 2026-11-29: an intra-community supply (K) wrote a deliver-to address
// with the country alone, which KoSIT's BR-DE-10 and BR-DE-11 reject.
test("an XRechnung for an intra-community supply carries the deliver-to city and post code", () => {
  const d = draftFor("eu");
  const ubl = generateInvoice(d, { format: "ubl", profile: "xrechnung" }).xml;
  assert.match(ubl, /<cac:DeliveryLocation><cac:Address><cbc:StreetName>Ringstraße 5<\/cbc:StreetName><cbc:CityName>Wien<\/cbc:CityName><cbc:PostalZone>1010<\/cbc:PostalZone><cac:Country><cbc:IdentificationCode>AT</);
  const cii = generateInvoice(d, { format: "cii", profile: "xrechnung" }).xml;
  assert.match(cii, /<ram:ShipToTradeParty><ram:PostalTradeAddress><ram:PostcodeCode>1010<\/ram:PostcodeCode><ram:LineOne>Ringstraße 5<\/ram:LineOne><ram:CityName>Wien<\/ram:CityName><ram:CountryID>AT</);
  // Plain EN 16931 has no such rule: the country alone is still written there, as before.
  const en = generateInvoice(d, { format: "ubl", profile: "en16931" }).xml;
  assert.match(en, /<cac:DeliveryLocation><cac:Address><cac:Country>/);
  // A deliver-to country other than the buyer's, with no address, is warned about.
  const other = generateInvoice({ ...d, delivery_country: "IT" }, { format: "ubl", profile: "xrechnung" });
  assert.ok(other.warnings.some((w) => w.path === "delivery_address" && /BR-DE-10/.test(w.message)));
  assert.match(messageDe(other.warnings.find((w) => w.path === "delivery_address").message), /^Die XRechnung verlangt zum Lieferland/);
});

test("the built-in checks find nothing in any of the 18 files", () => {
  assert.equal(rows.length, 18);
  for (const r of rows) assert.deepEqual([...r.result.builtin.blocking, ...r.result.builtin.other], [], `${r.key} ${r.format}`);
});

test("the official rules, when installed, find nothing in any of the 18 files, as the page's table says", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  for (const r of rows) assert.deepEqual([...r.result.official.blocking, ...r.result.official.other], [], `${r.key} ${r.format}`);
  const table = html.match(/<table class="data" id="bench">([\s\S]*?)<\/table>/)[1];
  for (const key of Object.keys(DE_EXAMPLES)) {
    const tr = table.match(new RegExp(`<tr data-key="${key}">([\\s\\S]*?)</tr>`))[1];
    assert.equal([...tr.matchAll(/<td>ohne Befund<\/td>/g)].length, 3, key);
  }
});

test("the official rules, when installed, do not notice a missing electronic address; the creator warns", { skip: !official && "slimdom/fontoxpath not installed" }, () => {
  assert.equal(omissions.length, 4);
  for (const r of omissions) {
    assert.ok(r.creatorWarns, `${r.who} ${r.format}`);
    assert.deepEqual([...r.result.official.blocking, ...r.result.official.other], [], `${r.who} ${r.format}`);
  }
  assert.match(html, /das Schematron v2\.6\.0 meldet das Fehlen nicht \(gemessen\)/);
});

test("the sizes the page states hold", () => {
  const xml = rows.filter((r) => !r.format.includes("PDF")).map((r) => r.bytes);
  const pdf = rows.filter((r) => r.format.includes("PDF")).map((r) => r.bytes);
  assert.ok(Math.min(...xml) >= 4500 && Math.max(...xml) <= 7600, `xml ${Math.min(...xml)}..${Math.max(...xml)}`);
  assert.ok(Math.min(...pdf) >= 44000 && Math.max(...pdf) <= 48000, `pdf ${Math.min(...pdf)}..${Math.max(...pdf)}`);
  assert.match(html, /Die XML-Dateien sind 4,5 bis 7,6 kB groß, die PDFs 44 bis 48 kB\./);
});

test("the German form shows the creator's messages in German", () => {
  const drafts = [
    {},
    { seller: { name: "S", country: "D" }, buyer: { country: "DE" }, lines: [{ description: "", quantity: 0, unit_price: -1, tax_percent: 0, tax_category: "AE" }] },
    { number: "1", issue_date: "2026-11-02", due_date: "2026-11-01", seller: { name: "S", city: "B", country: "DE" }, buyer: { name: "K", country: "DE" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "S" }], charges: [{ amount: 0 }], allowances: [{ amount: 1, tax_percent: 19 }], prepaid: 999, document_type: "credit_note" },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "B", country: "DE", tax_number: "12/345/67890" }, buyer: { name: "K", country: "DE" }, lines: [{ description: "x", unit_price: 1, tax_percent: 7, tax_category: "E" }] },
    { number: "1", issue_date: "2026-11-02", seller: { name: "S", city: "B", country: "DE", vat_id: "DE136695976" }, buyer: { name: "K", country: "AT", vat_id: "ATU13585627" }, lines: [{ description: "x", unit_price: 1, tax_percent: 0, tax_category: "K", tax_reason: "ig" }] },
    { number: "1", issue_date: "2026-11-02", type_code: "877", preceding_invoices: [{ number: "", date: "x" }], seller: { name: "S", city: "B", country: "DE", vat_id: "DE136695976" }, buyer: { name: "K", country: "DE" }, lines: [{ description: "x", unit_price: 1, tax_percent: 19 }] },
    { number: "1", issue_date: "2026-11-02", type_code: "999", preceding_invoices: [{ number: "A", date: "2026-02-30" }], seller: { name: "S", city: "B", country: "DE", vat_id: "DE136695976" }, buyer: { name: "K", country: "DE" }, lines: [{ description: "x", unit_price: 1, tax_percent: 19 }] },
    { number: "1", issue_date: "2026-11-02", document_type: "credit_note", type_code: "380", preceding_invoices: "AR-1", seller: { name: "S", city: "B", country: "DE", vat_id: "DE136695976" }, buyer: { name: "K", country: "DE" }, lines: [{ description: "x", unit_price: 1, tax_percent: 19 }] },
  ];
  let seen = 0;
  for (const profile of ["xrechnung", "en16931", "peppol"]) {
    for (const d of drafts) {
      const r = generateInvoice(d, { format: "ubl", profile });
      for (const m of [...r.errors, ...r.warnings]) {
        seen++;
        assert.notEqual(messageDe(m.message), m.message, `no German text for: ${m.message}`);
        assert.doesNotMatch(pathDe(m.path), /\b(seller|buyer|lines|name|city)\b/, m.path);
      }
    }
  }
  assert.ok(seen > 30, `only ${seen} messages exercised`);
});

// Strip tags until nothing changes, so no tag-shaped text can survive a single pass (CodeQL alert #1542).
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
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?)<\/script>/)[1]);
  const faq = html.match(/<section id="faq">([\s\S]*?)<\/section>/)[1];
  const visible = [...faq.matchAll(/<h3>([^<]+)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [m[1], plain(m[2])]);
  assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), visible);
});
