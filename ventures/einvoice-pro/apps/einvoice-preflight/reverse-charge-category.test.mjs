// INV-070 and the French trade units, ported with the free edition's facture-electronique-btp page
// (2026-11-30): a reverse-charge reason under category E or O with no AE anywhere is a warning the
// paid checker gives too, explained in every catalog language; "ens", "u", "fft" and "m.l." are read
// as codes and "ml" is refused as ambiguous (mètre linéaire or millilitre).
import assert from "node:assert/strict";
import test from "node:test";
import { inspectReverseChargeCategory } from "./tax.mjs";
import { inspectUnitCodes, suggestUnitCode } from "./units.mjs";
import { generateInvoice } from "./generate.mjs";
import { preflightDocuments } from "./report.mjs";
import { TEMPLATES } from "./pro/explain-catalog.mjs";

const draft = (category) => ({
  number: "F-2026-0330", issue_date: "2026-11-02", due_date: "2026-12-02", delivery_date: "2026-10-30", currency: "EUR",
  billing_mode: "M1",
  seller: { name: "Exemple Électricité SARL", street: "21 rue des Artisans", postal_code: "33000", city: "Bordeaux", country: "FR", vat_id: "FR48333333334", legal_id: "333333334", endpoint: { scheme: "0225", id: "333333334" } },
  buyer: { name: "Bâtiment Exemple SAS", street: "10 quai des Chartrons", postal_code: "33000", city: "Bordeaux", country: "FR", vat_id: "FR50444444442", legal_id: "444444442", endpoint: { scheme: "0225", id: "444444442" } },
  payment: { iban: "FR7630006000011234567890189" },
  lines: [{ description: "Installation électrique", quantity: 32, unit: "h", unit_price: 55, tax_category: category, tax_percent: 0, tax_reason: "Autoliquidation" }],
});

test("INV-070 warns on an autoliquidation coded E, not on one coded AE", async () => {
  for (const [category, expected] of [["E", ["INV-070 warning"]], ["AE", []]]) {
    const g = generateInvoice(draft(category), { format: "ubl" });
    assert.ok(g.ok, JSON.stringify(g.errors));
    const rep = (await preflightDocuments([{ name: "x.xml", source: g.xml }], {})).reports[0];
    assert.deepEqual(rep.errors.map((e) => `${e.rule} ${e.severity}`), expected, category);
  }
  assert.deepEqual(inspectReverseChargeCategory(null), []);
});

test("INV-070 is explained in English, German and French", () => {
  const entry = TEMPLATES["INV-070"];
  assert.ok(entry, "INV-070 in the catalog");
  for (const lang of ["en", "de", "fr"]) assert.equal(entry[lang]?.length, 2, lang);
});

test("French and Dutch trade units: ens, fft, m.l., uur and st read as codes; ml and u refused with both choices", () => {
  for (const [abbr, code] of [["ens", "SET"], ["fft", "LS"], ["m.l.", "MTR"], ["h", "HUR"], ["uur", "HUR"], ["st", "C62"]]) assert.equal(suggestUnitCode(abbr), code, abbr);
  // "u" is a unité in French and an uur in Dutch (e-factuur-bouw-medecontractant.html, 2026-11-30).
  assert.equal(suggestUnitCode("u"), "");
  const d = draft("AE");
  d.lines[0].unit = "ml";
  const g = generateInvoice(d, { format: "ubl" });
  assert.equal(g.ok, false);
  assert.match(g.errors[0].message, /MTR if it is a linear metre.*MLT if it is a millilitre/);
  assert.match(inspectUnitCodes({ lines: [{ unit_code: "ml" }] })[0].fix, /MTR .* MLT/);
});

// Ported from the free edition's red-team fix (2026-11-30, PR #20689): an intra-EU supply coded
// K + VATEX-EU-IC whose reason text says "reverse charge" is not a miscoding, in UBL or CII (cii.mjs
// now carries ExemptionReasonCode); a bare "reverse charge" under K still warns.
test("INV-070 trusts VATEX-EU-IC in UBL and CII files", async () => {
  for (const format of ["ubl", "cii"]) {
    for (const [reason, code, want] of [["Intra-community supply - reverse charge", "VATEX-EU-IC", []], ["Reverse charge", "", ["INV-070 warning"]]]) {
      const d = draft("K");
      d.lines = d.lines.map((l) => ({ ...l, tax_reason: reason, tax_reason_code: code }));
      const g = generateInvoice(d, { format });
      assert.ok(g.ok, JSON.stringify(g.errors));
      const rep = (await preflightDocuments([{ name: "x.xml", source: g.xml }], {})).reports[0];
      // Both parties share a country prefix in this fixture, so INV-077 (2026-12-01) also warns that
      // a K supply carries the buyer's VAT ID from the seller's own country; this test is about INV-070.
      assert.deepEqual(rep.errors.map((e) => `${e.rule} ${e.severity}`).filter((r) => r !== "INV-077 warning"), want, `${format} ${reason}`);
      assert.ok(rep.errors.some((e) => e.rule === "INV-077" && e.severity === "warning" && /own country prefix/.test(e.message)), `${format} ${reason}`);
    }
  }
});
