// The free CMMC visitor log: headers are unique, the objectives come from apps/cmmc's official text,
// the build serves the workbook with its page and links it from the PE.L1-b.1.ix page, and
// LibreOffice recalculates each row's Check and the Summary.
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
  buildVisitorLogWorkbook,
  DEVICE_COLUMNS,
  DEVICE_TEXT,
  objectives,
  READ_ME,
  summaryLines,
  VISIT_COLUMNS,
  VISIT_TEXT,
  VISITOR_LOG_FILE,
  VISITOR_LOG_PATH,
  WHERE,
} from "../src/visitor-log.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [VISIT_COLUMNS, DEVICE_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("six objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.deepEqual(
    o.map((x) => x.nistId),
    ["3.10.3", "3.10.3", "3.10.4", "3.10.5", "3.10.5", "3.10.5"],
  );
  assert.equal(o[0].text, "visitors are escorted.");
  assert.equal(WHERE.length, o.length);
});

test("copy makes no rule up: retention and inventory interval are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /set no columns, retention period or inventory interval/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /never the code itself/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the requirement page and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-visitor-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[VISITOR_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${VISITOR_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${VISITOR_LOG_FILE}"`), "download link");
    assert.ok(page.includes(`href="/cmmc/pe-l1-b-1-ix"`), "links the requirement page");
    for (const id of ["3-10-3", "3-10-4", "3-10-5"])
      assert.ok(files[`pe-l2-${id}.html`], `pe-l2-${id} page exists`);
    assert.ok(
      files["pe-l1-b-1-ix.html"].includes(VISITOR_LOG_PATH.slice(1)),
      "requirement links back",
    );
    assert.ok(!files["pe-l1-b-1-viii.html"].includes(VISITOR_LOG_PATH.slice(1)), "only on ix");
    assert.ok(files["sitemap.xml"].includes(VISITOR_LOG_PATH));
    assert.ok(files["llms.txt"].includes(VISITOR_LOG_PATH));
    assert.ok(files["index.html"].includes(VISITOR_LOG_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okVisit = {
  date: d(-3),
  company: "Prime Co",
  purpose: "Source inspection",
  escort: "J. Smith",
  idChecked: "Yes",
  timeIn: "08:30",
  timeOut: "10:15",
  areas: "Inspection room",
  escorted: "Yes",
};
const v = (visitor, extra = {}) => ({ visitor, ...okVisit, ...extra });
const VISITS = [
  [v("A ok"), VISIT_TEXT.complete],
  [v("B no date", { date: "" }), VISIT_TEXT.noDate],
  [v("C no escort", { escort: "" }), VISIT_TEXT.noEscort],
  [v("D alone", { escorted: "No" }), VISIT_TEXT.notEscorted],
  [v("E no in", { timeIn: "" }), VISIT_TEXT.noTimeIn],
  [v("F here now", { date: d(0), timeOut: "" }), VISIT_TEXT.onSite],
  [v("G never out", { timeOut: "" }), VISIT_TEXT.neverOut],
  [v("H out early", { timeIn: "14:00", timeOut: "09:00" }), VISIT_TEXT.outBeforeIn],
  [v("I badge", { badge: "V-07", badgeBack: "" }), VISIT_TEXT.badgeOut],
  [v("J badge back", { badge: "V-08", badgeBack: "Yes" }), VISIT_TEXT.complete],
  // a time typed as a number (Excel's own time) reads the same as text
  [v("K numeric", { timeIn: 0.35, timeOut: 0.5 }), VISIT_TEXT.complete],
];
const okDevice = {
  type: "Key",
  id: "K-12",
  opens: "Office, file cabinet",
  holder: "J. Smith",
  issued: d(-400),
  status: "Issued",
  employed: "Yes",
  counted: d(-30),
};
const dv = (id, extra = {}) => ({ ...okDevice, id, ...extra });
const DEVICES = [
  [dv("A ok"), DEVICE_TEXT.inOrder],
  [dv("B no status", { status: "" }), DEVICE_TEXT.noStatus],
  [dv("C no holder", { holder: "" }), DEVICE_TEXT.noHolder],
  [dv("D lost", { status: "Lost" }), DEVICE_TEXT.lost],
  [dv("E left", { employed: "No" }), DEVICE_TEXT.left],
  [dv("F returned", { status: "Returned", ended: "" }), DEVICE_TEXT.noEndDate],
  [dv("G never counted", { counted: "" }), DEVICE_TEXT.noCount],
  [dv("H count due", { counted: d(-400) }), DEVICE_TEXT.countDue],
  [dv("I revoked", { status: "Revoked", ended: d(-5), employed: "No" }), DEVICE_TEXT.inOrder],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-visitor-"));
  try {
    const cases = {
      filled: buildVisitorLogWorkbook({
        visits: VISITS.map(([r]) => r),
        devices: DEVICES.map(([r]) => r),
        cached: false,
      }),
      blank: buildVisitorLogWorkbook({ cached: false }),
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
      ["Visitor log", VISIT_COLUMNS, VISITS],
      ["Access devices", DEVICE_COLUMNS, DEVICES],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.visitor ?? r.id}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Visits logged"], String(VISITS.length));
    assert.equal(s["Visits in the last 90 days"], String(VISITS.length - 1));
    assert.equal(s.Complete, "3");
    assert.equal(s["On site now"], "1");
    assert.equal(s["Never signed out"], "1");
    assert.equal(s["No escort named, or not escorted"], "2");
    assert.equal(s["Access devices on the list"], String(DEVICES.length));
    assert.equal(s["Lost and not yet revoked"], "1");
    assert.equal(s["Held by someone who has left"], "1");
    assert.equal(s["Inventory due or never done"], "2");
    assert.match(s["What an assessor would ask about first"], /^Lost devices/);
    const b = summary("blank");
    assert.equal(b["Visits logged"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
