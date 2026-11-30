// The free CMMC maintenance log: headers are unique, the ten objectives come from apps/cmmc's official
// text, the build serves the workbook with its page and links it from the six MA requirement pages,
// and LibreOffice recalculates each row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import {
  APPROVED_COLUMNS,
  APPROVED_TEXT,
  buildMaintenanceWorkbook,
  LOG_COLUMNS,
  LOG_TEXT,
  MAINTENANCE_FILE,
  MAINTENANCE_PATH,
  maRequirements,
  NIST_IDS,
  objectives,
  READ_ME,
  summaryLines,
  WHERE,
} from "../src/maintenance-log.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [LOG_COLUMNS, APPROVED_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("ten objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.deepEqual(
    o.map((x) => x.nistId),
    ["3.7.1", "3.7.2", "3.7.2", "3.7.2", "3.7.2", "3.7.3", "3.7.4", "3.7.5", "3.7.5", "3.7.6"],
  );
  assert.equal(o[0].text, "system maintenance is performed.");
  assert.equal(WHERE.length, o.length);
});

test("Level 1 has no maintenance requirement, as the page and Read me say", () => {
  for (const q of level1Requirements())
    assert.ok(!q.nistIds.some((id) => NIST_IDS.includes(id)), `${q.id} maps a 3.7 requirement`);
  assert.match(READ_ME.join(" "), /Level 1 has no maintenance requirement/);
});

test("score weights and POA&M verdicts come from sprs.mjs and poam-rules.mjs", () => {
  const r = maRequirements();
  assert.deepEqual(
    r.map((x) => [x.nistId, x.weight, x.poam.status]),
    [
      ["3.7.1", 3, "no"],
      ["3.7.2", 5, "no"],
      ["3.7.3", 1, "yes"],
      ["3.7.4", 3, "no"],
      ["3.7.5", 5, "no"],
      ["3.7.6", 1, "yes"],
    ],
  );
});

test("copy makes no rule up: retention and review interval are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no columns, retention period or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the MA pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-maint-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[MAINTENANCE_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${MAINTENANCE_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${MAINTENANCE_FILE}"`), "download link");
    for (const id of ["1", "2", "3", "4", "5", "6"]) {
      const req = files[`ma-l2-3-7-${id}.html`];
      assert.ok(req, `ma-l2-3-7-${id} page exists`);
      assert.ok(page.includes(`href="/cmmc/ma-l2-3-7-${id}"`), `links ma-l2-3-7-${id}`);
      assert.ok(req.includes(MAINTENANCE_PATH.slice(1)), `ma-l2-3-7-${id} links back`);
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(MAINTENANCE_PATH.slice(1)), "only on MA");
    assert.ok(files["sitemap.xml"].includes(MAINTENANCE_PATH));
    assert.ok(files["llms.txt"].includes(MAINTENANCE_PATH));
    assert.ok(files["index.html"].includes(MAINTENANCE_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const onSite = {
  date: d(-3),
  where: "On site",
  work: "Replaced the NAS power supply",
  by: "J. Smith",
  authorized: "Yes",
  tools: "Yes",
  media: "No media used",
};
const remote = { ...onSite, where: "Remote", company: "IT Co", mfa: "Yes", closed: "Yes" };
const offSite = {
  date: d(-10),
  where: "Off site",
  work: "Controller repair",
  by: "Builder",
  tools: "Yes",
  sanitized: "Yes",
};
const j = (system, base, extra = {}) => ({ system, ...base, ...extra });
const JOBS = [
  [j("A ok", onSite), LOG_TEXT.complete],
  [j("B no date", onSite, { date: "" }), LOG_TEXT.noDate],
  [j("C no where", onSite, { where: "" }), LOG_TEXT.noWhere],
  [j("D no by", onSite, { by: "" }), LOG_TEXT.noBy],
  [j("E no auth", onSite, { authorized: "" }), LOG_TEXT.noAuth],
  [j("F unsupervised", onSite, { authorized: "No" }), LOG_TEXT.unsupervised],
  [j("G supervised", onSite, { authorized: "No", supervisor: "K. Lee" }), LOG_TEXT.complete],
  [j("H no tools", onSite, { tools: "" }), LOG_TEXT.noTools],
  [j("I bad tools", onSite, { tools: "No" }), LOG_TEXT.toolsNo],
  [j("J no media", onSite, { media: "" }), LOG_TEXT.noMedia],
  [j("K media no", onSite, { media: "No" }), LOG_TEXT.mediaNo],
  [j("L remote ok", remote), LOG_TEXT.complete],
  [j("M no mfa answer", remote, { mfa: "" }), LOG_TEXT.noMfa],
  [j("N no mfa", remote, { mfa: "No" }), LOG_TEXT.mfaNo],
  [j("O no closed answer", remote, { closed: "" }), LOG_TEXT.noClosed],
  [j("P open", remote, { closed: "No" }), LOG_TEXT.open],
  [j("Q off ok", offSite), LOG_TEXT.complete],
  [j("R off no CUI", offSite, { sanitized: "No CUI on it" }), LOG_TEXT.complete],
  [j("S off unanswered", offSite, { sanitized: "" }), LOG_TEXT.noSanitized],
  [j("T off dirty", offSite, { sanitized: "No" }), LOG_TEXT.notSanitized],
];
const okApproved = {
  type: "Company",
  scope: "All office PCs",
  approvedBy: "Owner",
  approvedOn: d(-200),
  status: "Allowed",
  reviewed: d(-30),
};
const a = (name, extra = {}) => ({ ...okApproved, name, ...extra });
const APPROVED = [
  [a("A ok"), APPROVED_TEXT.inOrder],
  [a("B no type", { type: "" }), APPROVED_TEXT.noType],
  [a("C no status", { status: "" }), APPROVED_TEXT.noStatus],
  [a("D no approver", { approvedBy: "" }), APPROVED_TEXT.noApprover],
  [a("E no date", { approvedOn: "" }), APPROVED_TEXT.noDate],
  [a("F never reviewed", { reviewed: "" }), APPROVED_TEXT.noReview],
  [a("G review due", { reviewed: d(-400) }), APPROVED_TEXT.reviewDue],
  [a("H removed", { status: "Removed", reviewed: "", approvedBy: "" }), APPROVED_TEXT.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-maint-"));
  try {
    const cases = {
      filled: buildMaintenanceWorkbook({
        jobs: JOBS.map(([r]) => r),
        approved: APPROVED.map(([r]) => r),
        cached: false,
      }),
      blank: buildMaintenanceWorkbook({ cached: false }),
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
      ["Maintenance log", LOG_COLUMNS, JOBS],
      ["People and tools", APPROVED_COLUMNS, APPROVED],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.system ?? r.name}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Maintenance jobs logged"], String(JOBS.length));
    assert.equal(s["Jobs in the last 90 days"], String(JOBS.length - 1));
    assert.equal(s.Complete, "5");
    assert.equal(s["Remote jobs"], "5");
    assert.equal(s["Remote sessions without MFA or left open"], "2");
    assert.equal(s["Unauthorized technicians nobody supervised"], "1");
    assert.equal(s["Diagnostic media not scanned"], "1");
    assert.equal(s["Equipment that left without being sanitized"], "1");
    assert.equal(s["Jobs with tools not approved"], "1");
    assert.equal(s["People and tools allowed"], String(APPROVED.length - 2));
    assert.equal(s["Review due or never done"], "2");
    assert.match(s["What an assessor would ask about first"], /^Equipment that left the shop/);
    const b = summary("blank");
    assert.equal(b["Maintenance jobs logged"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
