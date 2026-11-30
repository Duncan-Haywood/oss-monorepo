// The free CMMC physical access list: headers are unique, the objectives come from apps/cmmc's official
// text, the build serves the workbook with its page and links it from PE.L1-b.1.viii and the 3.10.1 and
// 3.10.2 pages, and LibreOffice recalculates each row's Check (the Areas check reads People allowed) and
// the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  AREA_COLUMNS,
  AREA_TEXT,
  buildPhysicalAccessWorkbook,
  objectives,
  PEOPLE_COLUMNS,
  PERSON_TEXT,
  PHYSICAL_FILE,
  PHYSICAL_PATH,
  READ_ME,
  summaryLines,
  WHERE,
} from "../src/physical-access.mjs";
import { excelDate } from "../src/poam-template.mjs";
import { VISITOR_LOG_PATH } from "../src/visitor-log.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [AREA_COLUMNS, PEOPLE_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("eight objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.deepEqual(
    o.map((x) => x.nistId),
    ["3.10.1", "3.10.1", "3.10.1", "3.10.1", "3.10.2", "3.10.2", "3.10.2", "3.10.2"],
  );
  assert.equal(o[0].text, "authorized individuals allowed physical access are identified.");
  assert.equal(WHERE.length, o.length);
  // 3.10.2 is Level 2 only, and every place the file shows it says so
  for (const w of WHERE.slice(4)) assert.match(w, /\(Level 2\)/);
});

test("copy makes no rule up: review interval is ours, 3.10.2 is Level 2, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /set no columns or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /which Level 1 does not ask for/);
  assert.match(all, /never the code itself/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-physical-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[PHYSICAL_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${PHYSICAL_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${PHYSICAL_FILE}"`), "download link");
    assert.ok(page.includes(`href="/cmmc/pe-l1-b-1-viii"`), "links the requirement page");
    assert.ok(page.includes(VISITOR_LOG_PATH.slice(1)), "points visitors to the visitor log");
    const slug = PHYSICAL_PATH.slice(1);
    assert.ok(files["pe-l1-b-1-viii.html"].includes(slug), "requirement links back");
    assert.ok(!files["pe-l1-b-1-ix.html"].includes(slug), "not on ix");
    for (const id of ["3-10-1", "3-10-2"])
      assert.ok(files[`pe-l2-${id}.html`].includes(slug), `pe-l2-${id} links it`);
    assert.ok(!files["pe-l2-3-10-3.html"].includes(slug), "not on 3.10.3");
    assert.ok(files["sitemap.xml"].includes(PHYSICAL_PATH));
    assert.ok(files["llms.txt"].includes(PHYSICAL_PATH));
    assert.ok(files["index.html"].includes(slug), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okArea = {
  holds: "File server, network switch",
  fci: "Yes",
  limit: "Locked door, keys",
  approver: "Owner",
  watched: "Alarm, monitored",
  infra: "Yes",
  walked: d(-30),
};
const ar = (area, extra = {}) => ({ area, ...okArea, ...extra });
const AREAS = [
  [ar("Server closet"), AREA_TEXT.inOrder],
  [ar("Office", { fci: "" }), AREA_TEXT.noFci],
  [ar("Inspection room", { limit: "" }), AREA_TEXT.noLimit],
  [ar("Shop floor", { limit: "Not limited" }), AREA_TEXT.notLimited],
  [ar("Drawing cabinet", { approver: "" }), AREA_TEXT.noApprover],
  // only a removed person names it: nobody may enter
  [ar("Old lab"), AREA_TEXT.nobody],
  [ar("Quality office", { watched: "" }), AREA_TEXT.noWatch],
  [ar("Front office", { infra: "No" }), AREA_TEXT.noInfra],
  [ar("Back office", { walked: "" }), AREA_TEXT.noWalk],
  [ar("Engineering", { walked: d(-400) }), AREA_TEXT.walkDue],
  // no contract information: unlimited entry and no approver are fine
  [
    ar("Break room", { fci: "No", limit: "Not limited", approver: "", watched: "" }),
    AREA_TEXT.inOrder,
  ],
  // named by a row whose Check is not Authorized but is not removed, in another case
  [ar("Tool crib"), AREA_TEXT.inOrder],
];
const okPerson = {
  kind: "Employee",
  role: "Office manager",
  areas:
    "Server closet, Office, inspection room, Shop floor, Quality office, Front office, Back office, Engineering",
  device: "K-12",
  approver: "Owner",
  authorized: d(-200),
  needs: "Yes",
  reviewed: d(-20),
};
const pe = (name, extra = {}) => ({ name, ...okPerson, ...extra });
const PEOPLE = [
  [pe("A ok"), PERSON_TEXT.authorized],
  [pe("B no areas", { areas: "" }), PERSON_TEXT.noAreas],
  [pe("C no approver", { approver: "" }), PERSON_TEXT.noApprover],
  [pe("D no date", { authorized: "" }), PERSON_TEXT.noDate],
  [pe("E removed", { areas: "Old lab", needs: "No", removed: d(-10) }), PERSON_TEXT.removed],
  [pe("F left", { needs: "No" }), PERSON_TEXT.noLonger],
  [pe("G unsure", { needs: "", areas: "tool crib" }), PERSON_TEXT.noNeeds],
  [pe("H never", { reviewed: "" }), PERSON_TEXT.noReview],
  [pe("I due", { reviewed: d(-400) }), PERSON_TEXT.reviewDue],
  [pe("J owner", { areas: " Server closet " }), PERSON_TEXT.authorized],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-physical-"));
  try {
    const cases = {
      filled: buildPhysicalAccessWorkbook({
        areas: AREAS.map(([r]) => r),
        people: PEOPLE.map(([r]) => r),
        cached: false,
      }),
      blank: buildPhysicalAccessWorkbook({ cached: false }),
      // "all" (any case) lets a person into every area, even one nobody names
      all: buildPhysicalAccessWorkbook({
        areas: [ar("Old lab")],
        people: [pe("Owner", { areas: "all" })],
        cached: false,
      }),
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
      ["Areas", AREA_COLUMNS, AREAS],
      ["People allowed", PEOPLE_COLUMNS, PEOPLE],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.area ?? r.name}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Areas listed"], String(AREAS.length));
    assert.equal(s["Holding contract information or its systems"], String(AREAS.length - 2));
    assert.equal(s["Holding it with entry not limited"], "1");
    assert.equal(s["No approver named, or nobody allowed in"], "2");
    assert.equal(s["Level 2 gaps (not watched, power or network unprotected)"], "2");
    assert.equal(s["Walk-through due or never done"], "2");
    assert.equal(s["People listed"], String(PEOPLE.length));
    assert.equal(s["Allowed in now (not removed)"], String(PEOPLE.length - 1));
    assert.equal(s["No longer need access but not removed"], "1");
    assert.equal(s["Missing areas, approver or date"], "3");
    assert.equal(s["Review due or never done"], "2");
    assert.match(
      s["What an assessor would ask about first"],
      /^Areas holding contract information with entry not limited/,
    );
    assert.equal(
      lines("all", "Areas")[1][AREA_COLUMNS.findIndex((c) => c.check)],
      AREA_TEXT.inOrder,
    );
    const b = summary("blank");
    assert.equal(b["Areas listed"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
