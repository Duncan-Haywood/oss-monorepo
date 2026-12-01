// The free CMMC remote access and wireless template: headers are unique, the objectives and points come
// from apps/cmmc's official text and the scoring data, the build serves the workbook with its page and
// links it from the seven requirement pages and home, and LibreOffice recalculates each row's Check and
// the Summary.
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
  buildRemoteAccessWorkbook,
  objectives,
  READ_ME,
  REMOTE_COLUMNS,
  REMOTE_FILE,
  REMOTE_PATH,
  REMOTE_TEXT,
  scoring,
  summaryLines,
  WHERE,
  WIFI_COLUMNS,
  WIFI_TEXT,
} from "../src/remote-access.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [REMOTE_COLUMNS, WIFI_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("17 objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.equal(o.length, 17);
  assert.deepEqual(
    [...new Set(o.map((x) => x.nistId))],
    ["3.1.12", "3.1.13", "3.1.14", "3.1.15", "3.1.16", "3.1.17", "3.13.7"],
  );
  assert.equal(o[0].text, "remote access sessions are permitted.");
  assert.equal(WHERE.length, o.length);
  // wireless objectives point at the Wireless sheet, split tunneling at Remote access
  o.forEach((x, i) => {
    if (x.nistId === "3.1.16" || x.nistId === "3.1.17") assert.match(WHERE[i], /^Wireless/);
    else assert.match(WHERE[i], /^Remote access/);
  });
});

test("points and POA&M verdicts come from the scoring data", () => {
  const s = Object.fromEntries(scoring().map((r) => [r.nistId, r]));
  for (const id of ["3.1.12", "3.1.13", "3.1.16", "3.1.17"]) {
    assert.equal(s[id].weight, 5, id);
    assert.equal(s[id].poam.status, "no", id);
  }
  for (const id of ["3.1.14", "3.1.15", "3.13.7"]) {
    assert.equal(s[id].weight, 1, id);
    assert.equal(s[id].poam.status, "yes", id);
  }
  assert.equal(s["3.13.7"].code, "SC.L2-3.13.7");
});

test("copy makes no rule up: interval is ours, Level 1 has none, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /sets no columns or review interval/);
  assert.match(all, /our default, not a rule/);
  assert.match(all, /Level 1 has none of them/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from the requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-remote-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[REMOTE_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${REMOTE_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${REMOTE_FILE}"`), "download link");
    assert.ok(page.includes(`href="/cmmc/ac-l2-3-1-12"`), "links the requirement page");
    assert.ok(page.includes(`href="/cmmc/sc-l2-3-13-7"`), "links split tunneling");
    const slug = REMOTE_PATH.slice(1);
    for (const id of [
      "ac-l2-3-1-12",
      "ac-l2-3-1-13",
      "ac-l2-3-1-14",
      "ac-l2-3-1-15",
      "ac-l2-3-1-16",
      "ac-l2-3-1-17",
      "sc-l2-3-13-7",
    ])
      assert.ok(files[`${id}.html`].includes(slug), `${id} links it`);
    assert.ok(!files["ac-l2-3-1-18.html"].includes(slug), "not on 3.1.18");
    assert.ok(files["sitemap.xml"].includes(REMOTE_PATH));
    assert.ok(files["llms.txt"].includes(REMOTE_PATH));
    assert.ok(files["index.html"].includes(slug), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const okWay = {
  type: "VPN",
  permitted: "Yes",
  users: "Owner, office manager",
  route: "Firewall VPN",
  crypto: "IPsec, AES-256",
  fips: "Yes",
  mfa: "Yes",
  control: "Idle time-out 30 min; office hours",
  monitor: "VPN log reviewed monthly",
  split: "Yes",
  privileged: "No",
  reviewed: d(-30),
};
const w = (method, extra = {}) => ({ method, ...okWay, ...extra });
const WAYS = [
  [w("Office VPN"), REMOTE_TEXT.inOrder],
  [w("No type", { type: "" }), REMOTE_TEXT.noType],
  [w("Unsaid", { permitted: "" }), REMOTE_TEXT.noPermitted],
  // blocked: nothing else asked
  [
    w("Old modem", { permitted: "No", users: "", route: "", crypto: "", fips: "" }),
    REMOTE_TEXT.blocked,
  ],
  [w("Nobody", { users: "" }), REMOTE_TEXT.noUsers],
  [w("RMM agent", { type: "Remote support tool", route: "" }), REMOTE_TEXT.noRoute],
  [w("No crypto", { crypto: "" }), REMOTE_TEXT.noCrypto],
  [w("Not FIPS", { fips: "No" }), REMOTE_TEXT.notFips],
  [w("Unsure FIPS", { fips: "Not sure" }), REMOTE_TEXT.fipsUnsure],
  [w("Blank FIPS", { fips: "" }), REMOTE_TEXT.fipsUnsure],
  [w("No MFA", { mfa: "No" }), REMOTE_TEXT.noMfa],
  [w("MFA unsaid", { mfa: "" }), REMOTE_TEXT.mfaUnsaid],
  [w("No control", { control: "" }), REMOTE_TEXT.noControl],
  [w("No monitor", { monitor: "" }), REMOTE_TEXT.noMonitor],
  [w("Split", { split: "No" }), REMOTE_TEXT.split],
  [w("Split unsaid", { split: "" }), REMOTE_TEXT.splitUnsaid],
  [w("Webmail", { type: "Web or cloud sign-in", split: "Not applicable" }), REMOTE_TEXT.inOrder],
  [w("Priv unsaid", { privileged: "" }), REMOTE_TEXT.privUnsaid],
  [w("IT admin", { privileged: "Yes" }), REMOTE_TEXT.privNoAuth],
  [
    w("IT admin ok", { privileged: "Yes", privAuth: "Accounts and firewall, owner, 2026-03-01" }),
    REMOTE_TEXT.inOrder,
  ],
  [w("Never", { reviewed: "" }), REMOTE_TEXT.noReview],
  [w("Due", { reviewed: d(-400) }), REMOTE_TEXT.reviewDue],
];
const okNet = {
  where: "Office ceiling AP",
  users: "Staff",
  cui: "Yes",
  authorizer: "Owner",
  authorized: d(-300),
  auth: "WPA3-Enterprise (802.1X)",
  enc: "WPA3 (AES)",
  reviewed: d(-20),
};
const n = (network, extra = {}) => ({ network, ...okNet, ...extra });
const NETS = [
  [n("Office"), WIFI_TEXT.authorized],
  [n("Unsaid", { cui: "" }), WIFI_TEXT.noCui],
  [n("No APs", { where: "" }), WIFI_TEXT.noWhere],
  [n("Nobody", { authorizer: "" }), WIFI_TEXT.noAuthorizer],
  [n("No date", { authorized: "" }), WIFI_TEXT.noDate],
  [n("No auth", { auth: "" }), WIFI_TEXT.noAuth],
  [n("No enc", { enc: "" }), WIFI_TEXT.noEnc],
  [n("Open", { auth: "Open or captive portal" }), WIFI_TEXT.open],
  [n("WEP", { enc: "WEP" }), WIFI_TEXT.weak],
  [n("TKIP", { enc: "WPA or TKIP" }), WIFI_TEXT.weak],
  [
    n("Shared", { auth: "WPA2-Personal (shared password)", enc: "WPA2 (AES-CCMP)" }),
    WIFI_TEXT.noKeyDate,
  ],
  [
    n("Shared dated", { auth: "WPA2-Personal (shared password)", keyChanged: d(-60) }),
    WIFI_TEXT.authorized,
  ],
  // a guest network apart from the CUI systems may be open
  [
    n("Guest", { users: "Guests", cui: "No", auth: "Open or captive portal", enc: "None" }),
    WIFI_TEXT.authorized,
  ],
  [n("Never", { reviewed: "" }), WIFI_TEXT.noReview],
  [n("Due", { reviewed: d(-400) }), WIFI_TEXT.reviewDue],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-remote-"));
  try {
    const cases = {
      filled: buildRemoteAccessWorkbook({
        ways: WAYS.map(([r]) => r),
        networks: NETS.map(([r]) => r),
        cached: false,
      }),
      blank: buildRemoteAccessWorkbook({ cached: false }),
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
      ["Remote access", REMOTE_COLUMNS, WAYS],
      ["Wireless", WIFI_COLUMNS, NETS],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((c) => c.header),
      );
      const at = cols.findIndex((c) => c.check);
      rows.forEach(([r, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} ${r.method ?? r.network}`);
      });
      for (const cells of got.slice(rows.length + 1))
        assert.ok(
          cells.every((x) => x === ""),
          `${sheet} blank row: ${cells}`,
        );
    }
    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    const count = (rows, t) => String(rows.filter(([, want]) => want === t).length);
    assert.equal(s["Ways in listed"], String(WAYS.length));
    assert.equal(s.Permitted, String(WAYS.length - 2)); // the blocked one and the unsaid one
    assert.equal(s["Permitted with no access control point or no encryption"], "2");
    assert.equal(s["Encryption not FIPS-validated or not looked up"], "3");
    assert.equal(s["No MFA"], count(WAYS, REMOTE_TEXT.noMfa));
    assert.equal(s["Split tunneling not blocked"], "1");
    assert.equal(s["Other gaps (who, type, control, monitoring, admin work, unanswered)"], "9");
    assert.equal(s["Remote access reviews due or never done"], "2");
    assert.equal(s["Wireless networks listed"], String(NETS.length));
    assert.equal(s["Reaching CUI systems"], String(NETS.length - 2)); // the guest and the unsaid one
    assert.equal(s["Reaching CUI systems open or weakly encrypted"], "3");
    assert.equal(s["Not authorized, or missing access points, authentication or encryption"], "7");
    assert.equal(s["Wireless reviews due or never done"], "2");
    assert.match(
      s["What an assessor would ask about first"],
      /^A Wi-Fi network reaching CUI systems is open or weakly encrypted/,
    );
    const b = summary("blank");
    assert.equal(b["Ways in listed"], "0");
    assert.match(b["What an assessor would ask about first"], /^Both sheets are empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
