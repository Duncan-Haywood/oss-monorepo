// Rules ported from the free edition (ventures/einvoice-preflight) on 2026-11-30
// [port-fr-units-rules]: INV-069 (a line unit that is not a UN/ECE code, units.mjs), FR-009 (a
// SIRET where BR-FR-32 wants the SIREN), FR-010 (a type code BR-FR-04 rejects) and the billing
// mode (BT-23) standing in for FR-008's note. Their page tests stay in the free edition.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { unitCodesFromRules } from "./build-unit-codes.mjs";
import { inspectFrenchProfile } from "./profile.mjs";
import { preflightDocuments } from "./report.mjs";
import { inspectUnitCodes, suggestUnitCode, UNIT_CODES } from "./units.mjs";
import { TEMPLATES } from "./pro/explain-catalog.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("INV-069: the unit list is BR-CL-23's in both syntaxes, and a paper abbreviation gets its code", () => {
  const fromRules = unitCodesFromRules(JSON.parse(read("plain/en16931-ubl.json")));
  assert.ok(fromRules.length > 1000, `found ${fromRules.length}`);
  assert.deepEqual([...UNIT_CODES].sort(), [...fromRules].sort());
  assert.deepEqual(unitCodesFromRules(JSON.parse(read("plain/en16931-cii.json"))).sort(), [...fromRules].sort());
  for (const [raw, code] of [["Std", "HUR"], ["m²", "MTK"], ["qm", "MTK"], ["lfm", "MTR"], ["psch", "LS"], ["Pauschale", "LS"], ["m³", "MTQ"], ["Stk", "C62"], ["hur", "HUR"], ["forfait", "LS"]]) {
    assert.equal(suggestUnitCode(raw), code, raw);
  }
  assert.equal(suggestUnitCode("Klecks"), "");
  const f = inspectUnitCodes({ lines: [{ unit_code: "HUR" }, { unit_code: "Std" }, { unit_code: " MTK " }, { unit_code: "Klecks", base_quantity_unit: "qm" }, {}, null] });
  assert.deepEqual(f.map((x) => x.path), ["/lines/1/unit_code", "/lines/3/unit_code", "/lines/3/base_quantity_unit"]);
  assert.match(f[0].fix, /HUR/);
  assert.match(f[1].fix, /UN\/ECE code/);
  assert.match(f[2].fix, /MTK/);
  assert.deepEqual(inspectUnitCodes(null), []);
  assert.deepEqual(inspectUnitCodes({ lines: "x" }), []);
});

for (const [name, attr] of [["examples/cii-invoice.xml", "BilledQuantity"], ["examples/nlcius-invoice.xml", "InvoicedQuantity"]]) {
  test(`INV-069 reads the unit from a file (${name})`, async () => {
    const good = read(name);
    const before = (await preflightDocuments([{ name: "x.xml", source: good }])).reports[0];
    assert.ok(!before.errors.some((e) => e.rule === "INV-069"), "the example's units are codes");
    const bad = good.replace(new RegExp(`(${attr} unitCode=")[^"]*"`), "$1Std\"");
    assert.notEqual(bad, good);
    const rep = (await preflightDocuments([{ name: "x.xml", source: bad }])).reports[0];
    const hit = rep.errors.filter((e) => e.rule === "INV-069");
    assert.equal(hit.length, 1);
    assert.match(hit[0].fix, /HUR/);
  });
}

test("FR-010 mirrors BR-FR-04's list", () => {
  const ids = (code) => inspectFrenchProfile({ document_code: code, supplier: {}, customer: {} }).map((f) => f.rule).filter((r) => r === "FR-010");
  for (const ok of ["380", "381", "384", "386", "389", "393", "500", "501", "502", "503", "261", "262", "396", "471", "472", "473"]) assert.deepEqual(ids(ok), [], ok);
  for (const bad of ["326", "875", "876", "877", "383", "751"]) assert.deepEqual(ids(bad), ["FR-010"], bad);
  const [deposit] = inspectFrenchProfile({ document_code: "326", supplier: {}, customer: {} }).filter((f) => f.rule === "FR-010");
  assert.match(deposit.fix, /386/);
});

test("FR-009: a French party's 14-digit SIRET as legal id is refused, its SIREN is not", () => {
  const siret = "73282932000074"; // a valid Luhn SIRET; its SIREN is the first 9 digits
  const fr9 = (party) => inspectFrenchProfile({ document_code: "380", supplier: { name: "S", country: "FR", legal_id: "732829320" }, customer: party })
    .filter((f) => f.rule === "FR-009");
  assert.deepEqual(fr9({ name: "B", country: "FR", legal_id: siret }).map((f) => f.path), ["/customer/legal_id"]);
  assert.deepEqual(fr9({ name: "B", country: "FR", legal_id: "732829320" }), []);
  assert.deepEqual(fr9({ name: "B", country: "DE", legal_id: siret }), [], "not a French party");
  assert.deepEqual(fr9({ name: "B", country: "FR", legal_id: { id: siret, scheme: "0009" } }), [], "another scheme");
});

test("FR-008: a billing mode (BT-23) states the category, so no note is needed", () => {
  const fr8 = (profile_id) => inspectFrenchProfile({ document_code: "380", profile_id, supplier: { country: "FR" }, customer: { country: "FR" }, notes: [] })
    .filter((f) => f.rule === "FR-008");
  assert.equal(fr8("").length, 1);
  assert.match(fr8("")[0].fix, /BT-23/);
  for (const mode of ["B1", "S1", "M1", "S2"]) assert.deepEqual(fr8(mode), [], mode);
});

test("each ported rule has its paid explanation in every language", () => {
  for (const id of ["INV-069", "FR-009", "FR-010"]) {
    for (const lang of ["en", "de", "fr", "nl"]) assert.equal(TEMPLATES[id]?.[lang]?.length, 2, `${id} ${lang}`);
  }
});
