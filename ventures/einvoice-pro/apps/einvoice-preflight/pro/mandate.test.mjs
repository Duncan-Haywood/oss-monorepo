// Each client's e-invoicing start date: the table, its agreement with the free tool's
// whichapplies.mjs and the workspace's labels, the dashboard, the CSV, the summary email, the
// stores and the PATCH route. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import { COUNTRIES } from "../whichapplies.mjs";
import { buildDashboard, dashboardCsv, summarizeClient } from "./dashboard.mjs";
import { digestMessage } from "./digest.mjs";
import { BY_SIZE, daysUntil, FOR_ALL, mandateFor, needsSize } from "./mandate.mjs";
import { createProHandler } from "./server.mjs";
import { openSqliteStore } from "./sql-store.mjs";
import { MemoryStore } from "./store.mjs";
import { SIZE_THRESHOLDS, sizeLabels } from "./web/workspace-lib.mjs";

const NOW = new Date("2026-12-01T09:00:00Z");
const client = (id, country, size = "") => ({ id, accountId: "a", name: `C ${id}`, country, vatId: "", reference: "", size, createdAt: "2026-01-01T00:00:00Z" });

test("the table agrees with whichapplies.mjs: first wave for large, last wave for small", () => {
  for (const [code, row] of Object.entries(BY_SIZE)) {
    const waves = COUNTRIES[code].waves;
    assert.equal(waves.length, 2, `${code} has two waves`);
    assert.equal(row.large, waves[0].date, `${code} large`);
    assert.equal(row.small, waves[1].date, `${code} small`);
    assert.equal(row.page, COUNTRIES[code].page, `${code} page`);
    if (row.threshold) {
      // the first wave's test flips at the cut-off (above it for most, at it for the UAE)
      const t = row.threshold.amount;
      assert.equal(waves[0].when(t + 1), true, `${code} above`);
      assert.equal(waves[0].when(t - 1), false, `${code} below`);
    }
  }
  assert.deepEqual(Object.keys(BY_SIZE).sort(), Object.keys(SIZE_THRESHOLDS).sort(), "the page's labels cover the same countries");
  for (const [code, row] of Object.entries(BY_SIZE)) assert.deepEqual(SIZE_THRESHOLDS[code], row.threshold, `${code} label threshold`);
});

test("mandateFor: size countries, one-date countries, unknown and missing size", () => {
  assert.deepEqual(mandateFor("de", "large"), { date: "2027-01-01", basis: "size", size: "large", page: "germany-e-invoice-mandate.html" });
  assert.equal(mandateFor("DE", "small").date, "2028-01-01");
  assert.equal(mandateFor("FR", "large").date, "2026-09-01");
  assert.equal(mandateFor("FR", "small").date, "2027-09-01");
  assert.equal(mandateFor("DE", ""), null);
  assert.equal(mandateFor("DE", "huge"), null);
  assert.deepEqual(mandateFor("BE", ""), { date: FOR_ALL.BE.date, basis: "all", size: "", page: "belgium-e-invoice-mandate.html" });
  assert.equal(mandateFor("NL", "large"), null, "no B2B issuing mandate in the table");
  assert.equal(mandateFor("", "large"), null);
  assert.equal(mandateFor("constructor", "large"), null, "no prototype keys");
  assert.equal(needsSize("fr"), true);
  assert.equal(needsSize("BE"), false);
});

test("daysUntil counts calendar days in UTC", () => {
  assert.equal(daysUntil("2026-12-01", NOW), 0);
  assert.equal(daysUntil("2027-01-01", NOW), 31);
  assert.equal(daysUntil("2026-09-01", NOW), -91);
  assert.equal(daysUntil("2027-01-01", new Date("2026-12-31T23:59:59Z")), 1);
});

test("sizeLabels: the cut-off formatted in the page's language; France by class", () => {
  const t = { sizeLarge: "above {t}", sizeSmall: "{t} or less", sizeLargeFR: "GE/ETI", sizeSmallFR: "PME/TPE" };
  assert.deepEqual(sizeLabels("de", t, "en"), { large: "above €800,000", small: "€800,000 or less" });
  assert.match(sizeLabels("DE", t, "de").large, /^above 800\.000\s€$/);
  assert.deepEqual(sizeLabels("FR", t, "fr"), { large: "GE/ETI", small: "PME/TPE" });
  assert.equal(sizeLabels("BE", t, "en"), null);
  assert.equal(sizeLabels("", t, "en"), null);
});

describe("the dashboard, the CSV and the email", () => {
  const clients = [client("de1", "DE", "large"), client("de2", "DE"), client("fr1", "FR", "large"), client("be1", "BE"), client("nl1", "NL"), client("pl1", "PL", "small")];
  const d = buildDashboard({ clients, runsByClient: new Map(), lastByClient: new Map(), now: NOW, days: 30 });
  const by = Object.fromEntries(d.clients.map((c) => [c.id, c]));

  test("each client's start date, days to go and whether a size is missing", () => {
    assert.equal(by.de1.mandate.date, "2027-01-01");
    assert.equal(by.de1.mandateInDays, 31);
    assert.equal(by.de2.mandate, null);
    assert.equal(by.de2.sizeMissing, true);
    assert.equal(by.fr1.mandateInDays, -91);
    assert.equal(by.be1.mandate.basis, "all");
    assert.equal(by.nl1.mandate, null);
    assert.equal(by.nl1.sizeMissing, false, "nothing to ask for a country the table does not cover");
    assert.equal(by.pl1.mandate.date, "2026-04-01");
  });

  test("totals: started, starting within 180 days (with the first date), size missing", () => {
    assert.equal(d.totals.issuing, 3, "FR large, BE and PL small have started");
    assert.equal(d.totals.issuingSoon, 1);
    assert.equal(d.totals.nextIssuingDate, "2027-01-01");
    assert.equal(d.totals.sizeMissing, 1);
  });

  test("summarizeClient defaults its clock and keeps the size", () => {
    const s = summarizeClient(client("x", "DE", "small"), [], null);
    assert.equal(s.size, "small");
    assert.equal(typeof s.mandateInDays, "number");
  });

  test("the CSV's last column, in the export's language", () => {
    const rows = dashboardCsv(d, "de").replace(/^\uFEFF/, "").trim().split("\r\n");
    assert.ok(rows[0].endsWith(",E-Rechnungen ausstellen ab"));
    const cell = (id) => rows.find((r) => r.startsWith(`C ${id},`)).split(",").at(-1);
    assert.equal(cell("de1"), "2027-01-01");
    assert.equal(cell("de2"), "Größenklasse angeben");
    assert.equal(cell("nl1"), "");
    assert.ok(dashboardCsv(d, "pl").includes("Obowiązek wystawiania e-faktur od"));
  });

  test("the email gives counts and the first date, never a client", () => {
    for (const lang of ["en", "de", "fr", "nl", "pl"]) {
      const m = digestMessage(d, { lang, firm: "Kanzlei", link: "https://x.example/app", frequency: "weekly" });
      assert.ok(m.text.includes("2027-01-01"), lang);
      assert.ok(m.text.includes("180"), lang);
      for (const c of clients) assert.ok(!m.text.includes(c.name), `${lang} names no client`);
    }
    const en = digestMessage(d, { lang: "en", firm: "K", link: "l", frequency: "weekly" }).text;
    assert.match(en, /starts in the next 180 days: 1 \(the first on 2027-01-01\)/);
    assert.match(en, /no size class set, so no e-invoicing start date: 1\./);
    const quiet = buildDashboard({ clients: [client("nl", "NL")], runsByClient: new Map(), lastByClient: new Map(), now: NOW, days: 30 });
    const q = digestMessage(quiet, { lang: "en", firm: "K", link: "l", frequency: "weekly" }).text;
    assert.ok(!q.includes("start date") && !q.includes("180 days"), "no lines when there is nothing to say");
  });
});

for (const [label, make] of [
  ["MemoryStore", async () => new MemoryStore()],
  ["SqlStore (node:sqlite)", async () => openSqliteStore(":memory:")],
]) {
  test(`${label}: size round-trips, updateClient changes only what it is given, other accounts get null`, async () => {
    const s = await make();
    const a = await s.createAccount({ name: "A" });
    const b = await s.createAccount({ name: "B" });
    const c = await s.createClient(a.id, { name: "Bau GmbH", country: "DE", size: "large" });
    assert.equal((await s.getClient(a.id, c.id)).size, "large");
    const plain = await s.createClient(a.id, { name: "Plain" });
    assert.equal((await s.getClient(a.id, plain.id)).size, "");
    const u = await s.updateClient(a.id, c.id, { size: "small" });
    assert.equal(u.size, "small");
    assert.equal(u.name, "Bau GmbH");
    assert.equal(u.country, "DE");
    assert.equal(await s.updateClient(b.id, c.id, { size: "large" }), null);
    assert.equal((await s.getClient(a.id, c.id)).size, "small", "B's attempt changed nothing");
    assert.equal(await s.updateClient(a.id, "cli_missing", { size: "large" }), null);
    assert.deepEqual((await s.listClients(a.id)).map((x) => x.size), ["small", ""]);
  });
}

test("SqlStore adds clients.size to a database created before it", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = mkdtempSync(join(tmpdir(), "einv-size-"));
  try {
    const file = join(dir, "old.db");
    const old = new DatabaseSync(file);
    old.exec(`CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, plan TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE clients (id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, country TEXT NOT NULL,
        vat_id TEXT NOT NULL, reference TEXT NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO accounts VALUES ('acct_old', 'Old', 'trial', '2026-01-01T00:00:00.000Z');
      INSERT INTO clients VALUES ('cli_old', 'acct_old', 'Old client', 'DE', '', '', '2026-01-01T00:00:00.000Z');`);
    old.close();
    const s = await openSqliteStore(file);
    assert.equal((await s.getClient("acct_old", "cli_old")).size, "");
    assert.equal((await s.updateClient("acct_old", "cli_old", { size: "large" })).size, "large");
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("the route", () => {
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
  const account = async (name) => (await call("POST", "/v1/admin/accounts", { key: ADMIN, body: { name, plan: "standard" } })).json.apiKey;

  test("POST and PATCH set the size; a bad size is refused; another account's client is 404", async () => {
    const key = await account("Kanzlei Size");
    const other = await account("Kanzlei Other");
    const c = await call("POST", "/v1/clients", { key, body: { name: "Dach GmbH", country: "de", size: "large" } });
    assert.equal(c.status, 201, c.text);
    assert.equal(c.json.size, "large");
    assert.equal((await call("POST", "/v1/clients", { key, body: { name: "X", size: "medium" } })).status, 400);
    const p = await call("PATCH", `/v1/clients/${c.json.id}`, { key, body: { size: "small" } });
    assert.equal(p.status, 200, p.text);
    assert.equal(p.json.size, "small");
    assert.equal(p.json.name, "Dach GmbH");
    assert.equal((await call("PATCH", `/v1/clients/${c.json.id}`, { key, body: { size: "big" } })).status, 400);
    assert.equal((await call("PATCH", `/v1/clients/${c.json.id}`, { key, body: { name: "" } })).status, 400);
    assert.equal((await call("PATCH", `/v1/clients/${c.json.id}`, { key: other, body: { size: "large" } })).status, 404);
    assert.equal((await call("PATCH", `/v1/clients/${c.json.id}`, { body: { size: "large" } })).status, 401);
    const d = (await call("GET", "/v1/dashboard", { key })).json;
    assert.equal(d.clients[0].mandate.date, "2028-01-01");
    assert.equal(d.clients[0].mandateInDays, 396);
    const cleared = await call("PATCH", `/v1/clients/${c.json.id}`, { key, body: { size: "" } });
    assert.equal(cleared.json.size, "");
  });
});
