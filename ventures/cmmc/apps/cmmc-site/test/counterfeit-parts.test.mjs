// The counterfeit parts page and register: every quotation is word for word in the regulation text saved
// from the eCFR (fixtures/counterfeit/, hashes pinned), the page uses each one, the build serves the
// workbook with its page and links to it, and LibreOffice works out each Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildCounterfeitWorkbook,
  COUNTERFEIT_FILE,
  COUNTERFEIT_PATH,
  DEFAULTS,
  QUOTES,
  READ_ME,
  REPORT_DAYS,
  SCREEN_CHECK,
  SCREEN_COLUMNS,
  SOURCE_CHECK,
  SOURCE_COLUMNS,
  SOURCE_TYPES,
  SUSPECT_CHECK,
  SUSPECT_COLUMNS,
  SYSTEM_AREAS,
  summaryLines,
} from "../src/counterfeit-parts.mjs";
import { launchState } from "../src/launch.mjs";
import { buildPages } from "../src/pages.mjs";
import { excelDate } from "../src/poam-template.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) =>
  readFileSync(new URL(`../fixtures/counterfeit/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each saved text (eCFR versioner API, 2026-11-01 point in time, read 1 Dec 2026).
const HASHES = {
  "far-52.246-26.txt": "8d1113ff60cc459ec17633535f50582be41b0183524bd320ccca90accdd0718c",
  "far-46.317.txt": "c08d975670f945880373cebfc41b5f5b8fe7bdb8accbfeab5b7f19d74adc78da",
  "dfars-252.246-7007.txt": "709fc807816d0b2bd1254f5ae72066cbeab991016808292bc55bb1ceeca53d58",
  "dfars-252.246-7008.txt": "9a2e73cd8f3c9be49ae25aacd61d44e2b25657590eec1b8f373e6923e48879e1",
  "dfars-246.870-2.txt": "6783f8daa146989cbe2d54634fb09037409449735fdcc5859c618c50f9d06099",
  "dfars-246.870-3.txt": "e62942f427e0830ff431f633501a09dc66377f121aeb7c63114b050add6f7d29",
  "dfars-231.205-71.txt": "0db93b776b30ef24d9fd90b90032fe0a981ce252df7d18df506c150f0f4f7d62",
};

test("the saved regulation texts are the ones read from the eCFR", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
});

test("every quotation is word for word in its fixture", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES))
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not found in ${file}`);
});

test("the twelve system areas are DFARS 252.246-7007(c)'s, in its order", () => {
  const text = flat(fixture("dfars-252.246-7007.txt"));
  assert.equal(SYSTEM_AREAS.length, 12);
  let at = text.indexOf("(c) System criteria.");
  assert.ok(at > 0);
  SYSTEM_AREAS.forEach(([area], i) => {
    const found = text.indexOf(`(${i + 1}) ${area}`, at);
    assert.ok(found > at, `area ${i + 1}: ${area}`);
    at = found;
  });
});

test("the clock and the scope match the clause text", () => {
  const far = flat(fixture("far-52.246-26.txt"));
  assert.ok(far.includes("Reporting Nonconforming Items (AUG 2024)"));
  assert.equal(
    (far.match(new RegExp(`within ${REPORT_DAYS} days of becoming aware`, "g")) ?? []).length,
    2,
  );
  assert.ok(fixture("dfars-252.246-7008.txt").includes("Sources of Electronic Parts (JAN 2023)"));
  assert.ok(
    fixture("dfars-252.246-7007.txt").includes(
      "Contractor Counterfeit Electronic Part Detection and Avoidance System (JAN 2023)",
    ),
  );
  for (const id of [
    "far-52.246-26",
    "far-46.317",
    "dfars-252.246-7008",
    "dfars-252.246-7007",
    "dfars-231.205-71",
  ])
    assert.ok(source(id).url.endsWith(id.replace(/^(far|dfars)-/, "")), id);
});

test("the page uses every quotation, quotes the FAQ from the fixtures, and claims no endorsement", () => {
  const page = buildPages().find((p) => p.path === COUNTERFEIT_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused`);
  const far = flat(fixture("far-52.246-26.txt"));
  for (const f of page.faq)
    for (const m of f.a.matchAll(/"([^"]{20,})"/g))
      assert.ok(far.includes(m[1]), `FAQ quote: ${m[1]}`);
  const all = [page.body, ...READ_ME].join(" ");
  assert.match(all, /8\.1\.4/);
  assert.match(all, /not legal advice/);
  assert.doesNotMatch(all, /endorsed by|certified by|GIDEP[- ]approved|DoD[- ]approved/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cf-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[COUNTERFEIT_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${COUNTERFEIT_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${COUNTERFEIT_FILE}"`), "download link");
    assert.ok(files["sitemap.xml"].includes(COUNTERFEIT_PATH));
    assert.ok(files["llms.txt"].includes(COUNTERFEIT_PATH));
    assert.ok(files["index.html"].includes(COUNTERFEIT_PATH.slice(1)), "linked from home");
    assert.ok(
      files["approved-supplier-list-template.html"].includes(COUNTERFEIT_PATH.slice(1)),
      "linked from the supplier list",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
const s = (ref, found, extra = {}) => ({
  ref,
  found: d(found),
  item: "6061-T6 bar",
  held: "Cage",
  ...extra,
});

const SUSPECTS = [
  [s("CF-1", -10), SUSPECT_CHECK.due],
  [s("CF-2", -10, { held: "" }), SUSPECT_CHECK.notHeld],
  [s("CF-3", -70), SUSPECT_CHECK.noticeLate],
  [s("CF-4", -70, { notified: d(-20), electronic: "Yes" }), SUSPECT_CHECK.gidepLate],
  [
    s("CF-5", -70, { notified: d(-65), noGidep: "Customer reports under the PO" }),
    SUSPECT_CHECK.waiting,
  ],
  [s("CF-6", -30, { notified: d(-25), gidep: d(-25), closed: d(-5) }), SUSPECT_CHECK.closed],
  [
    s("CF-7", -30, { disposition: "Returned to supplier", authentic: "Pending" }),
    SUSPECT_CHECK.returned,
  ],
  // Sent on day 90: late although it was sent.
  [s("CF-8", -100, { notified: d(-10), gidep: d(-95) }), SUSPECT_CHECK.noticeLate],
  [
    s("CF-9", -20, {
      held: "",
      authentic: "Yes",
      notified: d(-15),
      gidep: d(-15),
      disposition: "Used (shown authentic)",
      closed: d(-1),
    }),
    SUSPECT_CHECK.closed,
  ],
];
const r = (supplier, extra) => ({ supplier, supplies: "Bar", electronic: "No", ...extra });
const SOURCES = [
  [
    r("Mill A", { type: SOURCE_TYPES[0], evidence: "Mill on the cert", reviewed: d(-30) }),
    SOURCE_CHECK.ok,
  ],
  [r("Shop B", {}), SOURCE_CHECK.noType],
  [r("Dist C", { type: SOURCE_TYPES[1] }), SOURCE_CHECK.noEvidence],
  [
    r("Broker D", { electronic: "Yes", type: SOURCE_TYPES[4], reviewed: d(-1) }),
    SOURCE_CHECK.other,
  ],
  [r("Vouched E", { electronic: "Yes", type: SOURCE_TYPES[3] }), SOURCE_CHECK.vouch],
  [r("Mill F", { type: SOURCE_TYPES[0], evidence: "x" }), SOURCE_CHECK.never],
  [r("Dist G", { type: SOURCE_TYPES[1], evidence: "x", reviewed: d(-400) }), SOURCE_CHECK.due],
];
const SCREENS = [
  [{ date: d(-40), read: "GIDEP", hits: 0, by: "Pat" }, SCREEN_CHECK.ok],
  [{ date: d(-10), read: "GIDEP", hits: 2, by: "Pat" }, SCREEN_CHECK.noAction],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out every Check, the report-by date and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cf-"));
  try {
    const clean = {
      sources: [SOURCES[0][0]],
      screenings: [{ date: d(-10), read: "GIDEP", hits: 0, by: "Pat" }],
    };
    const cases = {
      filled: buildCounterfeitWorkbook({
        suspects: SUSPECTS.map(([x]) => x),
        sources: SOURCES.map(([x]) => x),
        screenings: SCREENS.map(([x]) => x),
        cached: false,
      }),
      blank: buildCounterfeitWorkbook({ cached: false }),
      clean: buildCounterfeitWorkbook({ ...clean, cached: false }),
      strict: buildCounterfeitWorkbook({ ...clean, settings: { screenDays: 5 }, cached: false }),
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
    const sheetRows = (k, sheet) => read(k, sheet).split("\n").filter(Boolean).map(parse);

    const checkSheet = (sheet, columns, cases) => {
      const lines = sheetRows("filled", sheet);
      assert.deepEqual(
        lines[0],
        columns.map((c) => c.header),
        `${sheet} header`,
      );
      const at = columns.findIndex((c) => c.key === "check");
      for (const [i, [, want]] of cases.entries())
        assert.equal(lines[i + 1][at], want, `${sheet} row ${i + 1}`);
      for (const cells of lines.slice(cases.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
      return lines;
    };
    const sus = checkSheet("Suspect items", SUSPECT_COLUMNS, SUSPECTS);
    const by = SUSPECT_COLUMNS.findIndex((c) => c.key === "reportBy");
    assert.equal(asIso(sus[1][by]), iso(-10 + REPORT_DAYS), "report by");
    const srcLines = checkSheet("Sources", SOURCE_COLUMNS, SOURCES);
    const rb = SOURCE_COLUMNS.findIndex((c) => c.key === "reviewBy");
    const [y, m, dd] = iso(-30).split("-").map(Number);
    const plus12 = new Date(Date.UTC(y + DEFAULTS.reviewMonths / 12, m - 1, dd))
      .toISOString()
      .slice(0, 10);
    assert.equal(asIso(srcLines[1][rb]), plus12, "review by");
    checkSheet("Screening", SCREEN_COLUMNS, SCREENS);

    const sum = (k) => {
      const rows = read(k, "Summary").split("\n").map(parse);
      return (label) => {
        const x = rows.find((row) => row[0] === label);
        assert.ok(x, `${k}: ${label}`);
        return x[1];
      };
    };
    const f = sum("filled");
    assert.equal(Number(f("Suspect items on the register")), 9);
    assert.equal(Number(f("Suspect items still open")), 7);
    assert.equal(Number(f("Of them electronic parts")), 1);
    assert.equal(Number(f("Not quarantined")), 1);
    assert.equal(Number(f("Returned before shown authentic")), 1);
    assert.equal(Number(f("Notice past the 60 days")), 2);
    assert.equal(Number(f("GIDEP report past the 60 days")), 1);
    assert.equal(Number(f("Notice and report still to send")), 1);
    assert.equal(Number(f("Sources listed")), 7);
    assert.equal(Number(f("Sources with a review due or never reviewed")), 2);
    assert.equal(Number(f("Electronic parts from another source")), 1);
    assert.equal(asIso(f("Last alert screening")), iso(-10));
    assert.equal(asIso(f("Next screening due")), iso(-10 + DEFAULTS.screenDays));
    assert.equal(Number(f("Matches with no action")), 1);
    assert.match(
      f("What a customer's auditor would ask about first"),
      /^A suspect item is not quarantined/,
    );

    assert.match(
      sum("blank")("What a customer's auditor would ask about first"),
      /^No record of screening/,
    );
    assert.equal(
      sum("clean")("What a customer's auditor would ask about first"),
      "Nothing waiting today",
    );
    assert.equal(
      sum("strict")("What a customer's auditor would ask about first"),
      "Alert screening is overdue",
    );
    assert.ok(summaryLines().length > 10);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
