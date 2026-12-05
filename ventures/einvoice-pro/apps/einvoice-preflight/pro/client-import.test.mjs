// Importing a firm's client list from CSV (pro/client-import.mjs, POST /v1/clients/import).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import { countryFromVat, countryOf, matchClients, MAX_ROWS, parseClientCsv, sizeWord } from "./client-import.mjs";
import { buildDashboard, dashboardCsv } from "./dashboard.mjs";
import { createProHandler } from "./server.mjs";
import { MemoryStore } from "./store.mjs";
import { decodeCsvBytes } from "./web/workspace-lib.mjs";

const NOW = new Date("2026-12-01T09:00:00Z");

test("a DATEV-style German export: semicolons, BOM, Mandantennummer, country from the VAT id", () => {
  const csv = "\uFEFFMandantennummer;Mandant;USt-IdNr.;Größe\r\n10001;Dach GmbH;DE 123 456 789;groß\r\n10002;\"Müller; Söhne KG\";ATU12345678;klein\r\n";
  const r = parseClientCsv(csv);
  assert.equal(r.separator, ";");
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.columns, { reference: "Mandantennummer", name: "Mandant", vatId: "USt-IdNr.", size: "Größe" });
  assert.deepEqual(r.rows, [
    { line: 2, name: "Dach GmbH", country: "DE", vatId: "DE123456789", reference: "10001", size: "large" },
    { line: 3, name: "Müller; Söhne KG", country: "AT", vatId: "ATU12345678", reference: "10002", size: "small" },
  ]);
});

test("French, Dutch and Polish headers; tabs and commas; quoted cells over two lines", () => {
  const fr = parseClientCsv("Raison sociale,Pays,N° TVA,Code client\nAtelier Dupont,France,FR12345678901,C-7\n");
  assert.deepEqual(fr.rows[0], { line: 2, name: "Atelier Dupont", country: "FR", vatId: "FR12345678901", reference: "C-7", size: "" });
  const nl = parseClientCsv("Klantnaam\tBTW-nummer\tKlantnummer\nBakkerij Peeters\tBE0123456789\t44\n");
  assert.deepEqual(nl.rows[0], { line: 2, name: "Bakkerij Peeters", country: "BE", vatId: "BE0123456789", reference: "44", size: "" });
  const pl = parseClientCsv('Nazwa;Kraj;NIP;Wielkość\n"Firma ""Kowalski""\nsp. z o.o.";PL;PL5260001246;mała\nNastępny;Polska;;duża\n');
  assert.equal(pl.rows[0].name, 'Firma "Kowalski"\nsp. z o.o.');
  assert.equal(pl.rows[0].size, "small");
  assert.deepEqual(pl.rows[1], { line: 4, name: "Następny", country: "PL", vatId: "", reference: "", size: "large" }, "the second row starts on line 4");
});

test("the workspace's own dashboard CSV reads back (client, country, VAT ID, reference)", () => {
  const clients = [{ id: "c1", name: "Dach GmbH", country: "DE", vatId: "DE123456789", reference: "M-1", size: "large", createdAt: "2026-01-01T00:00:00Z" }];
  for (const lang of /** @type {const} */ (["en", "de", "fr", "nl", "pl"])) {
    const csv = dashboardCsv(buildDashboard({ clients, runsByClient: new Map(), lastByClient: new Map(), now: NOW, days: 30 }), lang);
    const r = parseClientCsv(csv);
    assert.deepEqual(r.errors, [], lang);
    assert.deepEqual(r.rows.map(({ line, ...x }) => x), [{ name: "Dach GmbH", country: "DE", vatId: "DE123456789", reference: "M-1", size: "" }], lang);
  }
});

test("problems are reported, never guessed: no name, a bad country, a size we cannot read", () => {
  const r = parseClientCsv("Name,Country,Size\n,DE,large\nAlpha,Narnia,large\nBeta,DE,medium\nGamma,el,\n");
  assert.deepEqual(r.errors.map((e) => [e.line, e.code]), [[2, "no_name"], [3, "country"], [4, "size"]]);
  assert.deepEqual(r.rows.map((x) => [x.name, x.country, x.size]), [["Alpha", "", "large"], ["Beta", "DE", ""], ["Gamma", "GR", ""]]);
  assert.equal(parseClientCsv("Firma Adresse,Ort\nX,Y\n").errors[0].code, "no_name_column", "an unknown header is not read as the name");
  assert.equal(parseClientCsv("").errors[0].code, "empty");
  assert.equal(parseClientCsv(`Name\n${"x\n".repeat(MAX_ROWS + 1)}`).errors[0].code, "too_many_rows");
  assert.equal(parseClientCsv(`Name\n${"x".repeat(600 * 1024)}\n`).errors[0].code, "too_large");
});

test("the workspace decodes UTF-8 (with a BOM) and falls back to Windows-1252", () => {
  assert.equal(decodeCsvBytes(new TextEncoder().encode("\uFEFFMandant\nMüller")), "Mandant\nMüller");
  assert.equal(decodeCsvBytes(Uint8Array.from([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72, 0x3b, 0x47, 0x72, 0xf6, 0xdf, 0x65])), "Müller;Größe");
  const r = parseClientCsv(decodeCsvBytes(Uint8Array.from([...Buffer.from("Mandant;Gr"), 0xf6, 0xdf, 0x65, 0x0a, ...Buffer.from("B"), 0xe4, ...Buffer.from("cker;gro"), 0xdf, 0x0a])));
  assert.deepEqual(r.rows.map((x) => [x.name, x.size]), [["Bäcker", "large"]]);
});

test("helpers: countries, VAT prefixes, size words", () => {
  assert.equal(countryOf("de"), "DE");
  assert.equal(countryOf("Deutschland"), "DE");
  assert.equal(countryOf("Belgique"), "BE");
  assert.equal(countryOf("EL"), "GR");
  assert.equal(countryOf("Atlantis"), "");
  assert.equal(countryFromVat("EL123456789"), "GR");
  assert.equal(countryFromVat("XI123456789"), "GB");
  assert.equal(countryFromVat("123456789"), "");
  assert.equal(sizeWord("PME"), "small");
  assert.equal(sizeWord("Groß"), "large");
  assert.equal(sizeWord(""), "");
  assert.equal(sizeWord("medium"), null);
  assert.equal(sizeWord("Mikro"), "micro", "Poland's smallest KSeF wave is kept, not folded into small");
  assert.equal(sizeWord("TPE"), "micro");
});

test("matching: reference first, then name; same name with another reference is a new client; repeats skipped", () => {
  const existing = [
    { id: "a", name: "Müller GmbH", reference: "1" },
    { id: "b", name: "Dach GmbH", reference: "" },
  ];
  const rows = parseClientCsv("Name,Reference\nMULLER gmbh,1\nMüller GmbH,2\nDach GmbH,9\nNeu AG,\nneu ag,\n").rows;
  assert.deepEqual(
    matchClients(rows, existing).map((m) => [m.row.name, m.match, m.duplicate]),
    [
      ["MULLER gmbh", "a", false],
      ["Müller GmbH", null, false],
      ["Dach GmbH", "b", false],
      ["Neu AG", null, false],
      ["neu ag", null, true],
    ],
  );
});

describe("POST /v1/clients/import", () => {
  const ADMIN = "admin-test-token";
  let server;
  let base;
  before(async () => {
    const now = () => NOW;
    server = createServer(createProHandler({ store: new MemoryStore({ now }), env: { ADMIN_TOKEN: ADMIN }, now }));
    await new Promise((r) => server.listen(0, r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());
  async function call(method, path, { key, body } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, text, json: text ? JSON.parse(text) : null };
  }
  const account = async (name, plan = "standard") => (await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name, plan } })).json.apiKey;
  const CSV = "Mandantennummer;Mandant;USt-IdNr.;Größe\n1;Dach GmbH;DE123456789;groß\n2;Müller KG;;klein\n2;Müller KG;;klein\n;;;\n3;;;\n";

  test("a dry run previews and writes nothing; the import creates; a second import skips; update fills fields", async () => {
    const key = await account("Kanzlei Import");
    const dry = await call("POST", "/v1/clients/import?dryRun=1", { key, body: { csv: CSV } });
    assert.equal(dry.status, 200, dry.text);
    assert.equal(dry.json.dryRun, true);
    assert.deepEqual(dry.json.created.map((c) => [c.line, c.name, c.id]), [[2, "Dach GmbH", null], [3, "Müller KG", null]]);
    assert.deepEqual(dry.json.skipped, [{ line: 4, name: "Müller KG", reason: "duplicate" }]);
    assert.deepEqual(dry.json.errors.map((e) => [e.line, e.code]), [[6, "no_name"]]);
    assert.deepEqual((await call("GET", "/v1/clients", { key })).json.items, []);

    const done = await call("POST", "/v1/clients/import", { key, body: { csv: CSV } });
    assert.equal(done.status, 201, done.text);
    const items = (await call("GET", "/v1/clients", { key })).json.items;
    assert.deepEqual(
      items.map((c) => [c.name, c.country, c.vatId, c.reference, c.size]),
      [["Dach GmbH", "DE", "DE123456789", "1", "large"], ["Müller KG", "", "", "2", "small"]],
    );
    assert.ok(done.json.created.every((c) => typeof c.id === "string"));

    const again = await call("POST", "/v1/clients/import", { key, body: { csv: CSV } });
    assert.deepEqual(again.json.created, []);
    assert.deepEqual(again.json.skipped.map((s) => s.reason), ["exists", "exists", "duplicate"]);

    const upd = await call("POST", "/v1/clients/import", { key, body: { csv: "Mandantennummer;Mandant;Land;Größe\n2;Müller KG;DE;\n1;Dach GmbH;;groß\n", update: true } });
    assert.deepEqual(upd.json.updated.map((u) => [u.name, u.fields]), [["Müller KG", ["country"]]]);
    assert.deepEqual(upd.json.skipped.map((s) => s.reason), ["unchanged"]);
    const m = (await call("GET", "/v1/clients", { key })).json.items.find((c) => c.name === "Müller KG");
    assert.equal(m.country, "DE");
    assert.equal(m.size, "small", "an empty cell does not clear the size");
  });

  test("new clients stop at the plan's limit; the rest are reported", async () => {
    const key = await account("Kanzlei Trial", "trial");
    const limit = (await call("GET", "/v1/account", { key })).json.plan?.clients ?? 3;
    const rows = Array.from({ length: limit + 2 }, (_, i) => `Client ${i + 1}`).join("\n");
    const r = await call("POST", "/v1/clients/import", { key, body: { csv: `Name\n${rows}\n` } });
    assert.equal(r.status, 201, r.text);
    assert.equal(r.json.created.length, limit);
    assert.deepEqual(r.json.skipped.map((s) => s.reason), ["limit", "limit"]);
    assert.equal((await call("GET", "/v1/clients", { key })).json.items.length, limit);
  });

  test("refusals: no key, no csv, no name column; another account's clients are not matched", async () => {
    assert.equal((await call("POST", "/v1/clients/import", { body: { csv: "Name\nX\n" } })).status, 401);
    const key = await account("Kanzlei Refuse");
    assert.equal((await call("POST", "/v1/clients/import", { key, body: {} })).status, 400);
    const bad = await call("POST", "/v1/clients/import", { key, body: { csv: "Ort,PLZ\nBerlin,10115\n" } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error?.code ?? bad.json.code, "no_name_column");
    const other = await account("Kanzlei Other");
    await call("POST", "/v1/clients", { key: other, body: { name: "Shared Name GmbH" } });
    const r = await call("POST", "/v1/clients/import", { key, body: { csv: "Name\nShared Name GmbH\n" } });
    assert.equal(r.json.created.length, 1, "matched only against this account's clients");
  });
});
