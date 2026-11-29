// The free CMMC incident response plan template: its phases, test kinds and default authorities are
// the workspace's own (apps/cmmc/src/shared/incident-response.ts, character for character), every
// DFARS quotation is word for word in the saved 7012 text, the build serves the workbook with its
// page and links it from the 3.6.x requirement pages and home, and LibreOffice recalculates each
// Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  APPROVAL_KEYS,
  buildIncidentPlanWorkbook,
  CONTACT_COLUMNS,
  CONTACT_TEXT,
  DEFAULT_EXTERNAL,
  DEFAULT_TEST_INTERVAL,
  FIELDS,
  IR_PLAN_FILE,
  IR_PLAN_PATH,
  objectives,
  PHASES,
  PLAN_ROW,
  PLAN_TEXT,
  QUOTES,
  READ_ME,
  STEPS,
  summaryLines,
  TEST_COLUMNS,
  TEST_KINDS,
  TEST_TEXT,
  WHERE,
} from "../src/incident-plan.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

const shared = readFileSync(
  new URL("../../cmmc/src/shared/incident-response.ts", import.meta.url),
  "utf8",
);
const flat = (s) => s.replace(/\s+/g, " ");

test("phases, test kinds, the default interval and authorities are the workspace's own", () => {
  const ts = flat(shared);
  for (const p of PHASES) {
    assert.ok(
      ts.includes(
        `key: "${p.key}", label: "${p.label}", objective: "${p.objective}", hint: "${p.hint}"`,
      ),
      `${p.key} differs from IR_PHASES`,
    );
  }
  for (const k of TEST_KINDS) assert.ok(ts.includes(`: "${k}",`), `test kind ${k}`);
  assert.match(ts, new RegExp(`DEFAULT_TEST_INTERVAL = ${DEFAULT_TEST_INTERVAL};`));
  for (const line of DEFAULT_EXTERNAL.split("\n")) assert.ok(ts.includes(flat(line)), line);
  // approvalProblems() asks for the lead, the reporter, both lists and every phase
  for (const k of ["lead", "dibnetReporter", "internalOfficials", "externalAuthorities"]) {
    assert.ok(APPROVAL_KEYS.includes(k));
    assert.ok(ts.includes(`p.${k}.trim()`), `${k} is in approvalProblems`);
  }
  assert.equal(APPROVAL_KEYS.length, 4 + PHASES.length);
});

test("every DFARS quotation is word for word in the saved 7012 text", () => {
  const clause = flat(
    readFileSync(new URL("../fixtures/dfars/dfars-252.204-7012.txt", import.meta.url), "utf8"),
  );
  for (const [id, text] of Object.entries(QUOTES))
    assert.ok(clause.includes(flat(text)), `${id} not in 7012`);
  for (const [, , id] of STEPS) assert.ok(Object.hasOwn(QUOTES, id));
});

test("fourteen objectives from the official text, each with a place (or the register's)", () => {
  const o = objectives();
  assert.equal(o.length, 14);
  assert.deepEqual(o.map((x) => `${x.nistId}[${x.letter}]`).slice(7, 11), [
    "3.6.2[a]",
    "3.6.2[b]",
    "3.6.2[c]",
    "3.6.2[d]",
  ]);
  assert.equal(o[9].text, "authorities to whom incidents are to be reported are identified.");
  assert.match(WHERE[9], /Authorities outside/);
  assert.match(WHERE[10], /Officials inside/);
  assert.equal(WHERE.length, o.length);
  assert.equal(o[13].nistId, "3.6.3");
});

test("copy makes no rule up: the interval is ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no (test )?interval/);
  assert.match(all, /our default, not a rule/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
  for (const cols of [CONTACT_COLUMNS, TEST_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("the build serves the workbook next to its page, linked from 3.6.x and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-irplan-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[IR_PLAN_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${IR_PLAN_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${IR_PLAN_FILE}"`), "download link");
    for (const id of ["3-6-1", "3-6-2", "3-6-3"]) {
      assert.ok(page.includes(`href="/cmmc/ir-l2-${id}"`), `links ir-l2-${id}`);
      assert.ok(
        files[`ir-l2-${id}.html`].includes(IR_PLAN_PATH.slice(1)),
        `ir-l2-${id} links back`,
      );
    }
    assert.ok(!files["ac-l2-3-1-1.html"].includes(IR_PLAN_PATH.slice(1)), "only on 3.6.x");
    for (const id of Object.keys(QUOTES)) assert.ok(page.includes(`data-quote="${id}"`), id);
    assert.ok(files["sitemap.xml"].includes(IR_PLAN_PATH));
    assert.ok(files["llms.txt"].includes(IR_PLAN_PATH));
    assert.ok(files["index.html"].includes(IR_PLAN_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const FULL_PLAN = {
  company: "Acme Machining",
  lead: "Owner",
  dibnetReporter: "Office manager",
  certificateHolder: "Office manager",
  certificateExpires: d(30),
  internalOfficials: "Owner, shop manager",
  approvedOn: d(-10),
  approvedBy: "Owner",
  ...Object.fromEntries(PHASES.map((p) => [p.key, `Our ${p.label} steps`])),
};
const okTest = {
  heldOn: d(-60),
  kind: TEST_KINDS[0],
  scenario: "Ransomware on the CAM PC",
  participants: "Owner, office manager, MSP",
  findings: "Nobody had the MSP's after-hours number",
};
const t = (scenario, extra = {}) => ({ ...okTest, scenario, ...extra });
const TESTS = [
  [t("A ok"), TEST_TEXT.complete],
  [t("B no date", { heldOn: "" }), TEST_TEXT.noDate],
  [t("C future", { heldOn: d(5) }), TEST_TEXT.future],
  [t("D no kind", { kind: "" }), TEST_TEXT.noKind],
  [t("", { participants: "x" }), TEST_TEXT.noScenario],
  [t("F no findings", { findings: "" }), TEST_TEXT.noFindings],
  [t("G overdue", { actions: "Print the plan", due: d(-3) }), TEST_TEXT.overdue],
  [t("H open", { actions: "Print the plan", due: d(20) }), TEST_TEXT.open],
  [t("I done", { actions: "Print the plan", due: d(-3), done: d(-4) }), TEST_TEXT.complete],
];
const CONTACTS = [
  [{ role: "MSP", name: "Acme IT", how: "555-0100" }, CONTACT_TEXT.ok],
  [{ how: "555-0101" }, CONTACT_TEXT.noName],
  [{ role: "Cyber insurer" }, CONTACT_TEXT.noHow],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-irplan-"));
  try {
    const cases = {
      filled: buildIncidentPlanWorkbook({
        plan: FULL_PLAN,
        contacts: CONTACTS.map(([r]) => r),
        tests: TESTS.map(([r]) => r),
        cached: false,
      }),
      blank: buildIncidentPlanWorkbook({ cached: false }),
      stale: buildIncidentPlanWorkbook({
        plan: { ...FULL_PLAN, certificateExpires: d(-1), testInterval: 0 },
        tests: [t("old", { heldOn: d(-400) })],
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
    // Multi-line cells (the prefilled authorities) are quoted, so parse the whole file.
    const parseCsv = (text) => {
      const rows = [];
      let rowCells = [];
      let cur = "";
      let q = false;
      for (const ch of text) {
        if (q) {
          if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === ",") {
          rowCells.push(cur);
          cur = "";
        } else if (ch === "\n") {
          rowCells.push(cur);
          rows.push(rowCells);
          rowCells = [];
          cur = "";
        } else cur += ch;
      }
      if (cur || rowCells.length) rows.push([...rowCells, cur]);
      return rows;
    };
    const lines = (k, sheet) => parseCsv(read(k, sheet));

    for (const [sheet, cols, rows] of [
      ["Tests", TEST_COLUMNS, TESTS],
      ["Contacts", CONTACT_COLUMNS, CONTACTS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.scenario ?? r.role ?? r.how}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }

    const planChecks = (k) => {
      const got = lines(k, "Plan");
      return Object.fromEntries(Object.entries(PLAN_ROW).map(([key, r]) => [key, got[r - 1]?.[2]]));
    };
    const blankPlan = planChecks("blank");
    assert.equal(blankPlan.lead, PLAN_TEXT.required);
    assert.equal(blankPlan.externalAuthorities, PLAN_TEXT.ok, "prefilled");
    assert.equal(blankPlan.testInterval, PLAN_TEXT.ok, "default 12");
    assert.equal(blankPlan.certificateHolder, PLAN_TEXT.named);
    assert.equal(blankPlan.certificateExpires, PLAN_TEXT.noExpiry);
    assert.equal(blankPlan.approvedOn, PLAN_TEXT.draft);
    assert.equal(blankPlan.preparation, PLAN_TEXT.noProcedure);
    const fullPlan = planChecks("filled");
    for (const f of FIELDS.filter((x) => x.need === "required"))
      assert.equal(fullPlan[f.key], PLAN_TEXT.ok, f.key);
    assert.equal(fullPlan.certificateExpires, PLAN_TEXT.expiresSoon);
    assert.equal(fullPlan.approvedOn, PLAN_TEXT.ok);
    assert.equal(fullPlan.user_response, PLAN_TEXT.ok);
    const stalePlan = planChecks("stale");
    assert.equal(stalePlan.certificateExpires, PLAN_TEXT.expired);
    assert.equal(stalePlan.testInterval, PLAN_TEXT.badInterval);

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Gaps that stop approval"], "0");
    assert.equal(s["Tests recorded"], String(TESTS.length));
    assert.equal(s["Tests with actions open"], "2");
    assert.equal(s["Tests with actions overdue"], "1");
    assert.equal(s["Contacts listed"], "1");
    assert.equal(s["Medium assurance certificate"], PLAN_TEXT.expiresSoon);
    assert.notEqual(s["Last test held"], "Never");
    assert.equal(s["What an assessor would ask about first"], "Test actions are overdue");
    const b = summary("blank");
    assert.equal(
      b["Gaps that stop approval"],
      String(APPROVAL_KEYS.length - 1),
      "authorities prefilled",
    );
    assert.equal(b["Last test held"], "Never");
    assert.equal(b["Next test due"], "Test the plan now (3.6.3)");
    assert.equal(b["Plan approved on"], "Not approved");
    assert.match(b["What an assessor would ask about first"], /^9 gaps stop approval/);
    const st = summary("stale");
    assert.equal(st["Next test due"], "Set the test interval on the Plan sheet");
    assert.equal(
      st["What an assessor would ask about first"],
      "The medium assurance certificate has expired",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
