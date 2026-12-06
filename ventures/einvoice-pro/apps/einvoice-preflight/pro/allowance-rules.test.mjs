// PRO-ALW-001 and the BR-CO-11 / -12 sums in PRO-SUM-001, checked against the official EN 16931
// rules: every variant below (UBL and CII, allowances and charges with and without a VAT category,
// totals exact, wrong or missing) must draw the same BR-32, BR-37, BR-CO-11 and BR-CO-12 findings
// from the paid layer as from the official Schematron. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { plainAvailable, runPlain } from "../plain-node.mjs";
import { allowanceRules, documentAllowanceCharges, proRules } from "./rules.mjs";

const read = (/** @type {string} */ f) => readFileSync(new URL(`../examples/${f}`, import.meta.url), "utf8");
const UBL = read("ubl-invoice.xml");
const CII = read("cii-invoice.xml");
const TARGET = new Set(["BR-32", "BR-37", "BR-CO-11", "BR-CO-12"]);
const skip = !plainAvailable() && "npm i --no-save slimdom fontoxpath (rules are in ../plain/)";

/** @typedef {{ charge: boolean, amount: string, category: "yes" | "no" | "no-id" }} Adj */

/** @param {Adj} a */
function ublBlock(a) {
  const cat = {
    yes: "<cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>",
    "no-id": "<cac:TaxCategory><cbc:Percent>19</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>",
    no: "",
  }[a.category];
  return `<cac:AllowanceCharge><cbc:ChargeIndicator>${a.charge}</cbc:ChargeIndicator><cbc:AllowanceChargeReason>${a.charge ? "Freight" : "Discount"}</cbc:AllowanceChargeReason><cbc:Amount currencyID="EUR">${a.amount}</cbc:Amount>${cat}</cac:AllowanceCharge>\n  `;
}

/** @param {Adj} a */
function ciiBlock(a) {
  const cat = {
    yes: "<ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>AE</ram:CategoryCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax>",
    "no-id": "<ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:CategoryTradeTax>",
    no: "",
  }[a.category];
  return `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>${a.charge}</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>${a.amount}</ram:ActualAmount><ram:Reason>${a.charge ? "Freight" : "Discount"}</ram:Reason>${cat}</ram:SpecifiedTradeAllowanceCharge>\n      `;
}

const sumOf = (/** @type {Adj[]} */ adj, /** @type {boolean} */ charge) =>
  (adj.filter((a) => a.charge === charge).reduce((s, a) => s + Math.round(Number(a.amount) * 100), 0) / 100).toFixed(2);

/**
 * The example invoice with `adj` added and its allowance / charge totals set by `totals`.
 * @param {"ubl" | "cii"} syntax @param {Adj[]} adj @param {"exact" | "wrong" | "missing"} totals
 */
function variant(syntax, adj, totals) {
  let xml = syntax === "ubl" ? UBL : CII;
  const blocks = adj.map(syntax === "ubl" ? ublBlock : ciiBlock).join("");
  xml = syntax === "ubl" ? xml.replace("<cac:TaxTotal>", `${blocks}<cac:TaxTotal>`) : xml.replace("<ram:SpecifiedTradePaymentTerms>", `${blocks}<ram:SpecifiedTradePaymentTerms>`);
  for (const [charge, leaf] of /** @type {const} */ ([[false, "AllowanceTotalAmount"], [true, "ChargeTotalAmount"]])) {
    const re = new RegExp(`<((?:cbc|ram):${leaf})([^>]*)>0\\.00</\\1>\\s*`);
    assert.ok(re.test(xml), `${syntax} fixture has ${leaf}`);
    const exact = sumOf(adj, charge);
    if (totals === "missing") xml = xml.replace(re, "");
    else xml = xml.replace(re, (m, name, attrs) => m.replace(`>0.00<`, `>${totals === "wrong" ? (Number(exact) + 1).toFixed(2) : exact}<`));
  }
  return xml;
}

/** BR ids the paid layer names for the target rules, one per finding. @param {string} xml */
function ours(xml) {
  return proRules(xml)
    .filter((f) => f.rule === "PRO-ALW-001" || f.rule === "PRO-SUM-001")
    .map((f) => /\b(BR-(?:CO-)?\d+)\b/.exec(f.message)?.[1] ?? f.rule)
    .filter((r) => TARGET.has(r))
    .sort();
}

/** @param {string} xml */
async function official(xml) {
  const r = await runPlain(xml);
  return r.findings.map((f) => f.rule).filter((r) => TARGET.has(r)).sort();
}

const A = (amount = "10.00", category = /** @type {Adj["category"]} */ ("yes")) => ({ charge: false, amount, category });
const C = (amount = "5.00", category = /** @type {Adj["category"]} */ ("yes")) => ({ charge: true, amount, category });
const SETS = /** @type {Array<[string, Adj[]]>} */ ([
  ["none", []],
  ["one allowance", [A()]],
  ["allowance, no category", [A("10.00", "no")]],
  ["allowance, category with no code", [A("10.00", "no-id")]],
  ["one charge", [C()]],
  ["charge, no category", [C("5.00", "no")]],
  ["two allowances and an uncategorised charge", [A(), A("2.50"), C("5.00", "no")]],
  ["negative allowance", [A("-3.10")]],
]);

for (const syntax of /** @type {const} */ (["ubl", "cii"])) {
  for (const [name, adj] of SETS) {
    for (const totals of /** @type {const} */ (["exact", "wrong", "missing"])) {
      test(`${syntax}: ${name}, totals ${totals}: same BR-32/37/CO-11/CO-12 as the official rules`, { skip }, async () => {
        const xml = variant(syntax, adj, totals);
        assert.equal(documentAllowanceCharges(xml).length, adj.length, "every block read");
        const want = await official(xml);
        assert.deepEqual(ours(xml), want);
        // Guard against a vacuous pass: the official rules do see these defects.
        if (adj.some((a) => a.category !== "yes")) assert.ok(want.some((r) => r === "BR-32" || r === "BR-37"));
        if (totals !== "exact" && adj.length) assert.ok(want.some((r) => r.startsWith("BR-CO-1")));
      });
    }
  }
}

test("line-level and price-level allowances are not document-level", () => {
  const line = UBL.replace(
    "<cac:Price>",
    "<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReason>Line discount</cbc:AllowanceChargeReason><cbc:Amount currencyID=\"EUR\">1.00</cbc:Amount></cac:AllowanceCharge><cac:Price>",
  );
  assert.notEqual(line, UBL);
  assert.deepEqual(documentAllowanceCharges(line), []);
  assert.deepEqual(allowanceRules(line), []);
});

test("an allowance in a comment is not read", () => {
  const xml = UBL.replace("<cac:TaxTotal>", `<!-- ${ublBlock(A("10.00", "no"))} --><cac:TaxTotal>`);
  assert.deepEqual(documentAllowanceCharges(xml), []);
  assert.deepEqual(proRules(xml), []);
});

test("the missing-total finding says what to add", () => {
  const xml = variant("ubl", [A("10.00"), A("2.55")], "missing");
  const f = allowanceRules(xml).find((x) => x.message.includes("BR-CO-11"));
  assert.ok(f);
  assert.equal(f.fix, "Add AllowanceTotalAmount 12.55 to the document totals.");
  const cii = allowanceRules(variant("cii", [C("5.00", "no")], "exact"));
  assert.equal(cii.length, 1);
  assert.match(cii[0].message, /charge 1 of 5\.00 has no VAT category \(BR-37\)/);
  assert.match(cii[0].fix, /CategoryTradeTax/);
});
