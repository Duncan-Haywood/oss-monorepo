// The free CMMC configuration management template: headers are unique, the 44 objectives come from
// apps/cmmc's official text, the build serves the workbook with its page and links it from the nine CM
// requirement pages, and LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  BASELINE_COLUMNS,
  BASELINE_TEXT,
  buildConfigWorkbook,
  CHANGE_COLUMNS,
  CHANGE_TEXT,
  CM_FILE,
  CM_PATH,
  cmRequirements,
  INSTALLERS,
  NIST_IDS,
  objectives,
  POLICIES,
  READ_ME,
  SOFTWARE_COLUMNS,
  SOFTWARE_TEXT,
  summaryLines,
  WHERE,
} from "../src/config-management.mjs";
import { launchState } from "../src/launch.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [BASELINE_COLUMNS, CHANGE_COLUMNS, SOFTWARE_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("list values carry no comma (an Excel list validation splits on commas)", () => {
  const columnLists = [...BASELINE_COLUMNS, ...CHANGE_COLUMNS, ...SOFTWARE_COLUMNS]
    .filter((c) => c.list)
    .map((c) => c.list);
  for (const list of [POLICIES, INSTALLERS, ...columnLists])
    for (const v of list) assert.ok(!v.includes(","), v);
});

test("44 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 44);
  const per = Object.fromEntries(
    NIST_IDS.map((id) => [id, o.filter((x) => x.nistId === id).length]),
  );
  assert.deepEqual(per, {
    "3.4.1": 6,
    "3.4.2": 2,
    "3.4.3": 4,
    "3.4.4": 1,
    "3.4.5": 8,
    "3.4.6": 2,
    "3.4.7": 15,
    "3.4.8": 3,
    "3.4.9": 3,
  });
  assert.equal(o[0].text, "a baseline configuration is established.");
  assert.equal(WHERE.length, o.length);
  o.forEach((x, i) => {
    // the inventory objectives point to the asset inventory, not this file
    if (/inventory/.test(x.text)) assert.match(WHERE[i], /asset inventory template/);
    // each 3.4.7 objective names the thing it is about
    if (x.nistId === "3.4.7") {
      const what = x.text.match(/(programs|functions|ports|protocols|services)/)?.[1] ?? "?";
      assert.ok(WHERE[i].includes(what), `${x.text} -> ${WHERE[i]}`);
    }
  });
});

test("Level 1 has no configuration management requirement, as the Read me says", () => {
  for (const q of level1Requirements())
    assert.ok(!q.nistIds.some((id) => NIST_IDS.includes(id)), `${q.id} maps a 3.4 requirement`);
  assert.match(READ_ME.join(" "), /Level 1 has no configuration management requirement/);
});

test("score weights and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  assert.deepEqual(
    cmRequirements().map((x) => [x.nistId, x.weight, x.poam.status]),
    [
      ["3.4.1", 5, "no"],
      ["3.4.2", 5, "no"],
      ["3.4.3", 1, "yes"],
      ["3.4.4", 1, "yes"],
      ["3.4.5", 5, "no"],
      ["3.4.6", 5, "no"],
      ["3.4.7", 5, "no"],
      ["3.4.8", 5, "no"],
      ["3.4.9", 1, "yes"],
    ],
  );
});

test("copy makes no rule up: review interval is ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no columns, settings standard or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the CM pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cm-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[CM_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${CM_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${CM_FILE}"`), "download link");
    for (let id = 1; id <= 9; id++) {
      const req = files[`cm-l2-3-4-${id}.html`];
      assert.ok(req, `cm-l2-3-4-${id} page exists`);
      assert.ok(page.includes(`href="/cmmc/cm-l2-3-4-${id}"`), `links cm-l2-3-4-${id}`);
      assert.ok(req.includes(CM_PATH.slice(1)), `cm-l2-3-4-${id} links back`);
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(CM_PATH.slice(1)), "only on CM");
    assert.ok(files["sitemap.xml"].includes(CM_PATH));
    assert.ok(files["llms.txt"].includes(CM_PATH));
    assert.ok(files["index.html"].includes(CM_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okBase = {
  appliesTo: "PC-01 to PC-08",
  os: "Windows 11 Pro 24H2",
  software: "Office, CAM",
  standard: "CIS Benchmark L1",
  settingsDoc: "GPO Shop-PC",
  essential: "HTTPS out; SMB to FS-01",
  disabled: "SMBv1, Bluetooth, guest",
  enforced: "Group Policy",
  verified: d(-20),
  approvedBy: "Owner",
  approvedOn: d(-200),
  reviewed: d(-30),
};
const b = (type, extra = {}) => ({ ...okBase, type, ...extra });
const BASELINES = [
  [b("A ok"), BASELINE_TEXT.inOrder],
  [b("", { appliesTo: "FW-01" }), BASELINE_TEXT.noType],
  [b("C no os", { os: "" }), BASELINE_TEXT.noOs],
  [b("D firmware only", { os: "", firmware: "Controller v12" }), BASELINE_TEXT.inOrder],
  [b("E no settings", { standard: "", settingsDoc: "" }), BASELINE_TEXT.noSettings],
  [b("F doc only", { standard: "" }), BASELINE_TEXT.inOrder],
  [b("G no essential", { essential: "" }), BASELINE_TEXT.noEssential],
  [b("H no disabled", { disabled: "" }), BASELINE_TEXT.noDisabled],
  [b("I no enforced", { enforced: "" }), BASELINE_TEXT.noEnforced],
  [b("J no approver", { approvedBy: "" }), BASELINE_TEXT.noApprover],
  [b("K no date", { approvedOn: "" }), BASELINE_TEXT.noDate],
  [b("L never reviewed", { reviewed: "" }), BASELINE_TEXT.noReview],
  [b("M review due", { reviewed: d(-400) }), BASELINE_TEXT.reviewDue],
  [b("N never verified", { verified: "" }), BASELINE_TEXT.noVerified],
  [b("O verify due", { verified: d(-400) }), BASELINE_TEXT.verifyDue],
];
const okChange = {
  requested: d(-20),
  change: "Install new CAM post-processor",
  requestedBy: "Lead machinist",
  impact: "None found: no new ports, no accounts",
  impactOn: d(-18),
  decision: "Approved",
  decidedBy: "Owner",
  decidedOn: d(-17),
  madeBy: "IT Co",
  madeOn: d(-15),
  baseline: "Yes",
};
const c = (system, extra = {}) => ({ ...okChange, system, ...extra });
const CHANGES = [
  [c("A ok"), CHANGE_TEXT.complete],
  [c("B no date", { requested: "" }), CHANGE_TEXT.noDate],
  [c("", { change: "orphan change" }), CHANGE_TEXT.noSystem],
  [c("D no change", { change: "" }), CHANGE_TEXT.noChange],
  [c("E no decision", { decision: "" }), CHANGE_TEXT.noDecision],
  [c("F made pending", { decision: "Pending" }), CHANGE_TEXT.madePending],
  [c("G pending", { decision: "Pending", madeOn: "" }), CHANGE_TEXT.pending],
  [c("H made disapproved", { decision: "Disapproved" }), CHANGE_TEXT.madeDisapproved],
  [c("I disapproved", { decision: "Disapproved", madeOn: "" }), CHANGE_TEXT.disapproved],
  [c("J no decider", { decidedBy: "" }), CHANGE_TEXT.noDecider],
  [c("K no decided on", { decidedOn: "" }), CHANGE_TEXT.noDecidedOn],
  [c("L no impact", { impact: "" }), CHANGE_TEXT.noImpact],
  [c("M no impact date", { impactOn: "" }), CHANGE_TEXT.noImpact],
  [
    c("N made before approval", { madeOn: d(-19), impactOn: d(-19) }),
    CHANGE_TEXT.madeBeforeApproval,
  ],
  [c("O impact after", { impactOn: d(-10) }), CHANGE_TEXT.impactAfter],
  [c("P not made", { madeOn: "" }), CHANGE_TEXT.notMade],
  [c("Q no made by", { madeBy: "" }), CHANGE_TEXT.noMadeBy],
  [c("R no baseline answer", { baseline: "" }), CHANGE_TEXT.noBaseline],
  [c("S baseline no", { baseline: "No" }), CHANGE_TEXT.updateBaseline],
  [c("T not needed", { baseline: "Not needed", requested: d(-200) }), CHANGE_TEXT.complete],
  [c("U same day", { impactOn: d(-15), decidedOn: d(-15) }), CHANGE_TEXT.complete],
];
const okSoft = {
  publisher: "Vendor",
  purpose: "CAM",
  systems: "Office PC",
  list: "Allowed",
  approvedBy: "Owner",
  approvedOn: d(-100),
  reviewed: d(-30),
};
const w = (name, extra = {}) => ({ ...okSoft, name, ...extra });
const SOFTWARE = [
  [w("A ok"), SOFTWARE_TEXT.inOrder],
  [w("B no list", { list: "" }), SOFTWARE_TEXT.noList],
  [w("C no approver", { approvedBy: "" }), SOFTWARE_TEXT.noApprover],
  [w("D no date", { approvedOn: "" }), SOFTWARE_TEXT.noDate],
  [w("E never reviewed", { reviewed: "" }), SOFTWARE_TEXT.noReview],
  [w("F review due", { reviewed: d(-400) }), SOFTWARE_TEXT.reviewDue],
  [w("G denied", { list: "Denied", reviewed: "" }), SOFTWARE_TEXT.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cm-"));
  try {
    const one = {
      baselines: [BASELINES[0][0]],
      changes: [CHANGES[0][0]],
      software: [SOFTWARE[0][0]],
    };
    const cases = {
      filled: buildConfigWorkbook({
        baselines: BASELINES.map(([r]) => r),
        changes: CHANGES.map(([r]) => r),
        software: SOFTWARE.map(([r]) => r),
        cached: false,
      }),
      set: buildConfigWorkbook({
        ...one,
        settings: {
          policy: POLICIES[0],
          installers: INSTALLERS[0],
          monitoring: "Endpoint manager app inventory, weekly",
          logical: "IT provider admin accounts only",
          physical: "Server rack locked; key with owner",
          restrictionsBy: "Owner",
          restrictionsOn: d(-50),
        },
        cached: false,
      }),
      denyEmpty: buildConfigWorkbook({ ...one, settings: { policy: POLICIES[1] }, cached: false }),
      blank: buildConfigWorkbook({ cached: false }),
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
      ["Baselines", BASELINE_COLUMNS, BASELINES],
      ["Change log", CHANGE_COLUMNS, CHANGES],
      ["Software", SOFTWARE_COLUMNS, SOFTWARE],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((x) => x.header),
      );
      const at = cols.findIndex((x) => x.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.type ?? r.system ?? r.name}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((x) => [x[0], x[1]]));
    const s = summary("filled");
    assert.equal(s["System types with a baseline"], String(BASELINES.length));
    assert.equal(s["Baselines in order"], "3");
    assert.equal(
      s["Baselines missing settings, needed ports and services, what is off, or enforcement"],
      "4",
    );
    assert.equal(s["Baselines due for a review or a check of the systems"], "4");
    assert.equal(s["Changes logged"], String(CHANGES.length));
    // B (no date) and T (200 days ago) fall outside the 90 days
    assert.equal(s["Changes requested in the last 90 days"], String(CHANGES.length - 2));
    assert.equal(s["Waiting for a decision"], "1");
    assert.equal(
      s[
        "Changes made out of order (before a decision or approval, after a disapproval, or before the impact analysis)"
      ],
      "4",
    );
    assert.equal(s["Approved changes with no security impact analysis"], "2");
    assert.equal(s["Changes not yet folded into the baseline"], "2");
    assert.equal(s["Software listed as allowed"], String(SOFTWARE.length - 2));
    assert.equal(s["Software listed as denied"], "1");
    assert.equal(s["Software entries due for a review"], "2");
    assert.equal(s["Software policy (Settings)"], "Not chosen");
    assert.equal(s["User installs: who and how monitored (Settings)"], "Not set");
    assert.equal(s["Change restrictions written and approved (Settings)"], "No");
    const verdict = "What an assessor would ask about first";
    assert.match(s[verdict], /^Changes made before they were approved/);
    const ok = summary("set");
    assert.equal(ok["Software policy (Settings)"], POLICIES[0]);
    assert.equal(ok["User installs: who and how monitored (Settings)"], "Set");
    assert.equal(ok["Change restrictions written and approved (Settings)"], "Yes");
    assert.equal(ok[verdict], "Nothing open today");
    assert.match(
      summary("denyEmpty")[verdict],
      /^Deny-list chosen but no software listed as denied/,
    );
    const bl = summary("blank");
    assert.equal(bl["System types with a baseline"], "0");
    assert.match(bl[verdict], /^All sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
