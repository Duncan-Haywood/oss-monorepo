// The free CMMC identification and authentication template: headers are unique, the 19 objectives come
// from apps/cmmc's official text, every default on the Settings sheet is labelled ours, the build serves
// the workbook with its page and links it from the nine IA Level 2 requirement pages, and LibreOffice
// recalculates each row's Check (against the Settings values) and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  ACCOUNT_COLUMNS,
  ACCOUNT_TEXT,
  AUTH_FILE,
  AUTH_PATH,
  buildAuthWorkbook,
  iaRequirements,
  NIST_IDS,
  objectives,
  READ_ME,
  SETTINGS,
  SYSTEM_COLUMNS,
  SYSTEM_TEXT,
  summaryLines,
  WHERE,
} from "../src/authentication.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [ACCOUNT_COLUMNS, SYSTEM_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("19 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 19);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.equal(o[0].text, "privileged accounts are identified.");
  assert.equal(WHERE.length, o.length);
  // Each objective's place names a sheet that exists.
  for (const w of WHERE) assert.match(w, /^(Settings|Accounts|Systems):/);
});

test("3.5.3-3.5.11 are Level 2 only; 3.5.1 and 3.5.2 stay in the access list", () => {
  for (const q of level1Requirements())
    assert.ok(!q.nistIds.some((id) => NIST_IDS.includes(id)), `${q.id} maps a 3.5.3+ requirement`);
  assert.ok(level1Requirements().some((q) => q.nistIds.includes("3.5.1")));
  assert.match(READ_ME.join(" "), /cmmc-user-access-list-template/);
});

test("score weights, partial credit and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  const r = iaRequirements();
  assert.deepEqual(
    r.map((x) => [x.nistId, x.weight, x.poam.status, Boolean(x.partial)]),
    [
      ["3.5.3", 5, "no", true],
      ["3.5.4", 1, "yes", false],
      ["3.5.5", 1, "yes", false],
      ["3.5.6", 1, "yes", false],
      ["3.5.7", 1, "yes", false],
      ["3.5.8", 1, "yes", false],
      ["3.5.9", 1, "yes", false],
      ["3.5.10", 5, "no", false],
      ["3.5.11", 1, "yes", false],
    ],
  );
});

test("copy makes no rule up: every Settings default is ours, no endorsement", () => {
  for (const s of SETTINGS.filter((x) => x.value !== ""))
    assert.match(s.about, /our default, not a rule/, s.key);
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /our default, not a rule/);
  assert.match(all, /leaves every period, length and count to you/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the IA pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-auth-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[AUTH_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${AUTH_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${AUTH_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const slug = `ia-l2-${id.replaceAll(".", "-")}`;
      const req = files[`${slug}.html`];
      assert.ok(req, `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(req.includes(AUTH_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["ia-l2-3-5-1.html"].includes(AUTH_PATH.slice(1)), "not on 3.5.1");
    assert.ok(!files["ac-l2-3-1-1.html"].includes(AUTH_PATH.slice(1)), "only on IA");
    assert.ok(files["sitemap.xml"].includes(AUTH_PATH));
    assert.ok(files["llms.txt"].includes(AUTH_PATH));
    assert.ok(files["index.html"].includes(AUTH_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const user = {
  person: "J. Smith",
  privileged: "No",
  local: "Yes",
  network: "Yes",
  mfaNetwork: "Yes",
  method: "Authenticator app push",
  replay: "Yes",
  status: "Active",
  lastSignIn: d(-2),
};
const admin = { ...user, privileged: "Yes", mfaLocal: "Yes" };
const acct = (account, base, extra = {}) => ({
  system: "Microsoft 365",
  account,
  ...base,
  ...extra,
});
const T = ACCOUNT_TEXT;
const ACCOUNTS = [
  [acct("a-ok", user), T.inOrder],
  [acct("b-admin-ok", admin), T.inOrder],
  [acct("c-no-priv", user, { privileged: "" }), T.noPrivileged],
  [acct("d-no-status", user, { status: "" }), T.noStatus],
  [acct("e-disabled", user, { status: "Disabled", mfaNetwork: "No", lastSignIn: "" }), T.disabled],
  [acct("f-no-signin", user, { local: "No", network: "" }), T.noSignIn],
  [acct("g-admin-local-blank", admin, { mfaLocal: "" }), T.noMfaLocal],
  [acct("h-admin-local-no", admin, { mfaLocal: "No" }), T.privLocal],
  [acct("i-net-blank", user, { mfaNetwork: "" }), T.noMfaNetwork],
  [acct("j-admin-net-no", admin, { mfaNetwork: "No" }), T.privNetwork],
  [acct("k-user-net-no", user, { mfaNetwork: "No" }), T.network],
  [acct("l-user-local-only", user, { network: "No", mfaNetwork: "", replay: "" }), T.inOrder],
  [acct("m-replay-blank", user, { replay: "" }), T.noReplay],
  [acct("n-replay-no", user, { replay: "No" }), T.replay],
  [acct("o-no-last", user, { lastSignIn: "" }), T.noLast],
  [acct("p-idle", user, { lastSignIn: d(-91) }), T.idle],
  [acct("q-not-idle", user, { lastSignIn: d(-89) }), T.inOrder],
];
const good = {
  minLength: 14,
  complexity: "Yes",
  change: "Yes",
  generations: 24,
  temporary: "Yes",
  stored: "Yes",
  transit: "Yes",
  obscured: "Yes",
  noReuse: "Yes",
  inactive: "Automatically",
};
const sys = (system, extra = {}) => ({ system, ...good, ...extra });
const U = SYSTEM_TEXT;
const SYSTEMS = [
  [sys("A ok"), U.inOrder],
  [{ system: "B sso", via: "A ok" }, U.via],
  [{ system: "C sso missing", via: "Nowhere" }, U.viaMissing],
  [sys("D no length", { minLength: "" }), U.noLength],
  [sys("E short", { minLength: 8 }), U.short],
  [sys("F complexity", { complexity: "No" }), U.complexity],
  [sys("G change blank", { change: "" }), U.noChange],
  [sys("H generations", { generations: 5 }), U.generations],
  [sys("I temp", { temporary: "No" }), U.temporary],
  [sys("J no temp", { temporary: "No temporary passwords" }), U.inOrder],
  [sys("K stored no", { stored: "No" }), U.stored],
  [sys("L stored unknown", { stored: "Don't know" }), U.storedUnknown],
  [sys("M transit unknown", { transit: "Don't know" }), U.transitUnknown],
  [sys("N shown", { obscured: "No" }), U.obscured],
  [sys("O reuse", { noReuse: "No" }), U.reuse],
  [sys("P idle", { inactive: "No" }), U.inactive],
  [sys("Q by review", { inactive: "By review" }), U.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-auth-"));
  try {
    const cases = {
      filled: buildAuthWorkbook({
        accounts: ACCOUNTS.map(([r]) => r),
        systems: SYSTEMS.map(([r]) => r),
        cached: false,
      }),
      // A stricter Settings sheet moves the checks: 16 characters makes "A ok" short, 60 days makes
      // "q-not-idle" idle.
      strict: buildAuthWorkbook({
        accounts: ACCOUNTS.map(([r]) => r),
        systems: SYSTEMS.map(([r]) => r),
        settings: { minLength: 16, inactiveDays: 60, approvedBy: "Owner", approvedOn: d(-1) },
        cached: false,
      }),
      blank: buildAuthWorkbook({ cached: false }),
    };
    const names = Object.entries(cases).map(([k, bytes]) => {
      const p = join(dir, `${k}.xlsx`);
      writeFileSync(p, bytes);
      return p;
    });
    execFileSync(
      "soffice",
      [
        "--headless",
        `-env:UserInstallation=file://${dir}/profile`,
        "--convert-to",
        "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1",
        "--outdir",
        dir,
        ...names,
      ],
      { stdio: "ignore", timeout: 180_000 },
    );
    const files = readdirSync(dir);
    const read = (k, sheet) => {
      const f = files.find((x) => x === `${k}-${sheet}.csv`);
      assert.ok(f, `${k}-${sheet}.csv in ${files.join(" ")}`);
      return readFileSync(join(dir, f), "utf8");
    };
    const parse = (line) => {
      const out = [];
      let cur = "";
      let q = false;
      for (const ch of line) {
        if (q) {
          if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ",") {
          out.push(cur);
          cur = "";
        } else cur += ch;
      }
      out.push(cur);
      return out;
    };
    const lines = (k, sheet) => read(k, sheet).split("\n").filter(Boolean).map(parse);
    const checks = (k, sheet, cols) => {
      const got = lines(k, sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      return got.slice(1).map((cells) => cells[at]);
    };
    for (const [sheet, cols, rows] of [
      ["Accounts", ACCOUNT_COLUMNS, ACCOUNTS],
      ["Systems", SYSTEM_COLUMNS, SYSTEMS],
    ]) {
      const got = checks("filled", sheet, cols);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i], want, `${sheet} ${r.account ?? r.system}`);
      });
      for (const cells of lines("filled", sheet).slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const strictAccounts = checks("strict", "Accounts", ACCOUNT_COLUMNS);
    assert.equal(strictAccounts[ACCOUNTS.findIndex(([r]) => r.account === "q-not-idle")], T.idle);
    const strictSystems = checks("strict", "Systems", SYSTEM_COLUMNS);
    assert.equal(strictSystems[0], U.short);

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Accounts listed"], String(ACCOUNTS.length));
    assert.equal(s["Active privileged accounts"], "4");
    assert.equal(s["Privileged accounts without MFA"], "2");
    assert.equal(s["Other accounts with a network sign-in without MFA"], "1");
    assert.equal(s["Network sign-ins not replay-resistant"], "1");
    assert.equal(s["Accounts idle past the inactivity period"], "1");
    assert.equal(s["Systems listed"], String(SYSTEMS.length));
    assert.equal(s["Systems whose password rules fall short of Settings"], "5");
    assert.equal(s["Systems storing or sending passwords unprotected, or not known"], "3");
    assert.equal(s["Systems that may reuse identifiers or never disable idle accounts"], "2");
    // c, d, f, g, i, m, o on Accounts; C, D, G on Systems.
    assert.equal(s["Rows with an answer missing"], "10");
    assert.match(
      s["What an assessor would ask about first"],
      /^Privileged accounts without multifactor/,
    );
    const b = summary("blank");
    assert.equal(b["Accounts listed"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both sheets are empty/);
    const settings = lines("blank", "Settings");
    assert.deepEqual(
      settings.slice(1).map((c) => c[0]),
      SETTINGS.map((x) => x.label),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
