import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildJsonReport, preflightDocuments } from "./report.mjs";
import { generateInvoice } from "./generate.mjs";

const html = readFileSync(new URL("./create.html", import.meta.url), "utf8");
// The form logic moved to create-form.mjs on 2026-11-30, ported from the free edition (creator-form-part-2).
const mod = readFileSync(new URL("./create-form.mjs", import.meta.url), "utf8");

test("create.html carries the disclaimer, donate link and local-only claim", () => {
  assert.match(html, /No warranty/);
  assert.match(html, /sponsors\/Duncan-Haywood/);
  assert.match(html, /never uploaded/);
  assert.match(html, /<title>[^<]*invoice creator/i);
});

test("create.html imports only modules that exist and read the report shape the page uses", async () => {
  for (const src of [html, mod]) {
    for (const m of src.matchAll(/from "\.\/([\w.-]+\.mjs)"/g)) readFileSync(new URL(`./${m[1]}`, import.meta.url));
    for (const m of src.matchAll(/import\("\.\/([\w.-]+\.mjs)"\)/g)) readFileSync(new URL(`./${m[1]}`, import.meta.url));
  }
  const r = generateInvoice({
    number: "1", issue_date: "2026-01-01",
    seller: { name: "a", city: "b", country: "DE", vat_id: "DE136695976" }, buyer: { name: "c", country: "DE" },
    lines: [{ description: "x", unit_price: 1, tax_percent: 19 }],
  }, { profile: "en16931" });
  const check = buildJsonReport(await preflightDocuments([{ name: r.filename, source: r.xml }]));
  assert.ok(Array.isArray(check.errors), "page reads check.errors");
});

test("create.html links only to pages the front-door mirror can serve (no README.md link)", () => {
  assert.doesNotMatch(html, /href="README\.md"/);
});

test("create.html offers document-level allowances and charges, and Croatia's out-of-scope labels", () => {
  assert.match(html, /<tbody id="adjustments">/);
  assert.match(mod, /const hrLabels = `<option value="">\$\{esc\(t\.none\)\}<\/option><option>POVNAK<\/option><option>PP<\/option><option>PPMV<\/option><option>N<\/option>`/);
  assert.match(mod, /data-f="hr_label"[^>]*>\$\{hrLabels\}/);
  assert.match(mod, /none: "none"/);
  assert.match(mod, /\.\.\.adjustments\(\)/);
});

// 2026-11-22: facturx-pdf.mjs and report.mjs are about 800 kB compressed; as static imports they held the whole form
// (live totals included) until they had arrived. They load with import() when "Create" is pressed or on first input.
test("create.html keeps the Factur-X writer and the preflight off its static imports", () => {
  const inline = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.deepEqual([...inline.matchAll(/^\s*import\s*\{[^}]*\}\s*from\s*"([^"]+)"/gm)].map((m) => m[1]), ["./create-form.mjs"]);
  const statics = [...mod.matchAll(/^\s*import\s*\{[^}]*\}\s*from\s*"([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual(statics.sort(), ["./generate.mjs", "./usage.mjs"]);
  assert.match(mod, /import\("\.\/facturx-pdf\.mjs"\), import\("\.\/report\.mjs"\)/);
  assert.match(mod, /\$\("generate"\)\.onclick = async \(\) => \{[\s\S]*?try \{ await loadHeavy\(\); \}[\s\S]*?Object\.hasOwn\(FACTURX_PROFILES/);
});

// creator-form-part-2 (2026-11-30): the fields the paid engine took that morning (port-creator-doc-types)
// on the form, and the paid edition's own line discount column.
import { EN_EXAMPLES, lineDraft } from "./create-form.mjs";

test("create.html offers the France profile, the construction document types and their fields", () => {
  assert.match(html, /<option value="france">France/);
  for (const code of ["326", "386", "875", "876", "877"]) assert.match(html, new RegExp(`<option value="${code}">`));
  for (const id of ["preceding_invoices", "billing_mode", "note_PMD", "note_PMT", "note_AAB", "vat_on_debits", "da_name", "da_street", "da_postal_code", "da_city", "da_country"]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /<section id="frSection" hidden lang="fr">/);
  assert.match(html, /<section id="hrSection" hidden>/, "keeps the Croatia section");
  for (const party of ["seller", "buyer"]) {
    const block = html.match(new RegExp(`<div class="grid" id="${party}">([\\s\\S]*?)</div>`))[1];
    assert.match(block, /data-k="legal_id"/, `${party} SIREN`);
  }
  // Only pages this edition serves: the free edition's French guides are not bundled here.
  for (const m of html.matchAll(/href="([\w.-]+\.html)"/g)) readFileSync(new URL(`./${m[1]}`, import.meta.url));
});

test("a line's discount columns become one line allowance by percent", () => {
  assert.deepEqual(lineDraft({ description: "x", quantity: "3", unit_price: "50", discount_percent: "", discount_reason: "" }), { description: "x", quantity: "3", unit_price: "50" });
  assert.deepEqual(lineDraft({ description: "x", discount_percent: "0", discount_reason: "Rabatt" }), { description: "x" });
  assert.deepEqual(lineDraft({ description: "x", discount_percent: "10", discount_reason: " " }), { description: "x", allowances: [{ reason: "Discount", percent: "10" }] });
  assert.deepEqual(lineDraft({ description: "x", discount_percent: "15", discount_reason: "Rabatt" }, "Remise"), { description: "x", allowances: [{ reason: "Rabatt", percent: "15" }] });
  // A bad percent is passed on so the engine explains it rather than the form dropping it.
  const bad = generateInvoice({
    number: "1", issue_date: "2026-01-01", seller: { name: "a", city: "b", country: "DE", vat_id: "DE136695976" }, buyer: { name: "c", country: "DE" },
    lines: [lineDraft({ description: "x", quantity: "1", unit_price: "10", tax_percent: "19", discount_percent: "120" })],
  }, { profile: "en16931" });
  assert.ok(!bad.ok);
  assert.ok(bad.errors.some((e) => e.path === "lines[0].allowances[0].percent"), JSON.stringify(bad.errors));
});

test("the default example's discounted line computes and passes the preflight", async () => {
  const ex = EN_EXAMPLES.default;
  const r = generateInvoice({
    number: "RE-2026-001", issue_date: "2026-11-30", delivery_date: "2026-11-30", currency: "EUR", ...ex.fields,
    seller: { ...ex.seller, endpoint: { scheme: ex.seller.endpoint_scheme, id: ex.seller.endpoint_id }, contact: { name: ex.seller.contact_name, phone: ex.seller.contact_phone, email: ex.seller.contact_email } },
    buyer: { ...ex.buyer, endpoint: { scheme: ex.buyer.endpoint_scheme, id: ex.buyer.endpoint_id } },
    payment: ex.payment, lines: ex.lines.map((l) => lineDraft(l)), charges: ex.adjustments.map(({ type, ...a }) => a),
  }, { profile: "xrechnung" });
  assert.ok(r.ok, JSON.stringify(r.errors));
  // 200.00 at 19 %; 150.00 less 10 % = 135.00, plus shipping 4.90, at 7 %: 38.00 + 9.79 VAT.
  assert.deepEqual(r.totals, { net: 335, charges: 4.9, taxable: 339.9, tax: 47.79, gross: 387.69, prepaid: 0, due: 387.69 });
  assert.match(r.xml, /<cbc:AllowanceChargeReason>Volume discount<\/cbc:AllowanceChargeReason>\s*<cbc:MultiplierFactorNumeric>10<\/cbc:MultiplierFactorNumeric>\s*<cbc:Amount currencyID="EUR">15\.00<\/cbc:Amount>\s*<cbc:BaseAmount currencyID="EUR">150\.00</);
  const check = buildJsonReport(await preflightDocuments([{ name: r.filename, source: r.xml }]));
  assert.deepEqual(check.errors, []);
});
