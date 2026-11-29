// The free CMMC risk assessment template: headers are unique, the objectives come from apps/cmmc's
// official text, points and POA&M verdicts come from sprs.mjs/poam-rules.mjs, the build serves the
// workbook with its page and links it from the three RA requirement pages, and LibreOffice
// recalculates each row's worked-out cells and the Summary.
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
  buildRiskWorkbook,
  DEFAULTS,
  objectives,
  READ_ME,
  RISK_COLUMNS,
  RISK_FILE,
  RISK_PATH,
  RISK_TEXT,
  raRequirements,
  SCAN_COLUMNS,
  SCAN_TEXT,
  SETTINGS_ROWS,
  SUMMARY,
  summaryLines,
  VULN_COLUMNS,
  VULN_TEXT,
  WHERE,
} from "../src/risk-assessment.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [RISK_COLUMNS, VULN_COLUMNS, SCAN_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("nine objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.deepEqual(
    o.map((x) => x.nistId),
    ["3.11.1", "3.11.1", "3.11.2", "3.11.2", "3.11.2", "3.11.2", "3.11.2", "3.11.3", "3.11.3"],
  );
  assert.equal(o[7].text, "vulnerabilities are identified.");
  assert.equal(WHERE.length, o.length);
  // objectives 1 and 3 are "the frequency ... is defined": both answered on Settings
  assert.match(o[0].text, /frequency .* is defined/);
  assert.match(o[2].text, /frequency .* is defined/);
  assert.match(WHERE[0], /^Settings/);
  assert.match(WHERE[2], /^Settings/);
});

test("points and POA&M verdicts come from the score data", () => {
  const r = raRequirements();
  assert.deepEqual(
    r.map((x) => [x.code, x.weight, x.poam.status]),
    [
      ["RA.L2-3.11.1", 3, "no"],
      ["RA.L2-3.11.2", 5, "no"],
      ["RA.L2-3.11.3", 1, "yes"],
    ],
  );
});

test("copy makes no rule up: frequencies, scale and windows are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[1]))].join(" ");
  assert.match(all, /set no frequency, scale or deadline/);
  assert.match(all, /our defaults, not a rule/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
  assert.deepEqual(
    SETTINGS_ROWS.map((s) => s[2]),
    [DEFAULTS.riskMonths, DEFAULTS.scanDays, 15, 30, 90, 180],
  );
});

test("the build serves the workbook next to its page, linked from the RA pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-risk-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[RISK_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${RISK_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${RISK_FILE}"`), "download link");
    for (const id of ["3-11-1", "3-11-2", "3-11-3"]) {
      assert.ok(page.includes(`href="/cmmc/ra-l2-${id}"`), `links ra-l2-${id}`);
      assert.ok(files[`ra-l2-${id}.html`].includes(RISK_PATH.slice(1)), `ra-l2-${id} links back`);
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(RISK_PATH.slice(1)), "only on RA pages");
    assert.ok(files["sitemap.xml"].includes(RISK_PATH));
    assert.ok(files["llms.txt"].includes(RISK_PATH));
    assert.ok(files["index.html"].includes(RISK_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okRisk = {
  asset: "File server",
  threat: "Ransomware through a phishing email",
  likelihood: "Medium",
  impact: "High",
  owner: "J. Smith",
  response: "Reduce",
  action: "3.5.3 MFA on email",
  due: d(30),
  status: "In progress",
  assessed: d(-60),
};
const rk = (id, extra = {}) => ({ id, ...okRisk, ...extra });
// [row, expected Check, expected Risk level]
const RISKS = [
  [rk("A ok"), RISK_TEXT.inOrder, "High"],
  [rk("B no threat", { threat: "" }), RISK_TEXT.noThreat, "High"],
  [rk("C no rating", { impact: "" }), RISK_TEXT.noRating, ""],
  [rk("D no owner", { owner: "" }), RISK_TEXT.noOwner, "High"],
  [rk("E no status", { status: "" }), RISK_TEXT.noStatus, "High"],
  [rk("F no response", { response: "" }), RISK_TEXT.noResponse, "High"],
  [rk("G accepted", { status: "Accepted", response: "Accept" }), RISK_TEXT.noAcceptor, "High"],
  [rk("H high no due", { due: "" }), RISK_TEXT.highNoDue, "High"],
  [rk("I overdue", { due: d(-2), likelihood: "Low" }), RISK_TEXT.overdue, "Medium"],
  [
    rk("J never", { assessed: "", likelihood: "Low", impact: "Low" }),
    RISK_TEXT.neverAssessed,
    "Low",
  ],
  [rk("K old", { assessed: d(-400), status: "Done" }), RISK_TEXT.reassess, "High"],
  [
    rk("L accepted ok", { status: "Accepted", response: "Accept", acceptedBy: "Owner" }),
    RISK_TEXT.inOrder,
    "High",
  ],
];
const okVuln = {
  found: d(-5),
  system: "VPN client",
  target: "Application",
  source: "Vendor advisory",
  finding: "CVE-2026-0001",
  severity: "High",
  status: "Open",
};
const vn = (system, extra = {}) => ({ ...okVuln, system, ...extra });
const VULNS = [
  [vn("A open"), VULN_TEXT.open],
  [vn("B no date", { found: "" }), VULN_TEXT.noDate],
  [vn("C no severity", { severity: "" }), VULN_TEXT.noSeverity],
  [vn("D no status", { status: "" }), VULN_TEXT.noStatus],
  [vn("E accepted", { status: "Risk accepted" }), VULN_TEXT.noRisk],
  [vn("F fixed no date", { status: "Fixed" }), VULN_TEXT.noFixDate],
  [vn("G no rescan", { status: "Fixed", fixed: d(-1) }), VULN_TEXT.noRescan],
  [vn("H overdue", { found: d(-40) }), VULN_TEXT.overdue],
  [
    vn("I late", { found: d(-40), status: "Fixed", fixed: d(-1), verified: "Yes" }),
    VULN_TEXT.fixedLate,
  ],
  [vn("J closed", { status: "Fixed", fixed: d(-1), verified: "Yes" }), VULN_TEXT.closed],
  [vn("K accepted ok", { status: "Risk accepted", riskId: "L accepted ok" }), VULN_TEXT.closed],
  // Low gets 180 days: 40 days old is still inside
  [vn("L low", { found: d(-40), severity: "Low" }), VULN_TEXT.open],
];
const okScan = {
  date: d(-10),
  kind: "Scheduled",
  covers: "Both",
  tool: "Scanner",
  report: "r.pdf",
};
const sc = (by, extra = {}) => ({ ...okScan, by, ...extra });
const SCANS = [
  [sc("A ok"), SCAN_TEXT.recorded],
  [sc("B no date", { date: "" }), SCAN_TEXT.noDate],
  [sc("C no kind", { kind: "" }), SCAN_TEXT.noKind],
  [sc("D no covers", { covers: "" }), SCAN_TEXT.noCovers],
  [sc("E no tool", { tool: "" }), SCAN_TEXT.noTool],
  [sc("F no report", { report: "" }), SCAN_TEXT.noReport],
  [sc("G systems later", { date: d(-3), covers: "Systems" }), SCAN_TEXT.recorded],
  [
    sc("H new vuln", { date: d(-2), kind: "New vulnerability", covers: "Applications" }),
    SCAN_TEXT.recorded,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's worked-out cells and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-risk-"));
  try {
    const cases = {
      filled: buildRiskWorkbook({
        risks: RISKS.map(([r]) => r),
        vulns: VULNS.map(([r]) => r),
        scans: SCANS.map(([r]) => r),
        cached: false,
      }),
      blank: buildRiskWorkbook({ cached: false }),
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
      ["Risks", RISK_COLUMNS, RISKS],
      ["Vulnerabilities", VULN_COLUMNS, VULNS],
      ["Scans", SCAN_COLUMNS, SCANS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.id ?? r.system ?? r.by}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const risks = lines("filled", "Risks");
    const lv = RISK_COLUMNS.findIndex((c) => c.key === "level");
    for (const [i, [r, , level]] of RISKS.entries())
      assert.equal(risks[i + 1][lv], level, `level ${r.id}`);
    // Fix by: found + the severity's window (High 30 days)
    const vulns = lines("filled", "Vulnerabilities");
    const fb = VULN_COLUMNS.findIndex((c) => c.key === "fixBy");
    const fo = VULN_COLUMNS.findIndex((c) => c.key === "found");
    const asDay = (s) => Date.parse(s);
    assert.equal((asDay(vulns[1][fb]) - asDay(vulns[1][fo])) / DAY, DEFAULTS.fixDays.High);
    assert.equal(vulns[2][fb], "", "no date, no Fix by");

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Risks listed"], String(RISKS.length));
    // High and Open/In progress: A, B, D, F, H (E has no status, G and L accepted, K done)
    assert.equal(s["High risks open or in progress"], "5");
    assert.equal(s["Risk actions overdue"], "1");
    assert.equal(s["Risks due for reassessment or never assessed"], "2");
    assert.equal(s["Vulnerabilities logged"], String(VULNS.length));
    assert.equal(s.Open, "3");
    assert.equal(s["Open past their fix-by date"], "1");
    assert.equal(s["Fixed, waiting for a rescan"], "1");
    assert.equal(s["Fixed after their window"], "1");
    assert.equal(s["Scans run for a new vulnerability"], "1");
    // last scheduled scan of systems is G (3 days ago); of applications, A (10 days ago)
    assert.ok(
      asDay(s["Last scheduled scan of systems"]) > asDay(s["Last scheduled scan of applications"]),
    );
    assert.equal(
      (asDay(s["Next scheduled scan due"]) - asDay(s["Last scheduled scan of applications"])) / DAY,
      DEFAULTS.scanDays,
    );
    assert.match(s["What an assessor would ask about first"], /^Vulnerabilities open past/);
    const b = summary("blank");
    assert.equal(b["Risks listed"], "0");
    assert.equal(b["Last scheduled scan of systems"], "None recorded");
    assert.equal(b["Next scheduled scan due"], "Now");
    assert.match(b["What an assessor would ask about first"], /^All three sheets are empty/);
    assert.equal(SUMMARY.verdict, `B${summaryLines().findIndex(([k]) => k === "verdict") + 1}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
