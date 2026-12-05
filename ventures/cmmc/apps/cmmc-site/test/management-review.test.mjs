// The free ISO 9001 management review template: its inputs and decisions are the app's (the app-side
// test apps/cmmc/test/unit/management-review-template.test.ts compares them with REVIEW_INPUTS and
// REVIEW_OUTPUTS), its checks agree with apps/cmmc finaliseProblems' order (dates, meeting held,
// people present, inputs, decisions, actions), recalculated in LibreOffice where installed, and it is
// served with its page.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  ACTION_COLUMNS,
  ACTION_ROWS,
  ACTION_STATUS,
  ACTIONS_SHEET,
  buildManagementReviewWorkbook,
  CONSIDERED,
  DECIDED,
  INPUT_MISSING,
  INPUTS,
  MR_FILE,
  MR_PATH,
  OUTPUT_MISSING,
  OUTPUTS,
  READ_ME,
  REVIEW_SHEET,
  summaryLines,
} from "../src/management-review.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("twelve inputs and three decisions, clause numbers in order, keys unique", () => {
  assert.equal(INPUTS.length, 12);
  assert.equal(OUTPUTS.length, 3);
  const keys = [...INPUTS, ...OUTPUTS].map((x) => x.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(
    OUTPUTS.map((o) => o.clause),
    ["9.3.3 a", "9.3.3 b", "9.3.3 c"],
  );
  for (const i of INPUTS) assert.match(i.clause, /^9\.3\.2 [a-f]( [1-7])?$/);
});

test("no ISO text and no endorsement: the copy names the clause and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /9\.3/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-mr-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[MR_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${MR_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${MR_FILE}"`), "download link");
    for (const i of INPUTS) assert.ok(page.includes(i.label), `page lists ${i.label}`);
    assert.ok(files["sitemap.xml"].includes(MR_PATH));
    assert.ok(files["llms.txt"].includes(MR_PATH));
    assert.ok(files["what-it-does.html"].includes(MR_PATH.slice(1)), "linked from what it does");
    assert.ok(files["index.html"].includes(MR_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));

const allInputs = Object.fromEntries(
  INPUTS.map((i, n) => [
    i.key,
    n % 2 ? { discussed: "Nothing to report." } : { figures: "3 logged in the period." },
  ]),
);
const allOutputs = Object.fromEntries(OUTPUTS.map((o) => [o.key, "None."]));
const complete = {
  heldOn: d(-10),
  periodFrom: d(-375),
  periodTo: d(-10),
  present: "Sam (owner), Dana (quality)",
  inputs: allInputs,
  outputs: allOutputs,
};

const ACTIONS = [
  [
    { text: "Friday schedule review", owner: "Dana", due: d(-5), done: d(-6) },
    ACTION_STATUS.done,
    "",
  ],
  [{ text: "Recalibrate height gauge", owner: "Sam", due: d(-3) }, ACTION_STATUS.late, 3],
  [{ text: "Supplier survey", owner: "Dana", due: d(30) }, ACTION_STATUS.open, ""],
  [{ text: "Buy a second CMM probe", owner: "", due: d(30) }, ACTION_STATUS.owner, ""],
  [{ text: "Train new hire", owner: "Sam" }, ACTION_STATUS.due, ""],
];

const CASES = {
  // Complete minutes, actions owned and dated: ready to sign.
  ready: { review: complete, actions: ACTIONS.slice(0, 3).map(([a]) => a) },
  // Same, plus actions with no owner and no date.
  actions: { review: complete, actions: ACTIONS.map(([a]) => a) },
  // Two inputs and one decision left empty.
  gaps: {
    review: {
      ...complete,
      inputs: { ...allInputs, audits: {}, suppliers: { figures: " " } },
      outputs: { ...allOutputs, resource_needs: "" },
    },
    actions: [],
  },
  // The period ends after the meeting.
  dates: { review: { ...complete, periodTo: d(-1) }, actions: [] },
  // A meeting still to come, with its own next date.
  future: { review: { ...complete, heldOn: d(5), periodTo: d(0), nextOn: d(100) }, actions: [] },
  // Nobody named.
  present: { review: { ...complete, present: "" }, actions: [] },
  blank: { review: {}, actions: [] },
};

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each check, action status and the Summary to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-mr-"));
  try {
    const names = Object.entries(CASES).map(([k, c]) => {
      const p = join(dir, `${k}.xlsx`);
      writeFileSync(p, buildManagementReviewWorkbook({ ...c, cached: false }));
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
    const parseCsv = (text) => {
      // Quoted fields may hold commas and newlines.
      const rows = [];
      let rowCells = [];
      let cur = "";
      let q = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) {
          if (ch === '"' && text[i + 1] === '"') {
            cur += '"';
            i++;
          } else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ",") {
          rowCells.push(cur);
          cur = "";
        } else if (ch === "\n") {
          rowCells.push(cur);
          rows.push(rowCells);
          rowCells = [];
          cur = "";
        } else if (ch !== "\r") cur += ch;
      }
      if (cur || rowCells.length) rows.push([...rowCells, cur]);
      return rows;
    };
    const read = (k, sheet) => {
      const f = files.find((x) => x === `${k}-${sheet}.csv`);
      assert.ok(f, `${k}-${sheet}.csv in ${files.join(" ")}`);
      return parseCsv(readFileSync(join(dir, f), "utf8"));
    };
    const sum = (k) => {
      const rows = read(k, "Summary");
      return (label) => {
        const r = rows.find((x) => x[0] === label);
        assert.ok(r, `${k}: ${label}`);
        return r[1];
      };
    };
    const verdict = "Ready to sign as the minutes?";

    const ready = sum("ready");
    assert.equal(ready("Dates"), "In order");
    assert.equal(ready("Meeting held"), "Yes");
    assert.equal(Number(ready(`Inputs considered (of ${INPUTS.length})`)), INPUTS.length);
    assert.equal(Number(ready(`Decisions written (of ${OUTPUTS.length})`)), OUTPUTS.length);
    assert.equal(Number(ready("Actions set")), 3);
    assert.equal(Number(ready("Actions done")), 1);
    assert.equal(Number(ready("Actions open")), 2);
    assert.equal(Number(ready("Actions past due")), 1);
    assert.match(ready(verdict), /^Yes/);
    // Next review: twelve months after the meeting, so roughly 355 days off.
    const days = Number(ready("Days until the next review"));
    assert.ok(days >= 350 && days <= 360, `days to next ${days}`);

    const rows = read("ready", REVIEW_SHEET);
    for (const i of INPUTS) {
      const r = rows.find((x) => x[1] === i.label);
      assert.ok(r, i.label);
      assert.equal(r[5], CONSIDERED, `${i.label} check`);
    }
    for (const o of OUTPUTS) assert.equal(rows.find((x) => x[1] === o.label)?.[5], DECIDED);

    const acts = read("actions", ACTIONS_SHEET);
    assert.deepEqual(
      acts[0],
      ACTION_COLUMNS.map((c) => c.header),
    );
    ACTIONS.forEach(([a, status, late], i) => {
      const cells = acts[i + 1];
      assert.equal(Number(cells[0]), i + 1, `${a.text} number`);
      assert.equal(cells[5], status, `${a.text} status`);
      assert.equal(cells[6], String(late), `${a.text} days past due`);
    });
    for (const cells of acts.slice(ACTIONS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank action row: ${cells}`,
      );
    assert.match(sum("actions")(verdict), /^2 action\(s\) need an owner and a due date/);

    const gaps = sum("gaps");
    assert.equal(Number(gaps(`Inputs considered (of ${INPUTS.length})`)), INPUTS.length - 2);
    assert.equal(Number(gaps(`Decisions written (of ${OUTPUTS.length})`)), OUTPUTS.length - 1);
    assert.match(gaps(verdict), /^2 input\(s\) with no figures and no note/);
    const gapRows = read("gaps", REVIEW_SHEET);
    assert.equal(gapRows.find((x) => x[1] === "Audit results")?.[5], INPUT_MISSING);
    assert.equal(gapRows.find((x) => x[1] === "Resources needed")?.[5], OUTPUT_MISSING);

    assert.equal(sum("dates")(verdict), "The period reviewed cannot end after the meeting");
    const future = sum("future");
    assert.equal(future("Meeting held"), "Not yet: the minutes are a draft");
    assert.equal(future(verdict), "The meeting has not been held yet");
    assert.equal(Number(future("Days until the next review")), 100);
    assert.equal(sum("present")(verdict), "Name who took part, top management included");

    const blank = sum("blank");
    assert.equal(blank(verdict), "Give the meeting date");
    assert.equal(Number(blank("Actions set")), 0);
    assert.equal(blank("Days until the next review"), "");
    const blankActs = read("blank", ACTIONS_SHEET);
    for (const cells of blankActs.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankActs.length <= ACTION_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
