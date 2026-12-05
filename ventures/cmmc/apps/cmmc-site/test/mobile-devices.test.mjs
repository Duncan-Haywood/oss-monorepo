// The free mobile device register: the objectives come from apps/cmmc's official text, the build
// serves the workbook with its page and links it from the 3.1.18 and 3.1.19 pages and home, and
// LibreOffice recalculates each device and review row's Check and the Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildMobileWorkbook,
  DEVICE_COLUMNS,
  DEVICE_SHEET,
  MOBILE_FILE,
  MOBILE_PATH,
  NIST_IDS,
  objectives,
  READ_ME,
  REVIEW_COLUMNS,
  REVIEW_SHEET,
  summaryLines,
  TEXT,
  WHERE,
} from "../src/mobile-devices.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [DEVICE_COLUMNS, REVIEW_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("five objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 5);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.equal(WHERE.length, o.length);
  assert.match(o.find((x) => x.nistId === "3.1.18" && /logged/.test(x.text)).text, /monitored/);
  assert.match(o.at(-1).text, /encryption is employed/);
});

test("check texts are distinct; copy labels our defaults and makes no endorsement", () => {
  const t = Object.values(TEXT);
  assert.equal(new Set(t).size, t.length);
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /Our reading, not a rule/);
  assert.match(all, /names no period|sets no form/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from 3.1.18, 3.1.19 and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-mobile-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[MOBILE_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const slug = MOBILE_PATH.slice(1);
    const page = files[`${slug}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${MOBILE_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const f = `ac-l2-${id.replaceAll(".", "-")}.html`;
      assert.ok(page.includes(`href="/cmmc/${f.slice(0, -5)}"`), `page links ${f}`);
      assert.ok(files[f].includes(slug), `${f} links the template`);
    }
    assert.ok(files["index.html"].includes(slug), "home links the template");
    assert.ok(!files["ac-l2-3-1-20.html"].includes(slug), "not on 3.1.20");
    assert.ok(files["sitemap.xml"].includes(MOBILE_PATH));
    assert.ok(files["llms.txt"].includes(MOBILE_PATH));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const ok = {
  id: "PH-01",
  type: "Phone",
  make: "iPhone 15",
  serial: "S1",
  owned: "Company",
  user: "J. Smith",
  reaches: "Yes",
  connects: "Microsoft 365 email",
  approvedBy: "A. Owner",
  approvedOn: d(-60),
  managed: "Intune",
  logged: "Intune device list",
  encryption: "FIPS-validated",
  how: "Full device",
  status: "In use",
  checked: d(-30),
};
const m = (id, extra = {}) => ({ ...ok, id, ...extra });
const DEVICES = [
  [m("PH-01"), TEXT.complete],
  [m("", { serial: "no id" }), TEXT.noId],
  [m("PH-03", { type: "" }), TEXT.noType],
  [m("PH-04", { owned: "" }), TEXT.noOwned],
  [m("PH-05", { user: "" }), TEXT.noUser],
  [m("PH-06", { reaches: "" }), TEXT.noReaches],
  [m("PH-07", { status: "Lost or stolen" }), TEXT.lost],
  [m("PH-08", { status: "Lost or stolen", removed: d(-1), encryption: "" }), TEXT.complete],
  [m("PH-09", { status: "Retired" }), TEXT.retiredOpen],
  [m("PH-10", { status: "Retired", removed: d(-3) }), TEXT.complete],
  [m("PH-11", { connects: "" }), TEXT.noConnects],
  [m("PH-12", { approvedBy: "" }), TEXT.noApproval],
  [m("PH-13", { approvedOn: "" }), TEXT.noApproval],
  [m("PH-14", { logged: "" }), TEXT.noLogged],
  [m("PH-15", { encryption: "" }), TEXT.noEncryption],
  [m("PH-16", { encryption: "Not known" }), TEXT.noEncryption],
  [m("PH-17", { encryption: "Not encrypted" }), TEXT.unencrypted],
  [m("PH-18", { encryption: "Encrypted, not FIPS-validated" }), TEXT.notFips],
  [m("PH-19", { managed: "" }), TEXT.noManaged],
  [m("PH-20", { checked: d(-400) }), TEXT.notChecked],
  [m("PH-21", { checked: "" }), TEXT.notChecked],
  // No CUI: no encryption or management asked for, but approval and logging still count.
  [
    m("PH-22", {
      reaches: "No",
      encryption: "Not encrypted",
      managed: "",
      owned: "Personal (BYOD)",
    }),
    TEXT.complete,
  ],
  [m("PH-23", { reaches: "No", logged: "" }), TEXT.noLogged],
  // Not known counts as CUI.
  [m("PH-24", { reaches: "Not known", encryption: "Not encrypted" }), TEXT.unencrypted],
  [m("LT-25", { type: "Laptop", owned: "Personal (BYOD)" }), TEXT.complete],
];

const rev = {
  date: d(-10),
  by: "A. Owner",
  source: "Intune device list",
  seen: 12,
  unknown: 0,
  action: "",
};
const r = (extra) => ({ ...rev, ...extra });
const REVIEWS = [
  [r({}), TEXT.complete],
  [r({ date: "" }), TEXT.rNoDate],
  [r({ by: "" }), TEXT.rNoBy],
  [r({ source: "" }), TEXT.rNoSource],
  [r({ unknown: "" }), TEXT.rNoUnknown],
  [r({ unknown: 2 }), TEXT.rOpen],
  [r({ unknown: 1, action: "Blocked the unknown Android; added PH-25" }), TEXT.complete],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-mobile-"));
  try {
    const cases = {
      filled: buildMobileWorkbook({
        devices: DEVICES.map(([x]) => x),
        reviews: REVIEWS.map(([x]) => x),
        cached: false,
      }),
      blank: buildMobileWorkbook({ cached: false }),
      stale: buildMobileWorkbook({
        devices: [ok],
        reviews: [r({ date: d(-200) })],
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
      [DEVICE_SHEET, DEVICE_COLUMNS, DEVICES],
      [REVIEW_SHEET, REVIEW_COLUMNS, REVIEWS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([x, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} row ${i + 2} ${JSON.stringify(x)}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `blank row: ${cells}`,
        );
    }

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Devices on the register"], String(DEVICES.length));
    assert.equal(s["Reaching CUI (or not known)"], String(DEVICES.length - 3));
    assert.equal(s["Personal (BYOD)"], "2");
    assert.equal(s.Complete, "5");
    assert.equal(s["Lost or stolen, not yet wiped"], "1");
    assert.equal(s["CUI on an unencrypted device (3.1.19)"], "2");
    assert.equal(s["CUI on encryption that is not FIPS-validated"], "1");
    assert.equal(s["Connection not approved or not logged (3.1.18)"], "4");
    assert.equal(s["Not checked in 12 months"], "2");
    assert.equal(s["Log reviews recorded"], String(REVIEWS.length));
    assert.equal(s["Unregistered devices with nothing done"], "1");
    assert.equal(s["Days since the last log review"], "10");
    assert.match(s["What an assessor would ask about first"], /^A lost or stolen device/);
    const b = summary("blank");
    assert.equal(b["Devices on the register"], "0");
    assert.equal(b["Last log review"], "None yet");
    assert.match(b["What an assessor would ask about first"], /^The register is empty/);
    const st = summary("stale");
    assert.equal(st.Complete, "1");
    assert.match(
      st["What an assessor would ask about first"],
      /^No review of the connection logs in 90 days/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
