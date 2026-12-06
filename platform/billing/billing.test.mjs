import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cleanKey, verifyLicence, onSale, newClaim, fetchKey, checkKey, wireBuy } from "./client.mjs";
import { verifyPaddleSignature, signLicence, licenceForTransaction, handleBilling, claimHash, d1Store, TOLERANCE_SEC } from "./server.mjs";
import worker from "./worker.mjs";
import { CATALOGUE, productConfig, productForPrice, ventureDir } from "./catalogue.mjs";
import { plan, checkoutSource } from "./sync.mjs";

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
const PRIV = b64u(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
const other = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const OTHER_PRIV = b64u(await crypto.subtle.exportKey("pkcs8", other.privateKey));

const NOW = 1_800_000_000;
const CAT = {
  ...CATALOGUE,
  clientToken: "test_0123456789abcdef",
  publicKey: PUB,
  edge: "https://billing.example",
  products: {
    "wall-framing-takeoff": { name: "Bid", billing: "subscription", priceId: "pri_01subscription00" },
    "shed-designer": { name: "Shed", billing: "one-off", priceId: "pri_01oneoff0000000" },
  },
};
const SECRET = "pdl_ntfset_test_secret";
const sign = (raw, ts = NOW) => `ts=${ts};h1=${createHmac("sha256", SECRET).update(`${ts}:${raw}`).digest("hex")}`;

function memStore() {
  const claims = new Map(), subs = new Map();
  return {
    claims, subs,
    async putClaim(h, key) { if (!claims.has(h)) claims.set(h, key); },
    async getClaim(h) { return claims.get(h) ?? null; },
    async putSub(id, key, exp) { const c = subs.get(id); if (!c || c.exp < exp) subs.set(id, { key, exp }); },
    async getSub(id) { return subs.get(id) ?? null; },
  };
}
const ENV = { PADDLE_WEBHOOK_SECRET: SECRET, LICENCE_SIGNING_KEY: PRIV };
const hook = (body, sig) => new Request("https://edge.test/billing/paddle", { method: "POST", headers: { "paddle-signature": sig ?? sign(body) }, body });
const oneOffTx = (claim, extra = {}) => ({ id: "txn_01oneoff00000000000", status: "completed", items: [{ price: { id: "pri_01oneoff0000000" } }], custom_data: { claim, product: "wall-framing-takeoff" }, ...extra });
const subTx = (claim, endsAt, id = "txn_01sub000000000000000") => ({ id, status: "completed", subscription_id: "sub_01abcdefghijklmn", items: [{ price_id: "pri_01subscription00" }], billing_period: { starts_at: "2027-01-15T00:00:00Z", ends_at: endsAt }, custom_data: claim ? { claim } : null });

test("Paddle signature: good, rotated, tampered, stale, missing, no secret", async () => {
  const raw = '{"event_type":"transaction.completed"}';
  assert.equal((await verifyPaddleSignature(sign(raw), raw, SECRET, NOW)).ok, true);
  const rotated = `ts=${NOW};h1=${createHmac("sha256", "old").update(`${NOW}:${raw}`).digest("hex")};h1=${sign(raw).split("h1=")[1]}`;
  assert.equal((await verifyPaddleSignature(rotated, raw, SECRET, NOW)).ok, true);
  assert.equal((await verifyPaddleSignature(sign(raw), raw + " ", SECRET, NOW)).reason, "signature mismatch");
  assert.match((await verifyPaddleSignature(sign(raw), raw, SECRET, NOW + TOLERANCE_SEC + 1)).reason, /tolerance/);
  assert.match((await verifyPaddleSignature("ts=abc;h1=00", raw, SECRET, NOW)).reason, /tolerance/);
  assert.match((await verifyPaddleSignature(null, raw, SECRET, NOW)).reason, /missing/);
  assert.match((await verifyPaddleSignature(sign(raw), raw, "", NOW)).reason, /no webhook secret/);
});

test("quality round 109: a truncated or one-digit h1 never matches (the length check in the compare)", async () => {
  const raw = JSON.stringify({ event_type: "transaction.completed", data: { id: "txn_x" } });
  const good = sign(raw);
  const h1 = good.split("h1=")[1];
  const ts = good.split(";")[0];
  for (const cut of [1, 2, 32, h1.length - 1]) {
    const r = await verifyPaddleSignature(`${ts};h1=${h1.slice(0, cut)}`, raw, SECRET, NOW);
    assert.deepEqual(r, { ok: false, reason: "signature mismatch" }, `h1 cut to ${cut}`);
  }
  // 16 one-digit guesses: none may pass, or a forger needs about 16 tries.
  for (const d of "0123456789abcdef") {
    assert.equal((await verifyPaddleSignature(`${ts};h1=${d}`, raw, SECRET, NOW)).ok, false, `h1=${d}`);
  }
});

test("a signed key verifies offline; a wrong product, a wrong signer, tampering and expiry do not", async () => {
  const key = await signLicence({ v: 1, p: "shed-designer", t: "one-off", s: "txn_x", iat: NOW }, PRIV);
  assert.ok(cleanKey(key));
  assert.equal((await verifyLicence(key, { product: "shed-designer", publicKey: PUB })).valid, true);
  assert.equal((await verifyLicence(" " + key.slice(0, 30) + "\n" + key.slice(30), { product: "shed-designer", publicKey: PUB })).valid, true, "pasted with line breaks");
  assert.match((await verifyLicence(key, { product: "wall-framing-takeoff", publicKey: PUB })).reason, /another tool/);
  const forged = await signLicence({ v: 1, p: "shed-designer", t: "one-off", s: "txn_x", iat: NOW }, OTHER_PRIV);
  assert.equal((await verifyLicence(forged, { product: "shed-designer", publicKey: PUB })).reason, "key not recognised");
  const [pre, body, sig] = key.split(".");
  const swapped = Buffer.from(JSON.stringify({ v: 1, p: "wall-framing-takeoff", t: "one-off", s: "txn_x", iat: NOW })).toString("base64url");
  assert.equal((await verifyLicence([pre, swapped, sig].join("."), { publicKey: PUB })).valid, false);
  assert.equal((await verifyLicence([pre, body, sig].join("."), { publicKey: "" })).reason, "licence check unavailable");
  const sub = await signLicence({ v: 1, p: "wall-framing-takeoff", t: "subscription", s: "sub_x", iat: NOW, exp: NOW + 10 }, PRIV);
  assert.equal((await verifyLicence(sub, { publicKey: PUB, now: NOW })).valid, true);
  assert.match((await verifyLicence(sub, { publicKey: PUB, now: NOW + 11 })).reason, /expired/);
});

test("cleanKey refuses junk before any decoding; never throws", async () => {
  for (const k of ["", null, undefined, "abc", "ms1..", "ms2.aaaaaaaaaaaaaaaaaaaaaaa." + "a".repeat(86), "ms1.<script>.x", "ms1." + "a".repeat(30) + "." + "a".repeat(85)]) {
    assert.equal(cleanKey(k), null);
    assert.equal((await verifyLicence(k, { publicKey: PUB })).valid, false);
  }
  const rnd = "ms1." + "A".repeat(40) + "." + "B".repeat(86);
  assert.equal((await verifyLicence(rnd, { publicKey: PUB })).valid, false);
});

test("the product comes from the paid price, never from custom_data", () => {
  const claim = newClaim();
  const got = licenceForTransaction(oneOffTx(claim), CAT, NOW);
  assert.equal(got.claims.p, "shed-designer");
  assert.equal(got.claim, claim);
  assert.equal(got.claims.exp, undefined, "a one-off key never expires");
  assert.equal(got.subscription, null);
  assert.match(licenceForTransaction(oneOffTx(claim, { items: [{ price: { id: "pri_01notours0000000" } }] }), CAT, NOW).skip, /no catalogue price/);
  assert.match(licenceForTransaction(oneOffTx(claim, { status: "past_due" }), CAT, NOW).skip, /status/);
  assert.match(licenceForTransaction(oneOffTx("short"), CAT, NOW).skip, /no claim code/);
  assert.match(licenceForTransaction(null, CAT, NOW).skip, /no transaction/);
});

test("subscriptions: the key expires a grace week after the paid period; renewals carry no claim", () => {
  const got = licenceForTransaction(subTx(newClaim(), "2027-02-15T00:00:00Z"), CAT, NOW);
  assert.equal(got.claims.s, "sub_01abcdefghijklmn");
  assert.equal(got.claims.exp, Date.parse("2027-02-15T00:00:00Z") / 1000 + 7 * 86400);
  const renewal = licenceForTransaction(subTx(null, "2027-03-15T00:00:00Z"), CAT, NOW);
  assert.equal(renewal.claim, null);
  assert.equal(renewal.subscription, "sub_01abcdefghijklmn");
  assert.match(licenceForTransaction({ ...subTx(null, "x"), billing_period: null }, CAT, NOW).skip, /billing period/);
});

test("webhook to claim to unlock, end to end, with retries idempotent", async () => {
  const store = memStore();
  const claim = newClaim();
  const body = JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(claim) });
  const ask = () => handleBilling(new Request("https://edge.test/billing/claim?c=" + claim), ENV, { store, catalogue: CAT, nowSec: NOW });
  assert.equal((await ask()).status, 404, "before the webhook: not yet");
  assert.equal((await handleBilling(hook(body), ENV, { store, catalogue: CAT, nowSec: NOW })).status, 200);
  const first = (await (await ask()).json()).key;
  assert.equal((await handleBilling(hook(body), ENV, { store, catalogue: CAT, nowSec: NOW + 5 })).status, 200, "Paddle's retry");
  assert.equal((await (await ask()).json()).key, first, "a retry does not replace the key");
  assert.equal((await verifyLicence(first, { product: "shed-designer", publicKey: PUB })).valid, true);
  assert.equal(store.claims.has(await claimHash(claim)), true, "stored by hash, not the claim itself");
  assert.equal([...store.claims.keys()].includes(claim), false);
});

test("webhook refusals: unsigned, unconfigured, oversized, bad JSON; other events are acknowledged", async () => {
  const store = memStore();
  const body = JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(newClaim()) });
  assert.equal((await handleBilling(hook(body, "ts=1;h1=00"), ENV, { store, catalogue: CAT, nowSec: NOW })).status, 401);
  assert.equal((await handleBilling(hook(body), {}, { store, catalogue: CAT, nowSec: NOW })).status, 503);
  const big = "x".repeat(300 * 1024);
  assert.equal((await handleBilling(hook(big), ENV, { store, catalogue: CAT, nowSec: NOW })).status, 413);
  assert.equal((await handleBilling(hook("{"), ENV, { store, catalogue: CAT, nowSec: NOW })).status, 400);
  const other = JSON.stringify({ event_type: "subscription.updated", data: {} });
  const r = await handleBilling(hook(other), ENV, { store, catalogue: CAT, nowSec: NOW });
  assert.equal(r.status, 200);
  assert.equal(store.claims.size + store.subs.size, 0);
  assert.equal(await handleBilling(new Request("https://edge.test/hit"), ENV, { store }), null, "not a billing path");
  assert.equal((await handleBilling(new Request("https://edge.test/billing/claim?c=../../x"), ENV, { store })).status, 400);
});

test("red-team 2026-11-25 (server.mjs): a forged signature is refused, the window is 300 s, only transaction.completed mints", async () => {
  // A mismatch returning ok:true, a wider window and `||` turned to `&&` on the
  // event check each passed the suite before these lines.
  const raw = '{"event_type":"transaction.completed"}';
  const forged = `ts=${NOW};h1=${createHmac("sha256", "not-the-secret").update(`${NOW}:${raw}`).digest("hex")}`;
  assert.deepEqual(await verifyPaddleSignature(forged, raw, SECRET, NOW), { ok: false, reason: "signature mismatch" });
  assert.equal((await verifyPaddleSignature(sign(raw), raw + " ", SECRET, NOW)).ok, false, "tampered body");
  assert.equal(TOLERANCE_SEC, 300, "Paddle's replay window is five minutes");
  assert.equal((await verifyPaddleSignature(sign(raw, NOW - 300), raw, SECRET, NOW)).ok, true);
  assert.equal((await verifyPaddleSignature(sign(raw, NOW - 301), raw, SECRET, NOW)).ok, false);
  assert.equal((await verifyPaddleSignature(sign(raw, NOW + 301), raw, SECRET, NOW)).ok, false);

  const store = memStore();
  const o = { store, catalogue: CAT, nowSec: NOW };
  const claim = newClaim();
  const body = JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(claim) });
  const wrong = `ts=${NOW};h1=${createHmac("sha256", "not-the-secret").update(`${NOW}:${body}`).digest("hex")}`;
  assert.equal((await handleBilling(hook(body, wrong), ENV, o)).status, 401, "fresh timestamp, wrong secret");
  assert.equal(store.claims.size, 0, "a forged webhook mints nothing");
  // Paddle also sends transaction.paid (and .updated) with the same data shape:
  // acknowledged, never a second key.
  for (const event_type of ["transaction.paid", "transaction.updated"]) {
    const r = await handleBilling(hook(JSON.stringify({ event_type, data: oneOffTx(claim) })), ENV, o);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).ignored, event_type);
  }
  assert.equal(store.claims.size + store.subs.size, 0);
  assert.equal((await handleBilling(hook("null"), ENV, o)).status, 200, "a JSON null body is acknowledged, not a 500");
});

test("red-team 2026-11-26 (server.mjs): no signature is a refusal, real Paddle ids parse, defaults use seconds", async () => {
  // A missing-signature branch returning ok:true passed the suite: the old test
  // matched only the reason. Assert the whole result, and through the route.
  const raw = '{"event_type":"transaction.completed"}';
  const h1 = sign(raw).split(";")[1];
  for (const header of [null, "", `ts=${NOW}`, `ts=${NOW};h1=`, h1]) {
    assert.deepEqual(await verifyPaddleSignature(header, raw, SECRET, NOW), { ok: false, reason: "missing paddle-signature" }, String(header));
  }
  const store = memStore();
  const o = { store, catalogue: CAT, nowSec: NOW };
  const claim = newClaim();
  const body = JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(claim) });
  const unsigned = new Request("https://edge.test/billing/paddle", { method: "POST", body });
  const r401 = await handleBilling(unsigned, ENV, o);
  assert.equal(r401.status, 401, "a webhook with no Paddle-Signature header mints nothing");
  assert.deepEqual(await r401.json(), { error: "missing paddle-signature" });
  assert.equal(store.claims.size, 0);

  // The default clock is seconds, not milliseconds (callers in worker.mjs pass none).
  const nowS = Math.floor(Date.now() / 1000);
  const fresh = `ts=${nowS};h1=${createHmac("sha256", SECRET).update(`${nowS}:${raw}`).digest("hex")}`;
  assert.deepEqual(await verifyPaddleSignature(fresh, raw, SECRET), { ok: true, reason: "" });
  const dflt = licenceForTransaction(oneOffTx(newClaim()), CAT);
  assert.ok(Math.abs(dflt.claims.iat - nowS) < 60, "iat in seconds: " + dflt.claims.iat);

  // Real Paddle ids carry every digit; the fixtures above only 0 and 1.
  const realTxn = "txn_01h04vsc0qhwtsbsxh3422wjs4", realSub = "sub_01h8bx2m9q7r5t3w6y4z8c";
  const one = licenceForTransaction(oneOffTx(newClaim(), { id: realTxn }), CAT, NOW);
  assert.equal(one.claims.s, realTxn);
  const subbed = licenceForTransaction({ ...subTx(newClaim(), "2027-02-15T00:00:00Z", realTxn), subscription_id: realSub }, CAT, NOW);
  assert.equal(subbed.claims.s, realSub);
  assert.equal(subbed.subscription, realSub);
  // A subscription id that is a string but not Paddle's shape is not one.
  for (const bad of ["sub_", "sub_UPPERCASE0000", "sub_01abc'; DROP", "txn_01h04vsc0qhwtsbsxh"]) {
    assert.match(licenceForTransaction({ ...subTx(newClaim(), "2027-02-15T00:00:00Z"), subscription_id: bad }, CAT, NOW).skip, /without a subscription/, bad);
  }

  // A minted webhook answers {ok:true}; an ignored event's type is cut at 60 characters.
  const ok = await handleBilling(hook(body), ENV, o);
  assert.deepEqual(await ok.json(), { ok: true });
  const long = "x".repeat(100);
  assert.equal((await (await handleBilling(hook(JSON.stringify({ event_type: long })), ENV, o)).json()).ignored, long.slice(0, 60));
});

test("a lapsed subscription key renews from the Worker; a one-off key cannot ask", async () => {
  const store = memStore();
  const claim = newClaim();
  const o = { store, catalogue: CAT, nowSec: NOW };
  await handleBilling(hook(JSON.stringify({ event_type: "transaction.completed", data: subTx(claim, "2027-02-15T00:00:00Z") })), ENV, o);
  const key1 = (await (await handleBilling(new Request("https://edge.test/billing/claim?c=" + claim), ENV, o)).json()).key;
  const renew = (key) => handleBilling(new Request("https://edge.test/billing/renew", { method: "POST", body: JSON.stringify({ key }) }), ENV, o);
  assert.equal((await renew(key1)).status, 404, "no renewal yet");
  await handleBilling(hook(JSON.stringify({ event_type: "transaction.completed", data: subTx(null, "2027-03-15T00:00:00Z", "txn_01renewal00000000000") })), ENV, o);
  const key2 = (await (await renew(key1)).json()).key;
  assert.notEqual(key2, key1);
  // An old event arriving late does not roll the subscription back.
  await handleBilling(hook(JSON.stringify({ event_type: "transaction.completed", data: subTx(null, "2027-02-15T00:00:00Z", "txn_01late0000000000000") })), ENV, o);
  assert.equal((await (await renew(key1)).json()).key, key2);

  // The page's check: key1 lapsed, so it fetches key2 once.
  const cfg = { product: "wall-framing-takeoff", publicKey: PUB, edge: "https://edge.test" };
  const fetchVia = async (url, init) => handleBilling(new Request(url, init), ENV, o);
  let renewed = "";
  const lapsed = Date.parse("2027-02-25T00:00:00Z") / 1000;
  const v = await checkKey(key1, cfg, { fetch: fetchVia, now: lapsed, onRenewed: (k) => { renewed = k; } });
  assert.equal(v.valid, true);
  assert.equal(renewed, key2);

  const oneOff = await signLicence({ v: 1, p: "shed-designer", t: "one-off", s: "txn_y", iat: NOW }, PRIV);
  assert.equal((await renew(oneOff)).status, 400);
  assert.equal((await renew("nonsense")).status, 400);
});

test("fetchKey polls until the key lands, and stops on a hard error", async () => {
  let n = 0;
  const key = await signLicence({ v: 1, p: "shed-designer", t: "one-off", s: "txn_z", iat: NOW }, PRIV);
  const f = async () => (++n < 3 ? new Response("{}", { status: 404 }) : new Response(JSON.stringify({ key }), { status: 200 }));
  assert.equal(await fetchKey("c", { edge: "https://e.test", fetch: f, waitMs: 1 }), key);
  assert.equal(n, 3);
  assert.equal(await fetchKey("c", { edge: "https://e.test", fetch: async () => new Response("", { status: 500 }), waitMs: 1 }), null);
  assert.equal(await fetchKey("c", { edge: "https://e.test", fetch: async () => { throw new Error("offline"); }, tries: 2, waitMs: 1 }), null);
});

test("red-team 2026-11-25: a missing key never unlocks, the claim URL is exact, polls wait between tries", async () => {
  const [pre, body, sig] = (await signLicence({ v: 1, p: "shed-designer", t: "one-off", s: "txn_z", iat: NOW }, PRIV)).split(".");
  for (const publicKey of ["", undefined, "short", PUB + "x"]) {
    const v = await verifyLicence([pre, body, sig].join("."), { product: "shed-designer", publicKey });
    assert.deepEqual([v.valid, v.reason], [false, "licence check unavailable"], String(publicKey));
  }
  const urls = [];
  const f = async (u) => { urls.push(u); return new Response("{}", { status: 404 }); };
  const t0 = Date.now();
  assert.equal(await fetchKey("a+b/c", { edge: "https://e.test/", fetch: f, tries: 2, waitMs: 60 }), null);
  assert.ok(Date.now() - t0 >= 50, "waits between the two tries");
  assert.deepEqual(urls, ["https://e.test/billing/claim?c=a%2Bb%2Fc", "https://e.test/billing/claim?c=a%2Bb%2Fc"]);
  const live = { ...productConfig("shed-designer", CAT) };
  assert.equal(onSale({ ...live, product: "ab" }), true, "a two-letter slug is a slug");
  assert.equal(onSale({ ...live, product: "a" }), false);
  assert.equal(onSale({ ...live, clientToken: ["live", "2345678923"].join("_") }), true, "any digits in a client token");
  assert.equal(onSale(undefined), false);
});

test("dark until every public value is set and well formed", () => {
  const live = { ...productConfig("shed-designer", CAT) };
  assert.equal(onSale(live), true);
  for (const [k, bad] of [["priceId", ""], ["priceId", "price_123"], ["clientToken", "pdl_sk_secretkey123"], ["publicKey", "short"], ["edge", "http://e.test"], ["edge", "https://e.test/?k=1"], ["environment", "live"], ["product", "../x"]]) {
    assert.equal(onSale({ ...live, [k]: bad }), false, `${k}=${bad}`);
  }
  assert.equal(onSale(null), false);
  // A button for a dark pack stays hidden and gets no handler.
  const el = { hidden: true, addEventListener() { throw new Error("must not wire"); } };
  assert.equal(wireBuy(el, { ...live, priceId: "" }, { onKey() {} }), false);
  assert.equal(el.hidden, true);
});

test("the claim is stored before checkout opens, so a tab closed after paying can still collect its key", async () => {
  const live = { ...productConfig("shed-designer", CAT) };
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  let opened = null, handler = null;
  const Paddle = { Environment: { set() {} }, Initialize() {}, Checkout: { open: (o) => { opened = o; } } };
  const el = { hidden: true, tagName: "BUTTON", getAttribute() { return null; }, setAttribute() {}, addEventListener: (_n, f) => { handler = f; } };
  assert.equal(wireBuy(el, live, { onKey() {}, window: { Paddle }, storage }), true);
  await handler({ preventDefault() {} });
  assert.ok(opened, "checkout opened");
  // No checkout.completed event: the tab closed right after paying.
  assert.equal(storage.getItem("ms-billing-claim:shed-designer"), opened.customData.claim);
});

test("keygen.mjs never sends the signing key to the public site's Worker", () => {
  const src = fs.readFileSync(new URL("./keygen.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /LICENCE_SIGNING_KEY\s+\(in platform\/edge/);
});

test("the committed catalogue holds no secret, and is dark as committed or fully set", () => {
  const src = fs.readFileSync(new URL("./catalogue.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /pdl_(sk|apikey|ntfset)_|sk_live|-----BEGIN|apikey_/i, "only public values belong here");
  assert.ok(CATALOGUE.clientToken === "" || /^(live|test)_/.test(CATALOGUE.clientToken));
  assert.ok(CATALOGUE.publicKey === "" || /^[A-Za-z0-9_-]{43}$/.test(CATALOGUE.publicKey));
  for (const [slug, p] of Object.entries(CATALOGUE.products)) {
    assert.ok(["one-off", "subscription"].includes(p.billing), slug);
    assert.ok(p.priceId === "" || /^pri_/.test(p.priceId), slug);
    assert.ok(fs.existsSync(new URL(`../../ventures/${ventureDir(slug)}/`, import.meta.url)), `ventures/${ventureDir(slug)} exists`);
  }
  assert.equal(productForPrice("", CAT), null);
});

test("every venture's paddle.mjs and checkout.mjs match the catalogue (node platform/billing/sync.mjs)", () => {
  for (const { file, want } of plan()) assert.equal(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null, want, file);
});

// The sync's command line is what a run actually types after editing client.mjs or
// the catalogue. It ran untested: 6 of 6 seeded faults in it (a write that skips stale
// files, --check that always fails or never does, a wrong exit code) passed this suite
// (red-team 2026-11-26). This runs a copy in a scratch tree so the real ventures are
// never written.
test("sync.mjs on the command line: --check reports stale copies and writes nothing; a plain run writes them; both then agree", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "billing-sync-"));
  try {
    const bin = path.join(tmp, "platform", "billing");
    fs.mkdirSync(bin, { recursive: true });
    for (const f of ["sync.mjs", "catalogue.mjs", "client.mjs"]) fs.copyFileSync(new URL(`./${f}`, import.meta.url), path.join(bin, f));
    const slugs = Object.keys(CATALOGUE.products);
    for (const slug of slugs) fs.mkdirSync(path.join(tmp, "ventures", ventureDir(slug)), { recursive: true });
    const run = (...args) => spawnSync(process.execPath, [path.join(bin, "sync.mjs"), ...args], { cwd: tmp, encoding: "utf8" });
    const files = slugs.flatMap((s) => [`ventures/${ventureDir(s)}/paddle.mjs`, `ventures/${ventureDir(s)}/checkout.mjs`]);
    const client = fs.readFileSync(new URL("./client.mjs", import.meta.url), "utf8");

    let r = run("--check");
    assert.equal(r.status, 1, "--check on a stale tree fails");
    assert.match(r.stderr, /^out of date \(run node platform\/billing\/sync\.mjs\):\n {2}/);
    for (const f of files) assert.ok(r.stderr.includes("\n  " + f), f + " listed");
    for (const f of files) assert.equal(fs.existsSync(path.join(tmp, f)), false, "--check wrote " + f);

    r = run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "wrote:\n  " + files.join("\n  ") + "\n");
    for (const s of slugs) {
      assert.equal(fs.readFileSync(path.join(tmp, "ventures", ventureDir(s), "paddle.mjs"), "utf8"), client, s);
      assert.equal(fs.readFileSync(path.join(tmp, "ventures", ventureDir(s), "checkout.mjs"), "utf8"), checkoutSource(s), s);
    }

    r = run();
    assert.equal(r.status, 0);
    assert.equal(r.stdout, "nothing to write\n");
    r = run("--check");
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, "billing copies in sync\n");

    // One stale copy: --check names just that file, and the write mends just that file.
    fs.writeFileSync(path.join(tmp, files[0]), "// hand-edited\n");
    r = run("--check");
    assert.equal(r.status, 1);
    assert.equal(r.stderr, "out of date (run node platform/billing/sync.mjs):\n  " + files[0] + "\n");
    r = run();
    assert.equal(r.stdout, "wrote:\n  " + files[0] + "\n");
    assert.equal(fs.readFileSync(path.join(tmp, files[0]), "utf8"), client);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// plan() covers only catalogue products, so a pack dropped from the catalogue (or a copy
// pasted by hand into another venture) would keep a paddle.mjs no check compares with
// client.mjs and a checkout.mjs with stale prices.
test("only catalogue products carry a paddle.mjs or checkout.mjs", () => {
  const ventures = new URL("../../ventures/", import.meta.url);
  const stray = [];
  for (const d of fs.readdirSync(ventures, { withFileTypes: true })) {
    if (!d.isDirectory() || Object.keys(CATALOGUE.products).some((s) => ventureDir(s) === d.name)) continue;
    for (const f of ["paddle.mjs", "checkout.mjs"]) {
      if (fs.existsSync(new URL(`${d.name}/${f}`, ventures))) stray.push(`ventures/${d.name}/${f}`);
    }
  }
  assert.deepEqual(stray, [], "add the product to platform/billing/catalogue.mjs, or delete the copy");
});

test("ventureDir: a product's page directory is its slug unless the catalogue names a nested one", () => {
  assert.equal(ventureDir("shed-designer"), "shed-designer");
  assert.equal(ventureDir("residential-takeoff"), "residential-takeoff/apps/wall-framing-takeoff");
  assert.throws(() => ventureDir("nope"), /not in the catalogue/);
  // A dir that climbs out of ventures/ (or is absolute) would let the sync write anywhere.
  for (const dir of ["../platform", "/etc", "a/../../b", "a//b", "A", ""]) {
    const cat = { ...CATALOGUE, products: { x: { name: "x", billing: "one-off", priceId: "", dir } } };
    if (dir === "") assert.equal(ventureDir("x", /** @type {any} */ (cat)), "x");
    else assert.throws(() => ventureDir("x", /** @type {any} */ (cat)), /bad venture dir/, dir);
  }
  // The paid edition sells a one-off Job report under its own product, never the free tool's pack.
  assert.equal(CATALOGUE.products["residential-takeoff"].billing, "one-off");
  assert.notEqual(ventureDir("residential-takeoff"), ventureDir("wall-framing-takeoff"));
});

test("the billing store runs against its real schema (node:sqlite standing in for D1)", async (t) => {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import("node:sqlite")); } catch { t.skip("node:sqlite not available"); return; }
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  // The slice of D1's API the store uses, with ?N placeholders as D1 takes them.
  const d1 = { prepare(sql) { return { bind(...a) { const s = db.prepare(sql); return { run: async () => s.run(...a), first: async () => s.get(...a) ?? null }; } }; } };
  const store = d1Store(d1);
  await store.putClaim("h1", "key-a", "shed-designer");
  await store.putClaim("h1", "key-b", "shed-designer");
  assert.equal(await store.getClaim("h1"), "key-a", "first key kept on a webhook retry");
  assert.equal(await store.getClaim("h2"), null);
  await store.putSub("sub_1", "k1", 100);
  await store.putSub("sub_1", "k2", 200);
  await store.putSub("sub_1", "k0", 50);
  assert.deepEqual(await store.getSub("sub_1"), { key: "k2", exp: 200 });
  assert.equal(await store.getSub("sub_2"), null);
});

test("the billing Worker: 503 until its secrets are set, CORS on reads, preflight allows the renew POST", async () => {
  const env = { DB: null, ALLOWED_ORIGIN: "https://marisstella.app" };
  const hookRes = await worker.fetch(new Request("https://b.test/billing/paddle", { method: "POST", body: "{}" }), env);
  assert.equal(hookRes.status, 503);
  const bad = await worker.fetch(new Request("https://b.test/billing/claim?c=nope", { headers: { origin: "https://marisstella.app" } }), env);
  assert.equal(bad.status, 400);
  assert.equal(bad.headers.get("access-control-allow-origin"), "https://marisstella.app");
  const pre = await worker.fetch(new Request("https://b.test/billing/renew", { method: "OPTIONS", headers: { origin: "https://marisstella.app" } }), env);
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  assert.equal((await worker.fetch(new Request("https://b.test/"), env)).status, 404);
});

test("the billing Worker reflects only an allowed origin, and a store failure is a bare 500 with CORS", async () => {
  const env = { DB: null, ALLOWED_ORIGIN: "https://marisstella.app, https://www.marisstella.app" };
  const claim = (origin) => worker.fetch(new Request("https://b.test/billing/claim?c=nope", { headers: origin ? { origin } : {} }), env);
  const acao = async (origin) => (await claim(origin)).headers.get("access-control-allow-origin");
  assert.equal(await acao("https://www.marisstella.app"), "https://www.marisstella.app", "the second allowed origin is reflected");
  assert.equal(await acao("https://evil.example"), "https://marisstella.app", "an unknown origin gets the first allowed one, never its own");
  assert.equal(await acao(""), "https://marisstella.app");
  assert.equal((await claim("https://evil.example")).headers.get("vary"), "origin");
  // DB null: the store throws inside handleBilling; the Worker must not leak the error.
  const res = await worker.fetch(new Request("https://b.test/billing/claim?c=" + "A".repeat(22), { headers: { origin: "https://marisstella.app" } }), env);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: "internal" });
  assert.equal(res.headers.get("access-control-allow-origin"), "https://marisstella.app");
});

test("productConfig names the missing product in its error", () => {
  assert.throws(() => productConfig("no-such-tool", CAT), /^Error: not in the catalogue: no-such-tool$/);
});

test("the billing secrets stay out of the public site: the edge Worker does not mount /billing and nothing in Actions deploys this Worker", () => {
  const edge = fs.readFileSync(new URL("../edge/worker.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(edge, /\/billing\/|\.\.\/billing|PADDLE_WEBHOOK_SECRET|LICENCE_SIGNING_KEY/);
  const wf = new URL("../../.github/workflows/", import.meta.url);
  for (const f of fs.readdirSync(wf)) {
    assert.doesNotMatch(fs.readFileSync(new URL(f, wf), "utf8"), /platform\/billing\/worker|LICENCE_SIGNING_KEY|PADDLE_WEBHOOK_SECRET/, f);
  }
  assert.equal(fs.existsSync(new URL("./wrangler.toml", import.meta.url)), false, "only the example template lives here");
});

test("red-team 2026-11-28 (server.mjs): every h1 character is compared, the transaction id is Paddle's shape, both secrets are needed", async () => {
  const raw = JSON.stringify({ event_type: "transaction.completed", data: { id: "txn_x" } });
  const good = sign(raw);
  const [ts, h1] = [good.split(";")[0], good.split("h1=")[1]];
  // A signature wrong only in its first (or last) character is still a forgery.
  for (const forged of [(h1[0] === "0" ? "1" : "0") + h1.slice(1), h1.slice(0, -1) + (h1.at(-1) === "0" ? "1" : "0")]) {
    assert.deepEqual(await verifyPaddleSignature(`${ts};h1=${forged}`, raw, SECRET, NOW), { ok: false, reason: "signature mismatch" });
  }
  // A string id that is not txn_<lowercase alnum> never becomes the key's transaction.
  for (const bad of ["", "txn_", "txn_UPPERCASE00000", "evil", "txn_01abc'; DROP TABLE"]) {
    assert.equal(licenceForTransaction(oneOffTx(newClaim(), { id: bad }), CAT, NOW).skip, "no transaction id", JSON.stringify(bad));
  }
  // Half-configured is unconfigured: 503, nothing signed, nothing stored.
  const store = memStore();
  const body = JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(newClaim()) });
  for (const env of [{ PADDLE_WEBHOOK_SECRET: SECRET }, { LICENCE_SIGNING_KEY: PRIV }]) {
    assert.equal((await handleBilling(hook(body), env, { store, catalogue: CAT, nowSec: NOW })).status, 503, Object.keys(env)[0]);
  }
  assert.equal(store.claims.size + store.subs.size, 0);
});

test("red-team 2026-12-03 (server.mjs): the claim answers 200 the page accepts, routes match method and path, sub ids at the bound", async () => {
  // A 201 on /billing/claim, `&&` turned to `||` on the renew route, and a
  // tighter subscription-id bound each passed the suite before these lines.
  const store = memStore();
  const o = { store, catalogue: CAT, nowSec: NOW };
  const claim = newClaim();
  await handleBilling(hook(JSON.stringify({ event_type: "transaction.completed", data: oneOffTx(claim) })), ENV, o);
  // The browser's own poller (client.mjs fetchKey) only takes a 200: any other 2xx is a lost sale.
  const fetchVia = async (url, init) => handleBilling(new Request(url, init), ENV, o);
  const key = await fetchKey(claim, { edge: "https://edge.test/", fetch: fetchVia, tries: 1, waitMs: 0 });
  assert.equal((await verifyLicence(key, { product: "shed-designer", publicKey: PUB })).valid, true);

  // The renew route needs both POST and its own path.
  const body = JSON.stringify({ key: "nonsense" });
  assert.equal((await handleBilling(new Request("https://edge.test/billing/renew"), ENV, o)).status, 404, "GET /billing/renew");
  assert.equal((await handleBilling(new Request("https://edge.test/billing/other", { method: "POST", body }), ENV, o)).status, 404, "POST to another path");

  // Paddle ids are sub_ plus 10 to 40 lowercase characters; the bound itself is accepted.
  const at = (id) => licenceForTransaction({ ...subTx(newClaim(), "2027-02-15T00:00:00Z"), subscription_id: id }, CAT, NOW);
  assert.equal(at("sub_0123456789").subscription, "sub_0123456789");
  assert.match(at("sub_012345678").skip, /without a subscription/);
  assert.equal(at("sub_" + "a".repeat(40)).subscription, "sub_" + "a".repeat(40));
  assert.match(at("sub_" + "a".repeat(41)).skip, /without a subscription/);
});
