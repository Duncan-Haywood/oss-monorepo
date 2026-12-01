// The OpenAPI document against the real handler: every customer-facing route in server.mjs is in
// it, every operation in it reaches a route (never "No such route."), its refs resolve, and a real
// check's answer has only the keys the CheckResult schema declares. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { OPERATOR_ROUTES } from "./openapi.mjs";
import { createProHandler } from "./server.mjs";
import { MemoryStore } from "./store.mjs";

const SERVER_SRC = readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
const UBL = readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8");
const DEFECTS = readFileSync(new URL("../examples/ubl-invoice-with-defects.xml", import.meta.url), "utf8");
const ADMIN = "admin-test-token";
const METHODS = ["get", "post", "put", "patch", "delete"];

let server;
let base;

before(async () => {
  const now = () => new Date("2026-11-20T10:00:00Z");
  server = createServer(createProHandler({ store: new MemoryStore({ now }), env: { ADMIN_TOKEN: ADMIN, APP_ENV: "test" }, now }));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(method, path, { key, body, raw, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json };
}

async function getDoc() {
  const r = await call("GET", "/v1/openapi.json");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /application\/json/);
  return r.json;
}

/** The /v1 paths server.mjs routes, as OpenAPI templates. */
function serverPaths() {
  const out = new Set();
  for (const m of SERVER_SRC.matchAll(/p === "(\/[^"]+)"/g)) out.add(m[1]);
  // The regex routes, written out by hand; a new regex route fails the count check below.
  const regexRoutes = [...SERVER_SRC.matchAll(/\(m = \/\^\\\/v1\\\/([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual(regexRoutes.sort(), ["clients", "keys"], "a new regex route in server.mjs: add its paths here and to openapi.mjs");
  for (const p of ["/v1/keys/{keyId}", "/v1/clients/{clientId}", "/v1/clients/{clientId}/history", "/v1/clients/{clientId}/runs/{runId}", "/v1/clients/{clientId}/batches", "/v1/clients/{clientId}/upload-link"]) out.add(p);
  return out;
}

test("the document is OpenAPI 3.1, served publicly with a cache header", async () => {
  const r = await call("GET", "/v1/openapi.json");
  assert.equal(r.status, 200);
  assert.equal(r.json.openapi, "3.1.0");
  assert.match(r.headers.get("cache-control"), /max-age=/);
  assert.ok(r.json.components.securitySchemes.apiKey);
});

test("every customer route in server.mjs is documented, and operator routes are not", async () => {
  const doc = await getDoc();
  const documented = new Set(Object.keys(doc.paths));
  const operator = new Set(OPERATOR_ROUTES.map((r) => r.path));
  for (const p of serverPaths()) {
    if (operator.has(p) || p.startsWith("/v1/admin/") || p.startsWith("/app")) continue;
    assert.ok(documented.has(p), `server.mjs routes ${p} but openapi.mjs does not document it`);
  }
  for (const p of documented) assert.ok(!operator.has(p) && !p.includes("/admin/"), `${p} is an operator route`);
  // The admin reads are one regex route, /^\/(?:v1|api)\/admin\/(metrics|accounts)$/.
  const adminRead = /\(metrics\|accounts\)\$/.test(SERVER_SRC);
  for (const p of operator) {
    const routed = SERVER_SRC.includes(`"${p}"`) || (adminRead && /^\/v1\/admin\/(metrics|accounts)$/.test(p));
    assert.ok(routed, `OPERATOR_ROUTES lists ${p}, which server.mjs no longer routes`);
  }
});

test("the stated limits are the server's own", async () => {
  const doc = await getDoc();
  const num = (name) => Number(new RegExp(`const ${name} = ([\\d_* ]+);`).exec(SERVER_SRC)[1].replace(/_/g, "").split("*").reduce((a, b) => a * Number(b), 1));
  const batch = doc.paths["/v1/clients/{clientId}/batches"].post.requestBody.content["application/json"].schema.properties.documents;
  assert.equal(batch.maxItems, num("MAX_BATCH"));
  assert.match(doc.paths["/v1/check"].post.requestBody.description, new RegExp(`at most ${num("MAX_FILE")} bytes`));
  assert.match(doc.paths["/v1/convert"].post.requestBody.description, new RegExp(`at most ${num("MAX_PDF")} bytes`));
  const profiles = doc.paths["/v1/convert"].post.parameters.find((x) => x.name === "profile").schema.enum;
  assert.deepEqual(profiles, ["en16931", "xrechnung", "peppol", "france"]);
});

test("every $ref resolves, operationIds are unique and path parameters are declared", async () => {
  const doc = await getDoc();
  const refs = [];
  (function walk(v) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) k === "$ref" ? refs.push(x) : walk(x);
  })(doc);
  assert.ok(refs.length > 20);
  for (const ref of refs) {
    const target = ref.replace(/^#\//, "").split("/").reduce((o, k) => o?.[k], doc);
    assert.ok(target, `${ref} does not resolve`);
  }
  const ids = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    const shared = item.parameters ?? [];
    for (const method of METHODS) {
      const op = item[method];
      if (!op) continue;
      assert.ok(op.operationId && op.summary && op.responses, `${method} ${path}`);
      ids.push(op.operationId);
      const params = [...shared, ...(op.parameters ?? [])].map((x) => (x.$ref ? doc.components.parameters[x.$ref.split("/").pop()] : x));
      for (const [, name] of path.matchAll(/\{(\w+)\}/g)) assert.ok(params.some((x) => x.in === "path" && x.name === name), `${path} lacks path parameter ${name}`);
    }
  }
  assert.equal(new Set(ids).size, ids.length, "duplicate operationId");
});

test("every documented operation reaches a route on the real handler", async () => {
  const doc = await getDoc();
  const created = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Vendor GmbH" } });
  assert.equal(created.status, 201);
  const key = created.json.apiKey;
  const client = await call("POST", "/v1/clients", { key, body: { name: "Client A" } });
  assert.equal(client.status, 201);
  const ids = { clientId: client.json.id, runId: "no-such-run", keyId: "no-such-key" };
  let reached = 0;
  for (const [path, item] of Object.entries(doc.paths)) {
    const url = path.replace(/\{(\w+)\}/g, (_, n) => ids[n]);
    for (const method of METHODS) {
      if (!item[method] || (method === "delete" && path === "/v1/clients/{clientId}")) continue;
      const r = await call(method.toUpperCase(), url, { key, body: method === "get" || method === "delete" ? undefined : {} });
      assert.notEqual(r.json?.error?.message, "No such route.", `${method.toUpperCase()} ${path} is documented but not routed`);
      // 503 is a documented answer where a feature is off on this server (email, checkout).
      assert.ok(r.status !== 405 && (r.status < 500 || String(r.status) in item[method].responses), `${method.toUpperCase()} ${path} answered ${r.status}`);
      reached++;
    }
  }
  assert.ok(reached >= 30, `only ${reached} operations`);
});

test("a real check answer, plain and fixed, has only the keys CheckResult declares", async () => {
  const doc = await getDoc();
  const schema = doc.components.schemas.CheckResult;
  const created = await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name: "Shape AG" } });
  const key = created.json.apiKey;
  for (const [path, raw] of [["/v1/check?fix=1", DEFECTS], ["/v1/check?explain=0", DEFECTS], ["/v1/check?profile=auto", UBL]]) {
    const r = await call("POST", path, { key, raw, headers: { "content-type": "application/xml" } });
    assert.equal(r.status, 200, path);
    for (const k of schema.required) assert.ok(k in r.json, `${path}: missing ${k}`);
    for (const k of Object.keys(r.json)) assert.ok(k in schema.properties, `${path}: ${k} is not in the CheckResult schema`);
    for (const f of r.json.findings) for (const k of doc.components.schemas.Finding.required) assert.ok(k in f, `${path}: finding lacks ${k}`);
    for (const h of Object.keys(doc.paths["/v1/check"].post.responses[200].headers).filter((h) => h !== "x-usage-amount-cents"))
      assert.ok(r.headers.get(h) !== null, `${path}: header ${h} is documented but not sent`);
    if (r.json.fixes) for (const k of Object.keys(r.json.fixes)) assert.ok(k in schema.properties.fixes.properties, `${path}: fixes.${k} undeclared`);
  }
});
