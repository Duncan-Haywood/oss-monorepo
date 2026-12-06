// The free corrective action log: its headers land on the fields the workspace's corrective-action
// import reads, its worked-out stage agrees with apps/cmmc's caStage (closed; checked and not
// effective; find the cause; take the action; check it worked), its next date due and days open are
// right, recalculated in LibreOffice where installed, and it is served with its page. The app-side test
// (apps/cmmc/test/unit/ca-log-import.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildCaLogWorkbook,
  CA_LOG_FILE,
  CA_LOG_PATH,
  CA_ROWS,
  COLUMNS,
  READ_ME,
  SOURCES,
  STAGE_TEXT,
  SUMMARY,
  summaryLines,
  VERIFY_AFTER_DAYS,
} from "../src/corrective-action-log.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("every column but the three worked out has a field; headers are unique", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["stage", "next", "days"],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
  // A list in a cell is comma separated: no phrase may hold one.
  for (const s of SOURCES) assert.ok(!s.includes(","), s);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /10\.2/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the summary's fixed cells are the lines they name", () => {
  const lines = summaryLines();
  const at = (ref) => String(lines[Number(ref.slice(1)) - 1]?.[0]);
  assert.equal(at(SUMMARY.cas), "Corrective actions on the log");
  assert.equal(at(SUMMARY.cause), `Open: ${STAGE_TEXT.cause.toLowerCase()}`);
  assert.equal(at(SUMMARY.verify), `Open: ${STAGE_TEXT.verify.toLowerCase()}`);
  assert.equal(at(SUMMARY.overdue), "Overdue today");
  assert.equal(at(SUMMARY.verdict), "What an auditor would ask about first");
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ca-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[CA_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${CA_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${CA_LOG_FILE}"`), "download link");
    assert.ok(page.includes("Import a corrective-action log"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(CA_LOG_PATH));
    assert.ok(files["llms.txt"].includes(CA_LOG_PATH));
    assert.ok(
      files["what-it-does.html"].includes(CA_LOG_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(CA_LOG_PATH.slice(1)), "linked from home");
    assert.ok(
      files["ncr-log-template.html"].includes(CA_LOG_PATH.slice(1)),
      "linked from the NCR log",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
const ca = (ref, extra = {}) => ({
  ref,
  raised: d(-40),
  source: "Customer complaint",
  nc: "Bore undersize on 3 of 40",
  owner: "Pat",
  ...extra,
});

// [row, stage, next due (days from today, or null), days open]
const CAS = [
  // No cause yet, due in 10 days.
  [ca("C-1", { due: d(10) }), STAGE_TEXT.cause, 10, 40],
  // Cause found, action overdue.
  [ca("C-2", { cause: "No setup step", due: d(-5) }), STAGE_TEXT.action, -5, 40],
  // Done, no check date: done + 90.
  [
    ca("C-3", { cause: "No setup step", action: "Setup sheet rev D", done: d(-20) }),
    STAGE_TEXT.verify,
    -20 + VERIFY_AFTER_DAYS,
    40,
  ],
  // Done, check date set and passed.
  [
    ca("C-4", { cause: "c", action: "a", done: d(-30), checkDue: d(-1) }),
    STAGE_TEXT.verify,
    -1,
    40,
  ],
  // Checked and not effective: open, nothing more due from this row.
  [
    ca("C-5", { cause: "c", action: "a", done: d(-30), checked: d(-2), effective: "No" }),
    STAGE_TEXT.not_effective,
    null,
    40,
  ],
  // Closed.
  [
    ca("C-6", {
      source: "Internal audit",
      cause: "c",
      action: "a",
      done: d(-35),
      checked: d(-12),
      effective: "Yes",
      closed: d(-10),
    }),
    STAGE_TEXT.closed,
    null,
    30,
  ],
  // Raised over a year ago, still open with no cause: on the log, not in the twelve-month counts.
  [ca("C-7", { raised: d(-500), source: "Supplier problem" }), STAGE_TEXT.cause, null, 500],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each action's stage, next due, days open and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ca-"));
  try {
    const cases = {
      filled: buildCaLogWorkbook({ cas: CAS.map(([r]) => r), cached: false }),
      blank: buildCaLogWorkbook({ cached: false }),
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
    // LibreOffice writes a date cell in its locale's format (M/D/YYYY here); read either.
    const isoOf = (v) => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
      return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : v;
    };

    const lines = read("filled", "Corrective actions").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    CAS.forEach(([row, stage, next, days], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("stage")], stage, `${row.ref} stage`);
      assert.equal(
        isoOf(cells[col("next")]),
        next === null ? "" : iso(next),
        `${row.ref} next due`,
      );
      assert.equal(Number(cells[col("days")]), days, `${row.ref} days open`);
    });
    for (const cells of lines.slice(CAS.length + 1))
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
    assert.equal(Number(f("Corrective actions on the log")), CAS.length);
    assert.equal(Number(f("Raised in the last twelve months")), CAS.length - 1);
    assert.equal(Number(f(`Open: ${STAGE_TEXT.cause.toLowerCase()}`)), 2);
    assert.equal(Number(f(`Open: ${STAGE_TEXT.action.toLowerCase()}`)), 1);
    assert.equal(Number(f(`Open: ${STAGE_TEXT.verify.toLowerCase()}`)), 2);
    assert.equal(Number(f(`Open: ${STAGE_TEXT.not_effective.toLowerCase()}`)), 1);
    assert.equal(Number(f("Closed")), 1);
    // C-2 (action 5 days late) and C-4 (check a day late).
    assert.equal(Number(f("Overdue today")), 2);
    // C-1 only.
    assert.equal(Number(f("Due in the next 14 days")), 1);
    // C-7.
    assert.equal(Number(f("Open more than 90 days")), 1);
    assert.equal(Number(f("Checked and found not effective (twelve months)")), 1);
    assert.equal(Number(f("Raised from: customer complaint (twelve months)")), 5);
    assert.equal(Number(f("Raised from: internal audit (twelve months)")), 1);
    assert.equal(Number(f("Raised from: supplier problem (twelve months)")), 0);
    assert.match(f("What an auditor would ask about first"), /^Actions past their due date/);

    const b = sum("blank");
    assert.equal(Number(b("Corrective actions on the log")), 0);
    assert.equal(Number(b("Overdue today")), 0);
    assert.match(b("What an auditor would ask about first"), /^The log is empty/);
    const blankLines = read("blank", "Corrective actions").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= CA_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
