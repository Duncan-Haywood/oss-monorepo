// The free training records template: the People sheet's first nineteen headers are the app's own
// People export, the worked-out columns are the only ones without a field, the requirement text is the
// official extract's, the build serves it with its page, and LibreOffice recalculates each row's Next
// due and Check today to apps/cmmc's rules (trainingStatus, checkPersonnel's order). The app-side test
// (apps/cmmc/test/unit/training-records-import.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";
import {
  buildTrainingRecordsWorkbook,
  CHECK_TEXT,
  COLUMNS,
  NIST_IDS,
  NOT_TRAINED,
  objectives,
  PEOPLE_ROWS,
  READ_ME,
  requirements,
  summaryLines,
  TRAINING_FILE,
  TRAINING_PATH,
  WHERE,
} from "../src/training-records.mjs";

test("only the three Next due columns and Check today have no field; each field once", () => {
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["awarenessDue", "roleBasedDue", "insiderThreatDue", "check"],
  );
  const fields = COLUMNS.filter((c) => c.imported).map((c) => c.imported);
  assert.equal(new Set(fields).size, fields.length);
  assert.ok(COLUMNS.length <= 26, "single-letter columns");
  assert.equal(
    COLUMNS.findIndex((c) => c.key === "check"),
    19,
    "nineteen export columns first",
  );
});

test("requirement text and objectives are the official extract's; one place for each objective", () => {
  for (const r of requirements())
    assert.equal(r.text, official.level2.find((x) => x.nistId === r.nistId).text);
  const n = NIST_IDS.reduce(
    (a, id) => a + official.level2.find((x) => x.nistId === id).objectives.length,
    0,
  );
  assert.equal(objectives().length, n);
  assert.equal(WHERE.length, n);
});

test("the copy says the interval is the shop's choice and claims no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no interval|does not set how often/);
  assert.doesNotMatch(all, /endorsed by|certified by|DoD[- ]approved/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-trn-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[TRAINING_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${TRAINING_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${TRAINING_FILE}"`), "download link");
    assert.ok(page.includes("Import\nroster or completions"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(TRAINING_PATH));
    assert.ok(files["llms.txt"].includes(TRAINING_PATH));
    const slug = TRAINING_PATH.slice(1);
    assert.ok(files["what-it-does.html"].includes(slug), "linked from what it does");
    assert.ok(files["index.html"].includes(slug), "linked from home");
    for (const p of ["at-l2-3-2-1", "at-l2-3-2-2", "at-l2-3-2-3", "ps-l2-3-9-1", "ps-l2-3-9-2"])
      assert.ok(files[`${p}.html`]?.includes(slug), `linked from ${p}`);
    assert.ok(!files["ac-l2-3-1-1.html"].includes(slug), "not on unrelated requirements");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
/** apps/cmmc addMonths: the same day, or the target month's last day. */
function addMonths(date, months) {
  const [y, m, dd] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(dd, last))).toISOString().slice(0, 10);
}

const base = {
  jobTitle: "Machinist",
  cuiAccess: "Yes",
  securityDuties: "No",
  screenedOn: d(-400),
  screeningMethod: "Background check",
  accessGrantedOn: d(-390),
  awarenessOn: d(-100),
  insiderThreatOn: d(-100),
};
const p = (name, extra = {}) => ({ name, ...base, ...extra });

// [row, want check, want awareness Next due (ISO, "Not trained" or "")]
const CASES = [
  [p("A Complete"), CHECK_TEXT.complete, addMonths(iso(-100), 12)],
  [p("B No awareness", { awarenessOn: "" }), CHECK_TEXT.awarenessMissing, NOT_TRAINED],
  [p("C Awareness overdue", { awarenessOn: d(-400) }), CHECK_TEXT.awarenessOverdue],
  [
    p("D Duties untrained", { securityDuties: "Yes", dutiesDescription: "Backups" }),
    CHECK_TEXT.roleBasedMissing,
  ],
  [
    p("E Role overdue", {
      securityDuties: "Yes",
      dutiesDescription: "Firewall",
      roleBasedOn: d(-370),
    }),
    CHECK_TEXT.roleBasedOverdue,
  ],
  [p("F No insider", { insiderThreatOn: "" }), CHECK_TEXT.insiderMissing],
  [p("G Insider overdue", { insiderThreatOn: d(-380) }), CHECK_TEXT.insiderOverdue],
  [p("H Duties blank", { securityDuties: "Yes", roleBasedOn: d(-10) }), CHECK_TEXT.noDuties],
  [p("I Not screened", { screenedOn: "" }), CHECK_TEXT.noScreening],
  [p("J Screened late", { screenedOn: d(-380) }), CHECK_TEXT.screenedLate],
  [p("K No CUI, not screened", { cuiAccess: "No", screenedOn: "" }), CHECK_TEXT.complete],
  [p("L Due soon", { awarenessOn: d(-350) }), CHECK_TEXT.dueSoon],
  [
    p("M Left, removed", {
      leftOn: d(-30),
      departureKind: "Left the organization",
      accessRemovedOn: d(-30),
    }),
    CHECK_TEXT.removed,
    "",
  ],
  [
    p("N Left, not removed", { leftOn: d(-30), departureKind: "Left the organization" }),
    CHECK_TEXT.noRemoval,
  ],
  [p("O Left, no kind", { leftOn: d(-30) }), CHECK_TEXT.noDeparture],
  [
    p("P Kind, no date", { departureKind: "Transferred to a role without this access" }),
    CHECK_TEXT.departureNoDate,
  ],
  // 31 January plus a month is the end of February, as the app counts it.
  [
    p("Q End of month", { awarenessOn: excelDate("2025-01-31"), insiderThreatOn: d(-10) }),
    CHECK_TEXT.awarenessOverdue,
    addMonths("2025-01-31", 12),
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Next due, Check today and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-trn-"));
  try {
    const cases = {
      filled: buildTrainingRecordsWorkbook({ people: CASES.map(([r]) => r), cached: false }),
      blank: buildTrainingRecordsWorkbook({ cached: false }),
    };
    const names = Object.entries(cases).map(([k, bytes]) => {
      const f = join(dir, `${k}.xlsx`);
      writeFileSync(f, bytes);
      return f;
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
    const lines = read("filled", "People").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    CASES.forEach(([person, check, due], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("check")], check, `${person.name} check`);
      if (due !== undefined)
        assert.equal(asIso(cells[col("awarenessDue")] ?? ""), due, `${person.name} next due`);
      // Role-based applies only with security duties.
      if (person.securityDuties !== "Yes" || person.leftOn)
        assert.equal(cells[col("roleBasedDue")], "", `${person.name} role-based blank`);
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
    const f = sum("filled");
    const left = CASES.filter(([x]) => x.leftOn).length;
    assert.equal(Number(f("People on the list")), CASES.length);
    assert.equal(Number(f("Left or transferred")), left);
    assert.equal(Number(f("Current people")), CASES.length - left);
    const notGap = [CHECK_TEXT.complete, CHECK_TEXT.removed, CHECK_TEXT.dueSoon];
    assert.equal(
      Number(f("People with a gap to close")),
      CASES.filter(([, c]) => !notGap.includes(c)).length,
    );
    // Awareness: current people with a date not yet due again (A, D-K, L, P are in date; B missing,
    // C and Q overdue).
    const current = CASES.length - left;
    assert.equal(f("3.2.1 security awareness up to date"), `${current - 3} of ${current}`);
    // Role-based: D (missing), E (overdue), H (in date).
    assert.equal(f("3.2.2 role-based training up to date"), "1 of 3");
    // Screening: CUI-access current people, less I (none) and J (late).
    const cui = CASES.filter(([x]) => !x.leftOn && x.cuiAccess === "Yes").length;
    assert.equal(f("3.9.1 CUI access screened before access"), `${cui - 2} of ${cui}`);
    assert.equal(f("3.9.2 departures with access removal recorded"), `1 of ${left}`);
    assert.match(f("What an assessor would ask about first"), /without a date their access/);

    const b = sum("blank");
    assert.equal(Number(b("People on the list")), 0);
    assert.equal(b("Next refresher due"), "None yet");
    assert.match(b("What an assessor would ask about first"), /^The list is empty/);
    const blankLines = read("blank", "People").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= PEOPLE_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
