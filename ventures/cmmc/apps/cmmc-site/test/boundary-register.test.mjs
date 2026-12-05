// The free CMMC external systems and network boundary template: headers are unique, the 21 objectives
// come from apps/cmmc's official text (read for FCI), the build serves the workbook with its page and
// links it from the four Level 1 and four Level 2 requirement pages, and LibreOffice recalculates each
// row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  BOUNDARY_COLUMNS,
  BOUNDARY_FILE,
  BOUNDARY_PATH,
  BOUNDARY_TEXT,
  buildBoundaryWorkbook,
  EXTERNAL_COLUMNS,
  EXTERNAL_TEXT,
  LEVEL2_PAGES,
  objectives,
  POST_COLUMNS,
  POST_TEXT,
  PUBLISHER_COLUMNS,
  PUBLISHER_TEXT,
  READ_ME,
  REQUIREMENTS,
  requirements,
  SUMMARY,
  summaryLines,
  WHERE,
} from "../src/boundary-register.mjs";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

const ALL_COLUMNS = [EXTERNAL_COLUMNS, PUBLISHER_COLUMNS, POST_COLUMNS, BOUNDARY_COLUMNS];

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of ALL_COLUMNS) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("four Level 1 requirements, 21 objectives from the official text, each placed", () => {
  const r = requirements();
  assert.deepEqual(
    r.map((x) => x.farRef),
    ["(b)(1)(iii)", "(b)(1)(iv)", "(b)(1)(x)", "(b)(1)(xi)"],
  );
  assert.deepEqual(
    r.map((x) => x.nistIds[0]),
    LEVEL2_PAGES.map(([n]) => n),
  );
  assert.match(r[0].text, /^Verify and control\/limit connections to and use of external/);
  const o = objectives();
  assert.equal(o.length, 21);
  assert.deepEqual(
    [...new Set(o.map((x) => x.id.split("[")[0]))],
    ["3.1.20", "3.1.22", "3.13.1", "3.13.5"],
  );
  assert.equal(o[0].text, "connections to external systems are identified.");
  assert.match(o[7].text, /FCI is not posted/, "read for FCI");
  assert.equal(WHERE.length, o.length);
  // each 3.13.1 objective names the side (external or key internal) it is about
  o.forEach((x, i) => {
    if (!x.id.startsWith("3.13.1[")) return;
    const side = /key internal/.test(x.text) ? /key internal/i : /external/i;
    assert.match(WHERE[i], side, `${x.id} placed on the right rows`);
  });
});

test("copy makes no rule up: review interval and personal-account flag are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /set no columns or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /our reading: keep contract files in company accounts/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
  assert.equal(summaryLines().length, Number(SUMMARY.verdict.slice(1)) + 2);
  for (const [key, ref] of Object.entries(SUMMARY)) {
    if (key === "verdict" || key === "today") continue;
    assert.ok(summaryLines()[Number(ref.slice(1)) - 1][1].f, `${key} is a formula`);
  }
});

test("the build serves the workbook next to its page, linked from the requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-boundary-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[BOUNDARY_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${BOUNDARY_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${BOUNDARY_FILE}"`), "download link");
    for (const id of REQUIREMENTS) {
      const slug = id.toLowerCase().replaceAll(".", "-");
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(files[`${slug}.html`].includes(BOUNDARY_PATH.slice(1)), `${slug} links back`);
    }
    for (const [, path] of LEVEL2_PAGES) {
      const slug = path.slice(1);
      assert.ok(files[`${slug}.html`], `${slug} page exists`);
      assert.ok(page.includes(`href="/cmmc/${slug}"`), `links ${slug}`);
      assert.ok(files[`${slug}.html`].includes(BOUNDARY_PATH.slice(1)), `${slug} links back`);
    }
    assert.ok(!files["ac-l1-b-1-i.html"].includes(BOUNDARY_PATH.slice(1)), "not on i");
    assert.ok(!files["ac-l2-3-1-1.html"].includes(BOUNDARY_PATH.slice(1)), "not on 3.1.1");
    assert.ok(files["sitemap.xml"].includes(BOUNDARY_PATH));
    assert.ok(files["llms.txt"].includes(BOUNDARY_PATH));
    assert.ok(files["index.html"].includes(BOUNDARY_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));

const okExternal = {
  kind: "Cloud service",
  how: "Both",
  purpose: "Email and files",
  fci: "Yes",
  verified: "Business terms and admin settings checked",
  limits: "Company accounts only, MFA on",
  approvedBy: "Owner",
  inUse: "Yes",
  reviewed: d(-30),
};
const ex = (system, extra = {}) => ({ system, ...okExternal, ...extra });
const E = EXTERNAL_TEXT;
const EXTERNAL = [
  [ex("A ok"), E.inOrder],
  [ex("B no kind", { kind: "" }), E.noKind],
  [ex("C ended", { inUse: "No", ended: d(-5) }), E.ended],
  [ex("D unused", { inUse: "No" }), E.notInUse],
  [ex("E no how", { how: "" }), E.noHow],
  [ex("F no purpose", { purpose: "" }), E.noPurpose],
  [ex("G no fci", { fci: "" }), E.noFci],
  [ex("H gmail", { kind: "Personal account" }), E.personalFci],
  [ex("I gmail, no fci", { kind: "Personal account", fci: "No" }), E.inOrder],
  [ex("J no verify", { verified: "" }), E.noVerify],
  [ex("K no limit", { limits: "" }), E.noLimit],
  [ex("L no approval", { approvedBy: "" }), E.noApproval],
  [ex("M never", { reviewed: "" }), E.never],
  [ex("N due", { reviewed: d(-400) }), E.due],
];

const okPublisher = {
  where: "Website and LinkedIn",
  authorizedBy: "Owner",
  authorizedOn: d(-200),
  knowsRule: "Yes",
  still: "Yes",
};
const pb = (person, extra = {}) => ({ person, ...okPublisher, ...extra });
const P = PUBLISHER_TEXT;
const PUBLISHERS = [
  [pb("Ann"), P.authorized],
  [pb("Bob", { where: "" }), P.noWhere],
  [pb("Cat", { still: "No", removed: d(-10) }), P.removed],
  [pb("Dan", { still: "No" }), P.notAuthorized],
  [pb("Eve", { authorizedBy: "" }), P.noAuth],
  [pb("Fay", { knowsRule: "" }), P.noRule],
];

const okPost = {
  postedOn: d(-3),
  where: "LinkedIn",
  postedBy: "Ann",
  reviewedBy: "Owner",
  reviewedOn: d(-4),
  fciFound: "No",
  outcome: "Posted as is",
};
const po = (what, extra = {}) => ({ what, ...okPost, ...extra });
const R = POST_TEXT;
const POSTS = [
  [po("A ok"), R.inOrder],
  [po("", { notes: "x" }), R.noWhat],
  [po("C no where", { where: "" }), R.noWhere],
  [po("D no poster", { postedBy: "" }), R.noPoster],
  [po("E by Cat (removed)", { postedBy: "Cat" }), R.notPublisher],
  [po("F by stranger", { postedBy: "Zed" }), R.notPublisher],
  [po("G no review", { reviewedOn: "" }), R.noReview],
  [po("H late", { reviewedOn: d(-1) }), R.late],
  [po("I not yet posted", { postedOn: "", reviewedOn: d(-1), outcome: "Not posted" }), R.inOrder],
  [po("J no found", { fciFound: "" }), R.noFound],
  [po("K fci posted", { fciFound: "Yes" }), R.fciPosted],
  [po("L fci cropped", { fciFound: "Yes", outcome: "Changed, then posted" }), R.inOrder],
  [po("M no outcome", { outcome: "" }), R.noOutcome],
  [po("N taken down", { fciFound: "Yes", outcome: "Taken down" }), R.noTakedown],
  [po("O taken down", { fciFound: "Yes", outcome: "Taken down", takenDown: d(-2) }), R.inOrder],
];

const okBoundary = {
  kind: "External (internet edge)",
  between: "Office network and internet",
  device: "Business firewall",
  monitored: "Logs, monthly report",
  controlled: "Inbound blocked",
  protected: "Firmware current, VPN",
  reviewed: d(-60),
};
const bd = (boundary, extra = {}) => ({ boundary, ...okBoundary, ...extra });
const B = BOUNDARY_TEXT;
const PUB = "Public-facing subnetwork";
const BOUNDARIES = [
  [bd("A edge"), B.inOrder],
  [bd("B shop floor", { kind: "Key internal", between: "CNC and office" }), B.inOrder],
  [
    bd("C guest", {
      kind: PUB,
      components: "Guest Wi-Fi",
      separated: "Logically (VLAN or guest network)",
    }),
    B.inOrder,
  ],
  [bd("D no kind", { kind: "" }), B.noKind],
  [bd("E no between", { between: "" }), B.noBetween],
  [bd("F no device", { device: "" }), B.noDevice],
  [bd("G no monitor", { monitored: "" }), B.noMonitor],
  [bd("H no control", { controlled: "" }), B.noControl],
  [bd("I no protect", { protected: "" }), B.noProtect],
  [bd("J public empty", { kind: PUB, separated: "Physically" }), B.noComponents],
  [bd("K public how", { kind: PUB, components: "Web server" }), B.noSeparation],
  [
    bd("L public flat", { kind: PUB, components: "Cameras", separated: "Not separated" }),
    B.notSeparated,
  ],
  [bd("M edge no sep", { separated: "Not separated" }), B.inOrder],
  [bd("N never", { reviewed: "" }), B.never],
  [bd("O due", { reviewed: d(-400) }), B.due],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-boundary-"));
  try {
    const cases = {
      filled: buildBoundaryWorkbook({
        external: EXTERNAL.map(([r]) => r),
        publishers: PUBLISHERS.map(([r]) => r),
        posts: POSTS.map(([r]) => r),
        boundaries: BOUNDARIES.map(([r]) => r),
        cached: false,
      }),
      clean: buildBoundaryWorkbook({
        external: [EXTERNAL[0][0]],
        publishers: [PUBLISHERS[0][0]],
        posts: [POSTS[0][0]],
        boundaries: BOUNDARIES.slice(0, 3).map(([r]) => r),
        cached: false,
      }),
      blank: buildBoundaryWorkbook({ cached: false }),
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
      ["External systems", EXTERNAL_COLUMNS, EXTERNAL],
      ["Publishers", PUBLISHER_COLUMNS, PUBLISHERS],
      ["Post reviews", POST_COLUMNS, POSTS],
      ["Boundaries", BOUNDARY_COLUMNS, BOUNDARIES],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        const name = r.system ?? r.person ?? r.what ?? r.boundary;
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${name || `row ${i + 1}`}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["External systems on the list"], String(EXTERNAL.length));
    assert.equal(s["In use (not ended)"], String(EXTERNAL.length - 1));
    assert.equal(s["External systems in order"], "2");
    assert.equal(s["No longer used but still connected"], "1");
    assert.equal(s["Not verified, or no limit on their use"], "2");
    assert.equal(s["Personal accounts holding contract information"], "1");
    assert.equal(s["People authorized to post publicly"], "1");
    assert.equal(s["Items reviewed before posting"], String(POSTS.length));
    assert.equal(s["Not reviewed, or reviewed after it went up"], "2");
    assert.equal(s["Posted by someone not authorized"], "2");
    assert.equal(s["Contract information still posted"], "1");
    assert.equal(s["Boundaries on the list"], String(BOUNDARIES.length));
    assert.equal(s["Key internal boundaries"], "1");
    assert.equal(s["Public-facing subnetworks"], "4");
    assert.equal(s["Public systems not separated from internal networks"], "1");
    assert.equal(s["Boundaries with no monitoring, control, protection or device stated"], "4");
    assert.equal(s["External systems or boundaries due for a review or never reviewed"], "4");
    assert.equal(
      s["What an assessor would ask about first"],
      "Contract information still posted publicly",
    );
    const c = summary("clean");
    assert.equal(c["External boundaries (internet edge)"], "1");
    assert.equal(c["What an assessor would ask about first"], "Nothing open today");
    const b = summary("blank");
    assert.equal(b["External systems on the list"], "0");
    assert.equal(b["Boundaries on the list"], "0");
    assert.match(b["What an assessor would ask about first"], /^No external boundary listed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
