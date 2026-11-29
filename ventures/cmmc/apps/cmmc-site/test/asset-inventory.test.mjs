// The free CMMC asset inventory template: its categories, rule text, summaries and specialized kinds
// are the workspace's own (apps/cmmc/src/shared/assets.ts, character for character), the 3.4.1 text
// is the official extract's, the build serves the workbook with its page and links it in, and
// LibreOffice recalculates each row's Check today and the Summary. The app-side test
// (apps/cmmc/test/unit/asset-inventory-import.test.ts) reads it with the workspace's own importer.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import {
  ASSET_FILE,
  ASSET_PATH,
  ASSET_ROWS,
  buildAssetInventoryWorkbook,
  CATEGORIES,
  CHECK_TEXT,
  COLUMNS,
  noteText,
  READ_ME,
  requirement341,
  SPECIALIZED,
  summaryLines,
  WHERE,
} from "../src/asset-inventory.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

const shared = readFileSync(new URL("../../cmmc/src/shared/assets.ts", import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");
/** A TS string literal's text as it appears in source ("..." or '...'). */
const inSource = (s) => {
  const ts = flat(shared);
  return ts.includes(`"${s}"`) || ts.includes(`'${s}'`);
};

test("categories, rule text, summaries and kinds are the workspace's own", () => {
  const ts = flat(shared);
  assert.equal(CATEGORIES.length, 5);
  for (const c of CATEGORIES) {
    assert.ok(ts.includes(`${c.key}: { key: "${c.key}", label: "${c.label}",`), `${c.key} label`);
    for (const k of ["rule", "summary", "document"]) assert.ok(inSource(c[k]), `${c.key} ${k}`);
    // needsManagementNote is true exactly where this file asks for a note
    const block = ts.slice(ts.indexOf(`${c.key}: { key:`));
    const needs = /needsManagementNote: (true|false)/.exec(block)?.[1] === "true";
    assert.equal(Boolean(c.note), needs, `${c.key} note`);
    if (c.note) assert.ok(ts.includes(c.note), `${c.key} note words are checkInventory's`);
    assert.equal(c.diagram, c.key !== "out_of_scope", `${c.key} diagram`);
  }
  assert.ok(ts.includes("message: `${a.name}: add a note saying ${what}.`"));
  assert.ok(inSource(CHECK_TEXT.noKind), "categoryProblem's words");
  assert.ok(inSource(CHECK_TEXT.kindNotSpecialized), "categoryProblem's words");
  for (const k of SPECIALIZED) assert.ok(ts.includes(`: "${k}",`), `kind ${k}`);
  assert.equal(SPECIALIZED.length, 6);
  // Inline Excel lists are capped at 255 characters.
  for (const c of COLUMNS.filter((x) => x.list))
    assert.ok(c.list.join(",").length < 255, `${c.header} list fits`);
});

test("the import's headers come first in the export's order; the rest are this file's own", () => {
  const header = /const header = \[([^\]]*)\]/.exec(shared)?.[1] ?? "";
  const exported = [...header.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(
    COLUMNS.filter((c) => c.imported).map((c) => c.header),
    exported,
  );
  assert.deepEqual(
    COLUMNS.filter((c) => !c.imported).map((c) => c.key),
    ["model", "version", "diagram", "reviewedOn", "check"],
  );
});

test("3.4.1 text and objectives are the official extract's; one place for each objective", () => {
  const r = official.level2.find((x) => x.nistId === "3.4.1");
  assert.equal(requirement341().text, r.text);
  assert.equal(WHERE.length, r.objectives.length);
});

test("the copy says the category is the shop's decision and claims no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /your decision/);
  assert.match(all, /does not set how often/);
  assert.doesNotMatch(all, /endorsed by|certified by|DoD[- ]approved/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-asset-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[ASSET_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${ASSET_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${ASSET_FILE}"`), "download link");
    assert.ok(page.includes("<strong>Import spreadsheet</strong>"), "names the app's button");
    assert.ok(files["sitemap.xml"].includes(ASSET_PATH));
    assert.ok(files["llms.txt"].includes(ASSET_PATH));
    const slug = ASSET_PATH.slice(1);
    assert.ok(files["index.html"].includes(slug), "linked from home");
    assert.ok(files["cm-l2-3-4-1.html"]?.includes(slug), "linked from 3.4.1");
    assert.ok(!files["ac-l2-3-1-1.html"].includes(slug), "not on unrelated requirements");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const d = (n) => excelDate(iso(n));
const L = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const ok = { diagram: "Yes", reviewedOn: d(-10) };
const a = (name, category, extra = {}) => ({ name, category, ...ok, ...extra });

// [row, want check]
const CASES = [
  [a("A CUI PC", L.cui), CHECK_TEXT.complete],
  [a("B Firewall", L.security_protection), CHECK_TEXT.complete],
  [a("C No category", ""), CHECK_TEXT.noCategory],
  [a("D Typed category", "Maybe"), CHECK_TEXT.unknownCategory],
  [a("a cui pc", L.cui), CHECK_TEXT.duplicate],
  [a("F CNC no kind", L.specialized, { notes: "Air-gapped" }), CHECK_TEXT.noKind],
  [a("G Kind on CUI", L.cui, { specializedType: SPECIALIZED[2] }), CHECK_TEXT.kindNotSpecialized],
  [a("H CMM no note", L.specialized, { specializedType: SPECIALIZED[5] }), noteText(CATEGORIES[3])],
  [a("I CRMA no note", L.contractor_risk_managed), noteText(CATEGORIES[2])],
  [a("J OOS no note", L.out_of_scope), noteText(CATEGORIES[4])],
  [a("K Not on diagram", L.cui, { diagram: "No" }), CHECK_TEXT.noDiagram],
  [
    a("L OOS off diagram", L.out_of_scope, { diagram: "", notes: "Separate ISP line" }),
    CHECK_TEXT.complete,
  ],
  [a("M Never reviewed", L.cui, { reviewedOn: "" }), CHECK_TEXT.noReview],
  [a("N Old review", L.cui, { reviewedOn: d(-400) }), CHECK_TEXT.reviewOverdue],
  [
    a("O CNC", L.specialized, { specializedType: SPECIALIZED[2], notes: "USB from CAM PC only" }),
    CHECK_TEXT.complete,
  ],
];

test("LibreOffice recalculates each row's check and the Summary", (t) => {
  if (spawnSync("soffice", ["--version"], { stdio: "ignore" }).status !== 0) {
    t.skip("no soffice");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "cmmc-asset-lo-"));
  try {
    const cases = {
      filled: buildAssetInventoryWorkbook({ assets: CASES.map(([r]) => r), cached: false }),
      blank: buildAssetInventoryWorkbook({ cached: false }),
    };
    const names = Object.entries(cases).map(([k, bytes]) => {
      const f = join(dir, `${k}.xlsx`);
      writeFileSync(f, bytes);
      return f;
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
    const check = COLUMNS.findIndex((c) => c.key === "check");
    const lines = read("filled", "Asset list").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
      "header",
    );
    CASES.forEach(([asset, want], i) => {
      assert.equal(lines[i + 1]?.[check], want, `${asset.name} check`);
    });
    for (const cells of lines.slice(CASES.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );

    const sum = (k) => {
      const rows = read(k, "Summary").split("\n").map(parse);
      return (label) => {
        const r = rows.find((x) => x[0] === label);
        assert.ok(r, `${k}: ${label}`);
        return r[1];
      };
    };
    const f = sum("filled");
    assert.equal(Number(f("Assets on the list")), CASES.length);
    for (const c of CATEGORIES)
      assert.equal(
        Number(f(c.label)),
        CASES.filter(([x]) => x.category === c.label).length,
        c.label,
      );
    assert.equal(
      Number(f("Assets with a gap to close")),
      CASES.filter(([, w]) => w !== CHECK_TEXT.complete).length,
    );
    assert.match(f("What an assessor would ask about first"), /^Assets with a gap/);

    const b = sum("blank");
    assert.equal(Number(b("Assets on the list")), 0);
    assert.equal(b("Oldest review date"), "None yet");
    assert.match(b("What an assessor would ask about first"), /^The list is empty/);
    const blankLines = read("blank", "Asset list").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= ASSET_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Summary verdict names a missing CUI asset before anything else", (t) => {
  if (spawnSync("soffice", ["--version"], { stdio: "ignore" }).status !== 0) {
    t.skip("no soffice");
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), "cmmc-asset-lo2-"));
  try {
    const f = join(dir, "nocui.xlsx");
    writeFileSync(
      f,
      buildAssetInventoryWorkbook({
        assets: [a("Firewall", L.security_protection)],
        cached: false,
      }),
    );
    execFileSync(
      "soffice",
      [
        "--headless",
        `-env:UserInstallation=file://${dir}/profile`,
        "--convert-to",
        "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,2",
        "--outdir",
        dir,
        f,
      ],
      { stdio: "ignore", timeout: 180_000 },
    );
    const out = readdirSync(dir).find((x) => x.startsWith("nocui") && x.endsWith(".csv"));
    assert.ok(out, readdirSync(dir).join(" "));
    assert.match(readFileSync(join(dir, out), "utf8"), /No CUI asset is listed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
