// The free ISO 9001 quality objectives template: its Results columns, limits, messages and example
// measures are the app's (read from apps/cmmc src/shared/quality-objectives.ts), its month counting
// agrees with the app's rules (met against an at-least or at-most target, ended months with no result
// counted as missing, two consecutive misses flagged, retired objectives stop being expected),
// recalculated in LibreOffice where installed, and it is served with its page.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";
import {
  buildQualityObjectivesWorkbook,
  EXAMPLES,
  MISSED_RUN,
  MSG,
  OBJ_COLUMNS,
  OBJ_SHEET,
  OBJECTIVE_ROWS,
  QO_FILE,
  QO_PATH,
  QO_STYLES,
  READ_ME,
  RES_COLUMNS,
  RES_SHEET,
  RESULT,
  STANDING,
  summaryLines,
} from "../src/quality-objectives.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const APP = readFileSync(join(here, "../../cmmc/src/shared/quality-objectives.ts"), "utf8");

test("limits, Results columns and messages are the app's", () => {
  assert.match(APP, new RegExp(`MAX_OBJECTIVES_PER_ORG = ${OBJECTIVE_ROWS};`));
  assert.match(APP, new RegExp(`MISSED_RUN_FOR_CA = ${MISSED_RUN};`));
  const csvHead = APP.match(/\[\s*(\["Objective",[^\]]*\])/)?.[1];
  assert.ok(csvHead, "objectivesCsv header found");
  assert.deepEqual(
    RES_COLUMNS.slice(0, 8).map((c) => c.header),
    JSON.parse(csvHead),
  );
  for (const k of [
    "name",
    "measure",
    "direction",
    "target",
    "start",
    "retiredDate",
    "retiredEarly",
    "resMonth",
    "resFuture",
    "resValue",
  ])
    assert.ok(APP.includes(`"${MSG[k]}"`), `app says ${MSG[k]}`);
  assert.match(APP, /\["at_least", "at_most"\]/);
});

test("example measures that the app fills from its logs are its own words", () => {
  const fed = EXAMPLES.filter((e) => e.feed);
  assert.ok(fed.length >= 4);
  for (const e of fed) {
    const block = APP.slice(APP.indexOf(`${e.feed}: {`));
    assert.ok(block.length < APP.length, `${e.feed} in FEED_DEFAULTS`);
    const measure = block.match(/measure:\s*"([^"]*)"/)?.[1];
    assert.equal(measure, e.measure, e.feed);
    const unit = block.match(/unit:\s*"([^"]*)"/)?.[1];
    assert.equal(unit, e.unit, `${e.feed} unit`);
    const dir = block.match(/direction:\s*"([^"]*)"/)?.[1];
    assert.equal(dir.replace("_", " "), e.direction, `${e.feed} direction`);
  }
});

test("no ISO text, no endorsement, targets called examples", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /6\.2/);
  assert.match(all, /our reading/);
  assert.match(all, /targets are examples/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
  assert.match(QO_STYLES, /<cellXfs count="16">/);
  assert.equal((QO_STYLES.match(/<xf numFmtId/g) ?? []).length, 17);
  assert.ok(OBJ_COLUMNS.some((c) => c.hidden));
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-qo-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[QO_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${QO_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${QO_FILE}"`), "download link");
    for (const e of EXAMPLES) assert.ok(page.includes(e.measure), `page lists ${e.title}`);
    assert.ok(files["sitemap.xml"].includes(QO_PATH));
    assert.ok(files["llms.txt"].includes(QO_PATH));
    assert.ok(files["what-it-does.html"].includes(QO_PATH.slice(1)), "linked from what it does");
    assert.ok(files["index.html"].includes(QO_PATH.slice(1)), "linked from home");
    assert.ok(
      files["iso-9001-management-review-template.html"].includes(QO_PATH.slice(1)),
      "linked from the management review template",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

/** YYYY-MM, `k` months from this month. */
function m(k) {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, 1));
  return d.toISOString().slice(0, 7);
}
/** The Excel day number of the `day`th of that month. */
const md = (k, day = 1) => excelDate(`${m(k)}-${String(day).padStart(2, "0")}`);

const obj = (title, direction, target, start, extra = {}) => ({
  title,
  measure: `${title} as measured`,
  unit: extra.unit ?? "%",
  direction,
  target,
  owner: "Dana",
  start,
  ...extra,
});

const OTD = obj("OTD", "at least", 95, m(-6));
const RETURNS = obj("Returns", "at most", 2, m(-4), { unit: "returns" });
const SCRAP = obj("Scrap", "at most", 500, m(-2), { unit: "" });
const OLD = obj("Old", "at least", 3, m(-12), { unit: "jobs", retired: md(-10, 15) });
const BAD = { title: "Bad", unit: "%", direction: "at least", target: 1 };
const NONE = obj("None yet", "at most", 1, m(0));
const DUP = obj("Dup", "at least", 1, m(0));
const DATE_START = obj("Date start", "At Least", 1, md(-1), { unit: "jobs" });

const r = (objective, month, value, note = "") => ({ objective, month, value, note });
const OTD_RESULTS = [96, 97, 94, 96, 93, 92].map((v, i) => r("OTD", m(-6 + i), v));
const RETURNS_RESULTS = [r("Returns", m(-4), 1), r("Returns", m(-2), 3), r("Returns", m(-1), 2)];
const SCRAP_RESULTS = [r("Scrap", m(-2), 400), r("Scrap", m(-1), 300), r("Scrap", m(0), 100)];
const OLD_RESULTS = [r("Old", m(-12), 5), r("Old", m(-11), 1)];
const BAD_RESULTS = [
  r("Nope", m(-1), 1),
  r("OTD", "garbage", 1),
  r("OTD", m(1), 99),
  r("Returns", m(-6), 0),
  r("Scrap", m(-1), "abc"),
];

const CASES = {
  all: {
    objectives: [OTD, RETURNS, SCRAP, OLD, BAD, NONE, DUP, DUP, DATE_START],
    results: [
      ...OTD_RESULTS,
      ...RETURNS_RESULTS,
      ...BAD_RESULTS,
      ...SCRAP_RESULTS,
      ...OLD_RESULTS,
      r("Date start", md(-1), 1),
    ],
  },
  clean: { objectives: [SCRAP], results: SCRAP_RESULTS },
  run: { objectives: [OTD], results: OTD_RESULTS },
  missing: { objectives: [RETURNS], results: RETURNS_RESULTS },
  dupres: {
    objectives: [DATE_START],
    results: [r("Date start", m(-1), 1), r("Date start", md(-1, 1), 2)],
  },
  blank: { objectives: [], results: [] },
};

function parseCsv(text) {
  const rows = [];
  let cells = [];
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
      cells.push(cur);
      cur = "";
    } else if (ch === "\n") {
      cells.push(cur);
      rows.push(cells);
      cells = [];
      cur = "";
    } else if (ch !== "\r") cur += ch;
  }
  if (cur || cells.length) rows.push([...cells, cur]);
  return rows;
}

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice counts months met, missing and missed running to the app's rules", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-qo-"));
  try {
    const names = Object.entries(CASES).map(([k, c]) => {
      const p = join(dir, `${k}.xlsx`);
      writeFileSync(p, buildQualityObjectivesWorkbook({ ...c, cached: false }));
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
      { stdio: "ignore", timeout: 240_000 },
    );
    const files = readdirSync(dir);
    const read = (k, sheet) => {
      const f = files.find((x) => x === `${k}-${sheet}.csv`);
      assert.ok(f, `${k}-${sheet}.csv in ${files.join(" ")}`);
      return parseCsv(readFileSync(join(dir, f), "utf8"));
    };
    const col = (cols, key) => cols.findIndex((c) => c.key === key);
    const objRow = (rows, title) => {
      const x = rows.find((row) => row[1] === title);
      assert.ok(x, `objective ${title}`);
      const get = (key) => x[col(OBJ_COLUMNS, key)];
      return get;
    };
    const sum = (k) => {
      const rows = read(k, "Summary");
      return (label) => {
        const x = rows.find((row) => row[0] === label);
        assert.ok(x, `${k}: ${label}`);
        return x[1];
      };
    };
    const verdict = "Ready for the management review?";

    const objs = read("all", OBJ_SHEET);
    assert.deepEqual(
      objs[0],
      OBJ_COLUMNS.map((c) => c.header),
    );
    const otd = objRow(objs, "OTD");
    assert.equal(otd("targetText"), "at least 95%");
    assert.equal(otd("recorded"), "6");
    assert.equal(otd("met"), "3");
    assert.equal(otd("missing"), "0");
    assert.equal(otd("latestMonth"), m(-1));
    assert.equal(otd("latest"), "92");
    assert.equal(otd("check"), STANDING.run);

    const ret = objRow(objs, "Returns");
    assert.equal(ret("targetText"), "at most 2 returns");
    assert.equal(ret("recorded"), "3");
    assert.equal(ret("met"), "2");
    assert.equal(ret("missing"), "1");
    assert.equal(ret("check"), `1 ${STANDING.missing}`);

    const scrap = objRow(objs, "Scrap");
    assert.equal(scrap("targetText"), "at most 500");
    assert.equal(scrap("recorded"), "3", "the current month counts once it has a result");
    assert.equal(scrap("missing"), "0");
    assert.equal(scrap("latestMonth"), m(0));
    assert.equal(scrap("check"), STANDING.met);

    const old = objRow(objs, "Old");
    assert.equal(old("missing"), "1", "expected up to the retired month only");
    assert.equal(
      old("check"),
      `${STANDING.retired} on ${m(-10)}-15: met in 1 of 2 month(s) recorded`,
    );

    assert.equal(objRow(objs, "Bad")("check"), MSG.measure);
    assert.equal(objRow(objs, "Bad")("missing"), "");
    assert.equal(objRow(objs, "None yet")("check"), STANDING.none);
    assert.equal(objRow(objs, "None yet")("missing"), "0");
    const dups = objs.filter((x) => x[1] === "Dup");
    assert.equal(dups.length, 2);
    for (const d of dups) assert.equal(d[col(OBJ_COLUMNS, "check")], MSG.duplicate);
    const ds = objRow(objs, "Date start");
    assert.equal(ds("targetText"), "at least 1 jobs");
    assert.equal(ds("recorded"), "1", "a month typed as a date counts");
    assert.equal(ds("check"), STANDING.met);
    for (const x of objs.slice(CASES.all.objectives.length + 1))
      assert.equal(x[col(OBJ_COLUMNS, "check")], "", `blank objective row: ${x}`);

    const res = read("all", RES_SHEET);
    assert.deepEqual(
      res[0],
      RES_COLUMNS.map((c) => c.header),
    );
    const resCheck = (i) => res[i + 1][col(RES_COLUMNS, "check")];
    const resMet = (i) => res[i + 1][col(RES_COLUMNS, "metTarget")];
    assert.equal(res[1][col(RES_COLUMNS, "measure")], "OTD as measured");
    assert.equal(res[1][col(RES_COLUMNS, "target")], "at least 95%");
    assert.equal(res[1][col(RES_COLUMNS, "owner")], "Dana");
    assert.deepEqual(
      OTD_RESULTS.map((_, i) => resMet(i)),
      ["yes", "yes", "no", "yes", "no", "no"],
    );
    assert.equal(resCheck(4), RESULT.missed);
    const b = OTD_RESULTS.length + RETURNS_RESULTS.length;
    assert.deepEqual(
      BAD_RESULTS.map((_, i) => resCheck(b + i)),
      [MSG.resObjective, MSG.resMonth, MSG.resFuture, MSG.resEarly, MSG.resValue],
    );
    for (let i = 0; i < BAD_RESULTS.length; i++) assert.equal(resMet(b + i), "");

    const all = sum("all");
    assert.equal(Number(all("Objectives named")), 9);
    assert.equal(Number(all("Objectives to fix on the Objectives sheet")), 3);
    assert.equal(Number(all("Retired")), 1);
    assert.equal(Number(all("In use, met the target in the latest month")), 2);
    assert.equal(Number(all("In use, short of the target in the latest month")), 1);
    assert.equal(Number(all(`In use, missed ${MISSED_RUN} months running`)), 1);
    assert.equal(Number(all("In use, no results yet")), 1);
    assert.equal(Number(all("Ended months with no result (all objectives)")), 2);
    assert.equal(Number(all("Results counted")), 15);
    assert.equal(Number(all("Result rows to fix")), 5);
    assert.equal(all(verdict), "3 objective(s) to fix: see the Check column");

    assert.match(sum("clean")(verdict), /^Yes/);
    assert.match(sum("run")(verdict), /^1 objective\(s\) missed 2 months running/);
    assert.match(sum("missing")(verdict), /^1 ended month\(s\) with no result/);
    const dupres = sum("dupres");
    assert.equal(dupres(verdict), "2 result row(s) to fix: see the Check column on Results");
    const dupRows = read("dupres", RES_SHEET);
    assert.equal(dupRows[1][col(RES_COLUMNS, "check")], MSG.resDuplicate);
    assert.equal(dupRows[2][col(RES_COLUMNS, "check")], MSG.resDuplicate);
    assert.equal(sum("blank")(verdict), "Name your objectives on the Objectives sheet");
    const blankRes = read("blank", RES_SHEET);
    for (const x of blankRes.slice(1, 50))
      assert.equal(x[col(RES_COLUMNS, "check")], "", `blank result row: ${x}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
