// Client upload links: the firm makes a private link per client; the client drops invoices there
// without an account; they are checked (built-in texts only), metered to the firm and saved to the
// client's history. On the in-memory store and SQLite. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { createProHandler, MAX_UPLOAD_FILES } from "./server.mjs";
import { openSqliteStore } from "./sql-store.mjs";
import { FakeMailer, uploadLinkMessage } from "./email.mjs";
import { MemoryStore } from "./store.mjs";
import { chunks, pickLang, STRINGS, tokenFromHash, tr } from "./web/upload.js";

const UBL = readFileSync(new URL("../examples/ubl-invoice.xml", import.meta.url), "utf8");
const DEFECTS = readFileSync(new URL("../examples/ubl-invoice-with-defects.xml", import.meta.url), "utf8");
const servers = [];
after(() => {
  for (const s of servers) s.close();
});

async function serve(store, clock, env = {}) {
  const server = createServer(createProHandler({ store, env: { ADMIN_TOKEN: "t", APP_URL: "https://app.example", ...env }, now: () => clock.now }));
  servers.push(server);
  await new Promise((r) => server.listen(0, r));
  return `http://127.0.0.1:${server.address().port}`;
}

async function account(base, name, plan) {
  const res = await fetch(`${base}/v1/admin/accounts`, { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ name, plan }) });
  const acct = await res.json();
  return { authorization: `Bearer ${acct.apiKey}`, "content-type": "application/json" };
}

const postJson = (url, body, headers = { "content-type": "application/json" }) => fetch(url, { method: "POST", headers, body: JSON.stringify(body) });

for (const [kind, makeStore] of [
  ["memory", (clock) => new MemoryStore({ now: () => clock.now })],
  ["sqlite", (clock) => openSqliteStore(":memory:", { now: () => clock.now })],
]) {
  test(`a client's upload link: create, upload, history, replace, revoke (${kind})`, async () => {
    const clock = { now: new Date("2026-12-01T10:00:00Z") };
    const base = await serve(await makeStore(clock), clock);
    const auth = await account(base, "Kanzlei Upload");
    const other = await account(base, "Cabinet Autre");
    const client = await (await postJson(`${base}/v1/clients`, { name: "Muster Bau GmbH", country: "DE" }, auth)).json();
    const linkUrl = `${base}/v1/clients/${client.id}/upload-link`;

    assert.deepEqual(await (await fetch(linkUrl, { headers: auth })).json(), { link: null });
    assert.equal((await postJson(linkUrl, {}, other)).status, 404, "another firm cannot make a link for this client");
    assert.equal((await postJson(linkUrl, { days: 0 }, auth)).status, 400);
    assert.equal((await postJson(linkUrl, { days: 366 }, auth)).status, 400);

    const made = await postJson(linkUrl, { days: 30 }, auth);
    assert.equal(made.status, 201);
    const mj = await made.json();
    assert.match(mj.token, /^[\w-]{43}$/);
    assert.equal(mj.path, `/app/upload#t=${mj.token}`, "the secret rides in the fragment");
    assert.equal(mj.url, `https://app.example/app/upload#t=${mj.token}`);
    assert.equal(mj.link.expiresAt, "2026-12-31T10:00:00.000Z");
    const shown = await (await fetch(linkUrl, { headers: auth })).json();
    assert.equal(shown.link.expiresAt, mj.link.expiresAt);
    assert.equal(shown.link.lastUsedAt, null);
    assert.ok(!JSON.stringify(shown).includes(mj.token) && !("hash" in shown.link), "the secret and its hash are never read back");

    const info = await (await postJson(`${base}/v1/upload/info`, { token: mj.token })).json();
    assert.deepEqual(info, { firm: "Kanzlei Upload", client: "Muster Bau GmbH", expiresAt: mj.link.expiresAt, maxFiles: MAX_UPLOAD_FILES, maxFileBytes: 1_048_576 });

    // The client sends two invoices, one clean and one with defects, without an account.
    const up = await postJson(`${base}/v1/upload?lang=de`, {
      token: mj.token,
      documents: [
        { name: "RE-1.xml", content: UBL },
        { name: "RE-2.xml", content: Buffer.from(DEFECTS).toString("base64"), encoding: "base64" },
      ],
    });
    assert.equal(up.status, 201);
    const uj = await up.json();
    assert.deepEqual(Object.keys(uj).sort(), ["files", "totals"], "the client sees verdicts, not the firm's usage or history");
    assert.equal(up.headers.get("x-usage-documents-used"), null);
    assert.equal(uj.totals.files, 2);
    assert.equal(uj.files[0].file, "RE-1.xml");
    assert.equal(uj.files[1].status === "pass", false, JSON.stringify(uj.files[1]));
    assert.ok(uj.files[1].rules.length > 0);

    // The firm sees the run in the client's history, marked as sent by the client, and the usage.
    const hist = await (await fetch(`${base}/v1/clients/${client.id}/history`, { headers: auth })).json();
    assert.equal(hist.items.length, 1);
    assert.deepEqual(hist.items[0].files.map((f) => [f.file, f.origin]), [["RE-1.xml", "upload"], ["RE-2.xml", "upload"]]);
    assert.deepEqual(hist.items[0].files.map((f) => f.fixesApplied), [[], []], "no fixes on an upload");
    assert.equal(hist.items[0].totals.files, 2);
    const acct = await (await fetch(`${base}/v1/account`, { headers: auth })).json();
    assert.equal(acct.usage.documents, 2, "metered to the firm like a batch");
    assert.equal(acct.usage.llmExplanations, 0, "never the model budget");
    assert.ok((await (await fetch(linkUrl, { headers: auth })).json()).link.lastUsedAt);

    // Too many files at once, a non-list, a file over the cap.
    const many = Array.from({ length: MAX_UPLOAD_FILES + 1 }, (_, i) => ({ name: `${i}.xml`, content: UBL }));
    assert.equal((await postJson(`${base}/v1/upload`, { token: mj.token, documents: many })).status, 400);
    assert.equal((await postJson(`${base}/v1/upload`, { token: mj.token, documents: "x" })).status, 400);
    assert.equal((await postJson(`${base}/v1/upload`, { token: mj.token, documents: [{ name: "big.xml", content: "x".repeat(1_048_577) }] })).status, 413);

    // Replacing the link stops the old one; stopping it stops the new one.
    const second = await (await postJson(linkUrl, {}, auth)).json();
    assert.notEqual(second.token, mj.token);
    assert.equal(second.link.expiresAt, "2027-03-01T10:00:00.000Z", "90 days by default");
    const gone = await postJson(`${base}/v1/upload/info`, { token: mj.token });
    assert.equal(gone.status, 404);
    assert.equal((await gone.json()).error.code, "link_invalid");
    assert.equal((await postJson(`${base}/v1/upload/info`, { token: second.token })).status, 200);
    assert.equal((await fetch(linkUrl, { method: "DELETE", headers: other })).status, 404, "another firm cannot stop it");
    assert.equal((await fetch(linkUrl, { method: "DELETE", headers: auth })).status, 204);
    assert.equal((await postJson(`${base}/v1/upload`, { token: second.token, documents: [{ name: "a.xml", content: UBL }] })).status, 404);
    assert.deepEqual(await (await fetch(linkUrl, { headers: auth })).json(), { link: null });

    // Expiry, and deleting the client takes its link with it.
    const third = await (await postJson(linkUrl, { days: 1 }, auth)).json();
    clock.now = new Date("2026-12-02T10:00:01Z");
    assert.equal((await postJson(`${base}/v1/upload/info`, { token: third.token })).status, 404, "expired");
    const fourth = await (await postJson(linkUrl, { days: 5 }, auth)).json();
    assert.equal((await postJson(`${base}/v1/upload/info`, { token: fourth.token })).status, 200);
    assert.equal((await fetch(`${base}/v1/clients/${client.id}`, { method: "DELETE", headers: auth })).status, 204);
    assert.equal((await postJson(`${base}/v1/upload/info`, { token: fourth.token })).status, 404);

    // Malformed tokens get the same answer as unknown ones.
    for (const token of [undefined, "", "short", "x".repeat(43), 42, "a/b".repeat(20)]) {
      const r = await postJson(`${base}/v1/upload/info`, { token });
      assert.equal(r.status, 404, String(token));
      assert.equal((await r.json()).error.code, "link_invalid");
    }
  });
}

test("an upload over the firm's monthly allowance is refused without the firm's numbers", async () => {
  const clock = { now: new Date("2026-12-01T10:00:00Z") };
  const store = new MemoryStore({ now: () => clock.now });
  const base = await serve(store, clock);
  const auth = await account(base, "Kanzlei Voll");
  const client = await (await postJson(`${base}/v1/clients`, { name: "Kunde" }, auth)).json();
  const { token } = await (await postJson(`${base}/v1/clients/${client.id}/upload-link`, {}, auth)).json();
  const acctId = store.data.accounts[0].id;
  store.data.usage.push({ accountId: acctId, period: "2026-12", documents: 100, llmExplanations: 0, errorDocuments: 0 });
  const r = await postJson(`${base}/v1/upload`, { token, documents: [{ name: "a.xml", content: UBL }] });
  assert.equal(r.status, 429);
  const e = (await r.json()).error;
  assert.equal(e.code, "quota_exceeded");
  assert.ok(!/\d/.test(e.message), `no counts in the client's message: ${e.message}`);
  assert.deepEqual((await (await fetch(`${base}/v1/clients/${client.id}/history`, { headers: auth })).json()).items, [], "nothing saved");
});

test("public upload requests are capped per client IP", async () => {
  const clock = { now: new Date("2026-12-01T10:00:00Z") };
  const base = await serve(new MemoryStore({ now: () => clock.now }), clock, { UPLOAD_PER_IP_PER_HOUR: "3" });
  for (let i = 0; i < 3; i++) assert.equal((await postJson(`${base}/v1/upload/info`, { token: "x".repeat(43) })).status, 404);
  const r = await postJson(`${base}/v1/upload/info`, { token: "x".repeat(43) });
  assert.equal(r.status, 429, "guessing tokens is rate-limited");
  clock.now = new Date("2026-12-01T11:00:01Z");
  assert.equal((await postJson(`${base}/v1/upload/info`, { token: "x".repeat(43) })).status, 404, "the window slides");
});

test("the upload page is served same-origin with the workspace's CSP", async () => {
  const clock = { now: new Date("2026-12-01T10:00:00Z") };
  const base = await serve(new MemoryStore(), clock);
  const page = await fetch(`${base}/app/upload`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
  assert.match(await page.text(), /src="\/app\/upload\.js"/);
  const js = await fetch(`${base}/app/upload.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("upload page helpers: language, token, chunks, every string in every language", () => {
  assert.equal(pickLang("?lang=fr", ["de-DE"]), "fr");
  assert.equal(pickLang("", ["nl-BE", "en"]), "nl");
  assert.equal(pickLang("?lang=xx", ["es-ES"]), "en");
  const tok = "A".repeat(43);
  assert.equal(tokenFromHash(`#t=${tok}`), tok);
  assert.equal(tokenFromHash("#t=short"), null);
  assert.equal(tokenFromHash(""), null);
  assert.deepEqual(chunks([1, 2, 3, 4, 5, 6, 7], 3), [[1, 2, 3], [4, 5, 6], [7]]);
  assert.equal(tr("de", "forFirm", { firm: "K", client: "M" }), "Für K, Mandant: M");
  for (const [lang, table] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(table).sort(), Object.keys(STRINGS.en).sort(), lang);
    assert.match(table.privacy, /\S/, `${lang} carries the disclaimer`);
  }
});

test("the upload link emailed to the client: checks first, fixed text, the firm's address as contact, a daily cap", async () => {
  const clock = { now: new Date("2026-12-05T09:00:00Z") };
  const store = new MemoryStore({ now: () => clock.now });
  const mailer = new FakeMailer();
  const mk = (env, m) => {
    const server = createServer(createProHandler({ store, env: { ADMIN_TOKEN: "t", APP_URL: "https://app.example", UPLOAD_EMAILS_PER_DAY: "2", UPLOAD_LINK_EMAIL: "true", ...env }, now: () => clock.now, mailer: m }));
    servers.push(server);
    return new Promise((r) => server.listen(0, () => r(`http://127.0.0.1:${server.address().port}`)));
  };
  const base = await mk({}, mailer);
  const res = await postJson(`${base}/v1/admin/accounts`, { name: "Kanzlei Weber" }, { authorization: "Bearer t", "content-type": "application/json" });
  const acct = await res.json();
  const auth = { authorization: `Bearer ${acct.apiKey}`, "content-type": "application/json" };
  const client = await (await postJson(`${base}/v1/clients`, { name: "Muster Bau GmbH", country: "DE" }, auth)).json();
  const linkUrl = `${base}/v1/clients/${client.id}/upload-link`;

  assert.equal((await postJson(linkUrl, { email: "a@b.de, c@d.de" }, auth)).status, 400, "one address only");
  const noEmail = await postJson(linkUrl, { email: "buchhaltung@muster-bau.de" }, auth);
  assert.equal(noEmail.status, 409, "the firm confirms its own address first");
  assert.equal((await noEmail.json()).error.code, "no_email");
  assert.deepEqual(await (await fetch(linkUrl, { headers: auth })).json(), { link: null }, "a refused send makes no link");

  const acctId = acct.account.id;
  assert.equal(await store.setAccountEmail(acctId, "kanzlei@weber.de"), "ok");
  const sent = await postJson(linkUrl, { email: " Buchhaltung@Muster-Bau.de ", lang: "de", days: 26 }, auth);
  assert.equal(sent.status, 201);
  const sj = await sent.json();
  assert.equal(sj.emailed, true);
  assert.equal(sj.emailedTo, "buchhaltung@muster-bau.de");
  assert.equal(mailer.outbox.length, 1);
  const msg = mailer.outbox[0];
  assert.equal(msg.to, "buchhaltung@muster-bau.de");
  assert.equal(msg.subject, "Kanzlei Weber: ein privater Link für Ihre Rechnungen");
  assert.ok(msg.text.includes(`https://app.example/app/upload#t=${sj.token}`), "the link itself");
  assert.ok(msg.text.includes("Muster Bau GmbH") && msg.text.includes("2026-12-31") && msg.text.includes("kanzlei@weber.de"));
  const info = await (await postJson(`${base}/v1/upload/info`, { token: sj.token })).json();
  assert.equal(info.client, "Muster Bau GmbH", "the emailed link works");

  assert.equal((await postJson(linkUrl, { email: "x@muster-bau.de" }, auth)).status, 201);
  const capped = await postJson(linkUrl, { email: "y@muster-bau.de" }, auth);
  assert.equal(capped.status, 429, "UPLOAD_EMAILS_PER_DAY per firm");
  assert.equal(mailer.outbox.length, 2);
  assert.equal((await postJson(linkUrl, {}, auth)).status, 201, "copying the link is never capped");
  clock.now = new Date(clock.now.getTime() + 86_400_001);
  assert.equal((await postJson(linkUrl, { email: "y@muster-bau.de", lang: "xx" }, auth)).status, 201, "the cap slides");
  assert.match(mailer.outbox.at(-1).subject, /^Kanzlei Weber: a private link/, "unknown language: English");

  // A mailer that fails still leaves the new link to copy.
  const broken = await mk({}, { name: "broken", send: async () => Promise.reject(new Error("down")) });
  const bres = await postJson(`${broken}/v1/clients/${client.id}/upload-link`, { email: "z@muster-bau.de" }, auth);
  assert.equal(bres.status, 201);
  const bj = await bres.json();
  assert.equal(bj.emailed, false);
  assert.match(bj.url, /^https:\/\/app\.example\/app\/upload#t=/);

  // No mailer, or the switch off (the default): 503, and the old link keeps working.
  const off = await mk({}, null);
  assert.equal((await postJson(`${off}/v1/clients/${client.id}/upload-link`, { email: "z@muster-bau.de" }, auth)).status, 503);
  const dark = await mk({ UPLOAD_LINK_EMAIL: "" }, mailer);
  assert.deepEqual(await (await fetch(`${dark}/v1/signin/options`)).json(), { email: true, uploadEmail: false }, "off unless UPLOAD_LINK_EMAIL=true");
  assert.equal((await postJson(`${dark}/v1/clients/${client.id}/upload-link`, { email: "z@muster-bau.de" }, auth)).status, 503);
  assert.deepEqual(await (await fetch(`${base}/v1/signin/options`)).json(), { email: true, uploadEmail: true });
  assert.equal((await postJson(`${base}/v1/upload/info`, { token: bj.token })).status, 200);
});

test("upload link email: every language, names cannot add headers or placeholders", () => {
  for (const lang of ["en", "de", "fr", "nl", "pl"]) {
    const m = uploadLinkMessage(lang, { firm: "K\r\nBcc: evil@x.com", client: "{link} Co", link: "https://app.example/app/upload#t=abc", until: "2026-12-31", contact: "k@x.de" });
    assert.ok(!/[\r\n]/.test(m.subject), lang);
    assert.ok(!m.text.includes("\r") && !m.text.includes("\nBcc"), lang);
    assert.equal(m.text.split("https://app.example/app/upload#t=abc").length, 2, `${lang}: the link once, the client name's {link} left as text`);
    assert.ok(m.text.includes("{link} Co"), lang);
    assert.ok(!/\{(firm|client|until|contact)\}/.test(m.text + m.subject), lang);
  }
});
