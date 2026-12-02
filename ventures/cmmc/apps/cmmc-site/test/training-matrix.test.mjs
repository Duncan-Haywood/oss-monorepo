// The free training matrix: no ISO text and no claim the workspace imports it, served with its page and
// linked in, and its worked-out columns (skills done alone, gaps against the job's levels, cover per
// skill, effectiveness state, the Summary) recalculated in LibreOffice where installed.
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
  buildTrainingMatrixWorkbook,
  COVER_TEXT,
  colName,
  GAP_TEXT,
  LOG_COLUMNS,
  LOG_STATE,
  MATRIX,
  MATRIX_HEADERS,
  PEOPLE_ROWS,
  READ_ME,
  SKILL_COLUMNS,
  SKILL_COUNT,
  summaryLines,
  TRAINING_MATRIX_FILE,
  TRAINING_MATRIX_PATH,
} from "../src/training-matrix.mjs";

test("column names run past Z", () => {
  assert.deepEqual([0, 25, 26, 27, 51, 52, 701, 702].map(colName), [
    "A",
    "Z",
    "AA",
    "AB",
    "AZ",
    "BA",
    "ZZ",
    "AAA",
  ]);
  assert.equal(MATRIX.firstSkill, "C");
  assert.equal(MATRIX.lastSkill, colName(2 + SKILL_COUNT - 1));
});

test("no ISO text, no endorsement, and no claim of an import the workspace lacks", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /7\.2/);
  assert.match(all, /our reading/i);
  assert.match(all, /does not import this matrix/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-tm-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[TRAINING_MATRIX_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${TRAINING_MATRIX_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${TRAINING_MATRIX_FILE}"`), "download link");
    assert.match(page, /does not import this matrix yet/);
    assert.ok(
      page.includes("/cmmc/cmmc-training-records-template"),
      "links the CMMC training page",
    );
    assert.ok(files["sitemap.xml"].includes(TRAINING_MATRIX_PATH));
    assert.ok(files["llms.txt"].includes(TRAINING_MATRIX_PATH));
    assert.ok(files["what-it-does.html"].includes(TRAINING_MATRIX_PATH.slice(1)), "what it does");
    assert.ok(files["index.html"].includes(TRAINING_MATRIX_PATH.slice(1)), "home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

// Skills 1-4 named; jobs need levels on them.
const SKILLS = [
  { skill: "Haas VF-2 setup", area: "Setup" },
  { skill: "First article inspection", area: "Inspection" },
  { skill: "Mastercam programming", area: "Programming" },
  { skill: "Deburr", area: "Finishing" },
];
const JOBS = [
  { job: "Machinist", levels: [3, 2, "", 3] },
  { job: "Inspector", levels: ["", 3] },
];
const PEOPLE = [
  // name, job, levels, want alone, want gaps
  [{ name: "Ana", job: "Machinist", levels: [3, 2, "", 4] }, 2, 0],
  [{ name: "Ben", job: "Machinist", levels: [2, "", 1, 3] }, 1, 2], // setup 2<3, FAI blank<2
  [{ name: "Cy", job: "Inspector", levels: ["", 4] }, 1, 0],
  [{ name: "Dee", job: "", levels: [1] }, 0, GAP_TEXT.noJob],
  [{ name: "Eli", job: "Programmer", levels: ["", "", 4] }, 1, GAP_TEXT.unknownJob],
];
// Skill cover: setup 1 person at 3+ (Ana), FAI 1 (Cy), Mastercam 1 (Eli), Deburr 2 (Ana, Ben).
const WANT_COVER = [COVER_TEXT.one, COVER_TEXT.one, COVER_TEXT.one, COVER_TEXT.ok];
const LOG = [
  {
    date: excelDate("2026-03-02"),
    name: "Ben",
    skill: "Haas VF-2 setup",
    level: 2,
    checkedOn: excelDate("2026-03-20"),
  },
  { date: excelDate("2026-04-01"), name: "Dee", skill: "Deburr", level: 1 },
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out skills done alone, gaps, cover, effectiveness and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-tm-"));
  try {
    const cases = {
      filled: buildTrainingMatrixWorkbook({
        skills: SKILLS,
        jobs: JOBS,
        people: PEOPLE.map(([p]) => p),
        log: LOG,
        cached: false,
      }),
      blank: buildTrainingMatrixWorkbook({ cached: false }),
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
    const read = (k, sheet) => {
      const f = `${k}-${sheet}.csv`;
      assert.ok(files.includes(f), `${f} in ${files.join(" ")}`);
      return readFileSync(join(dir, f), "utf8").split("\n").filter(Boolean).map(parse);
    };
    const idx = (letters) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

    const matrix = read("filled", "Matrix");
    assert.equal(matrix[0][2], "Haas VF-2 setup", "skill heading from the Skills sheet");
    assert.equal(matrix[0][2 + SKILLS.length], `(skill ${SKILLS.length + 1})`, "placeholder");
    assert.equal(matrix[0][idx(MATRIX.alone)], MATRIX_HEADERS.alone);
    PEOPLE.forEach(([p, alone, gaps], i) => {
      const cells = matrix[i + 1];
      assert.equal(Number(cells[idx(MATRIX.alone)]), alone, `${p.name} alone`);
      assert.equal(cells[idx(MATRIX.gaps)], String(gaps), `${p.name} gaps`);
    });
    for (const cells of matrix.slice(PEOPLE.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );

    const skills = read("filled", "Skills");
    const cover = SKILL_COLUMNS.findIndex((c) => c.key === "cover");
    WANT_COVER.forEach((want, i) => {
      assert.equal(skills[i + 1][cover], want, SKILLS[i].skill);
    });
    for (const cells of skills.slice(SKILLS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank skill row: ${cells}`,
      );

    const log = read("filled", "Training log");
    const state = LOG_COLUMNS.findIndex((c) => c.key === "state");
    assert.equal(log[1][state], LOG_STATE.checked);
    assert.equal(log[2][state], LOG_STATE.open);

    const sum = (k) => {
      const rows = read(k, "Summary");
      return (label) => {
        const r = rows.find((x) => x[0] === label);
        assert.ok(r, `${k}: ${label}`);
        return r[1];
      };
    };
    const f = sum("filled");
    assert.equal(Number(f("People on the matrix")), PEOPLE.length);
    assert.equal(Number(f("Skills on the list")), SKILLS.length);
    assert.equal(Number(f("Job titles with the levels they need")), JOBS.length);
    assert.equal(Number(f("People below what their job needs")), 1);
    assert.equal(Number(f("Skills short of what jobs need, in total")), 2);
    assert.equal(Number(f("People with no job title, or one not on the Required by job sheet")), 2);
    assert.equal(Number(f("Skills no one does alone")), 0);
    assert.equal(Number(f("Skills only one person does alone")), 3);
    assert.equal(Number(f("Training on the log")), 2);
    assert.equal(Number(f("Training with no effectiveness check yet")), 1);
    assert.match(f("What an auditor would ask about first"), /^People working below/);

    const b = sum("blank");
    assert.equal(Number(b("People on the matrix")), 0);
    assert.match(b("What an auditor would ask about first"), /^The matrix is empty/);
    const blank = read("blank", "Matrix");
    assert.ok(blank.length <= PEOPLE_ROWS + 1);
    for (const cells of blank.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
