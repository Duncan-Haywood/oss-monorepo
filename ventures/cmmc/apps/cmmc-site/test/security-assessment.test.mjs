// The free CMMC security assessment and continuous monitoring template: headers are unique, the 3
// objectives come from apps/cmmc's official text, the frequency is labelled ours, the build serves the
// workbook with its page and links it from the two CA requirement pages (3.12.1, 3.12.3), and
// LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";
import {
  ALL,
  ASSESSMENT_COLUMNS,
  ASSESSMENT_TEXT,
  buildSecurityAssessmentWorkbook,
  CA_FILE,
  CA_PATH,
  caRequirements,
  familyRows,
  MONITORING_COLUMNS,
  MONITORING_TEXT,
  NIST_IDS,
  objectives,
  READ_ME,
  SCHEDULE_COLUMNS,
  SCHEDULE_TEXT,
  SUGGESTED_DAYS,
  summaryLines,
  WHERE,
} from "../src/security-assessment.mjs";
import { FAMILIES } from "../src/sprs.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [SCHEDULE_COLUMNS, ASSESSMENT_COLUMNS, MONITORING_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("3 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 3);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.equal(o[0].text, "the frequency of security control assessments is defined.");
  assert.match(o.at(-1).text, /monitored on an ongoing basis/);
  assert.equal(WHERE.length, o.length);
  for (const w of WHERE) assert.match(w, /^(Schedule|Assessments|Monitoring):/);
});

test("the schedule covers the 14 families, adding up to all 110 requirements", () => {
  const f = familyRows();
  assert.equal(f.length, 14);
  assert.equal(
    f.reduce((s, x) => s + x.count, 0),
    110,
  );
  // Every requirement but 3.12.4 (no points) carries 1, 3 or 5: the 110 sum to 313 points.
  assert.equal(
    f.reduce((s, x) => s + x.points, 0),
    313,
  );
  assert.deepEqual(
    f.map((x) => x.family),
    FAMILIES.map(([, c]) => c),
  );
});

test("score weights and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  assert.deepEqual(
    caRequirements().map((x) => [x.nistId, x.weight, x.poam.status]),
    [
      ["3.12.1", 5, "no"],
      ["3.12.3", 5, "no"],
    ],
  );
});

test("copy makes no rule up: the frequency is ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(
    all,
    new RegExp(`${SUGGESTED_DAYS}-day assessment cycle is our suggestion, not a rule`),
  );
  assert.match(all, /SP 800-171 sets no frequency/);
  assert.match(all, /32 CFR 170\.16/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from 3.12.1, 3.12.3 and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ca-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[CA_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${CA_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.match(title, /continuous monitoring/i);
    assert.ok(page.includes(`href="/cmmc/${CA_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const slug = `ca-l2-${id.replaceAll(".", "-")}`;
      const req = files[`${slug}.html`];
      assert.ok(req, `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(req.includes(CA_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["ca-l2-3-12-2.html"].includes(CA_PATH.slice(1)), "not on 3.12.2");
    assert.ok(files["sitemap.xml"].includes(CA_PATH));
    assert.ok(files["llms.txt"].includes(CA_PATH));
    assert.ok(files["index.html"].includes(CA_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));

const done = {
  date: d(-30),
  family: "AC",
  requirements: "3.1.1 to 3.1.22",
  method: "All three",
  assessor: "Owner",
  result: "Effective",
};
const A = ASSESSMENT_TEXT;
// Rows 0-2 are complete and feed the Schedule: AC 30 days ago, IA 400 days ago, All 200 days ago.
const ASSESSMENTS = [
  [done, A.complete],
  [{ ...done, family: "IA", requirements: "3.5.1 to 3.5.11", date: d(-400) }, A.complete],
  [{ ...done, family: ALL, requirements: "All", date: d(-200) }, A.complete],
  [{ ...done, date: "" }, A.noDate],
  [{ ...done, family: "AU", date: d(5) }, A.future],
  [{ ...done, family: "" }, A.noFamily],
  [{ ...done, family: "AU", method: "" }, A.noMethod],
  [{ ...done, family: "AU", assessor: "" }, A.noAssessor],
  [{ ...done, family: "AU", result: "" }, A.noResult],
  [{ ...done, family: "AU", result: "Not effective" }, A.noFindings],
  [
    { ...done, family: "AU", result: "Partly effective", findings: "No log review in March" },
    A.noPoam,
  ],
  [
    {
      ...done,
      family: "AU",
      result: "Partly effective",
      findings: "No log review in March",
      poam: "POAM-7",
    },
    A.complete,
  ],
];

// Schedule overrides in family order: AC, AT, AU, CM, IA, IR, ... (the rest stay blank).
const S = SCHEDULE_TEXT;
const SCHEDULE = [
  [{ days: 365 }, S.inOrder], // AC: assessed 30 days ago
  [{ days: 90 }, S.overdue], // AT: only the All row, 200 days ago
  [{ days: 365 }, S.inOrder], // AU: complete row 30 days ago (POAM-7)
  [{}, S.noDays], // CM
  [{ days: 365 }, S.inOrder], // IA: its own row is 400 days old, but All at 200 counts
  [{ days: 100 }, S.overdue], // IR: All at 200 > 100
];

const act = {
  activity: "Read the audit log alerts",
  requirements: "3.3.5",
  days: 7,
  owner: "Office manager",
  last: d(-3),
  lastResult: "No issues",
};
const M = MONITORING_TEXT;
const MONITORING = [
  [act, M.inOrder],
  [{ ...act, requirements: "" }, M.noRequirements],
  [{ ...act, days: "" }, M.noDays],
  [{ ...act, owner: "" }, M.noOwner],
  [{ ...act, last: "" }, M.noLast],
  [{ ...act, last: d(-8) }, M.overdue],
  [{ ...act, last: d(-7) }, M.inOrder],
  [{ ...act, lastResult: "" }, M.noResult],
  [{ ...act, lastResult: "Issues found" }, M.noFollowUp],
  [{ ...act, lastResult: "Issues found", followUp: "Reset the account, POAM-8" }, M.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ca-"));
  try {
    const cases = {
      filled: buildSecurityAssessmentWorkbook({
        schedule: SCHEDULE.map(([r]) => r),
        assessments: ASSESSMENTS.map(([r]) => r),
        monitoring: MONITORING.map(([r]) => r),
        cached: false,
      }),
      noact: buildSecurityAssessmentWorkbook({
        schedule: [{ days: 365 }],
        assessments: [done],
        cached: false,
      }),
      blank: buildSecurityAssessmentWorkbook({ cached: false }),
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
      ["Assessments", ASSESSMENT_COLUMNS, ASSESSMENTS, (r) => `${r.family}/${r.date}/${r.result}`],
      ["Monitoring", MONITORING_COLUMNS, MONITORING, (r) => `${r.last}/${r.days}/${r.lastResult}`],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1][at], want, `${sheet} row ${i + 1} ${label(r)}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }

    const sched = lines("filled", "Schedule");
    assert.deepEqual(
      sched[0],
      SCHEDULE_COLUMNS.map((c) => c.header),
    );
    const at = SCHEDULE_COLUMNS.findIndex((c) => c.check);
    assert.equal(sched.length, 15);
    SCHEDULE.forEach(([, want], i) => {
      assert.equal(sched[i + 1][at], want, `Schedule ${sched[i + 1][0]}`);
    });
    for (const cells of sched.slice(SCHEDULE.length + 1)) assert.equal(cells[at], S.noDays);
    assert.equal(sched[1][0], "AC");
    assert.equal(sched[1][2], String(familyRows()[0].count));

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Families with no frequency set"], "9");
    assert.equal(s["Families never assessed"], "0");
    assert.equal(s["Families whose assessment is overdue"], "2");
    assert.equal(s["Families assessed within their frequency"], "3");
    const okPoints = familyRows()
      .filter((f) => ["AC", "AU", "IA"].includes(f.family))
      .reduce((n, f) => n + f.points, 0);
    assert.equal(s["Points carried by families not in order"], String(313 - okPoints));
    assert.equal(s["Assessments logged"], String(ASSESSMENTS.length));
    assert.equal(s["Assessments short of Effective"], "3");
    assert.equal(s["Findings not on the POA&M"], "1");
    assert.equal(s["Assessments dated in the future"], "1");
    assert.equal(s["Monitoring activities listed"], String(MONITORING.length));
    assert.equal(s["Monitoring activities overdue"], "1");
    assert.equal(s["Issues found with no follow-up"], "1");
    // Assessments: no date, family, method, assessor, result, findings (6). Monitoring: requirements,
    // days, owner, last, result, follow-up (6). The Schedule is not counted here.
    assert.equal(s["Rows with an answer missing"], "12");
    assert.equal(s["What an assessor would ask about first"], "Findings not on the POA&M");

    const n = summary("noact");
    assert.match(n["What an assessor would ask about first"], /^No monitoring activities listed/);
    assert.equal(n["Families never assessed"], "0");
    const b = summary("blank");
    assert.equal(b["Families with no frequency set"], "14");
    assert.match(b["What an assessor would ask about first"], /^No frequency set/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
