// node --test scripts/provision.test.mjs (payapps-ci runs it). Pure parts of the deploy provisioning.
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

const build = {
  name: "payapps",
  main: "index.js",
  d1_databases: [
    {
      binding: "DB",
      database_name: "payapps",
      migrations_dir: "../../migrations",
      preview_database_id: "x",
    },
  ],
  r2_buckets: [{ binding: "FILES", bucket_name: "payapps-files" }],
  vars: {
    APP_ENV: "development",
    APP_URL: "http://localhost:5173",
    BILLING_PROVIDER: "none",
    FAKE_EXTERNALS: "true",
  },
};

test("deploy config: D1 id, R2 binding, workers.dev", () => {
  const cfg = deployConfigFor(build, { d1Id: "abc-123" });
  assert.equal(cfg.name, RESOURCES.worker);
  assert.deepEqual(cfg.d1_databases, [
    {
      binding: "DB",
      database_name: "payapps",
      migrations_dir: "../../migrations",
      database_id: "abc-123",
    },
  ]);
  assert.deepEqual(cfg.r2_buckets, [{ binding: "FILES", bucket_name: "payapps-files" }]);
  assert.equal(cfg.workers_dev, true);
  assert.equal(cfg.routes, undefined);
  assert.equal(cfg.vars.FAKE_EXTERNALS, undefined, "the offline demo flag never reaches a deploy");
  assert.equal(build.vars.FAKE_EXTERNALS, "true", "the build output is not mutated");
});

test("deploy config: no R2 binding when R2 is not enabled; custom domain turns workers.dev off", () => {
  const cfg = deployConfigFor(build, { r2Enabled: false, domain: "payapps.example.org" });
  assert.deepEqual(cfg.r2_buckets, []);
  assert.deepEqual(cfg.routes, [{ pattern: "payapps.example.org", custom_domain: true }]);
  assert.equal(cfg.workers_dev, false);
  assert.equal(cfg.d1_databases[0].database_id, undefined);
});

test("args: domain must be a bare hostname", () => {
  assert.equal(parseArgs(["--domain", "PayApps.Example.org "]).domain, "payapps.example.org");
  assert.throws(() => parseArgs(["--domain", "https://payapps.example.org/"]), /bare hostname/);
  assert.throws(() => parseArgs(["--nope"]), /unknown argument/);
});

test("args: a flag with no value is an error, not a silent default", () => {
  assert.throws(() => parseArgs(["--from"]), /--from needs a value/);
  assert.throws(() => parseArgs(["--write-config"]), /--write-config needs a value/);
  assert.throws(() => parseArgs(["--domain"]), /--domain needs a value/);
  assert.equal(parseArgs(["--from", "a.json", "--dry-run"]).from, "a.json");
});

test("wrangler output parsing", () => {
  const list = parseJson(
    '▲ [WARNING] something\n[note] also a log line\n[{"uuid":"u-1","name":"payapps"},{"uuid":"u-2","name":"other"}]',
  );
  assert.equal(d1IdFrom(list, "payapps"), "u-1");
  assert.equal(d1IdFrom(list, "missing"), "");
  assert.ok(ALREADY_EXISTS.test("The bucket you tried to create already exists [code: 10004]"));
  assert.ok(
    R2_NOT_ENABLED.test("Please enable R2 through the Cloudflare Dashboard. [code: 10042]"),
  );
});

test("r2Unavailable: R2 off or refused degrades, anything else fails the deploy", () => {
  assert.equal(
    r2Unavailable("Please enable R2 through the Cloudflare Dashboard. [code: 10042]"),
    "not-enabled",
  );
  // The first oss-monorepo deploy (run 45947552522): the token had no R2 permission.
  assert.equal(
    r2Unavailable(
      "creating r2 bucket payapps-files failed:\n✘ [ERROR] A request to the Cloudflare API (/accounts/x/r2/buckets) failed.\n\n  Authentication error [code: 10000]",
    ),
    "no-access",
  );
  assert.equal(
    r2Unavailable("A request to the Cloudflare API failed. Internal error [code: 10001]"),
    "",
  );
  assert.equal(r2Unavailable("spawnSync pnpm ENOENT"), "");
});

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

/** A spawnSync stand-in: `respond(args)` gives { status, stdout, stderr } for each wrangler call. */
function fakeWrangler(respond) {
  const calls = [];
  const spawn = (_cmd, argv) => {
    const args = argv.slice(2); // drop "exec", "wrangler"
    calls.push(args.join(" "));
    return { stdout: "", stderr: "", ...respond(args.join(" ")) };
  };
  const run = (args, opts = {}) => wrangler(args, { ...opts, spawn });
  return { calls, run };
}

const D1_LIST = JSON.stringify([{ uuid: "d1-uuid", name: "payapps" }]);

test("wrangler: exit 0 returns, a failure throws unless allowed", () => {
  const ok = () => ({ status: 0, stdout: "fine" });
  assert.equal(wrangler(["x"], { spawn: ok }).stdout, "fine");
  const bad = () => ({ status: 1, stderr: "boom" });
  assert.throws(() => wrangler(["x"], { spawn: bad }), /wrangler x failed:\nboom/);
  assert.equal(wrangler(["x"], { spawn: bad, allowFailure: true }).ok, false);
});

function runProvision(argv, respond) {
  const fake = fakeWrangler(respond);
  const logs = [];
  const out = provision(argv, { run: fake.run, log: (m) => logs.push(m), outputFile: "" });
  return { out, logs, calls: fake.calls };
}

test("provision: existing bucket and database are reused, not a failure", () => {
  const { out, calls } = runProvision([], (cmd) =>
    cmd.startsWith("r2 bucket create")
      ? { status: 1, stderr: "The bucket you tried to create already exists [code: 10004]" }
      : { status: 0, stdout: D1_LIST },
  );
  assert.deepEqual(out, { worker: "payapps", d1_exists: "true", r2_enabled: "true", config: "" });
  assert.deepEqual(calls, ["r2 bucket create payapps-files", "d1 list --json"]);
});

test("provision: a missing database is created, then its id read back", () => {
  let created = false;
  const { out, calls } = runProvision([], (cmd) => {
    if (cmd === "d1 create payapps") {
      created = true;
      return { status: 0 };
    }
    if (cmd === "d1 list --json") return { status: 0, stdout: created ? D1_LIST : "[]" };
    return { status: 0 };
  });
  assert.equal(out.d1_exists, "true");
  assert.deepEqual(calls, [
    "r2 bucket create payapps-files",
    "d1 list --json",
    "d1 create payapps",
    "d1 list --json",
  ]);
});

test("provision: R2 off or refused degrades to no attachments; other errors fail", () => {
  for (const stderr of ["Please enable R2 [code: 10042]", "Authentication error [code: 10000]"]) {
    const { out, logs } = runProvision([], (cmd) =>
      cmd.startsWith("r2") ? { status: 1, stderr } : { status: 0, stdout: D1_LIST },
    );
    assert.equal(out.r2_enabled, "false");
    assert.ok(logs.some((l) => l.startsWith("::warning")));
  }
  assert.throws(
    () => runProvision([], () => ({ status: 1, stderr: "Internal error [code: 10001]" })),
    /creating r2 bucket payapps-files failed/,
  );
  assert.throws(
    () =>
      runProvision([], (cmd) =>
        cmd.startsWith("d1 list") ? { status: 1, stderr: "denied" } : { status: 0 },
      ),
    /wrangler d1 list --json failed/,
  );
});

test("provision: dry run calls no wrangler", () => {
  const { out, calls, logs } = runProvision(["--dry-run"], () => {
    throw new Error("no call expected");
  });
  assert.deepEqual(calls, []);
  assert.equal(out.d1_exists, "true");
  assert.ok(logs.some((l) => l.startsWith("[dry-run] would run: wrangler r2 bucket create")));
});

test("provision: writes the deploy config and GitHub outputs", () => {
  const dir = mkdtempSync(join(tmpdir(), "provision-"));
  writeFileSync(join(dir, "wrangler.json"), JSON.stringify(build));
  const outputFile = join(dir, "github-output");
  const fake = fakeWrangler((cmd) =>
    cmd.startsWith("r2")
      ? { status: 1, stderr: "enable R2 [code: 10042]" }
      : { status: 0, stdout: D1_LIST },
  );
  const argv = ["--from", join(dir, "wrangler.json"), "--write-config", join(dir, "deploy.json")];
  provision([...argv, "--domain", "pay2.example.org"], {
    run: fake.run,
    log: () => {},
    outputFile,
  });
  const cfg = JSON.parse(readFileSync(join(dir, "deploy.json"), "utf8"));
  assert.equal(cfg.d1_databases[0].database_id, "d1-uuid");
  assert.deepEqual(cfg.r2_buckets, []);
  assert.deepEqual(cfg.routes, [{ pattern: "pay2.example.org", custom_domain: true }]);
  const lines = readFileSync(outputFile, "utf8");
  assert.match(
    lines,
    /^worker=payapps\nd1_exists=true\nr2_enabled=false\nconfig=.*deploy\.json\n$/,
  );
  assert.throws(
    () =>
      provision(
        ["--from", join(dir, "wrangler.json"), "--write-config", join(tmpdir(), "x.json")],
        {
          run: fake.run,
          log: () => {},
          outputFile: "",
        },
      ),
    /must sit next to/,
  );
});
