// The deploy-time CLIs in scripts/ that every billing copy ships: their argument parsing and exit
// codes (0 ok, 1 Paddle refused, 2 bad arguments or an unusable key). The red-team run of
// 2026-11-28 seeded 8 faults into paddle-checkout-page.ts and none was caught: no test ran it.
// Paddle is never reached: test/cli-harness.ts preloads a fetch stub that answers by path.
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { run, SCRIPTS, SDBX, stub } from "../test/cli-harness.ts";

describe("paddle-checkout-page CLI", () => {
  it("exits 2 with the usage line when --app or --app-url is missing or bad", () => {
    for (const args of [
      [],
      ["--app", "payapps"],
      ["--app-url", "https://payapps.example.test"],
      ["--app", "Bad App", "--app-url", "https://payapps.example.test"],
    ]) {
      const r = run(args);
      assert.equal(r.code, 2, `args ${JSON.stringify(args)}: ${r.err}`);
      assert.match(r.err, /^usage: paddle-checkout-page\.ts/m, JSON.stringify(args));
    }
  });

  it("reads each flag's own value, in any order", () => {
    // Valid --app and --app-url get past the usage check to the key check (no key set).
    for (const args of [
      ["--app", "payapps", "--app-url", "https://payapps.example.test"],
      ["--app-url", "https://payapps.example.test", "--apply", "--app", "payapps"],
    ]) {
      const r = run(args);
      assert.equal(r.code, 2, r.err);
      assert.doesNotMatch(r.err, /usage:/);
      assert.match(r.err, /BILLING_API_KEY cannot be used/);
    }
  });

  it("exits 2 with the usage line when --token-out has no value or is followed by another flag", () => {
    // Red-team run of 2026-12-04: `--token-out --apply` read "--apply" as the file name.
    for (const args of [
      ["--app", "payapps", "--app-url", "https://payapps.example.test", "--token-out", "--apply"],
      ["--app", "payapps", "--app-url", "https://payapps.example.test", "--token-out"],
    ]) {
      const r = run(args, { BILLING_API_KEY: SDBX }, stub(200, 200));
      assert.equal(r.code, 2, `${JSON.stringify(args)}: ${r.err}`);
      assert.match(r.err, /^usage: paddle-checkout-page\.ts/m);
    }
  });

  it("exits 2 on an app URL the pay page cannot be built from", () => {
    const r = run(["--app", "payapps", "--app-url", "not a url"]);
    assert.equal(r.code, 2, r.err);
    assert.doesNotMatch(r.err, /usage:|BILLING_API_KEY/);
  });

  it("exits 2 when Paddle rejects a well-shaped key (401), before any token call", () => {
    const r = run(
      ["--app", "payapps", "--app-url", "https://payapps.example.test"],
      { BILLING_API_KEY: SDBX },
      stub(401, 500),
    );
    assert.equal(r.code, 2, r.err);
    assert.match(r.err, /BILLING_API_KEY cannot be used/);
  });

  it("exits 1 when the key is accepted but Paddle refuses the client-token calls", () => {
    const r = run(
      ["--app", "payapps", "--app-url", "https://payapps.example.test"],
      { BILLING_API_KEY: SDBX },
      stub(200, 403),
    );
    assert.equal(r.code, 1, `${r.out}\n${r.err}`);
    assert.doesNotMatch(r.err, /BILLING_API_KEY cannot be used|usage:/);
    assert.ok(!r.out.includes(SDBX) && !r.err.includes(SDBX), "the key is never printed");
  });
});

describe("paddle-catalog and paddle-key-check CLIs", () => {
  const CATALOG = join(SCRIPTS, "paddle-catalog.ts");
  const KEYCHECK = join(SCRIPTS, "paddle-key-check.ts");

  it("paddle-catalog exits 2 with the usage line without --catalog", () => {
    const r = run([], {}, undefined, CATALOG);
    assert.equal(r.code, 2, r.err);
    assert.match(r.err, /^usage: paddle-catalog\.ts/m);
    // A flag's value that is another flag is no value (red-team run of 2026-12-04).
    for (const args of [
      ["--catalog", "--apply"],
      ["--catalog", "c.json", "--price-ids-out", "--apply"],
    ]) {
      const bad = run(args, {}, undefined, CATALOG);
      assert.equal(bad.code, 2, bad.err);
      assert.match(bad.err, /^usage: paddle-catalog\.ts/m);
    }
  });

  it("paddle-key-check: 2 for no key or a rejected key, 1 when a probed call is refused", () => {
    assert.equal(run([], {}, undefined, KEYCHECK).code, 2);
    assert.equal(run([], { BILLING_API_KEY: SDBX }, stub(401, 401), KEYCHECK).code, 2);
    const refused = run(
      ["--label", "PAYAPPS_KEY"],
      { BILLING_API_KEY: SDBX },
      stub(200, 403),
      KEYCHECK,
    );
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, /PAYAPPS_KEY/);
    assert.ok(!refused.out.includes(SDBX) && !refused.err.includes(SDBX));
  });

  // Red-team run of 2026-11-30: an exit of 1 on a key Paddle accepts for every call escaped, so a
  // deploy step gated on this check could refuse every good key unnoticed.
  it("paddle-key-check: 0 when Paddle allows every probed call, with or without --reads-only", () => {
    for (const args of [[], ["--reads-only"]]) {
      const ok = run(args, { BILLING_API_KEY: SDBX }, stub(200, 200), KEYCHECK);
      assert.equal(ok.code, 0, `${JSON.stringify(args)}: ${ok.out}\n${ok.err}`);
      assert.ok(!ok.out.includes(SDBX) && !ok.err.includes(SDBX));
    }
  });
});
