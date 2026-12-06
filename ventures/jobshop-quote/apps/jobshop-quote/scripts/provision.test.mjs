// node --test scripts/provision.test.mjs (jobshop-quote-ci runs it). Pure parts of the deploy provisioning.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  ALREADY_EXISTS,
  d1IdFrom,
  deployConfigFor,
  parseArgs,
  parseJson,
  provision,
  R2_NOT_ENABLED,
  RESOURCES,
  r2Unavailable,
  wrangler,
} from "./provision.mjs";

// The shape the Cloudflare Vite plugin writes to dist/jobshop_quote/wrangler.json (trimmed).
const build = {
  name: "jobshop-quote",
  topLevelName: "jobshop-quote",
  main: "index.js",
  triggers: { crons: ["17 11 * * *"] },
  send_email: [{ name: "EMAIL" }],
  ai: { binding: "AI" },
  ratelimits: [{ name: "LLM_LIMITER", namespace_id: "1201", simple: { limit: 30, period: 60 } }],
  d1_databases: [
    {
      binding: "DB",
      database_name: "jobshop-quote",
      migrations_dir: "../../migrations",
      preview_database_id: "x",
    },
  ],
  r2_buckets: [{ binding: "FILES", bucket_name: "jobshop-quote-files" }],
  vars: {
    APP_ENV: "development",
    APP_URL: "http://localhost:5173",
    LLM_MODEL: "claude-haiku-5-5",
    FAKE_EXTERNALS: "true",
    BILLING_PROVIDER: "none",
  },
};

test("deploy config: D1 id, R2 bucket, workers.dev, other bindings kept", () => {
  const cfg = deployConfigFor(build, { d1Id: "abc-123" });
  assert.equal(cfg.name, RESOURCES.worker);
  assert.deepEqual(cfg.d1_databases, [
    {
      binding: "DB",
      database_name: "jobshop-quote",
      migrations_dir: "../../migrations",
      database_id: "abc-123",
    },
  ]);
  assert.deepEqual(cfg.r2_buckets, [{ binding: "FILES", bucket_name: "jobshop-quote-files" }]);
  assert.equal(cfg.workers_dev, true);
  assert.equal(cfg.routes, undefined);
  assert.deepEqual(cfg.ai, { binding: "AI" }, "Workers AI (drawing text) survives");
  assert.deepEqual(cfg.triggers, { crons: ["17 11 * * *"] }, "the quote expiry cron survives");
  assert.equal(cfg.ratelimits.length, 1);
  assert.equal(cfg.vars.LLM_MODEL, "claude-haiku-5-5");
  assert.equal(cfg.vars.FAKE_EXTERNALS, undefined, "the offline demo flag never reaches a deploy");
  assert.equal(build.vars.FAKE_EXTERNALS, "true", "the build output is not mutated");
});

test("deploy config: custom domain turns workers.dev off; no id leaves it to wrangler", () => {
  const cfg = deployConfigFor(build, { domain: "quote.example.org" });
  assert.deepEqual(cfg.routes, [{ pattern: "quote.example.org", custom_domain: true }]);
  assert.equal(cfg.workers_dev, false);
  assert.equal(cfg.d1_databases[0].database_id, undefined);
  assert.equal(cfg.d1_databases[0].preview_database_id, undefined);
});

test("resource names match wrangler.jsonc", () => {
  const src = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.match(src, new RegExp(`"name": "${RESOURCES.worker}"`));
  assert.match(src, new RegExp(`"database_name": "${RESOURCES.d1}"`));
  assert.match(src, new RegExp(`"bucket_name": "${RESOURCES.r2}"`));
});

test("args: domain must be a bare hostname", () => {
  assert.equal(parseArgs(["--domain", "Quote.Example.org "]).domain, "quote.example.org");
  assert.throws(() => parseArgs(["--domain", "https://quote.example.org/"]), /bare hostname/);
  assert.throws(() => parseArgs(["--nope"]), /unknown argument/);
  // A trailing flag with no value is an error, not undefined (check_trailing_flag_value.py).
  assert.throws(() => parseArgs(["--domain"]), /--domain needs a value/);
  assert.throws(() => parseArgs(["--write-config", "--dry-run"]), /--write-config needs a value/);
});

test("wrangler output parsing", () => {
  const list = parseJson(
    '▲ [WARNING] something\n[note] also a log line\n[{"uuid":"u-1","name":"jobshop-quote"},{"uuid":"u-2","name":"other"}]',
  );
  assert.equal(d1IdFrom(list, "jobshop-quote"), "u-1");
  assert.equal(d1IdFrom(list, "missing"), "");
  assert.ok(ALREADY_EXISTS.test("The bucket you tried to create already exists [code: 10004]"));
  assert.ok(
    R2_NOT_ENABLED.test("Please enable R2 through the Cloudflare Dashboard. [code: 10042]"),
  );
});

test("r2Unavailable: R2 off or refused deploys without the bucket, anything else fails", () => {
  assert.equal(
    r2Unavailable("Please enable R2 through the Cloudflare Dashboard. [code: 10042]"),
    "not-enabled",
  );
  // PayApps' first oss-monorepo deploy (run 45947552522): the token had no R2 permission.
  assert.equal(
    r2Unavailable(
      "creating r2 bucket jobshop-quote-files failed:\n✘ [ERROR] A request to the Cloudflare API (/accounts/x/r2/buckets) failed.\n\n  Authentication error [code: 10000]",
    ),
    "no-access",
  );
  assert.equal(
    r2Unavailable("A request to the Cloudflare API failed. Internal error [code: 10001]"),
    "",
  );
  assert.equal(r2Unavailable("spawnSync pnpm ENOENT"), "");
});

test("deploy config without R2: no bucket binding, so files go to D1 (ports/file-store.ts)", () => {
  const cfg = deployConfigFor(build, { r2Enabled: false, d1Id: "d1-id" });
  assert.deepEqual(cfg.r2_buckets, []);
  assert.equal(cfg.d1_databases[0].database_id, "d1-id");
});

// provision() end to end with a fake wrangler (ported from payapps' provision.test.mjs, 2026-12-06):
// before, main() ran only by spawning wrangler, so no test reached the create/degrade/fail branches.
test("args: digits anywhere in a label are a valid hostname", () => {
  for (const host of ["9pay.example.com", "p3x.example.com", "pay8.example.com", "a-2.b9.io"]) {
    assert.equal(parseArgs(["--domain", host]).domain, host);
  }
  assert.throws(() => parseArgs(["--domain", "-pay.example.com"]), /bare hostname/);
});

test("already-exists: Cloudflare's codes alone are enough", () => {
  assert.ok(ALREADY_EXISTS.test("✘ [ERROR] request failed [code: 10004]"));
  assert.ok(ALREADY_EXISTS.test("✘ [ERROR] request failed [code: 11009]"));
  assert.ok(!ALREADY_EXISTS.test("✘ [ERROR] request failed [code: 10001]"));
});

/** A spawnSync stand-in: `respond(cmd)` gives { status, stdout, stderr } for each wrangler call. */
function fakeWrangler(respond) {
  const calls = [];
  const spawn = (_cmd, argv) => {
    const cmd = argv.slice(2).join(" "); // drop "exec", "wrangler"
    calls.push(cmd);
    return { stdout: "", stderr: "", ...respond(cmd) };
  };
  return { calls, run: (args, opts = {}) => wrangler(args, { ...opts, spawn }) };
}

const D1_LIST = JSON.stringify([{ uuid: "d1-uuid", name: RESOURCES.d1 }]);

function runProvision(argv, respond, outputFile = "") {
  const fake = fakeWrangler(respond);
  const logs = [];
  const out = provision(argv, { run: fake.run, log: (m) => logs.push(m), outputFile });
  return { out, logs, calls: fake.calls };
}

test("wrangler: exit 0 returns, a failure throws unless allowed", () => {
  assert.equal(wrangler(["x"], { spawn: () => ({ status: 0, stdout: "fine" }) }).stdout, "fine");
  const bad = () => ({ status: 1, stderr: "boom" });
  assert.throws(() => wrangler(["x"], { spawn: bad }), /wrangler x failed:\nboom/);
  assert.equal(wrangler(["x"], { spawn: bad, allowFailure: true }).ok, false);
});

test("provision: existing bucket and database are reused, not a failure", () => {
  const { out, calls } = runProvision([], (cmd) =>
    cmd.startsWith("r2 bucket create")
      ? { status: 1, stderr: "The bucket you tried to create already exists [code: 10004]" }
      : { status: 0, stdout: D1_LIST },
  );
  assert.equal(out.d1_exists, "true");
  assert.equal(out.worker, RESOURCES.worker);
  assert.deepEqual(calls, [`r2 bucket create ${RESOURCES.r2}`, "d1 list --json"]);
});

test("provision: a missing database is created, then its id read back", () => {
  let created = false;
  const { out, calls } = runProvision([], (cmd) => {
    if (cmd === `d1 create ${RESOURCES.d1}`) created = true;
    if (cmd === "d1 list --json") return { status: 0, stdout: created ? D1_LIST : "[]" };
    return { status: 0 };
  });
  assert.equal(out.d1_exists, "true");
  assert.deepEqual(calls.slice(1), [
    "d1 list --json",
    `d1 create ${RESOURCES.d1}`,
    "d1 list --json",
  ]);
});

test("provision: R2 off or refused drops the bucket binding; other errors fail", () => {
  const dir = mkdtempSync(join(tmpdir(), "provision-"));
  writeFileSync(join(dir, "wrangler.json"), JSON.stringify(build));
  const argv = ["--from", join(dir, "wrangler.json"), "--write-config", join(dir, "deploy.json")];
  const config = () => JSON.parse(readFileSync(join(dir, "deploy.json"), "utf8"));
  const ok = (cmd) => (cmd.startsWith("r2") ? { status: 0 } : { status: 0, stdout: D1_LIST });
  runProvision(argv, ok);
  assert.ok(config().r2_buckets.length > 0, "the happy path binds the bucket");
  assert.equal(config().d1_databases[0].database_id, "d1-uuid");
  for (const stderr of ["Please enable R2 [code: 10042]", "Authentication error [code: 10000]"]) {
    const { logs } = runProvision(argv, (cmd) =>
      cmd.startsWith("r2") ? { status: 1, stderr } : { status: 0, stdout: D1_LIST },
    );
    assert.deepEqual(config().r2_buckets, []);
    assert.ok(logs.some((l) => l.startsWith("::warning")));
  }
  assert.throws(
    () => runProvision([], () => ({ status: 1, stderr: "Internal error [code: 10001]" })),
    /creating r2 bucket .* failed/,
  );
  assert.throws(
    () =>
      runProvision([], (cmd) =>
        cmd.startsWith("d1 list") ? { status: 1, stderr: "denied" } : { status: 0 },
      ),
    /wrangler d1 list --json failed/,
  );
});

test("provision: dry run calls no wrangler; outputs reach $GITHUB_OUTPUT", () => {
  const outputFile = join(mkdtempSync(join(tmpdir(), "provision-")), "out");
  const { calls, logs } = runProvision(
    ["--dry-run"],
    () => {
      throw new Error("no call expected");
    },
    outputFile,
  );
  assert.deepEqual(calls, []);
  assert.ok(logs.some((l) => l.startsWith("[dry-run] would run: wrangler r2 bucket create")));
  assert.match(
    readFileSync(outputFile, "utf8"),
    new RegExp(`^worker=${RESOURCES.worker}\nd1_exists=true\n`),
  );
});
