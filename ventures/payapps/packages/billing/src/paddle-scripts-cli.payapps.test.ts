// payapps-only: scripts/paddle-webhook.ts ships in this copy of the billing package alone (the
// other products' copies have no webhook script), so its CLI cases live here, not in the shared
// paddle-scripts-cli.test.ts.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { run, SCRIPTS, SDBX, stub } from "../test/cli-harness.ts";

describe("paddle-webhook CLI", () => {
  const WEBHOOK = join(SCRIPTS, "paddle-webhook.ts");
  const url = "https://payapps.example.test";

  it("paddle-webhook exits 2 with the usage line unless --active is exactly true or false", () => {
    for (const active of [[], ["--active", "yes"], ["--active"]]) {
      const r = run(["--app", "payapps", "--app-url", url, ...active], {}, undefined, WEBHOOK);
      assert.equal(r.code, 2, r.err);
      assert.match(r.err, /^usage: paddle-webhook\.ts/m);
    }
    const ok = run(
      ["--active", "false", "--app-url", url, "--app", "payapps"],
      {},
      undefined,
      WEBHOOK,
    );
    assert.equal(ok.code, 2, ok.err);
    assert.match(ok.err, /BILLING_API_KEY cannot be used/);
  });

  it("paddle-webhook stops at exit 2 on a key Paddle answers 401, and never prints the key", () => {
    const r = run(
      ["--app", "payapps", "--app-url", url, "--active", "false"],
      { BILLING_API_KEY: SDBX },
      stub(401, 500),
      WEBHOOK,
    );
    assert.equal(r.code, 2, r.err);
    assert.ok(!r.out.includes(SDBX) && !r.err.includes(SDBX));
  });

  // Red-team run of 2026-12-04: four mutants escaped because no case got past the key check. This
  // stub answers the key probe and the notification-settings calls: no destination exists, and a
  // POST echoes its body back as the new destination, with a made-up signing secret.
  const SECRET = ["pdl", "ntfset", "01hzzzzzzzzzzzzzzzzzzzzzzz", "stubSECRETpart"].join("_");
  const paddle = `data:text/javascript,${encodeURIComponent(`globalThis.fetch = async (input, init) => {
    const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
    const method = (init && init.method) || "GET";
    const json = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { "content-type": "application/json" } });
    if (path === "/products") return json(200, { data: [] });
    if (path === "/notification-settings" && method === "GET") return json(200, { data: [], meta: {} });
    if (path === "/notification-settings" && method === "POST")
      return json(201, { data: { ...JSON.parse(init.body), id: "ntfset_stub1", type: "url",
        endpoint_secret_key: ${JSON.stringify(SECRET)} } });
    return json(500, { error: { code: "stub" } });
  };`)}`;
  const base = ["--app", "payapps", "--app-url", url];

  it("paddle-webhook accepts a one-letter app id (the id pattern allows 1 to 32 characters)", () => {
    const r = run(["--app", "a", "--app-url", url, "--active", "false"], {}, undefined, WEBHOOK);
    assert.equal(r.code, 2, r.err);
    assert.doesNotMatch(r.err, /usage:/);
    assert.match(r.err, /BILLING_API_KEY cannot be used/);
  });

  it("paddle-webhook --apply creates the destination with the --active asked for", () => {
    for (const active of ["false", "true"]) {
      const r = run(
        [...base, "--active", active, "--apply"],
        { BILLING_API_KEY: SDBX },
        paddle,
        WEBHOOK,
      );
      // No --secret-out: exit 0 and nothing written (the secret alone must not make it write).
      assert.equal(r.code, 0, `${r.out}\n${r.err}`);
      assert.match(r.out, /applying/);
      const want = active === "true" ? "(active)" : "(inactive)";
      assert.ok(r.out.includes(`ntfset_stub1 -> ${url}/`) && r.out.includes(want), r.out);
      assert.doesNotMatch(r.out, /written/);
      assert.ok(!`${r.out}${r.err}`.includes(SECRET), "the secret is never printed");
    }
  });

  it("paddle-webhook writes the secret only to --secret-out, mode 0600; a plan writes nothing", () => {
    const dir = mkdtempSync(join(tmpdir(), "paddle-webhook-"));
    try {
      const file = join(dir, "secret.json");
      const plan = run(
        [...base, "--active", "false", "--secret-out", file],
        { BILLING_API_KEY: SDBX },
        paddle,
        WEBHOOK,
      );
      assert.equal(plan.code, 0, plan.err);
      assert.match(plan.out, /plan only[\s\S]*nothing written/);
      assert.throws(() => statSync(file));
      const r = run(
        [...base, "--active", "false", "--apply", "--secret-out", file],
        { BILLING_API_KEY: SDBX },
        paddle,
        WEBHOOK,
      );
      assert.equal(r.code, 0, r.err);
      assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { BILLING_WEBHOOK_SECRET: SECRET });
      assert.equal(statSync(file).mode & 0o777, 0o600);
      assert.ok(!`${r.out}${r.err}`.includes(SECRET));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Red-team run of 2026-12-04 (real defect): `--secret-out --apply` read "--apply" as the file name
  // and wrote the signing secret to ./--apply, in whatever directory the deploy ran from (often the
  // repository root, where it can be committed). A flag with no value is now a usage error.
  it("paddle-webhook exits 2 when a flag's value is missing or is another flag", () => {
    const dir = mkdtempSync(join(tmpdir(), "paddle-webhook-"));
    try {
      for (const args of [
        [...base, "--active", "false", "--secret-out", "--apply"],
        [...base, "--active", "false", "--apply", "--secret-out"],
        ["--app", "--app-url", url, "--active", "false"],
      ]) {
        const r = spawnSync(process.execPath, ["--import", paddle, WEBHOOK, ...args], {
          cwd: dir,
          encoding: "utf8",
          env: { PATH: process.env.PATH ?? "", BILLING_API_KEY: SDBX },
        });
        assert.equal(r.status, 2, `${JSON.stringify(args)}: ${r.stdout}\n${r.stderr}`);
        assert.match(r.stderr, /^usage: paddle-webhook\.ts/m);
        assert.deepEqual(readdirSync(dir), [], "nothing written");
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
