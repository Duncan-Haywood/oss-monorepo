// The free document master list: its headers land on the fields the workspace's master list import
// reads, its worked-out next review date and check agree with apps/cmmc's import (the later of approval
// and last review plus the interval; released only with a revision and an approval date), recalculated
// in LibreOffice where installed, and it is served with its page. The app-side test
// (apps/cmmc/test/unit/document-master-list-import.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildDocumentListWorkbook,
  CHECK_TEXT,
  COLUMNS,
  DOC_LIST_FILE,
  DOC_LIST_PATH,
  DOC_ROWS,
  READ_ME,
  summaryLines,
} from "../src/document-master-list.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("every column but the check has a field; headers are unique", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["check"],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /7\.5/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-doclist-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[DOC_LIST_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${DOC_LIST_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${DOC_LIST_FILE}"`), "download link");
    assert.ok(page.includes("Import a master list"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(DOC_LIST_PATH));
    assert.ok(files["llms.txt"].includes(DOC_LIST_PATH));
    assert.ok(
      files["what-it-does.html"].includes(DOC_LIST_PATH.slice(1)),
      "linked from what it does",
    );
    assert.ok(files["index.html"].includes(DOC_LIST_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
// The app's addMonths (and EDATE): the same day n months on, clamped to the month's end.
const addMonths = (date, months) => {
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
};
// LibreOffice writes the date as shown (MM/DD/YYYY in its default locale) or as a day number.
const asIso = (v) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
  if (m) return `${m[3]}-${m[1]}-${m[2]}`;
  return new Date(Date.UTC(1899, 11, 30) + Number(v) * DAY).toISOString().slice(0, 10);
};

const doc = (number, extra = {}) => ({
  number,
  title: `Doc ${number}`,
  origin: "Internal",
  rev: "B",
  approvedBy: "Pat",
  approvedOn: excelDate(iso(-100)),
  every: "12",
  ...extra,
});

// [row, expected check, expected next review (ISO) or ""]
const DOCS = [
  [doc("D-1"), CHECK_TEXT.ok, addMonths(iso(-100), 12)],
  // Reviewed after approval: due counts from the review.
  [doc("D-2", { lastReviewed: excelDate(iso(-10)) }), CHECK_TEXT.ok, addMonths(iso(-10), 12)],
  // Approved over a year ago, not reviewed since.
  [doc("D-3", { approvedOn: excelDate(iso(-400)) }), CHECK_TEXT.overdue, addMonths(iso(-400), 12)],
  // Due in about 30 days.
  [doc("D-4", { approvedOn: excelDate(addMonths(iso(30), -12)) }), CHECK_TEXT.dueSoon, iso(30)],
  // A month-end approval clamps as the app does.
  [doc("D-5", { approvedOn: excelDate("2025-08-31"), every: "None" }), CHECK_TEXT.ok, ""],
  [doc("D-6", { approvedBy: "" }), CHECK_TEXT.noApprover, addMonths(iso(-100), 12)],
  [doc("D-7", { approvedOn: "" }), CHECK_TEXT.neverReleased, ""],
  [doc("D-8", { status: "Draft" }), CHECK_TEXT.neverReleased, ""],
  [
    doc("D-9", { origin: "External", approvedBy: "", approvedOn: "" }),
    CHECK_TEXT.externalNotRecorded,
    "",
  ],
  // External, released: no approver needed.
  [
    doc("D-10", { origin: "External", approvedBy: "", every: "24" }),
    CHECK_TEXT.ok,
    addMonths(iso(-100), 24),
  ],
  [doc("D-11", { status: "Obsolete", withdrawn: excelDate(iso(-5)) }), CHECK_TEXT.obsolete, ""],
  // A fixed date, so its check moves with today: OK until 60 days out, then due soon, then overdue
  // (it was pinned to OK and failed from 2026-12-02 on).
  [
    doc("D-12", { approvedOn: excelDate("2024-01-31"), every: "36" }),
    "2027-01-31" < iso(0)
      ? CHECK_TEXT.overdue
      : "2027-01-31" <= iso(60)
        ? CHECK_TEXT.dueSoon
        : CHECK_TEXT.ok,
    "2027-01-31",
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each document's next review, check and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-doclist-"));
  try {
    const cases = {
      filled: buildDocumentListWorkbook({ docs: DOCS.map(([r]) => r), cached: false }),
      blank: buildDocumentListWorkbook({ cached: false }),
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
        "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,false,false,false,false,-1",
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

    const lines = read("filled", "Master list").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    DOCS.forEach(([d, check, due], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("check")], check, `${d.number} check`);
      const got = cells[col("due")];
      assert.equal(got ? asIso(got) : "", due, `${d.number} next review`);
    });
    for (const cells of lines.slice(DOCS.length + 1))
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
    assert.equal(Number(f("Documents on the list")), DOCS.length);
    assert.equal(Number(f("External documents (customer, standard, supplier)")), 2);
    assert.equal(Number(f("Obsolete, kept for the record")), 1);
    assert.equal(Number(f("Not released (no revision with an approval date)")), 3);
    assert.equal(Number(f("Released with no approver")), 1);
    const count = (text) => DOCS.filter(([, check]) => check === text).length;
    assert.equal(Number(f("Reviews overdue")), count(CHECK_TEXT.overdue));
    assert.equal(Number(f("Reviews due within 60 days")), count(CHECK_TEXT.dueSoon));
    assert.match(f("What an auditor would ask about first"), /^Reviews overdue/);

    const b = sum("blank");
    assert.equal(Number(b("Documents on the list")), 0);
    assert.match(b("What an auditor would ask about first"), /^The list is empty/);
    const blankLines = read("blank", "Master list").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= DOC_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
