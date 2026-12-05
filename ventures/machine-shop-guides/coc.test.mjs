import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { EXAMPLE, FAR_FRAGMENTS, FAR_QUOTES, SHOP_STATEMENT, cocToHtml, normalise, reviewCoc, statementText } from "./coc.mjs";

const raw = readFileSync(new URL("./fixtures/coc/far-52.246-15.dita.txt", import.meta.url));
// GSA's .dita of the clause as text: tags dropped (repeated until none is left,
// so a tag split by another cannot rejoin), whitespace collapsed.
function dropTags(s) {
  for (let prev = null; prev !== s; ) [prev, s] = [s, s.replace(/<[^>]*>/g, "")];
  return s;
}
const clause = dropTags(raw.toString("utf8")).replace(/\s+/g, " ");

test("dropping tags leaves none, even one rebuilt from the pieces of two", () => {
  assert.equal(dropTags("a<i>b</i>c"), "abc");
  assert.ok(!dropTags("<<x>script>alert(1)").includes("<"));
  assert.ok(!dropTags(raw.toString("utf8")).includes("<"));
});

test("the fixture is the GSA file SOURCES.md records (sha256 4992431fd3c44e62)", () => {
  assert.equal(createHash("sha256").update(raw).digest("hex").slice(0, 16), "4992431fd3c44e62");
});

test("every fixed fragment of the FAR wording is in the clause, in order", () => {
  let at = clause.indexOf("I certify that on");
  assert.ok(at > 0);
  for (const f of FAR_FRAGMENTS) {
    const core = f.trim().replace(/^, /, "");
    const found = clause.indexOf(core, at);
    assert.ok(found >= at, `not found in order: ${core.slice(0, 60)}`);
    at = found + core.length;
  }
});

test("every quoted sentence is word for word in the clause", () => {
  for (const q of Object.values(FAR_QUOTES)) assert.ok(clause.includes(q), q);
});

test("the shop statement is Job Shop Quote's own (apps/jobshop-quote/src/shared/shipment.ts)", () => {
  const src = readFileSync(new URL("../jobshop-quote/apps/jobshop-quote/src/shared/shipment.ts", import.meta.url), "utf8");
  const m = src.match(/CONFORMANCE_STATEMENT =\s*([\s\S]*?);\n/);
  assert.ok(m);
  const joined = [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]).join("");
  assert.equal(joined, SHOP_STATEMENT);
});

test("FAR wording fills its blanks from the form and leaves lines for the empty ones", () => {
  const t = statementText({ statement: "far", shipDate: "2026-11-20", shopName: "Acme", contractNumber: "W1234", carrier: "UPS", shippingDoc: "" });
  assert.match(t, /^I certify that on 2026-11-20, the Acme furnished the supplies or services called for by Contract No\. W1234 via UPS on ________ in accordance/);
  assert.match(t, /attached acceptance document\.$/);
  // No contract number: the PO stands in.
  assert.match(statementText({ statement: "far", poNumber: "PO9" }), /Contract No\. PO9 via/);
  assert.equal(statementText({ statement: "shop" }), SHOP_STATEMENT);
  assert.equal(statementText({ statement: "custom", customStatement: "As the PO says." }), "As the PO says.");
  assert.equal(statementText({ statement: "bogus" }), SHOP_STATEMENT);
});

const good = () => ({
  shopName: "Acme", customer: "Buyer", poNumber: "PO1", shipDate: "2026-11-20", signerName: "Pat", signerTitle: "QA",
  lines: [{ partNumber: "P1", revision: "B", qtyOrdered: "10", qtyShipped: "10", material: "6061-T6", heatLot: "H1", processes: "Anodize, cert 55", docs: "Mill test report" }],
});

test("a complete certificate has no findings", () => {
  assert.deepEqual(reviewCoc(good(), "2026-11-28"), []);
});

test("missing revision, quantity and material are fixes; a partial and an overshipment are checks", () => {
  const d = good();
  d.lines.push({ partNumber: "P2", qtyOrdered: "10", qtyShipped: "4", material: "" });
  d.lines.push({ partNumber: "P3", revision: "A", qtyOrdered: "5", qtyShipped: "6", material: "303", heatLot: "", docs: "" });
  d.lines.push({ partNumber: "P4", revision: "A", qtyShipped: "2.5", material: "303" });
  const r = reviewCoc(d, "2026-11-28");
  const has = (level, line, re) => r.some((f) => f.level === level && f.line === line && re.test(f.text));
  assert.ok(has("fix", 2, /no revision/));
  assert.ok(has("fix", 2, /no material/));
  assert.ok(has("check", 2, /partial shipment \(4 of 10\)/));
  assert.ok(has("check", 3, /shipping 6 against 5 ordered/));
  assert.ok(has("check", 3, /no heat or lot/));
  assert.ok(has("fix", 4, /"2\.5" is not a whole number/));
});

test("header: no PO, no signer, a bad or future date, FAR wording without carrier", () => {
  const r = reviewCoc({ statement: "far", shipDate: "2026-02-30", lines: [] }, "2026-11-28").map((f) => f.text).join("\n");
  for (const re of [/No shop name/, /No PO number/, /not a date/, /No signer/, /needs the contract number/, /names the carrier/, /bill of lading/, /CAO has authorized it in writing/, /No parts listed/]) assert.match(r, re);
  assert.match(reviewCoc({ ...good(), shipDate: "2026-12-05" }, "2026-11-28").map((f) => f.text).join(), /after today/);
  assert.match(reviewCoc({ ...good(), statement: "custom" }, "2026-11-28").map((f) => f.text).join(), /pasted none/);
});

test("an outside process with no cert number and a heat with no mill cert are flagged", () => {
  const d = good();
  d.lines[0].processes = "Passivate";
  d.lines[0].docs = "";
  const r = reviewCoc(d, "2026-11-28").map((f) => f.text).join("\n");
  assert.match(r, /"Passivate" has no cert or lot number/);
  assert.match(r, /no mill test report/);
});

test("the HTML escapes every field, prints blanks as lines and a missing revision as not given", () => {
  const d = good();
  d.shopName = '<script>alert("x")</script>';
  d.lines[0].heatLot = "";
  d.lines[0].revision = "";
  d.lines[0].qtyShipped = "4";
  const html = cocToHtml(d);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)/);
  assert.match(html, /<td>not given<\/td>/);
  assert.match(html, /<td>______________<\/td>/);
  assert.match(html, /4 of 10 \(partial\)/);
  assert.ok(html.includes(SHOP_STATEMENT));
});

test("normalise drops empty lines and keeps only known fields", () => {
  const n = normalise({ shopName: " A ", extra: "x", lines: [{}, { partNumber: "P", evil: 1 }] });
  assert.equal(n.shopName, "A");
  assert.equal(n.extra, undefined);
  assert.equal(n.lines.length, 1);
  assert.equal(n.lines[0].evil, undefined);
});

test("the invented example says it is invented and reviews with findings to show", () => {
  assert.match(EXAMPLE.shopName, /invented/);
  assert.ok(reviewCoc({ ...EXAMPLE, shipDate: "2026-11-20" }, "2026-11-28").length > 0);
});
