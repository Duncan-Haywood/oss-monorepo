// scripts/paddle-webhook.ts ships only in the copies that take Paddle webhooks (payapps and
// jobshop-quote), so its CLI cases live here, not in paddle-scripts-cli.test.ts, which every copy
// owes. Copies that carry the script carry this file byte-identical (check_billing_copies.py).
import assert from "node:assert/strict";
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

  // Red-team run of 2026-12-04: a 33-character id and the digits 2-9 escaped, so the --app check could
  // refuse a real product's id, or pass one too long for the destination description, unnoticed.
  it("paddle-webhook takes app ids of up to 32 lowercase letters, digits and hyphens", () => {
    for (const app of ["app-0123456789", `a${"b".repeat(31)}`]) {
      const r = run(["--app", app, "--app-url", url, "--active", "false"], {}, undefined, WEBHOOK);
      assert.equal(r.code, 2, r.err);
      assert.doesNotMatch(r.err, /usage:/, app);
      assert.match(r.err, /BILLING_API_KEY cannot be used/, app);
    }
    for (const app of [`a${"b".repeat(32)}`, "9app", "App"]) {
      const r = run(["--app", app, "--app-url", url, "--active", "false"], {}, undefined, WEBHOOK);
      assert.equal(r.code, 2, r.err);
      assert.match(r.err, /^usage: paddle-webhook\.ts/m, app);
    }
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
});
