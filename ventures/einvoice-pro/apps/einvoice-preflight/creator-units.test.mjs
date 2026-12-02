// The creator's half of the free edition's 2026-11-29 trade-units work, ported 2026-11-30
// (einvoice-edition-drift-fr009-fr010-inv069; PR #20539 ported the checks, port-fr-units.test.mjs):
// any unit code BR-CL-23 accepts is written as typed, a trade word is read first ("m" a metre), and
// an XRechnung with no buyer city or post code is warned about before it fails BR-DE-8/9.
import assert from "node:assert/strict";
import test from "node:test";
import { generateInvoice } from "./generate.mjs";
import { preflightDocuments } from "./report.mjs";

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

test("creator output passes INV-069 in UBL and CII; the same file with a paper unit fails it", async () => {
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

// Edge cases (2026-11-30, port-units-fr-profile): codes the old 17-code list refused, and a word
// that is neither a code nor a known alias.
test("the creator takes any BR-CL-23 code as written and still refuses an unknown unit", async () => {
  const { buildInvoice } = await import("./generate.mjs");
  const draft = (units) => ({
    number: "R-1", issue_date: "2026-11-30", currency: "EUR",
    seller: { name: "Muster", country: "DE", vat_id: "DE123456789", street: "Hauptstr. 1", city: "Berlin", postal_code: "10115" },
    buyer: { name: "Kunde GmbH", country: "DE", street: "Weg 2", city: "Berlin", postal_code: "10117" },
    lines: units.map((unit, i) => ({ description: `Position ${i + 1}`, quantity: 1, unit, unit_price: 10, tax_percent: 19 })),
  });
  const ok = buildInvoice(draft(["KWH", "MIN", "XPP", "h87"]), { profile: "en16931" });
  assert.ok(ok.ok, JSON.stringify(ok.errors));
  assert.deepEqual(ok.doc.lines.map((l) => l.unit), ["KWH", "MIN", "XPP", "H87"]);
  assert.equal(buildInvoice(draft(["Klecks"]), { profile: "en16931" }).ok, false);
});
