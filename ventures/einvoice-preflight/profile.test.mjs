import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectXrechnungProfile, leitwegCheckDigitsValid, looksLikeLeitwegId } from "./profile.mjs";
import { generateInvoice } from "./generate.mjs";
import { parseInvoiceSource, preflightDocuments } from "./report.mjs";

const ids = (invoice) => inspectXrechnungProfile(invoice).map((f) => f.rule);

const good = () => ({
  invoice_number: "RE-1", issue_date: "2026-10-15", delivery_date: "2026-10-14", currency: "EUR",
  buyer_reference: "04011000-12345-03",
  document_code: "380",
  specification_id: "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0",
  supplier: {
    id: "S", name: "Muster GmbH", vat_id: "DE136695976", street: "Hauptstrasse 1", city: "Berlin", postal_code: "10115",
    contact: { name: "Erika Muster", phone: "+49 30 1", email: "billing@muster.example" },
  },
  customer: { id: "C", name: "Stadt", street: "Rathausmarkt 1", city: "Hamburg", postal_code: "20095" },
  payment: { means: "58", iban: "DE89370400440532013000" },
});

test("Leitweg-ID check digits match the published samples", () => {
  assert.equal(leitwegCheckDigitsValid("991-12345-73"), true);
  assert.equal(leitwegCheckDigitsValid("09-12345-15"), true);
  assert.equal(leitwegCheckDigitsValid("991-12345-74"), false);
  assert.equal(leitwegCheckDigitsValid(""), false);
});

test("Leitweg-ID shape", () => {
  assert.equal(looksLikeLeitwegId("04011000-12345-03"), true);
  assert.equal(looksLikeLeitwegId("991-ABC12-xx"), false);
  assert.equal(looksLikeLeitwegId("KST 4711"), false);
});

test("a complete invoice has no XR findings", () => {
  assert.deepEqual(ids(good()), []);
});

test("a cost-centre buyer reference is not treated as a Leitweg-ID", () => {
  const inv = good();
  inv.buyer_reference = "Kostenstelle 4711";
  assert.deepEqual(ids(inv), []);
});

test("each rule fires on its own defect", () => {
  const cases = [
    ["XR-001", (i) => { delete i.buyer_reference; }],
    ["XR-002", (i) => { i.buyer_reference = "04011000-12345-04"; }],
    ["XR-003", (i) => { delete i.payment; }],
    ["XR-004", (i) => { delete i.supplier.contact.phone; }],
    ["XR-004", (i) => { i.supplier.contact.email = "not an email"; }],
    ["XR-005", (i) => { delete i.supplier.postal_code; }],
    ["XR-006", (i) => { delete i.customer.city; }],
    ["XR-007", (i) => { i.document_code = "751"; }],
    ["XR-008", (i) => { i.specification_id = "urn:cen.eu:en16931:2017#compliant#urn:xoev-de:kosit:standard:xrechnung_3.0"; }],
    ["XR-009", (i) => { delete i.supplier.vat_id; }],
    ["XR-014", (i) => { delete i.delivery_date; }],
    ["XR-015", (i) => { delete i.supplier.vat_id; i.supplier.tax_number = "30/123/45678"; }],
    ["XR-016", (i) => { delete i.customer.street; }],
    ["XR-017", (i) => { i.delivery_address = { city: "21335 Lüneburg", postal_code: "", country: "DE" }; }],
    ["XR-018", (i) => { i.delivery_address = { city: "Lüneburg", postal_code: "21335", country: "Deutschland" }; }],
  ];
  for (const [rule, mutate] of cases) {
    const inv = good();
    mutate(inv);
    assert.deepEqual(ids(inv), [rule], rule);
  }
});

test("findings never repeat the typed reference", () => {
  const inv = good();
  inv.buyer_reference = "04011000-12345-04";
  assert.ok(!JSON.stringify(inspectXrechnungProfile(inv)).includes("12345"));
});

const draft = () => ({
  number: "RE-2026-001", issue_date: "2026-10-15", due_date: "2026-11-14", delivery_date: "2026-10-14",
  buyer_reference: "04011000-12345-03",
  seller: {
    name: "Muster Software GmbH", street: "Hauptstrasse 1", city: "Berlin", postal_code: "10115", country: "DE",
    vat_id: "DE136695976", endpoint: { scheme: "EM", id: "billing@muster.example" },
    contact: { name: "Erika Muster", phone: "+49 30 123456", email: "billing@muster.example" },
  },
  buyer: { name: "Kunde AG", street: "Marktplatz 2", city: "Hamburg", postal_code: "20095", country: "DE", endpoint: { scheme: "EM", id: "ap@kunde.example" } },
  payment: { iban: "DE02 1203 0000 0000 2020 51", bic: "BYLADEM1001" },
  lines: [{ description: "Beratung", quantity: 2, unit: "hours", unit_price: 100, tax_percent: 19 }],
});

for (const format of ["ubl", "cii"]) {
  test(`${format}: the generator's XRechnung output passes the XRechnung profile`, async () => {
    const out = generateInvoice(draft(), { format, profile: "xrechnung" });
    assert.equal(out.ok, true, JSON.stringify(out.errors));
    const back = await parseInvoiceSource("x.xml", out.xml);
    assert.equal(back.supplier.contact.email, "billing@muster.example");
    assert.equal(back.supplier.city, "Berlin");
    assert.deepEqual(inspectXrechnungProfile(back), []);
  });

  test(`${format}: a draft missing contact and buyer reference is caught after a round trip`, async () => {
    const d = draft();
    delete d.seller.contact;
    delete d.buyer_reference;
    const out = generateInvoice(d, { format, profile: "xrechnung" });
    const back = await parseInvoiceSource("x.xml", out.xml);
    assert.deepEqual(ids(back).sort(), ["XR-001", "XR-004"]);
  });
}

test("the profile is opt-in on preflightDocuments", async () => {
  const doc = JSON.stringify({ ...good(), buyer_reference: undefined, lines: [], totals: {} });
  const plain = await preflightDocuments([{ name: "a.json", source: doc }]);
  const withProfile = await preflightDocuments([{ name: "a.json", source: doc }], { profile: "xrechnung" });
  assert.ok(!plain.reports[0].errors.some((e) => e.rule.startsWith("XR-")));
  assert.ok(withProfile.reports[0].errors.some((e) => e.rule === "XR-001"));
});

test("XR-012 warns on a Leitweg-ID with a label, wrong separators or no hyphens", () => {
  const warn = (ref) => {
    const inv = good();
    inv.buyer_reference = ref;
    return inspectXrechnungProfile(inv).map((f) => `${f.rule}:${f.severity || ""}`);
  };
  for (const ref of ["Leitweg-ID: 04011000-12345-03", "leitweg-id 04011000-12345-03", "04011000 12345 03", "04011000.12345.03", "040110001234503"]) {
    assert.deepEqual(warn(ref), ["XR-012:warning"], ref);
  }
  // a label in front of a mistyped id is a check-digit error, not a form note
  assert.deepEqual(warn("Leitweg-ID: 04011000-12354-03"), ["XR-002:"]);
  // ordinary references stay silent: cost centres, order numbers, a short number that fails MOD 97
  for (const ref of ["Kostenstelle 4711", "PO-77", "4711", "12345", "04011000-12345"]) assert.deepEqual(warn(ref), [], ref);
});

test("XR-012 on runs of digits: about 1 in 97 pass by chance, so it stays a warning", () => {
  let hits = 0;
  for (let n = 100000; n < 110000; n++) {
    const inv = good();
    inv.buyer_reference = String(n);
    if (ids(inv).includes("XR-012")) hits++;
  }
  assert.equal(hits, 104); // quoted on leitweg-id-pruefen.html
});

// The § 14 Abs. 4 UStG items EN 16931 leaves optional (pflichtangaben-bench.mjs, 2026-11-30).
test("XR-014: any of BT-72, BG-14, a period on every line or a note naming the Leistungsdatum is enough", () => {
  const without = () => { const i = good(); delete i.delivery_date; return i; };
  const rules = (i) => inspectXrechnungProfile(i).map((f) => `${f.rule}:${f.severity || ""}`);
  assert.deepEqual(rules(without()), ["XR-014:warning"]);
  assert.deepEqual(rules({ ...without(), period: { start: "2026-10-01", end: "2026-10-31" } }), []);
  assert.deepEqual(rules({ ...without(), line_periods: true }), []);
  assert.deepEqual(rules({ ...without(), notes: ["Leistungsdatum entspricht Rechnungsdatum"] }), []);
  assert.deepEqual(rules({ ...without(), period: { start: "", end: "" } }), ["XR-014:warning"]);
  // a draft line list: every line needs its period, one is not enough
  const lines = [{ period: { start: "2026-10-01" } }, { period: { start: "" } }];
  assert.deepEqual(rules({ ...without(), lines }), ["XR-014:warning"]);
  lines[1].period.start = "2026-10-02";
  assert.deepEqual(rules({ ...without(), lines }), []);
  // a prepayment invoice bills money received, not a supply
  // (XRechnung's own list leaves 386 out, XR-007; the time-of-supply warning stays silent)
  assert.deepEqual(rules({ ...without(), document_code: "386" }), ["XR-007:"]);
});

test("XR-015: a tax number with a legal registration or a seller identifier passes", () => {
  const taxOnly = () => { const i = good(); delete i.supplier.vat_id; i.supplier.tax_number = "30/123/45678"; return i; };
  assert.deepEqual(ids(taxOnly()), ["XR-015"]);
  assert.deepEqual(ids({ ...taxOnly(), supplier: { ...taxOnly().supplier, legal_id: { id: "HRB 12345", scheme: "" } } }), []);
  assert.deepEqual(ids({ ...taxOnly(), supplier: { ...taxOnly().supplier, has_party_id: true } }), []);
  assert.deepEqual(ids({ ...taxOnly(), supplier: { ...taxOnly().supplier, company_id: "HRB 12345" } }), []);
});

for (const format of ["ubl", "cii"]) {
  test(`${format}: the parser reads BT-72, BG-14, line periods and BT-29 for XR-014 and XR-015`, async () => {
    const d = draft();
    const back = await parseInvoiceSource("x.xml", generateInvoice(d, { format, profile: "xrechnung" }).xml);
    assert.equal(back.delivery_date, "2026-10-14");
    delete d.delivery_date;
    d.period = { start: "2026-10-01", end: "2026-10-31" };
    const withPeriod = await parseInvoiceSource("x.xml", generateInvoice(d, { format, profile: "xrechnung" }).xml);
    assert.equal(withPeriod.delivery_date, undefined);
    assert.deepEqual(withPeriod.period, { start: "2026-10-01", end: "2026-10-31" });
    assert.deepEqual(ids(withPeriod), []);
    delete d.period;
    const none = await parseInvoiceSource("x.xml", generateInvoice(d, { format, profile: "xrechnung" }).xml);
    assert.deepEqual(ids(none), ["XR-014"]);
  });
}

test("XR-017 and XR-018: the deliver-to address is read from UBL and CII and checked (BR-DE-10, -11, BR-57, BR-CL-14)", async () => {
  const draft = {
    number: "RE-1", issue_date: "2026-10-15", delivery_date: "2026-10-14", currency: "EUR", buyer_reference: "04011000-12345-03",
    seller: { name: "S GmbH", street: "A 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976", endpoint: { scheme: "EM", id: "s@s.example" }, contact: { name: "E", phone: "+49 30 1", email: "s@s.example" } },
    buyer: { name: "K AG", street: "B 2", postal_code: "20095", city: "Hamburg", country: "DE", endpoint: { scheme: "EM", id: "k@k.example" } },
    payment: { iban: "DE02120300000000202051" },
    lines: [{ description: "X", quantity: 1, unit: "pieces", unit_price: 100, tax_percent: 19 }],
  };
  for (const format of ["ubl", "cii"]) {
    const ok = generateInvoice({ ...draft, delivery_address: { street: "Gartenweg 5", city: "Lüneburg", postal_code: "21335", country: "DE" } }, { format, profile: "xrechnung" });
    const parsed = await parseInvoiceSource("x.xml", ok.xml);
    assert.deepEqual(parsed.delivery_address, { city: "Lüneburg", postal_code: "21335", country: "DE" }, format);
    assert.deepEqual(ids(parsed).filter((r) => r === "XR-017" || r === "XR-018"), [], format);
    const noPlz = generateInvoice({ ...draft, delivery_address: { street: "Gartenweg 5", city: "21335 Lüneburg", country: "DE" } }, { format, profile: "xrechnung" });
    const f = inspectXrechnungProfile(await parseInvoiceSource("x.xml", noPlz.xml)).filter((x) => x.rule === "XR-017");
    assert.equal(f.length, 1, format);
    assert.match(f[0].message, /no postal code \(BR-DE-11\)/);
    const word = ok.xml.replace(format === "ubl" ? "<cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:Address></cac:DeliveryLocation>" : "<ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress></ram:ShipToTradeParty>", (m) => m.replace(">DE<", ">Deutschland<"));
    assert.notEqual(word, ok.xml);
    assert.deepEqual(ids(await parseInvoiceSource("x.xml", word)).filter((r) => r === "XR-018"), ["XR-018"], format);
  }
  // No deliver-to address: nothing to check.
  assert.deepEqual(ids(await parseInvoiceSource("x.xml", generateInvoice(draft, { format: "cii", profile: "xrechnung" }).xml)).filter((r) => r.startsWith("XR-01") && Number(r.slice(3)) >= 17), []);
});
