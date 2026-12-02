// The OpenAPI document's response schemas against real answers, field by field: each response
// below is checked by a small strict validator (types, enums, required keys, and no key the schema
// does not declare), so a field added to server.mjs, the dashboard, the plans, the usage statement
// or the PDF converter fails here until openapi.mjs describes it. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { generateInvoice } from "../generate.mjs";
import { after, before, test } from "node:test";
import { FAKE_SIGNATURE_HEADER, signCheckoutToken, signFakeWebhook } from "../../../packages/billing/src/index.ts";
import { LEGAL_LANGS } from "./legal.mjs";
import { createProHandler } from "./server.mjs";
import { MemoryStore } from "./store.mjs";

const UBL = readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8");
const DEFECTS = readFileSync(new URL("../examples/ubl-invoice-with-defects.xml", import.meta.url), "utf8");
const DRAFT_EXAMPLE = JSON.parse(readFileSync(new URL("../examples/draft-invoice.json", import.meta.url), "utf8"));
const PDFS = ["rechnung-de.pdf", "rechnung-rabatt-de.pdf", "rechnung-zeilenrabatt-de.pdf", "facture-fr.pdf", "facture-remise-fr.pdf"].map((f) => readFileSync(new URL(`./testdata/${f}`, import.meta.url)));
const ADMIN = "admin-test-token";
const now = () => new Date("2026-11-20T10:00:00Z");

let server;
let base;
let store;
let doc;

before(async () => {
  store = new MemoryStore({ now });
  server = createServer(createProHandler({ store, env: { ADMIN_TOKEN: ADMIN, APP_ENV: "test", APP_URL: "http://localhost:8790" }, now }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  doc = (await call("GET", "/v1/openapi.json")).json;
});
after(() => server.close());

async function call(method, path, { key, body, raw, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

/**
 * Validate `value` against an OpenAPI 3.1 schema, strictly: an object may carry only the keys its
 * schema (or an allOf part) declares, unless the schema says additionalProperties: true or declares
 * no properties at all. Returns the problems as "path: what" strings.
 */
function validate(schema, value, path = "$", out = []) {
  if (schema.$ref) return validate(schema.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o[k], doc), value, path, out);
  if (schema.allOf) {
    for (const part of schema.allOf) validate({ ...resolve(part), properties: undefined, required: undefined }, value, path, out);
    const merged = { type: "object", properties: {}, required: [] };
    for (const part of schema.allOf.map(resolve)) {
      Object.assign(merged.properties, part.properties);
      merged.required.push(...(part.required ?? []));
    }
    return validate(merged, value, path, out);
  }
  if (schema.oneOf) {
    const fits = schema.oneOf.filter((s) => !validate(s, value, path).length);
    if (fits.length !== 1) out.push(`${path}: matches ${fits.length} of oneOf`);
    return out;
  }
  if ("const" in schema && value !== schema.const) out.push(`${path}: not ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) out.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (schema.type) {
    const types = [schema.type].flat();
    const ok = types.some((t) =>
      t === "null" ? value === null
      : t === "integer" ? Number.isInteger(value)
      : t === "number" ? typeof value === "number"
      : t === "array" ? Array.isArray(value)
      : t === "object" ? value !== null && typeof value === "object" && !Array.isArray(value)
      : typeof value === t,
    );
    if (!ok) return out.push(`${path}: ${JSON.stringify(value)?.slice(0, 60)} is not ${types.join(" | ")}`), out;
  }
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => validate(schema.items, v, `${path}[${i}]`, out));
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const k of schema.required ?? []) if (!(k in value)) out.push(`${path}: missing ${k}`);
    const props = schema.properties;
    const extra = schema.additionalProperties;
    if (props || (extra && typeof extra === "object")) {
      for (const [k, v] of Object.entries(value)) {
        if (props && k in props) validate(props[k], v, `${path}.${k}`, out);
        else if (extra && typeof extra === "object") validate(extra, v, `${path}.${k}`, out);
        else if (extra !== true) out.push(`${path}.${k}: not declared`);
      }
    }
  }
  return out;
}
const resolve = (s) => (s.$ref ? s.$ref.replace(/^#\//, "").split("/").reduce((o, k) => o[k], doc) : s);

/** The documented 200/201 JSON schema of an operation. */
function responseSchema(path, method, status) {
  return doc.paths[path][method].responses[status].content["application/json"].schema;
}
function assertFits(path, method, status, value) {
  const problems = validate(responseSchema(path, method, status), value);
  assert.deepEqual(problems, [], `${method.toUpperCase()} ${path} ${status}`);
}

async function apiAccount() {
  const c = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Vendor GmbH" } });
  const key = c.json.apiKey;
  assert.equal((await call("POST", "/v1/billing/checkout", { key, body: { plan: "api", email: "billing@vendor.example" } })).status, 201);
  const pending = store.data.pendingCheckouts.at(-1);
  const token = await signCheckoutToken("einvoice-demo-checkout-secret-not-for-production", pending.id, c.json.account.id);
  const raw = JSON.stringify({
    providerEventId: "evt_schema_1", type: "subscription.created", occurredAt: now().toISOString(), customData: { checkoutToken: token },
    subscription: { planKey: "api", status: "active", providerCustomerId: "ctm_1", providerSubscriptionId: "sub_1", currentPeriodStart: now().toISOString(), currentPeriodEnd: "2026-12-20T10:00:00Z" },
  });
  const w = await call("POST", "/v1/billing/webhook", { raw, headers: { "content-type": "application/json", [FAKE_SIGNATURE_HEADER]: await signFakeWebhook(raw) } });
  assert.equal(w.json.result, "applied");
  return key;
}

test("the validator itself refuses an undeclared key, a wrong type and a missing required key", () => {
  const schema = { type: "object", required: ["a"], properties: { a: { type: "integer" }, b: { type: ["string", "null"] } } };
  assert.deepEqual(validate(schema, { a: 1, b: null }), []);
  assert.equal(validate(schema, { a: 1, c: 2 }).length, 1);
  assert.equal(validate(schema, { a: 1.5 }).length, 1);
  assert.equal(validate(schema, { b: "x" }).length, 1);
  const map = { type: "object", additionalProperties: { type: "object", required: ["url"], properties: { url: { type: "string" } } } };
  assert.deepEqual(validate(map, { de: { url: "/de" } }), []);
  assert.equal(validate(map, { de: { url: 1 } }).length, 1, "a map's values are checked against additionalProperties");
  assert.equal(validate(map, { de: { url: "/de", x: 1 } }).length, 1);
});

test("plans, account, usage statement and keys match their schemas on the metered api plan", async () => {
  const key = await apiAccount();
  assert.equal((await call("POST", "/v1/check", { key, raw: DEFECTS, headers: { "content-type": "application/xml" } })).status, 200);
  assertFits("/v1/billing/plans", "get", 200, (await call("GET", "/v1/billing/plans")).json);
  const account = (await call("GET", "/v1/account", { key })).json;
  assert.ok(account.meter && account.subscription, "the api plan shows a meter and a subscription");
  assertFits("/v1/account", "get", 200, account);
  for (const period of ["2026-11", "2026-10"]) assertFits("/v1/billing/usage", "get", 200, (await call("GET", `/v1/billing/usage?period=${period}`, { key })).json);
  assertFits("/v1/keys", "get", 200, (await call("GET", "/v1/keys", { key })).json);
  assertFits("/v1/keys", "post", 201, (await call("POST", "/v1/keys", { key, body: { name: "ci" } })).json);
});

test("a trial account's answers match too (no meter, no subscription)", async () => {
  const c = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Kanzlei T" } });
  const account = (await call("GET", "/v1/account", { key: c.json.apiKey })).json;
  assert.equal(account.meter, undefined);
  assertFits("/v1/account", "get", 200, account);
  assertFits("/v1/billing/usage", "get", 200, (await call("GET", "/v1/billing/usage", { key: c.json.apiKey })).json);
});

test("clients, batches, history and the dashboard match their schemas", async () => {
  const c = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Kanzlei D" } });
  const key = c.json.apiKey;
  const client = await call("POST", "/v1/clients", { key, body: { name: "Client A", country: "DE", size: "small" } });
  assertFits("/v1/clients", "post", 201, client.json);
  await call("POST", "/v1/clients", { key, body: { name: "Client B" } });
  const batch = await call("POST", `/v1/clients/${client.json.id}/batches?fix=1`, { key, body: { documents: [{ name: "a.xml", content: UBL }, { name: "b.xml", content: DEFECTS }] } });
  assert.equal(batch.status, 201);
  assertFits("/v1/clients/{clientId}/batches", "post", 201, batch.json);
  assertFits("/v1/clients", "get", 200, (await call("GET", "/v1/clients", { key })).json);
  const history = (await call("GET", `/v1/clients/${client.json.id}/history`, { key })).json;
  assert.ok(history.items.length);
  assertFits("/v1/clients/{clientId}/history", "get", 200, history);
  assertFits("/v1/clients/{clientId}/runs/{runId}", "get", 200, (await call("GET", `/v1/clients/${client.json.id}/runs/${history.items[0].id}`, { key })).json);
  const dash = (await call("GET", "/v1/dashboard", { key })).json;
  assert.ok(dash.clients.some((x) => x.status === "attention") && dash.clients.some((x) => x.status === "never"));
  assertFits("/v1/dashboard", "get", 200, dash);
});

test("the PDF converter's drafts and the built results match ConvertResult, Draft and BuildResult", async () => {
  const c = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Kanzlei C" } });
  const key = c.json.apiKey;
  const client = (await call("POST", "/v1/clients", { key, body: { name: "Client C" } })).json;
  for (const [i, pdf] of PDFS.entries()) {
    const profile = i >= 3 ? "france" : "en16931";
    const r = await call("POST", `/v1/convert?profile=${profile}`, { key, raw: pdf, headers: { "content-type": "application/pdf" } });
    assert.equal(r.status, 200);
    assertFits("/v1/convert", "post", 200, r.json);
    for (const format of i === 0 ? ["facturx", "cii", "ubl"] : ["cii", "ubl"]) {
      const b = await call("POST", "/v1/convert/build", { key, body: { draft: r.json.draft, format, profile, clientId: client.id } });
      assert.equal(b.status, 200);
      assertFits("/v1/convert/build", "post", 200, b.json);
    }
  }
  const bad = await call("POST", "/v1/convert/build", { key, body: { draft: { lines: [{}] } } });
  assert.equal(bad.json.ok, false);
  assertFits("/v1/convert/build", "post", 200, bad.json);
});

test("the documented Draft describes the repository's example draft", () => {
  const draft = doc.paths["/v1/convert/build"].post.requestBody.content["application/json"].schema.properties.draft;
  assert.deepEqual(validate(draft, DRAFT_EXAMPLE), []);
});

// A construction job as progress.test.mjs builds it: two progress invoices (875) and the final
// invoice (877) that names them, written by the creator and given their type codes and BT-25.
const party = {
  seller: { name: "Elektro Muster GmbH", street: "Hauptstrasse 1", postal_code: "10115", city: "Berlin", country: "DE", vat_id: "DE136695976", endpoint: { scheme: "EM", id: "rechnung@elektro-muster.example" } },
  buyer: { name: "Bau Beispiel GmbH", street: "Marktplatz 2", postal_code: "20095", city: "Hamburg", country: "DE", vat_id: "DE123456788", endpoint: { scheme: "EM", id: "eingang@bau-beispiel.example" } },
};
function jobInvoice({ number, date, net, code, prepaid = 0, refs = [] }) {
  const r = generateInvoice({
    number, issue_date: date, due_date: "2026-12-31", currency: "EUR", buyer_reference: "BV Hafenstrasse 12", ...party, payment: { iban: "DE02120300000000202051" },
    lines: [{ description: "Elektroinstallation BV Hafenstrasse 12", quantity: 1, unit: "pieces", unit_price: net, tax_percent: 19 }],
    prepaid,
  }, { format: "ubl" });
  assert.ok(r.ok, JSON.stringify(r.errors));
  const billing = refs.map((n) => `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${n}</cbc:ID></cac:InvoiceDocumentReference></cac:BillingReference>`).join("");
  const content = r.xml.replace(/<cbc:InvoiceTypeCode>380</, `<cbc:InvoiceTypeCode>${code}<`).replace(/(\s*<cac:AccountingSupplierParty>)/, `${billing}$1`);
  return { name: `${number}.xml`, content };
}

test("a batch with construction jobs matches BatchResult, each job field by field", async () => {
  const c = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Kanzlei Bau" } });
  const key = c.json.apiKey;
  const client = (await call("POST", "/v1/clients", { key, body: { name: "Elektro Muster", country: "DE" } })).json;
  const ar1 = jobInvoice({ number: "AR-2026-009", date: "2026-09-30", net: 20000, code: "875" });
  const ar2 = jobInvoice({ number: "AR-2026-011", date: "2026-10-30", net: 15000, code: "875" });
  const documents = [
    ar1, ar2,
    // Deducts nothing: PRO-JOB-001, status "check".
    jobInvoice({ number: "SR-2026-014", date: "2026-11-20", net: 50000, code: "877", refs: ["AR-2026-009", "AR-2026-011"] }),
    // Deducts both gross: PRO-JOB-006, and names one invoice not in the batch: PRO-JOB-004.
    jobInvoice({ number: "SR-2026-015", date: "2026-11-21", net: 50000, code: "877", prepaid: 41650, refs: ["AR-2026-009", "AR-2026-011", "AR-2026-003"] }),
  ];
  const r = await call("POST", `/v1/clients/${client.id}/batches?lang=de`, { key, body: { documents } });
  assert.equal(r.status, 201);
  assert.equal(r.json.jobs.length, 2);
  const rules = r.json.jobs.flatMap((j) => j.findings.map((f) => f.rule));
  for (const rule of ["PRO-JOB-001", "PRO-JOB-004", "PRO-JOB-006"]) assert.ok(rules.includes(rule), `${rule} reached`);
  assert.ok(r.json.jobs.some((j) => j.missing.length && j.expected !== null), "a job with a missing reference and an expected amount");
  assertFits("/v1/clients/{clientId}/batches", "post", 201, r.json);
  // The stored run's jobs are the short form (RunJob), not the batch's.
  const run = (await call("GET", `/v1/clients/${client.id}/runs/${r.json.run.id}`, { key })).json;
  assert.equal(run.jobs.length, 2);
  assertFits("/v1/clients/{clientId}/runs/{runId}", "get", 200, run);
  // Without a final invoice there is no jobs key, and the answer still fits.
  const plain = await call("POST", `/v1/clients/${client.id}/batches`, { key, body: { documents: [ar1, ar2] } });
  assert.equal(plain.json.jobs, undefined);
  assertFits("/v1/clients/{clientId}/batches", "post", 201, plain.json);
});

test("GET /v1/legal matches LegalDocuments, translations and the Impressum's gaps included", async () => {
  const legal = (await call("GET", "/v1/legal")).json;
  assertFits("/v1/legal", "get", 200, legal);
  for (const k of ["terms", "privacy", "dpa"]) for (const lang of Object.keys(legal[k].translations)) assert.ok(LEGAL_LANGS.includes(lang), `${k}: ${lang}`);
  assert.equal(typeof legal.impressum.complete, "boolean");
  // A wrong type or an undeclared key under a translation fails, so the map is really checked.
  assert.notDeepEqual(validate(responseSchema("/v1/legal", "get", 200), { ...legal, terms: { ...legal.terms, translations: { de: { title: 1, url: "/app/de/terms" } } } }), []);
});

test("no response schema is left as a bare object where this test reaches", () => {
  for (const [path, method, status] of [["/v1/clients/{clientId}/batches", "post", 201], ["/v1/legal", "get", 200], ["/v1/billing/plans", "get", 200], ["/v1/account", "get", 200], ["/v1/billing/usage", "get", 200], ["/v1/dashboard", "get", 200], ["/v1/convert", "post", 200], ["/v1/convert/build", "post", 200]]) {
    const s = responseSchema(path, method, status);
    assert.ok(s.$ref || s.allOf, `${method} ${path} should name a component schema`);
  }
});
