// The free approved supplier list: headers are unique, the worked-out columns are the only ones
// without a field, the copy quotes no ISO text, the build serves it with its page, and LibreOffice
// recalculates each row's Current through and Flow-down check to apps/cmmc's rules
// (supplierCurrency, supplierIssues' order). The app-side test
// (apps/cmmc/test/unit/supplier-list-import.test.ts) reads it with the workspace's own importer.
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
  APPROVAL_TEXT,
  buildSupplierListWorkbook,
  COLUMNS,
  FLOW_TEXT,
  READ_ME,
  SUPPLIER_LIST_FILE,
  SUPPLIER_LIST_PATH,
  SUPPLIER_ROWS,
  summaryLines,
} from "../src/supplier-list.mjs";

test("headers are unique; only the four worked-out and the ISO columns have no field", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    [
      "approval",
      "basis",
      "approvedOn",
      "cert",
      "certExpires",
      "every",
      "lastEval",
      "reevalBy",
      "approvalCheck",
      "through",
      "flowCheck",
    ],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
  assert.ok(COLUMNS.length <= 26, "single-letter columns");
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /8\.4/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-asl-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[SUPPLIER_LIST_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${SUPPLIER_LIST_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${SUPPLIER_LIST_FILE}"`), "download link");
    assert.ok(page.includes("Import a supplier"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(SUPPLIER_LIST_PATH));
    assert.ok(files["llms.txt"].includes(SUPPLIER_LIST_PATH));
    assert.ok(
      files["what-it-does.html"].includes(SUPPLIER_LIST_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(SUPPLIER_LIST_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
/** apps/cmmc addYears: calendar years, 29 February clamped to the 28th. */
function addYears(date, years) {
  const [y, m, dd] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  return new Date(Date.UTC(y + years, m - 1, Math.min(dd, last))).toISOString().slice(0, 10);
}
const addDays = (date, n) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const ready = {
  approval: "Approved",
  every: 12,
  lastEval: d(-30),
  info: "CUI",
  cots: "No",
  level: "CMMC Level 2 (Self)",
  status: "Final Level 2 (Self)",
  statusDate: d(-200),
  affirmed: d(-100),
  clause: "Yes",
  checked: d(-50),
  awarded: d(-40),
};
const s = (name, extra = {}) => ({ name, supplies: "Heat treat", ...ready, ...extra });

// [row, want flow check, want approval check, want current through (ISO) or ""]
const CASES = [
  [s("A Ready"), FLOW_TEXT.ready, "Approved", addYears(iso(-100), 1)],
  [s("B No info", { info: "" }), FLOW_TEXT.noInfo],
  [s("C None", { info: "None" }), FLOW_TEXT.none],
  [s("D COTS", { cots: "Yes" }), FLOW_TEXT.cots],
  [s("E No level", { level: "" }), FLOW_TEXT.noLevel],
  [s("F L1 for CUI", { level: "CMMC Level 1 (Self)" }), FLOW_TEXT.belowCui],
  [s("G No status", { status: "", statusDate: "" }), FLOW_TEXT.noStatus],
  [s("H Below", { level: "CMMC Level 2 (C3PAO)" }), FLOW_TEXT.below],
  [s("I No affirmation", { affirmed: "" }), FLOW_TEXT.noDates],
  // Conditional: 180 days from the status date, here earlier than the affirmation's year.
  [
    s("J Conditional lapsed", {
      status: "Conditional Level 2 (Self)",
      statusDate: d(-181),
      affirmed: d(-181),
    }),
    FLOW_TEXT.notCurrent,
    "Approved",
    addDays(iso(-181), 180),
  ],
  [s("K No clause", { clause: "No" }), FLOW_TEXT.noClause],
  [s("L Not checked", { checked: "" }), FLOW_TEXT.notChecked],
  [s("M Checked late", { checked: d(-10), awarded: d(-20) }), FLOW_TEXT.checkedLate],
  [s("N Ends soon", { affirmed: d(-330) }), FLOW_TEXT.endsSoon, "Approved", addYears(iso(-330), 1)],
  // Final Level 1 lasts a year from its date; the C3PAO status meets a Level 2 (Self) flow-down.
  [
    s("O FCI L1", {
      info: "FCI only",
      level: "CMMC Level 1 (Self)",
      status: "Final Level 1 (Self)",
      statusDate: d(-400),
      affirmed: d(-10),
    }),
    FLOW_TEXT.notCurrent,
    "Approved",
    addYears(iso(-400), 1),
  ],
  [s("P C3PAO above", { status: "Final Level 2 (C3PAO)" }), FLOW_TEXT.ready],
  // 29 February plus a year is 28 February, as the app counts it.
  [
    s("Q Leap", {
      status: "Final Level 2 (Self)",
      statusDate: excelDate("2024-02-29"),
      affirmed: excelDate("2024-02-29"),
    }),
    FLOW_TEXT.notCurrent,
    "Approved",
    "2025-02-28",
  ],
  // the ISO side
  [s("R Pending", { approval: "Pending" }), FLOW_TEXT.ready, APPROVAL_TEXT.notYet],
  [s("S Disqualified", { approval: "Disqualified" }), FLOW_TEXT.ready, APPROVAL_TEXT.disqualified],
  [s("T Cert expired", { certExpires: d(-1) }), FLOW_TEXT.ready, APPROVAL_TEXT.certExpired],
  [s("U Overdue", { lastEval: d(-400) }), FLOW_TEXT.ready, APPROVAL_TEXT.overdue],
  [s("V No interval", { every: "" }), FLOW_TEXT.ready, APPROVAL_TEXT.noDate],
  [
    s("W With conditions", { approval: "Approved with conditions", certExpires: d(0) }),
    FLOW_TEXT.ready,
    "Approved with conditions",
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's checks and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-asl-"));
  try {
    const cases = {
      filled: buildSupplierListWorkbook({ suppliers: CASES.map(([r]) => r), cached: false }),
      blank: buildSupplierListWorkbook({ cached: false }),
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
    const lines = read("filled", "Supplier list").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    CASES.forEach(([sup, flow, approval, through], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("flowCheck")], flow, `${sup.name} flow-down check`);
      if (approval)
        assert.equal(cells[col("approvalCheck")], approval, `${sup.name} approval check`);
      if (through !== undefined)
        assert.equal(asIso(cells[col("through")] ?? ""), through, `${sup.name} through`);
    });
    for (const cells of lines.slice(CASES.length + 1))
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
    const count = (t) => CASES.filter(([, f]) => f === t).length;
    const f = sum("filled");
    assert.equal(Number(f("Suppliers on the list")), CASES.length);
    assert.equal(
      Number(f("Sent FCI or CUI (the clause flows down)")),
      CASES.length - count(FLOW_TEXT.none) - count(FLOW_TEXT.cots) - count(FLOW_TEXT.noInfo),
    );
    assert.equal(Number(f("Of those, ready")), count(FLOW_TEXT.ready) + count(FLOW_TEXT.endsSoon));
    assert.equal(Number(f("Not current: do not send FCI or CUI")), count(FLOW_TEXT.notCurrent));
    assert.equal(Number(f("Not approved yet or disqualified")), 2);
    assert.equal(Number(f("Re-evaluation overdue or certificate expired")), 2);
    assert.equal(asIso(f("Next CMMC status to lapse")), "2025-02-28");
    assert.match(f("What an auditor or prime would ask about first"), /not current/);

    const b = sum("blank");
    assert.equal(Number(b("Suppliers on the list")), 0);
    assert.equal(b("Next CMMC status to lapse"), "None yet");
    assert.match(b("What an auditor or prime would ask about first"), /^The list is empty/);
    const blankLines = read("blank", "Supplier list").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= SUPPLIER_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
