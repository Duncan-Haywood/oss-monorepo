// The free CMMC patch and antivirus log: headers are unique, the twelve objectives come from apps/cmmc's
// official text (read for FCI), the defaults are stated as ours, the build serves the workbook with its page
// and links it from the four SI Level 1 and Level 2 requirement pages, and LibreOffice recalculates each
// row's Fix by and Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildPatchLogWorkbook,
  DEFAULTS,
  FLAW_COLUMNS,
  FLAW_TEXT,
  NIST_IDS,
  objectives,
  PATCH_LOG_FILE,
  PATCH_LOG_PATH,
  PROTECTION_COLUMNS,
  PROTECTION_TEXT,
  READ_ME,
  REQUIREMENTS,
  requirements,
  SETTINGS_ROWS,
  summaryLines,
  WHERE,
} from "../src/patch-antivirus-log.mjs";
import { excelDate } from "../src/poam-template.mjs";
import { DEFAULTS as RISK_DEFAULTS } from "../src/risk-assessment.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [FLAW_COLUMNS, PROTECTION_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("four SI Level 1 requirements, twelve objectives from the official text, each placed", () => {
  const r = requirements();
  assert.deepEqual(
    r.map((x) => x.farRef),
    ["(b)(1)(xii)", "(b)(1)(xiii)", "(b)(1)(xiv)", "(b)(1)(xv)"],
  );
  assert.deepEqual(
    r.flatMap((x) => x.nistIds),
    NIST_IDS,
  );
  assert.match(
    r[0].text,
    /^Identify, report, and correct information and information system flaws/,
  );
  const o = objectives();
  assert.equal(o.length, 12);
  assert.equal(o[0].text, "the time within which to identify system flaws is specified.");
  assert.equal(WHERE.length, o.length);
  // every "specified"/"defined" objective is answered by the Settings sheet
  o.forEach((x, i) => {
    if (/ is (specified|defined)\.$/.test(x.text)) assert.match(WHERE[i], /^Settings:/, x.id);
  });
});

test("defaults are ours, fix windows match the risk assessment template, no rule made up", () => {
  assert.deepEqual(DEFAULTS.fixDays, RISK_DEFAULTS.fixDays);
  assert.equal(SETTINGS_ROWS.length, 8);
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /our defaults, not a rule/);
  assert.match(all, /in a timely manner/);
  assert.match(all, /sets no number of days/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the SI requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-patch-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[PATCH_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${PATCH_LOG_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${PATCH_LOG_FILE}"`), "download link");
    const slugs = [
      ...REQUIREMENTS.map((id) => id.toLowerCase().replaceAll(".", "-")),
      ...NIST_IDS.map((n) => `si-l2-${n.replaceAll(".", "-")}`),
    ];
    for (const slug of slugs) {
      assert.ok(files[`${slug}.html`], `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(files[`${slug}.html`].includes(PATCH_LOG_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["si-l2-3-14-3.html"].includes(PATCH_LOG_PATH.slice(1)), "not on 3.14.3");
    assert.ok(!files["pe-l1-b-1-ix.html"].includes(PATCH_LOG_PATH.slice(1)), "not on ix");
    assert.ok(files["sitemap.xml"].includes(PATCH_LOG_PATH));
    assert.ok(files["llms.txt"].includes(PATCH_LOG_PATH));
    assert.ok(files["index.html"].includes(PATCH_LOG_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okFlaw = {
  system: "All office PCs",
  source: "Vendor update or advisory",
  severity: "High",
  released: d(-40),
  identified: d(-35),
  reportedTo: "IT provider",
  reported: d(-34),
  corrected: d(-20),
  how: "Update installed",
};
const f = (flaw, extra = {}) => ({ flaw, ...okFlaw, ...extra });
// [row, want Check, want Fix by minus Identified in days, or null for no Fix by]
const FLAWS = [
  [f("A ok"), FLAW_TEXT.corrected, 30],
  [f("B no system", { system: "" }), FLAW_TEXT.noSystem, 30],
  [f("", { system: "Firewall" }), FLAW_TEXT.noFlaw, 30],
  [f("D no severity", { severity: "" }), FLAW_TEXT.noSeverity, null],
  [f("E no date", { identified: "" }), FLAW_TEXT.noIdentified, null],
  [f("F no how", { how: "" }), FLAW_TEXT.noHow, 30],
  [f("G overdue", { corrected: "", how: "" }), FLAW_TEXT.overdue, 30],
  [
    f("H not told", { severity: "Low", reportedTo: "", reported: "", corrected: "", how: "" }),
    FLAW_TEXT.notReported,
    180,
  ],
  [f("I found late", { released: d(-80) }), FLAW_TEXT.identifiedLate, 30],
  [f("J told late", { reported: d(-25) }), FLAW_TEXT.reportedLate, 30],
  [f("K fixed late", { severity: "Critical", corrected: d(-10) }), FLAW_TEXT.correctedLate, 15],
  [
    f("L open", {
      severity: "Medium",
      released: d(-5),
      identified: d(-2),
      reported: d(-1),
      corrected: "",
      how: "",
    }),
    FLAW_TEXT.open,
    90,
  ],
  [f("M no release date", { released: "" }), FLAW_TEXT.corrected, 30],
];
const okProt = {
  type: "Laptop",
  product: "Microsoft Defender Antivirus",
  realtime: "Yes",
  autoUpdate: "Yes",
  updated: d(-1),
  scheduled: "Yes",
  lastScan: d(-2),
};
const p = (location, extra = {}) => ({ location, ...okProt, ...extra });
const PROTECTION = [
  [p("A ok"), PROTECTION_TEXT.inOrder],
  [p("", { notes: "x" }), PROTECTION_TEXT.noLocation],
  [p("C no type", { type: "" }), PROTECTION_TEXT.noType],
  [p("D no product", { product: "" }), PROTECTION_TEXT.noProduct],
  [p("E none", { product: "None" }), PROTECTION_TEXT.noneUnexplained],
  [
    p("F none why", { product: "None", notes: "Fanuc control, own network" }),
    PROTECTION_TEXT.noneExplained,
  ],
  [p("G rt?", { realtime: "" }), PROTECTION_TEXT.noRealtime],
  [p("H rt off", { realtime: "No" }), PROTECTION_TEXT.realtimeOff],
  [p("I no update date", { updated: "" }), PROTECTION_TEXT.noUpdated],
  [p("J stale", { updated: d(-10) }), PROTECTION_TEXT.stale],
  [p("K auto?", { autoUpdate: "" }), PROTECTION_TEXT.noAuto],
  [p("L manual", { autoUpdate: "No" }), PROTECTION_TEXT.manual],
  [p("M no scan", { lastScan: "" }), PROTECTION_TEXT.noScan],
  [p("N scan due", { lastScan: d(-30) }), PROTECTION_TEXT.scanDue],
  [p("O unscheduled", { scheduled: "No" }), PROTECTION_TEXT.unscheduled],
  [
    p("P email", { type: "Email", product: "Mail filter", scheduled: "", lastScan: "" }),
    PROTECTION_TEXT.inOrder,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Fix by and Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-patch-"));
  try {
    const cases = {
      filled: buildPatchLogWorkbook({
        flaws: FLAWS.map(([r]) => r),
        protection: PROTECTION.map(([r]) => r),
        cached: false,
      }),
      blank: buildPatchLogWorkbook({ cached: false }),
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
      ["Flaws", FLAW_COLUMNS, FLAWS],
      ["Protection", PROTECTION_COLUMNS, PROTECTION],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      const fixAt = cols.findIndex((c) => c.key === "fixBy");
      const idAt = cols.findIndex((c) => c.key === "identified");
      rows.forEach(([r, want, fix], i) => {
        const label = `${sheet} ${r.flaw ?? r.location}`;
        assert.equal(got[i + 1]?.[at], want, label);
        if (fixAt < 0) return;
        const days = (Date.parse(got[i + 1][fixAt]) - Date.parse(got[i + 1][idAt])) / DAY;
        if (fix == null) assert.equal(got[i + 1][fixAt], "", `${label} no fix by`);
        else assert.equal(Math.round(days), fix, `${label} fix by`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Flaws on the log"], String(FLAWS.length));
    assert.equal(s["Past their fix-by date"], "1");
    assert.equal(s["Not reported to anyone yet"], "1");
    assert.equal(s["Open, within their time frame"], "1");
    assert.equal(s["Corrected in time"], "2");
    assert.equal(s["Identified, reported or corrected later than the Settings time frames"], "3");
    assert.equal(
      s["Rows missing a detail (flaw, systems, severity, date identified, how corrected)"],
      "5",
    );
    assert.equal(s["Devices and locations on the Protection sheet"], String(PROTECTION.length));
    assert.equal(s["In order"], "2");
    assert.equal(s["With no protection"], "2");
    assert.equal(s["Real-time scanning off"], "1");
    assert.equal(s["Definitions out of date or not recorded"], "2");
    assert.equal(s["Full scans overdue, not recorded or not scheduled"], "3");
    assert.match(s["What an assessor would ask about first"], /^Flaws past their fix-by date/);
    const b = summary("blank");
    assert.equal(b["Flaws on the log"], "0");
    assert.match(b["What an assessor would ask about first"], /^No devices listed/);
    const settings = lines("blank", "Settings");
    SETTINGS_ROWS.forEach(([, label, v], i) => {
      assert.deepEqual(settings[i + 1].slice(0, 2), [label, String(v)]);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
