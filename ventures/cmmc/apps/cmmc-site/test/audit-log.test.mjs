// The free CMMC audit log review template: headers are unique, the 29 objectives come from apps/cmmc's
// official text, the DFARS quotation is word for word in the saved clause, the build serves the
// workbook with its page and links it from the nine AU requirement pages, and LibreOffice recalculates
// each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  AUDIT_LOG_FILE,
  AUDIT_LOG_PATH,
  auRequirements,
  buildAuditLogWorkbook,
  DEFAULTS,
  NIST_IDS,
  objectives,
  QUOTES,
  READ_ME,
  REVIEW_COLUMNS,
  REVIEW_TEXT,
  SETTINGS_ROWS,
  SOURCE_COLUMNS,
  SOURCE_TEXT,
  SUMMARY,
  summaryLines,
  WHERE,
} from "../src/audit-log.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import { excelDate } from "../src/poam-template.mjs";

const flat = (s) => s.replace(/\s+/g, " ");

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [SOURCE_COLUMNS, REVIEW_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("29 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  const per = Object.fromEntries(
    NIST_IDS.map((id) => [id, o.filter((x) => x.nistId === id).length]),
  );
  assert.deepEqual(per, {
    "3.3.1": 6,
    "3.3.2": 2,
    "3.3.3": 3,
    "3.3.4": 3,
    "3.3.5": 2,
    "3.3.6": 2,
    "3.3.7": 3,
    "3.3.8": 6,
    "3.3.9": 2,
  });
  assert.equal(o.length, 29);
  assert.equal(WHERE.length, o.length);
  // Every objective that asks for something defined, specified or identified points at Settings or
  // at a per-source column that holds the definition.
  const defining = o.filter((x) =>
    / (is|are) (defined|specified|identified)\.$/.test(x.text),
  );
  assert.equal(defining.length, 10, "the post says ten objectives ask for a definition");
  o.forEach((x, i) => {
    if (/ (is|are) (defined|specified|identified)\.$/.test(x.text))
      assert.match(WHERE[i], /^(Settings|Log sources): /, `${x.nistId} ${x.text}`);
  });
});

test("Level 1 has no audit logging requirement, as the page and Read me say", () => {
  for (const q of level1Requirements())
    assert.ok(!q.nistIds.some((id) => NIST_IDS.includes(id)), `${q.id} maps a 3.3 requirement`);
  assert.match(READ_ME.join(" "), /Level 1 has no audit logging requirement/);
});

test("score weights and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  assert.deepEqual(
    auRequirements().map((x) => [x.nistId, x.weight, x.poam.status]),
    [
      ["3.3.1", 5, "no"],
      ["3.3.2", 3, "no"],
      ["3.3.3", 1, "yes"],
      ["3.3.4", 1, "yes"],
      ["3.3.5", 5, "no"],
      ["3.3.6", 1, "yes"],
      ["3.3.7", 1, "yes"],
      ["3.3.8", 1, "yes"],
      ["3.3.9", 1, "yes"],
    ],
  );
});

test("the DFARS quotation is word for word in the saved 7012 text", () => {
  const clause = flat(
    readFileSync(new URL("../fixtures/dfars/dfars-252.204-7012.txt", import.meta.url), "utf8"),
  );
  for (const [id, text] of Object.entries(QUOTES))
    assert.ok(clause.includes(flat(text)), `${id} not in 7012`);
});

test("copy makes no rule up: retention and intervals are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no columns, retention period or review interval/);
  assert.match(all, /our defaults, not a rule/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
  const nums = SETTINGS_ROWS.filter((r) => r[3]).map((r) => r[2]);
  assert.deepEqual(nums, Object.values(DEFAULTS));
});

test("the build serves the workbook next to its page, linked from the AU pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-audit-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[AUDIT_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${AUDIT_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${AUDIT_LOG_FILE}"`), "download link");
    for (const n of NIST_IDS) {
      const slug = `au-l2-${n.replaceAll(".", "-")}`;
      const req = files[`${slug}.html`];
      assert.ok(req, `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(req.includes(AUDIT_LOG_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(AUDIT_LOG_PATH.slice(1)), "only on AU");
    assert.ok(files["sitemap.xml"].includes(AUDIT_LOG_PATH));
    assert.ok(files["llms.txt"].includes(AUDIT_LOG_PATH));
    assert.ok(files["index.html"].includes(AUDIT_LOG_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okSource = {
  type: "Computers (operating system)",
  events: "Sign-ins, account changes, CUI folder access",
  content: "Time, user, device, event, outcome",
  user: "Yes",
  keep: 400,
  stored: "Log server",
  protected: "Yes",
  clock: "Yes",
  alert: "Yes",
  managers: "Owner, IT provider",
  reviewed: d(-30),
};
const s = (source, extra = {}) => ({ ...okSource, source, ...extra });
const T = SOURCE_TEXT;
const SOURCES = [
  [s("A ok"), T.inOrder],
  [s("B no type", { type: "" }), T.noType],
  [s("C no events", { events: "" }), T.noEvents],
  [s("D no content", { content: "" }), T.noContent],
  [s("E user blank", { user: "" }), T.noUser],
  [s("F shared login", { user: "No" }), T.userNo],
  [s("G no keep", { keep: "" }), T.noKeep],
  [s("H short", { keep: 30 }), T.short],
  [s("I no stored", { stored: "" }), T.noStored],
  [s("J prot blank", { protected: "" }), T.noProtected],
  [s("K open log", { protected: "No" }), T.unprotected],
  [s("L clock blank", { clock: "" }), T.noClock],
  [s("M clock off", { clock: "No" }), T.clockNo],
  [s("N alert blank", { alert: "" }), T.noAlert],
  [s("O no alert", { alert: "No" }), T.alertNo],
  [s("P no managers", { managers: "" }), T.noManagers],
  [s("Q never reviewed", { reviewed: "" }), T.noReview],
  [s("R review due", { reviewed: d(-400) }), T.reviewDue],
  [s("", { source: "" }), T.noSource],
  [s("S exactly retention", { keep: DEFAULTS.retainDays }), T.inOrder],
];
const okReview = {
  date: d(-2),
  kind: "Log review",
  by: "Office manager",
  sources: "A ok, B no type",
  from: d(-9),
  to: d(-2),
  report: "Saved Event Viewer view",
  found: "No",
};
const r = (extra = {}) => ({ ...okReview, ...extra });
const R = REVIEW_TEXT;
const REVIEWS = [
  [r(), R.complete],
  [r({ date: "" }), R.noDate],
  [r({ kind: "" }), R.noKind],
  [r({ by: "" }), R.noBy],
  [r({ sources: "" }), R.noSources],
  [r({ from: "" }), R.noPeriod],
  [r({ report: "" }), R.noReport],
  [r({ found: "" }), R.noFound],
  [r({ found: "Yes" }), R.noWhat],
  [r({ found: "Yes", what: "Failed sign-ins from abroad" }), R.noAction],
  [r({ found: "Yes", what: "Failed sign-ins", action: "Password reset" }), R.complete],
  [r({ kind: "Event types review", from: "", to: "", report: "", date: d(-100) }), R.complete],
  [r({ kind: "Alert test", from: "", to: "", report: "", date: d(-500) }), R.complete],
  [r({ date: d(-60) }), R.complete],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-audit-"));
  try {
    const cases = {
      filled: buildAuditLogWorkbook({
        sources: SOURCES.map(([x]) => x),
        reviews: REVIEWS.map(([x]) => x),
        cached: false,
      }),
      blank: buildAuditLogWorkbook({ cached: false }),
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
    for (const [sheet, cols, rows] of [
      ["Log sources", SOURCE_COLUMNS, SOURCES],
      ["Reviews", REVIEW_COLUMNS, REVIEWS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([x, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} row ${i + 2} ${x.source ?? x.kind}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const labels = summaryLines().map((l) => String(l[0]));
    const at = (k) => labels[Number(SUMMARY[k].slice(1)) - 1];
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const f = summary("filled");
    assert.equal(f[at("sources")], String(SOURCES.length));
    assert.equal(f[at("inOrder")], "2");
    assert.equal(f[at("userNo")], "1");
    assert.equal(f[at("short")], "1");
    assert.equal(f[at("unprotected")], "1");
    assert.equal(f[at("clockNo")], "1");
    assert.equal(f[at("alertNo")], "1");
    assert.equal(f[at("eventReviewDue")], "2");
    assert.equal(f[at("sourceMissing")], "11");
    // Complete log reviews dated within the last 7 days: rows 1 and 11 (row 14 is 60 days old).
    assert.equal(f[at("logReviews")], "2");
    assert.equal(f[at("eventReviews")], "1");
    assert.equal(f[at("alertTests")], "0");
    assert.equal(f[at("noAction")], "1");
    assert.equal(f[at("reviewMissing")], "8");
    // alertTo, process and managers are blank by default
    assert.equal(f[at("settingsBlank")], "3");
    assert.match(f[at("verdict")], /^Audit records that do not trace actions to a user/);
    const b = summary("blank");
    assert.equal(b[at("sources")], "0");
    assert.equal(b[at("logReviews")], "0");
    assert.match(b[at("verdict")], /^No log sources listed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
