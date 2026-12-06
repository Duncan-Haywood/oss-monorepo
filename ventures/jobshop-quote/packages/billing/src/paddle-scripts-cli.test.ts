// The deploy-time CLIs in scripts/ that every billing copy ships: their argument parsing and exit
// codes (0 ok, 1 Paddle refused, 2 bad arguments or an unusable key). The red-team run of
// 2026-11-28 seeded 8 faults into paddle-checkout-page.ts and none was caught: no test ran it.
// Paddle is never reached: test/cli-harness.ts preloads a fetch stub that answers by path.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { catalogStub, run, SCRIPTS, SDBX, stub } from "../test/cli-harness.ts";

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

  // Red-team run of 2026-12-05: of 8 faults seeded into scripts/paddle-catalog.ts only the usage
  // check caught one. Flag parsing, the exit codes and the plan/apply messages had no test, so a
  // deploy step that syncs the catalog could pass with nothing applied, or fail on a good key.
  const dir = mkdtempSync(join(tmpdir(), "paddle-catalog-cli-"));
  const catalogFile = join(dir, "paddle-catalog.json");
  writeFileSync(
    catalogFile,
    JSON.stringify({
      app: "cliapp",
      productName: "CLI App",
      currency: "USD",
      taxCategory: "saas",
      plans: [
        {
          key: "solo",
          name: "Solo",
          description: "One user.",
          monthlyCents: 900,
          annualCents: 9000,
        },
      ],
    }),
  );

  it("paddle-catalog: 2 for a key Paddle rejects (401), 1 for a key refused a catalog call", () => {
    const rejected = run(
      ["--catalog", catalogFile],
      { BILLING_API_KEY: SDBX },
      stub(401, 401),
      CATALOG,
    );
    assert.equal(rejected.code, 2, `${rejected.out}\n${rejected.err}`);
    assert.match(rejected.err, /BILLING_API_KEY cannot be used/);
    const refused = run(
      ["--catalog", catalogFile],
      { BILLING_API_KEY: SDBX },
      stub(200, 403),
      CATALOG,
    );
    assert.equal(refused.code, 1, `${refused.out}\n${refused.err}`);
    assert.match(refused.err, /may not make every catalog call/);
    for (const r of [rejected, refused]) assert.ok(!r.out.includes(SDBX) && !r.err.includes(SDBX));
  });

  it("paddle-catalog plan only: exits 0, says changes are planned, writes no ids it lacks", () => {
    const out = join(dir, "plan-ids.json");
    const r = run(
      ["--price-ids-out", out, "--catalog", catalogFile],
      { BILLING_API_KEY: SDBX },
      catalogStub(),
      CATALOG,
    );
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.match(r.out, /plan only/);
    assert.match(r.out, /change\(s\) planned; run with --apply/);
    assert.doesNotMatch(r.out, /already matches/);
    assert.match(r.out, /price ids: 0 found, missing/);
    assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), {});
  });

  it("paddle-catalog --apply: creates the catalog, exits 0 and writes every price id", () => {
    const out = join(dir, "apply-ids.json");
    const r = run(
      ["--catalog", catalogFile, "--apply", "--price-ids-out", out],
      { BILLING_API_KEY: SDBX },
      catalogStub(),
      CATALOG,
    );
    assert.equal(r.code, 0, `${r.out}\n${r.err}`);
    assert.match(r.out, /applying/);
    assert.doesNotMatch(r.out, /already matches|planned; run with --apply/);
    assert.match(r.out, /price ids: 2 found$/m);
    const ids = JSON.parse(readFileSync(out, "utf8")) as Record<string, string>;
    assert.deepEqual(Object.keys(ids).sort(), ["solo", "solo:annual"]);
    assert.ok(!r.out.includes(SDBX) && !r.err.includes(SDBX));
  });

  it("paddle-catalog --apply: exits 1 when price ids are still missing afterwards", () => {
    const r = run(
      ["--catalog", catalogFile, "--apply"],
      { BILLING_API_KEY: SDBX },
      catalogStub({ dropPriceTags: true }),
      CATALOG,
    );
    assert.equal(r.code, 1, `${r.out}\n${r.err}`);
    assert.match(r.err, /price ids are still missing/);
  });
});

// Every deploy-time script gets run by a test that spawns it, not only imported: the 2026-11-28 and
// 2026-12-05 red-team runs each found a script whose CLI no test ran. A new script in scripts/
// fails here until some src/*.test.ts spawns it via join(SCRIPTS, "<name>").
describe("scripts/ CLI coverage", () => {
  it("names every script in a test that runs it", () => {
    const tests = readdirSync(join(SCRIPTS, "..", "src"))
      .filter((f: string) => f.endsWith(".test.ts"))
      .map((f: string) => readFileSync(join(SCRIPTS, "..", "src", f), "utf8"))
      .join("\n");
    const scripts = readdirSync(SCRIPTS).filter((f: string) => f.endsWith(".ts"));
    assert.ok(scripts.length > 0);
    const untested = scripts.filter(
      // paddle-checkout-page.ts is the harness default (SCRIPT), run by the first describe above.
      (f: string) => f !== "paddle-checkout-page.ts" && !tests.includes(`join(SCRIPTS, "${f}")`),
    );
    assert.deepEqual(untested, [], "scripts no CLI test spawns");
  });
});
