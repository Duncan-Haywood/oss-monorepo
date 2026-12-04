// The German "Sammelrechnung als E-Rechnung" page: every measured row is bound to
// sammelrechnung-bench.mjs, so a change to the creator or the checker that moves a result fails
// here until the page is updated. Also the creator's delivery-note reference (BT-16) and the CII
// line note (BT-127) it now writes.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { CASES, caseTable, draft, NOTES } from "./sammelrechnung-bench.mjs";
import { generateInvoice } from "./generate.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");
const html = read("e-rechnung-sammelrechnung.html");
const rows = await caseTable();

// [edited in XML?, built-in findings, official findings (null: not measured here)].
const EXPECTED = [
  [false, [], []],
  [false, [], []],
  [false, [], []],
  [false, [], []],
  [true, [], ["UBL-SR-03"]],
  [true, [], []],
  [true, [], ["UBL-CR-529 (warning)"]],
  [false, [], []],
  [false, [], []],
  [false, ["XR-014 (warning)"], ["BR-DE-TMP-32 (information)"]],
  [false, [], []],
  [true, [], ["CII-SR-173 (warning)"]],
  [true, [], []],
];
const OFFICIAL_CELL = {
  "": "keine Meldung",
  "UBL-SR-03": "abgewiesen: UBL-SR-03",
  "UBL-CR-529 (warning)": "Warnung UBL-CR-529",
  "CII-SR-173 (warning)": "Warnung CII-SR-173",
  "BR-DE-TMP-32 (information)": 'Hinweis <a href="rules/de/br-de-tmp-32.html">BR-DE-TMP-32</a>',
};
const BUILTIN_CELL = { "": "keine Meldung", "XR-014 (warning)": "Warnung XR-014 (Lieferdatum fehlt)" };
const all = (c) => [...c.blocking, ...c.other].sort().join(",");

test("one expectation per case, and the creator writes every draft", () => {
  assert.equal(EXPECTED.length, CASES.length);
  for (const r of rows) assert.deepEqual(r.refused, [], r.label);
});

test("each case measures what the table says (built-in always; official when installed)", () => {
  rows.forEach((r, i) => {
    const [edited, builtin, official] = EXPECTED[i];
    assert.equal(r.edited, edited, r.label);
    assert.equal(all(r.result.builtin), builtin.join(","), `${r.label}: built-in`);
    if (r.result.official) assert.equal(all(r.result.official), official.join(","), `${r.label}: official`);
  });
});

test("the page has one row per case, with the measured cells", () => {
  const syntaxOf = Object.fromEntries(CASES.map(([label, format]) => [label, format.toUpperCase()]));
  rows.forEach((r, i) => {
    const [edited, builtin, official] = EXPECTED[i];
    const creator = edited ? "geändert (im XML)" : r.warnings.length ? "erstellt, mit Warnung" : "erstellt";
    const row = `<tr><td>${r.label}</td><td>${syntaxOf[r.label]}</td><td>${creator}</td><td>${OFFICIAL_CELL[official.join(",")]}</td><td>${BUILTIN_CELL[builtin.join(",")]}</td></tr>`;
    assert.ok(html.includes(row), `row missing or changed: ${row}`);
  });
  assert.equal((html.match(/<tr><td>/g) || []).length, CASES.length + 4, "13 measured rows plus the 4 field rows");
});

test("the FAQ in JSON-LD matches the visible FAQ word for word", () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const faq = html.slice(html.indexOf('<section id="faq">'));
  for (const q of ld.mainEntity) {
    assert.ok(faq.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(faq.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});

test("the creator writes BT-16 in UBL and CII, and the line note in CII", () => {
  const d = { ...draft(), despatch_reference: "LS-24811", lines: draft().lines.map((l, i) => ({ ...l, note: `Lieferschein ${NOTES[i].id}` })) };
  const ubl = generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  assert.ok(ubl.ok);
  assert.match(ubl.xml, /<cac:DespatchDocumentReference><cbc:ID>LS-24811<\/cbc:ID><\/cac:DespatchDocumentReference>/);
  // UBL 2.1 order: after the billing references, before the parties.
  assert.ok(ubl.xml.indexOf("DespatchDocumentReference") < ubl.xml.indexOf("AccountingSupplierParty"));
  const cii = generateInvoice(d, { format: "cii", profile: "xrechnung" });
  assert.ok(cii.ok);
  assert.match(cii.xml, /<ram:DespatchAdviceReferencedDocument><ram:IssuerAssignedID>LS-24811<\/ram:IssuerAssignedID><\/ram:DespatchAdviceReferencedDocument>\s*<\/ram:ApplicableHeaderTradeDelivery>/);
  assert.match(cii.xml, /<ram:LineID>2<\/ram:LineID><ram:IncludedNote><ram:Content>Lieferschein LS-24877<\/ram:Content><\/ram:IncludedNote><\/ram:AssociatedDocumentLineDocument>/);
  // Escaped like every other text field.
  const amp = generateInvoice({ ...d, despatch_reference: "LS<1>&2" }, { format: "ubl", profile: "xrechnung" });
  assert.match(amp.xml, /<cbc:ID>LS&lt;1&gt;&amp;2<\/cbc:ID>/);
});

test("without a delivery-note reference nothing changes", () => {
  const ubl = generateInvoice(draft(), { format: "ubl", profile: "xrechnung" });
  assert.doesNotMatch(ubl.xml, /DespatchDocumentReference/);
  const cii = generateInvoice({ ...draft(), period: null }, { format: "cii", profile: "xrechnung" });
  assert.match(cii.xml, /<ram:ApplicableHeaderTradeDelivery\/>/);
});

test("the creator forms carry the field create-form.mjs reads", () => {
  assert.match(read("create-form.mjs"), /despatch_reference: g\("despatch_reference"\)/);
  for (const f of ["xrechnung-erstellen.html", "create.html", "creer-facture-electronique.html"]) {
    assert.match(read(f), /<input id="despatch_reference">/, f);
  }
});
