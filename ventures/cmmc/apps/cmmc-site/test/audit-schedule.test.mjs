// The free internal audit schedule: its headers are the workspace export's and land on the fields the
// audit schedule import reads, its Check follows the import's order (a row with no planned date, scope
// or auditor left out; done only with a date done not in the future; cancelled; then overdue, due soon
// or planned), and the Summary's section coverage uses the workspace's twelve-month window,
// recalculated in LibreOffice where installed. It is served with its page. The app-side test
// (apps/cmmc/test/unit/audit-schedule-template.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  AUDIT_ROWS,
  AUDIT_SCHEDULE_FILE,
  AUDIT_SCHEDULE_PATH,
  buildAuditScheduleWorkbook,
  CHECK,
  CLAUSE_EXAMPLES,
  COLUMNS,
  FROM_COL,
  PARTS,
  READ_ME,
  READING_SHEET,
  SECTIONS,
  SUMMARY,
  summaryLines,
} from "../src/audit-schedule.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("every column but the check has a field; headers are unique and are the export's", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["check"],
  );
  // apps/cmmc internal-audits.ts auditProgrammeCsv, in its order.
  assert.deepEqual(headers.slice(0, -1), [
    "Audit",
    "Process",
    "ISO 9001 clauses",
    "Planned",
    "Auditor",
    "Status",
    "Done on",
    "Summary",
  ]);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /9\.2/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
  assert.equal(SECTIONS.length, 7);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-audit-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[AUDIT_SCHEDULE_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${AUDIT_SCHEDULE_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${AUDIT_SCHEDULE_FILE}"`), "download link");
    assert.ok(page.includes("Import an audit schedule"), "names the app's button");
    assert.ok(page.includes("Download programme (CSV)"), "names the app's export");
    assert.ok(files["sitemap.xml"].includes(AUDIT_SCHEDULE_PATH));
    assert.ok(files["llms.txt"].includes(AUDIT_SCHEDULE_PATH));
    assert.ok(
      files["what-it-does.html"].includes(AUDIT_SCHEDULE_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(AUDIT_SCHEDULE_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
const a = (title, extra = {}) => ({
  title,
  process: "Production",
  planned: d(60),
  auditor: "Pat",
  ...extra,
});

// [row, Check]. Sections each row touches are noted for the coverage table below.
const AUDITS = [
  // Section 8, done 100 days ago: done in the window.
  [
    a("A-1", { clauses: "8.4; 8.5.1", planned: d(-110), done: d(-100), status: "Done" }),
    CHECK.done,
  ],
  // Section 7 and 9, planned in 60 days.
  [a("A-2", { clauses: "7.1.5, 9.2" }), CHECK.planned],
  // Section 6, planned in 10 days.
  [a("A-3", { clauses: "6", planned: d(10) }), CHECK.soon],
  // Section 5, overdue.
  [a("A-4", { clauses: "5.3", planned: d(-5) }), CHECK.overdue],
  // Section 4, done 400 days ago: outside the window, and nothing planned.
  [a("A-5", { clauses: "4.1", planned: d(-410), done: d(-400) }), CHECK.done],
  // Section 10, cancelled: not covered.
  [a("A-6", { clauses: "10.2", status: "Cancelled" }), CHECK.cancelled],
  // Says done with no date: still to do (the import brings it in planned). Section 10.
  [a("A-7", { clauses: "10.3", status: "Done" }), CHECK.doneNoDate],
  // A done date in the future: still to do. No clauses, so no section.
  [a("A-8", { done: d(3) }), CHECK.futureDone],
  // Left out: no auditor, no date, no scope.
  [a("A-9", { clauses: "8", auditor: "" }), CHECK.noAuditor],
  [a("A-10", { clauses: "8", planned: "" }), CHECK.noDate],
  [a("A-11", { process: "" }), CHECK.noScope],
  // A month typed as text: the import reads it, this sheet flags it; still to do. Section 9.
  [a("A-12", { clauses: "9.3", planned: "March 2027" }), CHECK.textDate],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each row's check and the Summary's coverage to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-audit-"));
  try {
    const cases = {
      filled: buildAuditScheduleWorkbook({ audits: AUDITS.map(([r]) => r), cached: false }),
      blank: buildAuditScheduleWorkbook({ cached: false }),
      ranges: buildAuditScheduleWorkbook({
        audits: [
          a("Cross-section", { clauses: "Clauses 4-6" }),
          a("Split", { clauses: "8.5 to 9.1" }),
        ],
        cached: false,
      }),
      examples: buildAuditScheduleWorkbook({
        audits: CLAUSE_EXAMPLES.map(([clauses], i) => a(`E-${i}`, { clauses })),
        cached: false,
      }),
      all: buildAuditScheduleWorkbook({
        audits: [a("Whole system", { clauses: "All", planned: d(-20), done: d(-10) })],
        cached: false,
      }),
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
    const checkCol = COLUMNS.findIndex((c) => c.key === "check");

    const lines = read("filled", "Audit programme").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    AUDITS.forEach(([audit, check], i) => {
      assert.equal(lines[i + 1]?.[checkCol], check, `${audit.title} check`);
    });
    for (const cells of lines.slice(AUDITS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        "blank rows stay blank",
      );
    assert.equal(lines.length, 1 + AUDIT_ROWS, `${AUDIT_ROWS} rows`);

    const summary = (k) => read(k, "Summary").split("\n").map(parse);
    const at = (rows, ref) => {
      const r = Number(ref.slice(1)) - 1;
      const c = ref.charCodeAt(0) - 65;
      return rows[r]?.[c];
    };
    const s = summary("filled");
    assert.equal(Number(at(s, SUMMARY.audits)), AUDITS.length);
    assert.equal(Number(at(s, SUMMARY.doneLastYear)), 1);
    // A-2, A-3, A-4, A-7, A-8, A-12.
    assert.equal(Number(at(s, SUMMARY.stillToDo)), 6);
    assert.equal(Number(at(s, SUMMARY.overdue)), 1);
    assert.equal(Number(at(s, SUMMARY.soon)), 1);
    assert.equal(Number(at(s, SUMMARY.cancelled)), 1);
    assert.equal(Number(at(s, SUMMARY.leftOut)), 3);
    // Sections 4..10: [done in window, still to do, covered].
    const want = {
      4: [0, 0, "No"],
      5: [0, 1, "Yes"],
      6: [0, 1, "Yes"],
      7: [0, 1, "Yes"],
      8: [1, 0, "Yes"],
      9: [0, 2, "Yes"],
      10: [0, 1, "Yes"],
    };
    SECTIONS.forEach(([n], k) => {
      const r = s[SUMMARY.sections - 1 + k] ?? [];
      assert.ok(r[0]?.startsWith(`${n} `), `section ${n} row: ${r[0]}`);
      assert.deepEqual([Number(r[1]), Number(r[2]), r[3]], want[n], `section ${n}`);
    });
    assert.match(at(s, SUMMARY.verdict), /^1 of 7 sections not audited/);

    const b = summary("blank");
    assert.equal(Number(at(b, SUMMARY.audits)), 0);
    assert.match(at(b, SUMMARY.verdict), /programme is empty/);

    const all = summary("all");
    SECTIONS.forEach(([n], k) => {
      const r = all[SUMMARY.sections - 1 + k] ?? [];
      assert.deepEqual([Number(r[1]), r[3]], [1, "Yes"], `"All" covers section ${n}`);
    });
    assert.match(at(all, SUMMARY.verdict), /^Every section audited/);

    // Ranges count every section they reach: "Clauses 4-6" is 4, 5 and 6; "8.5 to 9.1" is 8 and 9.
    const ranges = summary("ranges");
    SECTIONS.forEach(([n], k) => {
      const r = ranges[SUMMARY.sections - 1 + k] ?? [];
      const hit = [4, 5, 6, 8, 9].includes(Number(n));
      assert.deepEqual([Number(r[2]), r[3]], hit ? [1, "Yes"] : [0, "No"], `range, section ${n}`);
    });

    // Each example cell, read by the hidden sheet, to the sections the workspace's import reads.
    const col = (c) => c.charCodeAt(0) - 65;
    const reading = read("examples", READING_SHEET).split("\n").map(parse);
    CLAUSE_EXAMPLES.forEach(([clauses, want], i) => {
      const cells = reading[i + 1] ?? [];
      const got = SECTIONS.map(([n]) => Number(n)).filter((n) => {
        for (let p = 1; p <= PARTS; p++) {
          const from = Number(cells[col(FROM_COL(p))]);
          const to = Number(cells[col(FROM_COL(p)) + PARTS]);
          if (from <= n && to >= n) return true;
        }
        return false;
      });
      assert.deepEqual(got, want, `"${clauses}" reads as ${cells[0]}`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
