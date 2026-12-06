// The EN 16931 syntax-binding rule families (UBL-CR, CII-SR, CII-DT, UBL-DT, UBL-SR, BR-DEC) are
// explained without a model, with the name read out of the official message and nothing else.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHECKER_NOTICE, explainFindings } from "./explain.mjs";
import { FAMILY_NOTICE, familyExplanation, familyOf } from "./explain-families.mjs";

const PLAIN = ["en16931-cii", "en16931-ubl", "xrechnung-cii", "xrechnung-ubl", "peppol-cii", "peppol-ubl"];

/** Every official check with an id in a family, from the compiled Schematron this edition runs. */
function officialChecks() {
  /** @type {Map<string, { rule: string, message: string, severity: string }>} */
  const out = new Map();
  /** @param {unknown} o */
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    const c = /** @type {Record<string, unknown>} */ (o);
    if (typeof c.id === "string" && typeof c.text === "string" && /^(UBL-CR|UBL-SR|UBL-DT|CII-SR|CII-DT|BR-DEC)-\d+$/.test(c.id)) {
      out.set(`${c.id}\u0000${c.text}`, { rule: c.id, message: c.text, severity: String(c.flag ?? "fatal") });
    }
    Object.values(c).forEach(walk);
  };
  for (const name of PLAIN) walk(JSON.parse(readFileSync(new URL(`../plain/${name}.json`, import.meta.url), "utf8")));
  return [...out.values()];
}

test("most official checks in the families get a text, and each quotes only the message's own name", () => {
  const checks = officialChecks();
  const hit = checks.filter((c) => familyOf(c));
  const ids = new Set(hit.map((c) => c.rule));
  // Measured 2026-12-04: 1,316 of 1,367 checks (1,316 rule ids); the rest fall through to the model or the checker.
  assert.ok(checks.length > 1300, `${checks.length} checks`);
  assert.ok(hit.length >= 1300, `${hit.length} of ${checks.length} explained`);
  assert.ok(ids.size >= 1300, `${ids.size} rule ids`);
  for (const c of hit) {
    const f = /** @type {NonNullable<ReturnType<typeof familyOf>>} */ (familyOf(c));
    if (f.family !== "amountDecimals") assert.ok(c.message.includes(f.name), `${c.rule}: ${f.name}`);
    for (const lang of /** @type {const} */ (["en", "de", "fr", "nl"])) {
      const e = /** @type {NonNullable<ReturnType<typeof familyExplanation>>} */ (familyExplanation(c, lang));
      assert.ok(e.title && e.action, `${c.rule} ${lang}`);
      // No number enters the text that the official message does not hold (bar the "EN 16931" standard name).
      const allowed = new Set([...(c.message.match(/\d+/g) ?? []), "16931"]);
      for (const n of `${e.title} ${e.action}`.match(/\d+/g) ?? []) assert.ok(allowed.has(n), `${c.rule} ${lang}: ${n}`);
    }
  }
});

test("a warning says it does not reject the invoice on its own; a fatal finding says it does", () => {
  const w = familyExplanation({ rule: "UBL-CR-139", message: "[UBL-CR-139]-A UBL invoice should not include the AccountingSupplierParty AdditionalAccountID", severity: "warning" }, "en");
  assert.match(w?.title ?? "", /^‘AccountingSupplierParty AdditionalAccountID’ is not part of the EN 16931 invoice/);
  assert.match(w?.action ?? "", /does not reject the invoice on its own/);
  const f = familyExplanation({ rule: "CII-DT-083", message: "[CII-DT-083] - PostOfficeBox shall not be used.", severity: "fatal" }, "de");
  assert.match(f?.title ?? "", /^„PostOfficeBox“ ist in dieser Rechnung nicht erlaubt/);
  const once = familyExplanation({ rule: "UBL-SR-12", message: "[UBL-SR-12]-Seller VAT identifier shall occur maximum once", severity: "fatal" }, "fr");
  assert.match(once?.title ?? "", /^« Seller VAT identifier » apparaît plusieurs fois.*la facture est rejetée\.$/);
});

test("BR-DEC names the business term and the amount; a typo'd CII message still yields the element", () => {
  const d = familyExplanation({ rule: "BR-DEC-19", message: "[BR-DEC-19]-The allowed maximum number of decimals for the VAT category taxable amount (BT-116) is 2.", severity: "fatal" }, "nl");
  assert.match(d?.title ?? "", /‘VAT category taxable amount’ \(BT-116\) heeft meer dan twee decimalen/);
  assert.match(d?.action ?? "", /Rond BT-116/);
  assert.equal(familyOf({ rule: "CII-SR-103", message: "[CII-SR-103] - InformationNoteshould not be present" })?.name, "InformationNote");
});

test("other rule ids and unsafe names are never matched", () => {
  assert.equal(familyOf({ rule: "BR-CO-15", message: "x should not be present" }), null);
  assert.equal(familyOf({ rule: "UBL-CR-001", message: "[UBL-CR-001]-A UBL invoice should not include the <script>alert(1)</script>" }), null);
  assert.equal(familyOf({ rule: "CII-SR-474", message: "[CII-SR-474] - An invoice line shall not contain more than one AdditionalReferencedDocument with TypeCode 130." }), null);
});

test("explainFindings uses the family text with no model call, and Polish gets English, marked", async () => {
  let called = 0;
  const llm = { complete: async () => { called++; return { data: { title: "x", action: "y" } }; } };
  const finding = { rule: "CII-SR-317", message: "[CII-SR-317] - UltimateShipToTradeParty should not be present", fix: "", severity: "warning" };
  const [de] = await explainFindings([finding], { lang: "de", llm });
  assert.equal(called, 0);
  assert.equal(de.explanation.source, "template");
  assert.equal(de.explanation.notice, FAMILY_NOTICE.de);
  assert.notEqual(de.explanation.notice, CHECKER_NOTICE.de);
  const [pl] = await explainFindings([finding], { lang: "pl" });
  assert.match(pl.explanation.title, /^‘UltimateShipToTradeParty’ is not part/);
  assert.equal(pl.explanation.notice, FAMILY_NOTICE.pl);
});
