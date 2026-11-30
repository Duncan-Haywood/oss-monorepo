// The free CMMC user access list: headers are unique, the objectives come from apps/cmmc's official
// text (read for FCI), the build serves the workbook with its page and links it from the four Level 1
// requirement pages, and LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  ACCESS_LIST_FILE,
  ACCESS_LIST_PATH,
  ACCOUNT_COLUMNS,
  ACCOUNT_TEXT,
  buildAccessListWorkbook,
  DEVICE_COLUMNS,
  DEVICE_TEXT,
  objectives,
  READ_ME,
  REQUIREMENTS,
  ROLE_COLUMNS,
  ROLE_TEXT,
  requirements,
  STARTER_ROLES,
  summaryLines,
  WHERE,
} from "../src/access-list.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [ACCOUNT_COLUMNS, DEVICE_COLUMNS, ROLE_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("four Level 1 requirements, fourteen objectives from the official text, each placed", () => {
  const r = requirements();
  assert.deepEqual(
    r.map((x) => x.farRef),
    ["(b)(1)(i)", "(b)(1)(ii)", "(b)(1)(v)", "(b)(1)(vi)"],
  );
  assert.match(r[0].text, /^Limit information system access to authorized users/);
  const o = objectives();
  assert.equal(o.length, 14);
  assert.deepEqual(
    [...new Set(o.map((x) => x.id.split("[")[0]))],
    ["3.1.1", "3.1.2", "3.5.1", "3.5.2"],
  );
  assert.equal(o[0].text, "authorized users are identified.");
  assert.equal(WHERE.length, o.length);
});

test("copy makes no rule up: the review interval is ours, MFA is Level 2, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /set no columns or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /never the password/);
  assert.match(all, /Level 1 does not require multi-factor authentication/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the four requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-access-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[ACCESS_LIST_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${ACCESS_LIST_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${ACCESS_LIST_FILE}"`), "download link");
    for (const id of REQUIREMENTS) {
      const slug = id.toLowerCase().replaceAll(".", "-");
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(files[`${slug}.html`].includes(ACCESS_LIST_PATH.slice(1)), `${slug} links back`);
    }
    for (const slug of ["ac-l2-3-1-1", "ac-l2-3-1-2", "ia-l2-3-5-1", "ia-l2-3-5-2"]) {
      assert.ok(files[`${slug}.html`], `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
    }
    assert.ok(!files["pe-l1-b-1-ix.html"].includes(ACCESS_LIST_PATH.slice(1)), "not on ix");
    assert.ok(files["sitemap.xml"].includes(ACCESS_LIST_PATH));
    assert.ok(files["llms.txt"].includes(ACCESS_LIST_PATH));
    assert.ok(files["index.html"].includes(ACCESS_LIST_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okAccount = {
  system: "Microsoft 365",
  username: "user@example.com",
  kind: "Employee",
  role: "Standard user",
  approvedBy: "Owner",
  granted: d(-400),
  signIn: "Password and MFA",
  needed: "Yes",
  reviewed: d(-30),
};
const a = (who, extra = {}) => ({ who, ...okAccount, ...extra });
const ACCOUNTS = [
  [a("A ok"), ACCOUNT_TEXT.inOrder],
  [a("B no system", { system: "" }), ACCOUNT_TEXT.noSystem],
  [a("", { username: "nobody" }), ACCOUNT_TEXT.noWho],
  [a("D left", { needed: "No" }), ACCOUNT_TEXT.notNeeded],
  [a("E disabled", { needed: "No", disabled: d(-2) }), ACCOUNT_TEXT.disabled],
  [a("F no kind", { kind: "" }), ACCOUNT_TEXT.noKind],
  [a("G no role", { role: "" }), ACCOUNT_TEXT.noRole],
  [a("H odd role", { role: "Superuser" }), ACCOUNT_TEXT.roleUndefined],
  [a("I no sign-in", { signIn: "" }), ACCOUNT_TEXT.noSignIn],
  [a("J none", { signIn: "None" }), ACCOUNT_TEXT.none],
  [a("K shared", { kind: "Shared login" }), ACCOUNT_TEXT.sharedUnnamed],
  [a("L shared named", { kind: "Shared login", notes: "Day shift: A, B" }), ACCOUNT_TEXT.inOrder],
  [a("M no approval", { approvedBy: "" }), ACCOUNT_TEXT.noApproval],
  [a("N never", { reviewed: "" }), ACCOUNT_TEXT.never],
  [a("O due", { reviewed: d(-400) }), ACCOUNT_TEXT.due],
  [
    a("P backup", { kind: "Service or process", role: "Service account", signIn: "Password" }),
    ACCOUNT_TEXT.inOrder,
  ],
];
const okDevice = {
  type: "Laptop",
  tag: "SN-1",
  user: "J. Smith",
  owner: "Company",
  verifiedBy: "Domain or device management",
  approvedBy: "Owner",
  inUse: "Yes",
  reviewed: d(-30),
};
const dv = (device, extra = {}) => ({ device, ...okDevice, ...extra });
const DEVICES = [
  [dv("A ok"), DEVICE_TEXT.inOrder],
  [dv("B no type", { type: "" }), DEVICE_TEXT.noType],
  [dv("C removed", { inUse: "No", removed: d(-3) }), DEVICE_TEXT.removed],
  [dv("D retired", { inUse: "No" }), DEVICE_TEXT.notInUse],
  [dv("E no user", { user: "" }), DEVICE_TEXT.noUser],
  [dv("F no verify", { verifiedBy: "" }), DEVICE_TEXT.noVerify],
  [dv("G open", { verifiedBy: "Not checked" }), DEVICE_TEXT.notChecked],
  [dv("H no approval", { approvedBy: "" }), DEVICE_TEXT.noApproval],
  [dv("I phone", { type: "Phone or tablet", owner: "Personal" }), DEVICE_TEXT.personal],
  [dv("J never", { reviewed: "" }), DEVICE_TEXT.never],
  [dv("K due", { reviewed: d(-400) }), DEVICE_TEXT.due],
];
const ROLES = [
  [{ role: "Standard user", may: "Read and edit job files" }, ROLE_TEXT.defined],
  [{ role: "Administrator", may: "" }, ROLE_TEXT.undescribed],
  [{ role: "Service account", may: "Write backups" }, ROLE_TEXT.defined],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-access-"));
  try {
    const cases = {
      filled: buildAccessListWorkbook({
        accounts: ACCOUNTS.map(([r]) => r),
        devices: DEVICES.map(([r]) => r),
        roles: ROLES.map(([r]) => r),
        cached: false,
      }),
      blank: buildAccessListWorkbook({ cached: false }),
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
    for (const [sheet, cols, rows] of [
      ["Accounts", ACCOUNT_COLUMNS, ACCOUNTS],
      ["Devices", DEVICE_COLUMNS, DEVICES],
      ["Roles", ROLE_COLUMNS, ROLES],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.who ?? r.device ?? r.role}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Accounts on the list"], String(ACCOUNTS.length));
    assert.equal(s["Active (not disabled)"], String(ACCOUNTS.length - 1));
    assert.equal(s["In order"], "3");
    assert.equal(s["Active but no longer needed"], "1");
    assert.equal(s["No role, or a role the Roles sheet does not define"], "2");
    assert.equal(s["No sign-in check, or none stated"], "2");
    assert.equal(s["Shared logins with no users named"], "1");
    assert.equal(s["Accounts due for a review or never reviewed"], "2");
    assert.equal(s["Devices on the list"], String(DEVICES.length));
    assert.equal(s["Devices not verified before they connect"], "1");
    assert.equal(s["Devices no longer in use but still connected"], "1");
    assert.equal(s["Devices due for a review or never reviewed"], "2");
    assert.equal(s["Roles defined"], "2");
    assert.match(s["What an assessor would ask about first"], /^Accounts still active/);
    const b = summary("blank");
    assert.equal(b["Accounts on the list"], "0");
    assert.equal(b["Roles defined"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both lists are empty/);
    const roles = lines("blank", "Roles");
    assert.deepEqual(
      roles.slice(1, 1 + STARTER_ROLES.length).map((c) => [c[0], c.at(-1)]),
      STARTER_ROLES.map((r) => [r, ROLE_TEXT.undescribed]),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
