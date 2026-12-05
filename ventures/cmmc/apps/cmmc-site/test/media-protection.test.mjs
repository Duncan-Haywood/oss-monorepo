// The free removable media log: the objectives come from apps/cmmc's official text, the build serves
// the workbook with its page and links it from the 3.8 requirement pages (not 3.8.3, which has the
// sanitization log), and LibreOffice recalculates each register and transport row's Check and the
// Summary.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildMediaLogWorkbook,
  MEDIA_LOG_FILE,
  MEDIA_LOG_PATH,
  NIST_IDS,
  objectives,
  READ_ME,
  REGISTER_COLUMNS,
  REGISTER_SHEET,
  summaryLines,
  TEXT,
  TRANSPORT_COLUMNS,
  TRANSPORT_SHEET,
  WHERE,
} from "../src/media-protection.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [REGISTER_COLUMNS, TRANSPORT_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("thirteen objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 13);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.ok(!NIST_IDS.includes("3.8.3"), "3.8.3 is the sanitization log's");
  assert.equal(WHERE.length, o.length);
  assert.match(o.find((x) => x.nistId === "3.8.8").text, /no identifiable owner/);
});

test("check texts are distinct; copy labels our defaults and makes no endorsement", () => {
  const t = Object.values(TEXT);
  assert.equal(new Set(t).size, t.length);
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /Our reading, not a rule/);
  assert.match(all, /names no period|set no form or retention period/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the 3.8 pages, CNC page and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-media-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[MEDIA_LOG_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const slug = MEDIA_LOG_PATH.slice(1);
    const page = files[`${slug}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${MEDIA_LOG_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const f = `mp-l2-${id.replaceAll(".", "-")}.html`;
      assert.ok(page.includes(`href="/cmmc/${f.slice(0, -5)}"`), `page links ${f}`);
      assert.ok(files[f].includes(slug), `${f} links the template`);
    }
    for (const f of ["index.html", "cmmc-cnc-machines.html"])
      assert.ok(files[f].includes(slug), `${f} links the template`);
    assert.ok(!files["mp-l2-3-8-3.html"].includes(slug), "not on 3.8.3");
    assert.ok(files["sitemap.xml"].includes(MEDIA_LOG_PATH));
    assert.ok(files["llms.txt"].includes(MEDIA_LOG_PATH));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const ok = {
  type: "USB stick",
  make: "Kingston IronKey D300S",
  serial: "S1",
  owner: "J. Smith",
  holds: "CUI",
  marked: "Yes",
  limits: "Marked",
  encryption: "FIPS-validated",
  stored: "Locked drawer, programming office",
  users: "Programmers",
  allowedOn: "CAM PC, Haas VF-2",
  status: "In use",
  seen: d(-30),
};
const m = (id, extra = {}) => ({ ...ok, id, ...extra });
const MEDIA = [
  [m("USB-01"), TEXT.complete],
  [m("", { serial: "no id" }), TEXT.noId],
  [m("USB-03", { type: "" }), TEXT.noType],
  [m("USB-04", { owner: "" }), TEXT.noOwner],
  [m("USB-05", { holds: "" }), TEXT.noHolds],
  [m("USB-06", { status: "Lost or missing" }), TEXT.lost],
  [m("USB-07", { status: "Retired" }), TEXT.retiredOpen],
  [m("USB-08", { status: "Retired", sanitized: "Row 12", marked: "No" }), TEXT.complete],
  [m("USB-09", { marked: "No" }), TEXT.notMarked],
  [m("USB-10", { limits: "" }), TEXT.noLimits],
  [m("USB-11", { stored: "" }), TEXT.noStored],
  [m("USB-12", { users: "" }), TEXT.noUsers],
  [m("USB-13", { encryption: "" }), TEXT.noEncryption],
  [m("USB-14", { encryption: "Encrypted, not FIPS-validated" }), TEXT.notFips],
  [m("USB-15", { encryption: "Not encrypted" }), TEXT.unencrypted],
  [m("USB-16", { allowedOn: "" }), TEXT.noAllowedOn],
  [m("USB-17", { seen: d(-400) }), TEXT.notSeen],
  [m("USB-18", { seen: "" }), TEXT.notSeen],
  // FCI or Neither: no CUI marking, storage or FIPS checks, but the owner and machines still count.
  [
    m("USB-19", {
      holds: "Neither",
      marked: "",
      limits: "",
      encryption: "Not encrypted",
      stored: "",
      users: "",
    }),
    TEXT.complete,
  ],
  [m("USB-20", { holds: "FCI", allowedOn: "" }), TEXT.noAllowedOn],
  // Paper: no encryption or machines asked for.
  [
    m("PR-21", { type: "Paper", make: "", serial: "", encryption: "", allowedOn: "" }),
    TEXT.complete,
  ],
  // Not known counts as CUI.
  [m("USB-22", { holds: "Not known", marked: "" }), TEXT.notMarked],
  [m("USB-23", { holds: "CUI", encryption: "Not encrypted", marked: "Yes" }), TEXT.unencrypted],
];

const trip = {
  date: d(-5),
  id: "USB-01",
  carrier: "A. Owner",
  from: "Shop",
  to: "Prime QE, Wichita",
  reason: "First article",
  protection: "Encrypted (FIPS-validated)",
  due: "",
  back: d(-4),
  receivedBy: "B. Prime",
};
const t = (extra) => ({ ...trip, ...extra });
const TRIPS = [
  [t({}), TEXT.complete],
  [t({ date: "" }), TEXT.tNoDate],
  [t({ id: "" }), TEXT.tNoId],
  [t({ id: "USB-99" }), TEXT.tUnknown],
  [t({ carrier: "" }), TEXT.tNoCarrier],
  [t({ to: "" }), TEXT.tNoTo],
  [t({ protection: "None" }), TEXT.tNoProtection],
  [t({ protection: "" }), TEXT.tNoProtection],
  [t({ id: "USB-15" }), TEXT.tNotFips],
  [t({ id: "USB-15", protection: "Locked case, never left alone" }), TEXT.complete],
  [t({ id: "USB-19", protection: "None" }), TEXT.complete],
  [t({ back: "", receivedBy: "", due: d(-1) }), TEXT.tOverdue],
  [t({ back: "", receivedBy: "", due: d(5) }), TEXT.tOut],
  [t({ receivedBy: "" }), TEXT.tNoReceiver],
  [t({ id: "PR-21", protection: "Encrypted (FIPS-validated)" }), TEXT.complete],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-media-"));
  try {
    const cases = {
      filled: buildMediaLogWorkbook({
        media: MEDIA.map(([r]) => r),
        trips: TRIPS.map(([r]) => r),
        cached: false,
      }),
      blank: buildMediaLogWorkbook({ cached: false }),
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
    for (const [sheet, cols, cases] of [
      [REGISTER_SHEET, REGISTER_COLUMNS, MEDIA],
      [TRANSPORT_SHEET, TRANSPORT_COLUMNS, TRIPS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      cases.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} row ${i + 2} ${JSON.stringify(r)}`);
      });
      for (const cells of got.slice(cases.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `blank row: ${cells}`,
        );
    }

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Items on the register"], String(MEDIA.length));
    assert.equal(s.Complete, "4");
    assert.equal(s["No named owner (3.8.8)"], "1");
    assert.equal(s["Lost or missing"], "1");
    assert.equal(s["CUI marking or limitation missing (3.8.4)"], "3");
    assert.equal(s["CUI on media not FIPS-encrypted"], "3");
    assert.equal(s["Not seen in 12 months"], "2");
    assert.equal(s["Trips logged"], String(TRIPS.length));
    assert.equal(s["Out now"], "2");
    assert.equal(s.Overdue, "1");
    assert.equal(s["CUI that left unprotected (3.8.6)"], "3");
    assert.match(s["What an assessor would ask about first"], /^Media that is lost/);
    const b = summary("blank");
    assert.equal(b["Items on the register"], "0");
    assert.equal(b["Trips logged"], "0");
    assert.match(b["What an assessor would ask about first"], /^The register is empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
