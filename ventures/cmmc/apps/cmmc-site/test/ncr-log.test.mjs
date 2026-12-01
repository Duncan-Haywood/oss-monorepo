// The free NCR log: its headers land on the fields the workspace's NCR import reads, its worked-out
// status agrees with apps/cmmc's ncrStatus (closed; awaiting disposition; rework and repair awaiting
// re-inspection; ready to close), recalculated in LibreOffice where installed, and it is served with
// its page. The app-side test (apps/cmmc/test/unit/ncr-log-import.test.ts) reads it with the
// workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildNcrLogWorkbook,
  COLUMNS,
  COST_FIRST_ROW,
  COST_MONTHS,
  NCR_LOG_FILE,
  NCR_LOG_PATH,
  NCR_ROWS,
  READ_ME,
  STATUS_TEXT,
  summaryLines,
} from "../src/ncr-log.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("every column but the two worked out has a field; headers are unique", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["status", "days"],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /8\.7/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ncr-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[NCR_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${NCR_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${NCR_LOG_FILE}"`), "download link");
    assert.ok(page.includes("Import an NCR log"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(NCR_LOG_PATH));
    assert.ok(files["llms.txt"].includes(NCR_LOG_PATH));
    assert.ok(
      files["what-it-does.html"].includes(NCR_LOG_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(NCR_LOG_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const n = (ref, extra = {}) => ({
  ref,
  found: excelDate(iso(-40)),
  source: "In process",
  part: "P-1",
  qty: 2,
  description: "Bore undersize",
  ...extra,
});
const MONTH_BEFORE_WINDOW = (() => {
  const t = new Date();
  // Day 0 of the month COST_MONTHS - 1 back is the last day of the month before the window.
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - (COST_MONTHS - 1), 0))
    .toISOString()
    .slice(0, 10);
})();
const decided = (d) => ({ disposition: d, dispBy: "Pat", dispOn: excelDate(iso(-39)) });

const NCRS = [
  [n("N-1"), STATUS_TEXT.awaiting_disposition, 40],
  [n("N-2", { ...decided("Rework"), cost: 45 }), STATUS_TEXT.awaiting_reinspection, 40],
  [n("N-3", { ...decided("Repair"), reOn: excelDate(iso(-38)) }), STATUS_TEXT.ready_to_close, 40],
  [n("N-4", { ...decided("Scrap"), cost: 120.5 }), STATUS_TEXT.ready_to_close, 40],
  [
    n("N-5", { ...decided("Scrap"), qty: 5, closed: excelDate(iso(-30)), cost: 300 }),
    STATUS_TEXT.closed,
    10,
  ],
  [n("N-6", { found: excelDate(iso(-5)) }), STATUS_TEXT.awaiting_disposition, 5],
  // Found over a year ago: on the log, not in the twelve-month counts.
  [
    n("N-7", {
      ...decided("Scrap"),
      found: excelDate(iso(-500)),
      dispOn: excelDate(iso(-499)),
      closed: excelDate(iso(-498)),
      cost: 999,
    }),
    STATUS_TEXT.closed,
    2,
  ],
  // The last day of the month twelve months back: inside a rolling EDATE(TODAY(),-12) window but
  // before the first of the twelve month rows, so not in the twelve-month figures either.
  [
    n("N-8", {
      ...decided("Scrap"),
      found: excelDate(MONTH_BEFORE_WINDOW),
      dispOn: excelDate(MONTH_BEFORE_WINDOW),
      closed: excelDate(MONTH_BEFORE_WINDOW),
      qty: 3,
      cost: 77,
    }),
    STATUS_TEXT.closed,
    0,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each NCR's status, days open and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ncr-"));
  try {
    const cases = {
      filled: buildNcrLogWorkbook({ ncrs: NCRS.map(([r]) => r), cached: false }),
      blank: buildNcrLogWorkbook({ cached: false }),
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

    const lines = read("filled", "NCR log").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    NCRS.forEach(([ncr, status, days], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("status")], status, `${ncr.ref} status`);
      assert.equal(Number(cells[col("days")]), days, `${ncr.ref} days open`);
    });
    for (const cells of lines.slice(NCRS.length + 1))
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
    assert.equal(Number(f("NCRs on the log")), NCRS.length);
    assert.equal(Number(f("Found in the last twelve months")), NCRS.length - 2);
    assert.equal(Number(f("Pieces found in the last twelve months")), 2 * 5 + 5);
    assert.equal(Number(f("Open: awaiting disposition")), 2);
    assert.equal(Number(f("Open: awaiting re-inspection")), 1);
    assert.equal(Number(f("Open: ready to close")), 2);
    assert.equal(Number(f("Closed")), 3);
    assert.equal(Number(f("Open more than 30 days")), 4);
    assert.equal(Number(f("Pieces dispositioned scrap (twelve months)")), 2 + 5);
    assert.equal(Number(f("Pieces dispositioned rework (twelve months)")), 2);
    assert.equal(Number(f("Pieces dispositioned use as is (twelve months)")), 0);
    assert.match(f("What an auditor would ask about first"), /^NCRs with no disposition/);
    // Cost: the three costed NCRs of the last twelve months (N-7's 999 is older), by disposition.
    assert.equal(Number(f("Cost recorded in the last twelve months")), 465.5);
    assert.equal(Number(f("NCRs found in the last twelve months with a cost recorded")), 3);
    assert.equal(Number(f("Cost dispositioned scrap (twelve months)")), 420.5);
    assert.equal(Number(f("Cost dispositioned rework (twelve months)")), 45);
    assert.equal(Number(f("Cost dispositioned repair (twelve months)")), 0);
    // Month by month: all of it in the month 40 days back, nothing in the other eleven.
    const summaryRows = read("filled", "Summary").split("\n").map(parse);
    const months = summaryRows
      .slice(COST_FIRST_ROW - 1, COST_FIRST_ROW - 1 + COST_MONTHS)
      .map((r) => Number(r[1]));
    assert.equal(months.length, COST_MONTHS);
    assert.ok(
      months.every((x) => Number.isFinite(x)),
      `months: ${months}`,
    );
    const back = new Date(Date.now() - 40 * DAY);
    const now = new Date();
    const monthsBack =
      (now.getFullYear() - back.getFullYear()) * 12 + now.getMonth() - back.getMonth();
    const want = Array.from({ length: COST_MONTHS }, (_, k) =>
      k === COST_MONTHS - 1 - monthsBack ? 465.5 : 0,
    );
    assert.deepEqual(months, want);
    // The month rows add up to the twelve-month total: one window for both.
    assert.equal(
      months.reduce((a, x) => a + x, 0),
      Number(f("Cost recorded in the last twelve months")),
    );

    const b = sum("blank");
    assert.equal(Number(b("NCRs on the log")), 0);
    assert.match(b("What an auditor would ask about first"), /^The log is empty/);
    assert.equal(Number(b("Cost recorded in the last twelve months")), 0);
    assert.equal(Number(b("NCRs found in the last twelve months with a cost recorded")), 0);
    const blankLines = read("blank", "NCR log").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= NCR_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
