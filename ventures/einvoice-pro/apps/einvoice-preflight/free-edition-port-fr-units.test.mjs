// Free-edition rules ported to the paid edition on 2026-11-30 (einvoice-edition-drift-fr009-fr010-inv069;
// platform/ci/edition_drift.py listed them): FR-009 (a SIRET where BR-FR-32 wants the SIREN), FR-010
// (a type code BR-FR-04 refuses), INV-069 (a unit that is not a UN/ECE code, BR-CL-23), the billing
// mode (BT-23) standing in for FR-008's category note, and the creator's trade units and BR-DE-8/9
// buyer-address warning. The free edition's own tests and benches measured each one against the
// official rules (e-rechnung-handwerker, facture-acompte-electronique, nouvelles-mentions pages).
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { unitCodesFromRules } from "./build-unit-codes.mjs";
import { checkInvoice } from "./checks.mjs";
import { generateInvoice } from "./generate.mjs";
import { inspectFrenchProfile } from "./profile.mjs";
import { preflightDocuments } from "./report.mjs";
import { inspectUnitCodes, suggestUnitCode, UNIT_CODES } from "./units.mjs";
import { TEMPLATES } from "./pro/explain-catalog.mjs";
import { NL_TEXTS } from "./pro/explain-catalog-nl.mjs";

const read = (f) => fs.readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

function deDraft() {
  return {
    number: "MB-2026-118",
    issue_date: "2026-11-20",
    due_date: "2026-12-04",
    delivery_date: "2026-11-18",
    currency: "EUR",
    buyer_reference: "Auftrag 2026-311",
    seller: {
      name: "Malerbetrieb Muster GmbH", street: "Wilhelmshöher Allee 40", postal_code: "34117", city: "Kassel", country: "DE",
      vat_id: "DE136695976",
      endpoint: { scheme: "EM", id: "rechnung@maler-muster.example" },
      contact: { name: "Tom Muster", phone: "+49 561 123456", email: "rechnung@maler-muster.example" },
    },
    buyer: {
      name: "Hausverwaltung Nordhessen GmbH", street: "Friedrich-Ebert-Str. 2", postal_code: "34119", city: "Kassel", country: "DE",
      vat_id: "DE123456788",
      endpoint: { scheme: "EM", id: "rechnungseingang@hv-nordhessen.example" },
    },
    payment: { iban: "DE02120300000000202051", bic: "BYLADEM1001" },
    lines: [
      { description: "Wände streichen", quantity: 85, unit: "m²", unit_price: 14, tax_percent: 19 },
      { description: "Ausbesserung", quantity: 3.5, unit: "Std", unit_price: 58, tax_percent: 19 },
      { description: "Baustelleneinrichtung", quantity: 1, unit: "pauschal", unit_price: 120, tax_percent: 19 },
    ],
  };
}

test("INV-069: the unit list is BR-CL-23's from both compiled rule sets", () => {
  const fromRules = unitCodesFromRules(JSON.parse(read("plain/en16931-ubl.json")));
  assert.deepEqual([...UNIT_CODES].sort(), [...fromRules].sort());
  assert.deepEqual(unitCodesFromRules(JSON.parse(read("plain/en16931-cii.json"))).sort(), [...fromRules].sort());
  for (const [raw, code] of [["Std", "HUR"], ["m²", "MTK"], ["qm", "MTK"], ["lfm", "MTR"], ["psch", "LS"], ["forfait", "LS"], ["hur", "HUR"]]) {
    assert.equal(suggestUnitCode(raw), code, raw);
  }
  assert.equal(suggestUnitCode("Eimer"), "");
  const f = inspectUnitCodes({ lines: [{ unit_code: "HUR" }, { unit_code: "Std" }, { unit_code: "Eimer", base_quantity_unit: "qm" }, null] });
  assert.deepEqual(f.map((x) => x.path), ["/lines/1/unit_code", "/lines/2/unit_code", "/lines/2/base_quantity_unit"]);
  assert.match(f[0].fix, /HUR/);
  assert.deepEqual(inspectUnitCodes(null), []);
});

test("INV-069 fires in checkInvoice and on parsed UBL and CII files, and not on a clean file", async () => {
  assert.ok(checkInvoice({ lines: [{ description: "x", quantity: 1, unit_price: 1, net: 1, unit_code: "Std" }] })
    .some((e) => e.rule === "INV-069"));
  for (const format of ["ubl", "cii"]) {
    const g = generateInvoice(deDraft(), { format, profile: "xrechnung" });
    assert.ok(g.ok, JSON.stringify(g.errors));
    const rules = async (source) => {
      const rep = (await preflightDocuments([{ name: "x.xml", source }], { profile: "xrechnung" })).reports[0];
      return [...new Set(rep.errors.map((e) => e.rule))];
    };
    assert.deepEqual(await rules(g.xml.replace('unitCode="HUR"', 'unitCode="Std"')), ["INV-069"], format);
    assert.equal((await rules(g.xml)).includes("INV-069"), false, format);
  }
});

test("the creator writes trade units as UN/ECE codes and warns on a buyer with no address", () => {
  const g = generateInvoice(deDraft(), { format: "ubl", profile: "xrechnung" });
  assert.deepEqual([...g.xml.matchAll(/InvoicedQuantity unitCode="([^"]+)"/g)].map((m) => m[1]), ["MTK", "HUR", "LS"]);
  const d = deDraft();
  d.lines = [{ description: "x", quantity: 1, unit: "H87", unit_price: 1, tax_percent: 19 }, { description: "y", quantity: 1, unit: "m", unit_price: 1, tax_percent: 19 }];
  const any = generateInvoice(d, { format: "ubl", profile: "xrechnung" });
  assert.ok(any.ok, JSON.stringify(any.errors));
  assert.deepEqual([...any.xml.matchAll(/InvoicedQuantity unitCode="([^"]+)"/g)].map((m) => m[1]), ["H87", "MTR"]);
  const noAddress = deDraft();
  noAddress.buyer = { name: "Familie Schmidt", country: "DE" };
  const w = generateInvoice(noAddress, { format: "ubl", profile: "xrechnung" });
  assert.ok(w.warnings.some((x) => /BR-DE-8/.test(x.message)), JSON.stringify(w.warnings));
});

test("FR-009: a valid French SIRET as the legal id is refused, the SIREN passes", () => {
  const party = (legal_id) => ({ name: "Exemple SAS", country: "FR", legal_id });
  const ids = (sup, cus) => inspectFrenchProfile({ document_code: "380", supplier: sup, customer: cus }).filter((f) => f.rule === "FR-009");
  // 732 829 320 00074 is a SIRET with a valid Luhn digit (INSEE's documented example SIREN 732829320).
  const f = ids(party("73282932000074"), party("732829320"));
  assert.equal(f.length, 1);
  assert.match(f[0].message, /^Seller/);
  assert.equal(f[0].path, "/supplier/legal_id");
  assert.deepEqual(ids(party("732829320"), party("73282932000074")).map((x) => x.path), ["/customer/legal_id"]);
  assert.deepEqual(ids(party("732829320"), party("732829320")), []);
});

test("FR-010 mirrors BR-FR-04's list", () => {
  const ids = (code) => inspectFrenchProfile({ document_code: code, supplier: {}, customer: {} }).map((f) => f.rule).filter((r) => r === "FR-010");
  for (const ok of ["380", "381", "384", "386", "389", "393", "471", "472", "473", "500", "501", "502", "503", "261", "262", "396"]) assert.deepEqual(ids(ok), [], ok);
  for (const bad of ["326", "875", "876", "877", "383", "751"]) assert.deepEqual(ids(bad), ["FR-010"], bad);
  const [deposit] = inspectFrenchProfile({ document_code: "875", supplier: {}, customer: {} }).filter((f) => f.rule === "FR-010");
  assert.match(deposit.fix, /386/);
});

test("FR-008 is satisfied by a billing mode (BT-23) instead of a note", () => {
  const base = { document_code: "380", supplier: { country: "FR", name: "a", vat_id: "FR40303265045", legal_id: "303265045" }, customer: { country: "FR" }, notes: [] };
  const fr008 = (inv) => inspectFrenchProfile(inv).some((f) => f.rule === "FR-008");
  assert.equal(fr008(base), true);
  assert.equal(fr008({ ...base, profile_id: "S1" }), false);
  assert.equal(fr008({ ...base, profile_id: "X1" }), true);
});

test("the ported rules have explanations in every language the workspace serves", () => {
  for (const id of ["INV-069", "FR-009", "FR-010"]) {
    for (const lang of ["en", "de", "fr", "nl"]) assert.equal(TEMPLATES[id][lang].length, 2, `${id} ${lang}`);
    assert.ok(NL_TEXTS[id], id);
  }
});
