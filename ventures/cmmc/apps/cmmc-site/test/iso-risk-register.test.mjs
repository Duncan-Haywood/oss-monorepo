// The free ISO 9001 risks and opportunities register: headers are unique, the copy makes no rule up,
// the build serves the workbook with its page and links it from home and what it does, and LibreOffice
// recalculates each row's Score, Rating and Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildIsoRiskWorkbook,
  COLUMNS,
  DEFAULTS,
  EXAMPLES,
  IRR_FILE,
  IRR_PATH,
  OPP_RESPONSES,
  READ_ME,
  RESPONSES,
  RISK_RESPONSES,
  SETTINGS_ROWS,
  SUMMARY,
  summaryLines,
  TEXT,
} from "../src/iso-risk-register.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one Check; responses split by type", () => {
  const h = COLUMNS.map((c) => c.header);
  assert.equal(new Set(h).size, h.length);
  assert.ok(COLUMNS.length <= 26);
  assert.equal(COLUMNS.filter((c) => c.check).length, 1);
  assert.deepEqual([...RISK_RESPONSES, ...OPP_RESPONSES], RESPONSES);
  for (const [type, , , , l, i, resp] of EXAMPLES) {
    assert.ok((type === "Risk" ? RISK_RESPONSES : OPP_RESPONSES).includes(resp), resp);
    assert.ok(l >= 1 && l <= 5 && i >= 1 && i <= 5);
  }
});

test("copy makes no rule up and quotes no clause text", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[1]))].join(" ");
  assert.match(all, /ISO 9001 sets none of them/);
  assert.match(all, /does not ask for a register in this form/);
  assert.doesNotMatch(all, /\bshall\b/i);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
  assert.deepEqual(
    SETTINGS_ROWS.map((s) => s[2]),
    [DEFAULTS.reviewMonths, DEFAULTS.high, DEFAULTS.medium],
  );
});

test("the build serves the workbook next to its page, linked from home and what it does", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-irr-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[IRR_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${IRR_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${IRR_FILE}"`), "download link");
    assert.doesNotMatch(page, /\$\{/, "no unfilled template");
    assert.ok(files["sitemap.xml"].includes(IRR_PATH));
    assert.ok(files["llms.txt"].includes(IRR_PATH));
    assert.ok(files["index.html"].includes(IRR_PATH.slice(1)), "linked from home");
    assert.ok(files["what-it-does.html"].includes(IRR_PATH.slice(1)), "linked from what it does");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const ok = {
  type: "Risk",
  process: "Purchasing",
  source: "Customer flow-down",
  what: "Wrong cert reaches the floor",
  likelihood: 3,
  impact: 4,
  response: "Reduce",
  action: "Check certs at receiving",
  owner: "Quality manager",
  due: d(30),
  status: "In progress",
  reviewed: d(-30),
};
const rw = (id, extra = {}) => ({ id, ...ok, ...extra });
const done = { status: "Action done", effective: "Yes", evidence: "Six months clean" };
// [row, expected Check, expected Score, expected Rating]
const ROWS = [
  [rw("A ok"), TEXT.inOrder, "12", "Medium"],
  [rw("B no type", { type: "" }), TEXT.noType, "12", "Medium"],
  [rw("C no what", { what: "" }), TEXT.noWhat, "12", "Medium"],
  [rw("D no rating", { impact: "" }), TEXT.noRating, "", ""],
  [rw("E six", { impact: 6 }), TEXT.noRating, "", ""],
  [rw("F no owner", { owner: "" }), TEXT.noOwner, "12", "Medium"],
  [rw("G no response", { response: "" }), TEXT.noResponse, "12", "Medium"],
  [rw("H mismatch", { response: "Pursue" }), TEXT.mismatch, "12", "Medium"],
  [rw("I opp mismatch", { type: "Opportunity" }), TEXT.mismatch, "12", "Medium"],
  [rw("J no action", { action: "" }), TEXT.noAction, "12", "Medium"],
  [rw("K no status", { status: "" }), TEXT.noStatus, "12", "Medium"],
  [
    rw("L accept", { response: "Accept", action: "", status: "Closed" }),
    TEXT.noAcceptor,
    "12",
    "Medium",
  ],
  [rw("M high", { likelihood: 4, due: "" }), TEXT.highNoDue, "16", "High"],
  [rw("N overdue", { due: d(-2), likelihood: 1 }), TEXT.overdue, "4", "Low"],
  [rw("O not eff", { ...done, effective: "No" }), TEXT.notEffective, "12", "Medium"],
  [rw("P no evidence", { ...done, evidence: "" }), TEXT.checkEffect, "12", "Medium"],
  [rw("Q never", { reviewed: "" }), TEXT.neverReviewed, "12", "Medium"],
  [rw("R old", { reviewed: d(-400) }), TEXT.review, "12", "Medium"],
  [
    rw("S accept ok", { response: "Accept", action: "", status: "Closed", acceptedBy: "Owner" }),
    TEXT.inOrder,
    "12",
    "Medium",
  ],
  [rw("T closed ok", { ...done, status: "Closed" }), TEXT.inOrder, "12", "Medium"],
  [
    rw("U opp", { type: "Opportunity", response: "Do not pursue", action: "", status: "Closed" }),
    TEXT.inOrder,
    "12",
    "Medium",
  ],
  // an overdue due date on a finished action is not overdue
  [rw("V done late", { ...done, due: d(-10) }), TEXT.inOrder, "12", "Medium"],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Score, Rating and Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-irr-"));
  try {
    const cases = {
      filled: buildIsoRiskWorkbook({ rows: ROWS.map(([r]) => r), cached: false }),
      clean: buildIsoRiskWorkbook({
        rows: [ROWS[0][0], ROWS[18][0], ROWS[19][0], ROWS[20][0]].map((r) => ({ ...r })),
        cached: false,
      }),
      blank: buildIsoRiskWorkbook({ cached: false }),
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
    const got = lines("filled", "Register");
    assert.deepEqual(
      got[0],
      COLUMNS.map((c) => c.header),
    );
    const at = (key) => COLUMNS.findIndex((c) => c.key === key);
    ROWS.forEach(([r, check, score, rating], i) => {
      assert.equal(got[i + 1]?.[at("check")], check, `check ${r.id}`);
      assert.equal(got[i + 1]?.[at("score")], score, `score ${r.id}`);
      assert.equal(got[i + 1]?.[at("rating")], rating, `rating ${r.id}`);
    });
    for (const cells of got.slice(ROWS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Rows listed"], String(ROWS.length));
    assert.equal(s.Opportunities, "2");
    assert.equal(s["Actions overdue"], "1");
    assert.equal(s["Actions found not effective"], "1");
    assert.equal(s["Actions done, effect not yet checked"], "1");
    assert.equal(s["Rows due for review or never reviewed"], "2");
    assert.equal(s["Risks accepted"], "2");
    // M is High, open, needs an action
    assert.equal(s["High rated actions open or in progress"], "1");
    assert.equal(s["Ready for the management review?"], "Fill in the rows the Check flags");
    const c = summary("clean");
    assert.equal(c["Rows with a gap to fill in"], "0");
    assert.equal(c["Ready for the management review?"], "Yes");
    const b = summary("blank");
    assert.equal(b["Rows listed"], "0");
    assert.equal(b["Last row reviewed on"], "None recorded");
    assert.match(b["Ready for the management review?"], /^Empty/);
    assert.equal(SUMMARY.verdict, `B${summaryLines().findIndex(([k]) => k === "verdict") + 1}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
