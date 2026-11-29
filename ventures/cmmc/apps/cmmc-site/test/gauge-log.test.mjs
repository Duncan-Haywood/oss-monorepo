// The free gauge calibration log: its headers land on the fields the workspace's gauge import reads,
// its worked-out columns agree with apps/cmmc's calibration rules (the due date in calendar months,
// clamped to the month's end; overdue on the due date itself; due soon within 30 days), recalculated
// in LibreOffice where installed, and it is served with its page. The app-side test
// (apps/cmmc/test/unit/gauge-log-import.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildGaugeLogWorkbook,
  COLUMNS,
  GAUGE_LOG_FILE,
  GAUGE_LOG_PATH,
  GAUGE_ROWS,
  HISTORY_COLUMNS,
  READ_ME,
  STATE_TEXT,
  summaryLines,
} from "../src/gauge-log.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("every column but the two worked out has a field; headers are unique", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["due", "state"],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
  // The history sheet must never read as a gauge list: no description or name header.
  for (const c of HISTORY_COLUMNS)
    assert.doesNotMatch(c.header.toLowerCase(), /^(description|name|item|desc)$/);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /7\.1\.5/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-gauge-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[GAUGE_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${GAUGE_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${GAUGE_LOG_FILE}"`), "download link");
    assert.ok(page.includes("Import a gauge list"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(GAUGE_LOG_PATH));
    assert.ok(files["llms.txt"].includes(GAUGE_LOG_PATH));
    assert.ok(
      files["what-it-does.html"].includes(GAUGE_LOG_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(GAUGE_LOG_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const isoDaysFromToday = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
/** apps/cmmc addMonths: calendar months, clamped to the month's end. */
function addMonths(date, months) {
  const [y, m, d] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}
const g = (tag, extra = {}) => ({ tag, description: `Gauge ${tag}`, interval: 12, ...extra });
const today = isoDaysFromToday(0);
const lastFor = (dueInDays) => {
  // a last calibration 12 months before a due date `dueInDays` from today
  const due = isoDaysFromToday(dueInDays);
  const [y, m, d] = due.split("-").map(Number);
  return `${y - 1}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

const GAUGES = [
  // [row, want state, want due (ISO) or ""]
  [g("G-1", { last: excelDate(lastFor(200)), result: "In tolerance" }), STATE_TEXT.current],
  [g("G-2", { last: excelDate(lastFor(10)) }), STATE_TEXT.dueSoon],
  [g("G-3", { last: excelDate(lastFor(30)) }), STATE_TEXT.dueSoon],
  [g("G-4", { last: excelDate(lastFor(0)) }), STATE_TEXT.overdue], // due today: overdue
  [g("G-5", { last: excelDate(lastFor(-40)) }), STATE_TEXT.overdue],
  [g("G-6"), STATE_TEXT.never],
  [g("G-7", { interval: "", last: excelDate(lastFor(100)) }), STATE_TEXT.noInterval],
  [g("G-8", { status: "Reference only", interval: "" }), STATE_TEXT.notInUse],
  [g("G-9", { status: "Retired", last: excelDate(lastFor(-400)) }), STATE_TEXT.notInUse],
  [
    g("G-10", { last: excelDate(lastFor(150)), result: "Out of tolerance" }),
    STATE_TEXT.outOfTolerance,
  ],
  // 31 January plus one month is the last day of February, as the app counts it.
  [g("G-11", { interval: 1, last: excelDate("2025-01-31") }), STATE_TEXT.overdue],
  [
    g("G-12", { status: "In use", interval: 6, last: excelDate(isoDaysFromToday(-1)) }),
    STATE_TEXT.current,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each gauge's due date, state and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-gauge-"));
  try {
    const cases = {
      filled: buildGaugeLogWorkbook({ gauges: GAUGES.map(([r]) => r), cached: false }),
      blank: buildGaugeLogWorkbook({ cached: false }),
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
    const col = (key) => COLUMNS.findIndex((c) => c.key === key);
    // LibreOffice writes a date cell as the day number when "as shown" is off, or as text; read both.
    const asIso = (v) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
      if (/^\d+(\.0+)?$/.test(v))
        return new Date((Number(v) - 25_569) * DAY).toISOString().slice(0, 10);
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v);
      if (m) {
        const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
      }
      return v;
    };

    const lines = read("filled", "Gauge list").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    GAUGES.forEach(([gauge, state], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("state")], state, `${gauge.tag} state`);
      const inUse = !gauge.status || gauge.status === "In use";
      const want =
        inUse && gauge.last && gauge.interval
          ? addMonths(
              new Date((gauge.last - 25_569) * DAY).toISOString().slice(0, 10),
              gauge.interval,
            )
          : "";
      assert.equal(cells[col("due")] ? asIso(cells[col("due")]) : "", want, `${gauge.tag} due`);
    });
    assert.equal(
      asIso(lines[11]?.[col("due")] ?? ""),
      "2025-02-28",
      "31 January + 1 month clamps to 28 February",
    );
    for (const cells of lines.slice(GAUGES.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );

    const sum = (k) => {
      const rows = read(k, "Summary").split("\n").map(parse);
      return (label) => {
        const r = rows.find((x) => x[0] === label);
        assert.ok(r, `${k}: ${label}`);
        return r[1];
      };
    };
    const f = sum("filled");
    assert.equal(asIso(f("Today")), today);
    assert.equal(Number(f("Gauges on the list")), GAUGES.length);
    assert.equal(Number(f("In use (used to accept parts)")), GAUGES.length - 2);
    assert.equal(Number(f("Overdue: do not use to accept parts")), 3);
    assert.equal(Number(f("Due within 30 days")), 2);
    assert.equal(Number(f("Current")), 2);
    assert.equal(Number(f("Never calibrated")), 1);
    assert.equal(Number(f("In use with no interval")), 1);
    assert.equal(Number(f("Last found out of tolerance")), 1);
    assert.equal(asIso(f("Next recalibration due")), "2025-02-28");
    assert.match(f("What an auditor would ask about first"), /^Overdue gauges/);

    const b = sum("blank");
    assert.equal(Number(b("Gauges on the list")), 0);
    assert.equal(b("Next recalibration due"), "None yet");
    assert.match(b("What an auditor would ask about first"), /^The list is empty/);
    const blankLines = read("blank", "Gauge list").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= GAUGE_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
