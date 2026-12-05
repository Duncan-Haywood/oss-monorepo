// The free CMMC offboarding checklist: headers are unique, the objectives come from apps/cmmc's
// official text, the departure words are the app's, the build serves the workbook with its page and
// links it from the PS.L2-3.9.2 page, and LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildOffboardingWorkbook,
  CHECK_TEXT,
  COLUMNS,
  DEPARTURES,
  OFFBOARDING_FILE,
  OFFBOARDING_PATH,
  objectives,
  READ_ME,
  summaryLines,
  WHERE,
} from "../src/offboarding-checklist.mjs";
import { excelDate } from "../src/poam-template.mjs";

const personnel = readFileSync(
  new URL("../../cmmc/src/shared/personnel.ts", import.meta.url),
  "utf8",
);

test("headers are unique and single-letter; one worked-out Check", () => {
  const h = COLUMNS.map((c) => c.header);
  assert.equal(new Set(h).size, h.length);
  assert.ok(COLUMNS.length <= 26);
  assert.equal(COLUMNS.filter((c) => c.check).length, 1);
});

test("three objectives of 3.9.2 from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 3);
  assert.ok(o.every((x) => x.nistId === "3.9.2"));
  assert.match(o[1].text, /terminated consistent with personnel actions/);
  assert.equal(WHERE.length, o.length);
});

test("the departure words are the app's DEPARTURE_LABEL values", () => {
  for (const d of DEPARTURES) assert.ok(personnel.includes(`"${d}"`), `${d} in personnel.ts`);
});

test("copy makes no rule up: the window is ours, no value is written down, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no time limit/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /Never write a password/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from 3.9.2, the training page and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-offboarding-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[OFFBOARDING_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${OFFBOARDING_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${OFFBOARDING_FILE}"`), "download link");
    assert.ok(page.includes(`href="/cmmc/ps-l2-3-9-2"`), "links the requirement page");
    for (const p of ["ac-l2-3-1-1", "ia-l2-3-5-2", "mp-l2-3-8-3", "pe-l2-3-10-5"])
      assert.ok(files[`${p}.html`], `${p} page exists`);
    const slug = OFFBOARDING_PATH.slice(1);
    assert.ok(files["ps-l2-3-9-2.html"].includes(slug), "requirement links back");
    assert.ok(!files["ps-l2-3-9-1.html"].includes(slug), "only on 3.9.2");
    assert.ok(
      files["cmmc-training-records-template.html"].includes(slug),
      "training page links it",
    );
    assert.ok(files["sitemap.xml"].includes(OFFBOARDING_PATH));
    assert.ok(files["llms.txt"].includes(OFFBOARDING_PATH));
    assert.ok(files["index.html"].includes(slug), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const done = {
  role: "Machinist",
  kind: DEPARTURES[0],
  lastDay: d(-10),
  cui: "Yes",
  accessOff: d(-10),
  shared: "Yes",
  sharedOn: d(-9),
  devices: "Yes",
  devicesOn: d(-10),
  keys: "Yes",
  keysOn: d(-10),
  filesOn: d(-11),
  doneBy: "Owner",
};
const r = (name, extra = {}) => ({ name, ...done, ...extra });
const ROWS = [
  [r("A done"), CHECK_TEXT.complete],
  [r("B no kind", { kind: "" }), CHECK_TEXT.noKind],
  [r("C no day", { lastDay: "" }), CHECK_TEXT.noDay],
  [r("D unanswered", { keys: "" }), CHECK_TEXT.questions],
  [r("E planned", { lastDay: d(5), accessOff: "" }), CHECK_TEXT.planned],
  [r("F still on", { accessOff: "" }), CHECK_TEXT.noAccess],
  [r("G late", { accessOff: d(-5) }), CHECK_TEXT.late],
  [
    r("H late noted", { accessOff: d(-5), notes: "Out sick; email forwarded" }),
    CHECK_TEXT.complete,
  ],
  [r("I shared", { sharedOn: "" }), CHECK_TEXT.shared],
  [r("J devices", { devicesOn: "" }), CHECK_TEXT.devices],
  [r("K keys", { keysOn: "" }), CHECK_TEXT.keys],
  [r("L files", { filesOn: "" }), CHECK_TEXT.files],
  [r("M no CUI", { cui: "No", filesOn: "" }), CHECK_TEXT.complete],
  [r("N transfer", { kind: DEPARTURES[1] }), CHECK_TEXT.matched],
  [r("O transfer set", { kind: DEPARTURES[1], matchedOn: d(-10) }), CHECK_TEXT.complete],
  [
    r("P nothing held", {
      shared: "No",
      sharedOn: "",
      devices: "No",
      devicesOn: "",
      keys: "No",
      keysOn: "",
    }),
    CHECK_TEXT.complete,
  ],
  // the window is one day: the day after the last day is on time
  [r("Q next day", { accessOff: d(-9) }), CHECK_TEXT.complete],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-offboarding-"));
  try {
    const cases = {
      filled: buildOffboardingWorkbook({ departures: ROWS.map(([x]) => x), cached: false }),
      blank: buildOffboardingWorkbook({ cached: false }),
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
    const got = lines("filled", "Departures");
    assert.deepEqual(
      got[0],
      COLUMNS.map((c) => c.header),
    );
    const at = COLUMNS.findIndex((c) => c.check);
    ROWS.forEach(([x, want], i) => {
      assert.equal(got[i + 1]?.[at], want, x.name);
    });
    for (const cells of got.slice(ROWS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Departures logged"], String(ROWS.length));
    assert.equal(s["Of them transfers"], "2");
    assert.equal(s.Complete, "6");
    assert.equal(s["Planned (last day ahead)"], "1");
    assert.equal(s["Access not removed"], "1");
    assert.equal(s["Access removed late, no reason noted"], "1");
    assert.equal(s["Shared passwords not changed"], "1");
    assert.equal(s["Rows missing a departure, date or answer"], "3");
    assert.match(
      s["What an assessor would ask about first"],
      /^People who left with their access still on/,
    );
    const b = summary("blank");
    assert.equal(b["Departures logged"], "0");
    assert.match(b["What an assessor would ask about first"], /^No departures logged/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
