// The free CMMC least privilege and separation of duties template: headers are unique, the 13
// objectives come from apps/cmmc's official text, the review period is labelled ours, the build serves
// the workbook with its page and links it from the four AC requirement pages (3.1.4-3.1.7), and
// LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  ACCOUNT_COLUMNS,
  ACCOUNT_TEXT,
  buildLeastPrivilegeWorkbook,
  DUTY_COLUMNS,
  DUTY_TEXT,
  FUNCTION_COLUMNS,
  FUNCTION_TEXT,
  LP_FILE,
  LP_PATH,
  lpRequirements,
  NIST_IDS,
  objectives,
  READ_ME,
  REVIEW_DAYS,
  summaryLines,
  WHERE,
} from "../src/least-privilege.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [FUNCTION_COLUMNS, DUTY_COLUMNS, ACCOUNT_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("13 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 13);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.equal(o[0].text, "the duties of individuals requiring separation are defined.");
  assert.equal(o.at(-1).text, "the execution of privileged functions is captured in audit logs.");
  assert.equal(WHERE.length, o.length);
  for (const w of WHERE) assert.match(w, /^(Functions|Duties|Accounts):/);
});

test("3.1.4-3.1.7 are Level 2 only; the Level 1 access requirements stay in the access list", () => {
  for (const q of level1Requirements())
    assert.ok(!q.nistIds.some((id) => NIST_IDS.includes(id)), `${q.id} maps ${q.nistIds}`);
  assert.match(READ_ME.join(" "), /cmmc-user-access-list-template/);
});

test("score weights and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  assert.deepEqual(
    lpRequirements().map((x) => [x.nistId, x.weight, x.poam.status]),
    [
      ["3.1.4", 1, "yes"],
      ["3.1.5", 3, "no"],
      ["3.1.6", 1, "yes"],
      ["3.1.7", 1, "yes"],
    ],
  );
});

test("copy makes no rule up: the review period is ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, new RegExp(`${REVIEW_DAYS}-day review is our default, not a rule`));
  assert.match(all, /names no duties to separate/);
  assert.match(all, /whether that is enough is for the assessor/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the four AC pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-lp-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[LP_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${LP_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.match(title, /least privilege/i);
    assert.ok(page.includes(`href="/cmmc/${LP_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const slug = `ac-l2-${id.replaceAll(".", "-")}`;
      const req = files[`${slug}.html`];
      assert.ok(req, `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(req.includes(LP_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(LP_PATH.slice(1)), "not on 3.1.1");
    assert.ok(!files["ia-l2-3-5-3.html"].includes(LP_PATH.slice(1)), "only on AC 3.1.4-3.1.7");
    assert.ok(files["sitemap.xml"].includes(LP_PATH));
    assert.ok(files["llms.txt"].includes(LP_PATH));
    assert.ok(files["index.html"].includes(LP_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));

const fn = {
  function: "Create or delete user accounts",
  system: "Microsoft 365",
  kind: "Privileged: security",
  who: "Office manager",
  logged: "Yes",
  logWhere: "Microsoft 365 audit log",
};
const F = FUNCTION_TEXT;
const FUNCTIONS = [
  [fn, F.inOrder],
  [{ ...fn, system: "" }, F.noSystem],
  [{ ...fn, kind: "" }, F.noKind],
  [{ ...fn, function: "Read email", kind: "Nonsecurity", who: "", logged: "" }, F.nonsecurity],
  [{ ...fn, who: "" }, F.noWho],
  [{ ...fn, logged: "" }, F.noLogged],
  [{ ...fn, logged: "No" }, F.notLogged],
  [{ ...fn, logged: "Don't know" }, F.logUnknown],
  [{ ...fn, function: "Install software", kind: "Privileged: other" }, F.inOrder],
];

const duty = {
  duty: "Add a vendor",
  other: "Approve the vendor's payment",
  person: "A. Lee",
  otherPerson: "B. Cruz",
  access: "Yes",
};
const D = DUTY_TEXT;
const DUTIES = [
  [duty, D.inOrder],
  [{ ...duty, other: "" }, D.noOther],
  [{ ...duty, otherPerson: "" }, D.noPeople],
  [{ ...duty, otherPerson: " a. lee " }, D.same],
  [
    { ...duty, otherPerson: "A. Lee", covering: "Owner reviews the vendor list monthly" },
    D.sameCovered,
  ],
  [{ ...duty, access: "" }, D.noAccess],
  [{ ...duty, access: "No" }, D.access],
];

const admin = {
  system: "Microsoft 365",
  person: "Owner",
  privileged: "Yes",
  functions: "Global admin",
  why: "Administers the tenant",
  approvedBy: "Owner",
  daily: "No",
  standard: "Yes",
  reviewed: d(-10),
};
const user = {
  system: "Shop PC 3",
  person: "Machinist",
  privileged: "No",
  blocked: "Yes",
  reviewed: d(-10),
};
const acct = (account, base, extra = {}) => ({ account, ...base, ...extra });
const A = ACCOUNT_TEXT;
const ACCOUNTS = [
  [acct("a1-admin-ok", admin), A.inOrder],
  [acct("a2-user-ok", user), A.inOrder],
  [acct("a3-no-priv", user, { privileged: "" }), A.noPrivileged],
  [acct("a4-no-functions", admin, { functions: "" }), A.noFunctions],
  [acct("a5-no-why", admin, { why: "" }), A.noWhy],
  [acct("a6-no-approver", admin, { approvedBy: "" }), A.noApproved],
  [acct("a7-daily-blank", admin, { daily: "" }), A.noDaily],
  [acct("a8-daily", admin, { daily: "Yes" }), A.daily],
  [acct("a9-standard-blank", admin, { standard: "" }), A.noStandard],
  [acct("a10-no-standard", admin, { standard: "No" }), A.standard],
  [acct("a11-service", admin, { standard: "Service account, nobody signs in" }), A.inOrder],
  [acct("a12-blocked-blank", user, { blocked: "" }), A.noBlocked],
  [acct("a13-local-admin", user, { blocked: "No" }), A.blocked],
  [acct("a14-unknown", user, { blocked: "Don't know" }), A.blockedUnknown],
  [acct("a15-no-review", admin, { reviewed: "" }), A.noReview],
  [acct("a16-overdue", admin, { reviewed: d(-(REVIEW_DAYS + 1)) }), A.overdue],
  [acct("a17-not-overdue", admin, { reviewed: d(-(REVIEW_DAYS - 1)) }), A.inOrder],
  // A standard account is not asked the privileged questions.
  [acct("a18-user-daily", user, { daily: "Yes", standard: "No" }), A.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-lp-"));
  try {
    const cases = {
      filled: buildLeastPrivilegeWorkbook({
        functions: FUNCTIONS.map(([r]) => r),
        duties: DUTIES.map(([r]) => r),
        accounts: ACCOUNTS.map(([r]) => r),
        cached: false,
      }),
      fnonly: buildLeastPrivilegeWorkbook({ functions: [fn], cached: false }),
      blank: buildLeastPrivilegeWorkbook({ cached: false }),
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
    for (const [sheet, cols, rows, label] of [
      ["Functions", FUNCTION_COLUMNS, FUNCTIONS, (r) => `${r.function}/${r.kind}/${r.logged}`],
      ["Duties", DUTY_COLUMNS, DUTIES, (r) => `${r.other}/${r.otherPerson}/${r.access}`],
      ["Accounts", ACCOUNT_COLUMNS, ACCOUNTS, (r) => r.account],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1][at], want, `${sheet} ${label(r)}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Functions listed"], String(FUNCTIONS.length));
    // Every row but the nonsecurity one and the one with no kind.
    assert.equal(s["Privileged functions listed"], "7");
    assert.equal(s["Privileged functions not captured in audit logs, or not known"], "2");
    assert.equal(s["Duty pairs listed"], String(DUTIES.length));
    assert.equal(s["Duty pairs one person does, no covering check"], "1");
    assert.equal(s["Duty pairs one person does, covering check written"], "1");
    assert.equal(s["Duty pairs whose access lets one person do both"], "1");
    assert.equal(s["Accounts listed"], String(ACCOUNTS.length));
    assert.equal(s["Privileged accounts"], "12");
    assert.equal(s["Admin accounts used for everyday work"], "1");
    assert.equal(s["Privileged users with no standard account"], "1");
    assert.equal(s["Standard accounts that can run admin functions, or not known"], "2");
    assert.equal(s["Accounts whose review is overdue"], "1");
    // Functions: no system, no kind, no who, not said if logged (4). Duties: no other duty, no
    // person, access not said (3). Accounts: a3, a4, a5, a6, a7, a9, a12, a15 (8).
    assert.equal(s["Rows with an answer missing"], "15");
    assert.equal(
      s["What an assessor would ask about first"],
      "Admin accounts used for everyday work",
    );
    assert.match(
      summary("fnonly")["What an assessor would ask about first"],
      /^No accounts listed/,
    );
    const b = summary("blank");
    assert.equal(b["Functions listed"], "0");
    assert.match(b["What an assessor would ask about first"], /^All three sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
