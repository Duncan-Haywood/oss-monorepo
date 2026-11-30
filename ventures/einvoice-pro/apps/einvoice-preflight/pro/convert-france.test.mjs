// The convert screen under the France profile (2026-11-30, port-generate-creator): a plain French
// PDF invoice read with profile=france, completed with the BR-FR fields the screen shows (billing
// mode, SIRENs, the coded PMD/PMT/AAB notes pre-filled by withProfileDefaults) and built as Factur-X,
// which the server's own check then passes. Proprietary (see ../LICENSE, part 2).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { createProHandler } from "./server.mjs";
import { MemoryStore } from "./store.mjs";
import { draftForBuild, setPath, withProfileDefaults } from "./web/workspace-lib.mjs";

const now = () => new Date("2026-11-30T10:00:00Z");
const servers = [];
after(() => {
  for (const s of servers) s.close();
});

async function setup() {
  const server = createServer(createProHandler({ store: new MemoryStore({ now }), env: { ADMIN_TOKEN: "t" }, now }));
  servers.push(server);
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const acct = await (await fetch(`${base}/v1/admin/accounts`, { method: "POST", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: JSON.stringify({ name: "Cabinet Exemple" }) })).json();
  return { base, auth: { authorization: `Bearer ${acct.apiKey}`, "content-type": "application/json" } };
}

test("a French PDF becomes a France-profile Factur-X once the BR-FR fields are filled in", async () => {
  const { base, auth } = await setup();
  const pdf = new Uint8Array(readFileSync(new URL("./testdata/facture-fr.pdf", import.meta.url)));
  const read = await (await fetch(`${base}/v1/convert?profile=france`, { method: "POST", headers: { authorization: auth.authorization }, body: pdf })).json();
  assert.equal(read.profile, "france");
  assert.equal(read.readable, true);
  // The reader names what France still needs: the billing mode and the seller's SIREN.
  const missing = (read.missing ?? []).map((m) => m.path);
  assert.ok(missing.includes("billing_mode"), JSON.stringify(missing));
  assert.ok(missing.includes("seller.legal_id"), JSON.stringify(missing));

  let draft = withProfileDefaults(read.draft, "france");
  assert.match(draft.note_PMT, /40 euros/);
  for (const [path, value] of [
    ["billing_mode", "M1"],
    ["seller.legal_id", "900000001"],
    ["buyer.legal_id", "987654324"],
    ["seller.endpoint", { scheme: "0225", id: "900000001" }],
    ["buyer.endpoint", { scheme: "0225", id: "987654324" }],
  ]) draft = setPath(draft, path, value);
  const post = (body) => fetch(`${base}/v1/convert/build?lang=fr`, { method: "POST", headers: auth, body: JSON.stringify(body) });

  const built = await (await post({ draft: draftForBuild(draft, "france"), format: "facturx", profile: "france" })).json();
  assert.equal(built.ok, true, JSON.stringify(built.errors));
  assert.equal(built.profile, "france");
  assert.equal(built.check.status, "pass", JSON.stringify(built.check.findings));

  // Without the pre-filled notes the creator refuses the draft and says which note (BR-FR-05).
  const bare = await (await post({ draft: draftForBuild({ ...draft, note_PMT: "" }, "france"), format: "cii", profile: "france" })).json();
  assert.equal(bare.ok, false);
  assert.ok(bare.errors.some((e) => e.path === "notes" && /PMT \(BR-FR-05\)/.test(e.message)), JSON.stringify(bare.errors));
});

test("convert endpoints still refuse a profile they cannot build", async () => {
  const { base, auth } = await setup();
  const res = await fetch(`${base}/v1/convert/build`, { method: "POST", headers: auth, body: JSON.stringify({ draft: {}, format: "cii", profile: "hr" }) });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error.message ?? "", /france/);
});
