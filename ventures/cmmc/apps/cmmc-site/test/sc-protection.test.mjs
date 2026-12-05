// The free system and communications protection template: the objectives come from apps/cmmc's
// official text, the build serves the workbook with its page and links it from the 3.13.x pages it
// covers and home, and LibreOffice recalculates every row's Check and the Summary.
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
  buildScWorkbook,
  COLLAB_COLUMNS,
  COLLAB_SHEET,
  CRYPTO_COLUMNS,
  CRYPTO_SHEET,
  NET_COLUMNS,
  NET_SHEET,
  NIST_IDS,
  objectives,
  PRACTICE_COLUMNS,
  PRACTICE_SHEET,
  PRACTICES,
  READ_ME,
  SC_FILE,
  SC_PATH,
  summaryLines,
  TEXT,
  WHERE,
} from "../src/sc-protection.mjs";

test("headers are unique and single-letter; one worked-out Check per sheet", () => {
  for (const cols of [CRYPTO_COLUMNS, NET_COLUMNS, COLLAB_COLUMNS, PRACTICE_COLUMNS]) {
    const h = cols.map((c) => c.header);
    assert.equal(new Set(h).size, h.length);
    assert.ok(cols.length <= 26);
    assert.equal(cols.filter((c) => c.check).length, 1);
  }
});

test("31 objectives from the official text for 14 SC requirements, each with a place in the file", () => {
  const o = objectives();
  assert.equal(NIST_IDS.length, 14);
  assert.ok(!NIST_IDS.includes("3.13.1") && !NIST_IDS.includes("3.13.5"));
  assert.equal(o.length, 31);
  assert.deepEqual([...new Set(o.map((x) => x.nistId))], NIST_IDS);
  assert.equal(WHERE.length, o.length);
  // Spot-check the mapping stays aligned with the objective order.
  const at = (id, re) => o.findIndex((x) => x.nistId === id && re.test(x.text));
  assert.match(WHERE[at("3.13.9", /period of inactivity .* is defined/)], /^Settings/);
  assert.match(WHERE[at("3.13.7", /split tunneling/)], /Split tunneling Off/);
  assert.match(WHERE[at("3.13.11", /FIPS/)], /FIPS-validated Yes/);
  assert.match(WHERE[at("3.13.16", /at rest/)], /At rest/);
  assert.match(WHERE[at("3.13.12", /remote activation/)], /Remote activation Blocked/);
  for (const p of PRACTICES) assert.ok(NIST_IDS.includes(p.nistId));
});

test("check texts are distinct; copy labels our defaults and makes no endorsement", () => {
  const t = Object.values(TEXT);
  assert.equal(new Set(t).size, t.length);
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /Our reading, not a rule/);
  assert.match(all, /names no period|sets no form/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from its 3.13 pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-sc-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[SC_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const slug = SC_PATH.slice(1);
    const page = files[`${slug}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${SC_FILE}"`), "download link");
    for (const id of NIST_IDS) {
      const f = `sc-l2-${id.replaceAll(".", "-")}.html`;
      assert.ok(page.includes(`href="/cmmc/${f.slice(0, -5)}"`), `page links ${f}`);
      assert.ok(files[f].includes(slug), `${f} links the template`);
    }
    assert.ok(files["index.html"].includes(slug), "home links the template");
    assert.ok(!files["sc-l2-3-13-1.html"].includes(slug), "not on 3.13.1 (boundary template)");
    assert.ok(files["sitemap.xml"].includes(SC_PATH));
    assert.ok(files["llms.txt"].includes(SC_PATH));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));

const okC = {
  id: "T-01",
  what: "Email with customers",
  kind: "In transit",
  cui: "Yes",
  protection: "Encryption",
  mechanism: "TLS 1.2 on the mail service",
  fips: "Yes",
  cert: "4536",
  keys: "Mail service",
  keyStore: "Held by the mail service",
  reviewed: d(-30),
};
const c = (id, x = {}) => ({ ...okC, id, ...x });
const CRYPTO = [
  [c("T-01"), TEXT.complete],
  [c("", { cert: "no id" }), TEXT.noId],
  [c("T-03", { what: "" }), TEXT.noWhat],
  [c("T-04", { kind: "" }), TEXT.noKind],
  [c("T-05", { cui: "" }), TEXT.noCui],
  [c("T-06", { cui: "No", protection: "None", fips: "" }), TEXT.complete],
  [c("T-07", { cui: "No", reviewed: d(-500) }), TEXT.notReviewed],
  [c("T-08", { protection: "" }), TEXT.noProtection],
  [c("T-09", { protection: "Not known" }), TEXT.noProtection],
  [c("T-10", { protection: "None" }), TEXT.bareTransit],
  [c("R-11", { kind: "At rest", protection: "None" }), TEXT.bareRest],
  [c("T-12", { mechanism: "" }), TEXT.noMechanism],
  [c("T-13", { fips: "" }), TEXT.noFips],
  [c("T-14", { fips: "Not known" }), TEXT.noFips],
  [c("T-15", { fips: "No" }), TEXT.notFips],
  [c("T-16", { cert: "" }), TEXT.noCert],
  [c("T-17", { keys: "" }), TEXT.noKeys],
  [c("T-18", { keyStore: "" }), TEXT.noKeys],
  [c("T-19", { reviewed: "" }), TEXT.notReviewed],
  // A physical safeguard asks for no FIPS, certificate or keys.
  [
    c("T-20", {
      protection: "Physical safeguard",
      mechanism: "Cable inside the locked office",
      fips: "Not applicable",
      cert: "",
      keys: "",
      keyStore: "",
    }),
    TEXT.complete,
  ],
  // Not known counts as CUI.
  [c("T-21", { cui: "Not known", protection: "None" }), TEXT.bareTransit],
];

const okN = {
  id: "VPN-1",
  device: "Firewall's IPsec VPN",
  kind: "VPN",
  inbound: "Deny all",
  outbound: "Deny all",
  rules: "Rule export, IT share",
  split: "Off",
  idle: 15,
  ends: "Yes",
  auth: "Certificate-validated",
  reviewed: d(-30),
};
const n = (id, x = {}) => ({ ...okN, id, ...x });
const NETWORK = [
  [n("VPN-1"), TEXT.complete],
  [n("", { rules: "no id" }), TEXT.noId],
  [n("N-03", { device: "" }), TEXT.noDevice],
  [n("N-04", { kind: "" }), TEXT.noNetKind],
  [n("N-05", { inbound: "" }), TEXT.noInbound],
  [n("N-06", { inbound: "Not known" }), TEXT.noInbound],
  [n("N-07", { inbound: "Allow all" }), TEXT.inAllow],
  [n("N-08", { outbound: "" }), TEXT.noOutbound],
  [n("N-09", { outbound: "Allow all" }), TEXT.outAllow],
  [
    n("N-10", { outbound: "Allow all", notes: "Web and mail only from a filtered gateway" }),
    TEXT.complete,
  ],
  [n("N-11", { rules: "" }), TEXT.noRules],
  [n("N-12", { split: "On" }), TEXT.split],
  [n("N-13", { split: "" }), TEXT.split],
  [n("N-14", { idle: 60 }), TEXT.idle],
  [n("N-15", { idle: "" }), TEXT.idle],
  [n("N-16", { ends: "No" }), TEXT.noEnd],
  [n("N-17", { auth: "Not known" }), TEXT.noAuth],
  [n("N-18", { reviewed: d(-400) }), TEXT.notReviewed],
  // A firewall row asks no session questions.
  [
    n("FW-19", { kind: "Firewall or router", split: "", idle: "", ends: "", auth: "" }),
    TEXT.complete,
  ],
  // The remote access tool gets the session checks but not split tunneling.
  [n("RA-20", { kind: "Remote access tool", split: "Not applicable", idle: 30 }), TEXT.idle],
];

const okK = {
  id: "CAM-1",
  device: "Laptop camera",
  where: "Office",
  indicator: "Light",
  remote: "Blocked",
  how: "No remote control software; camera light hard-wired",
  reviewed: d(-30),
};
const k = (id, x = {}) => ({ ...okK, id, ...x });
const COLLAB = [
  [k("CAM-1"), TEXT.complete],
  [k("", { how: "x" }), TEXT.noId],
  [k("C-3", { device: "" }), TEXT.noCollab],
  [k("C-4", { where: "" }), TEXT.noWhere],
  [k("C-5", { indicator: "Not known" }), TEXT.noIndicator],
  [k("C-6", { indicator: "None" }), TEXT.indicatorNone],
  [k("C-7", { remote: "" }), TEXT.noRemote],
  [k("C-8", { remote: "Allowed" }), TEXT.remoteAllowed],
  [k("C-9", { how: "" }), TEXT.noHow],
  [k("C-10", { reviewed: "" }), TEXT.notReviewed],
];

const okP = {
  how: "Admin accounts separate",
  evidence: "Screenshot, IT share",
  owner: "A. Owner",
  reviewed: d(-10),
};
const PRACTICE_IN = [
  [okP, TEXT.complete],
  [{ ...okP, how: "" }, TEXT.pNoHow],
  [{ ...okP, evidence: "" }, TEXT.pNoEvidence],
  [{ ...okP, owner: "" }, TEXT.pNoOwner],
  [{ ...okP, reviewed: d(-800) }, TEXT.notReviewed],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-sc-"));
  try {
    const full = PRACTICES.map(() => okP);
    const cases = {
      filled: buildScWorkbook({
        crypto: CRYPTO.map(([x]) => x),
        network: NETWORK.map(([x]) => x),
        collab: COLLAB.map(([x]) => x),
        practices: PRACTICE_IN.map(([x]) => x),
        cached: false,
      }),
      blank: buildScWorkbook({ cached: false }),
      clean: buildScWorkbook({
        crypto: [okC],
        network: [okN],
        collab: [okK],
        practices: full,
        settings: { approvedBy: "A. Owner", approvedOn: d(-5) },
        cached: false,
      }),
      // A stricter Settings period turns the 15-minute VPN into a gap.
      strict: buildScWorkbook({
        crypto: [okC],
        network: [okN],
        collab: [okK],
        practices: full,
        settings: { idleMinutes: 10, approvedBy: "A. Owner" },
        cached: false,
      }),
    };
    const names = Object.entries(cases).map(([key, bytes]) => {
      const p = join(dir, `${key}.xlsx`);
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
    const read = (key, sheet) => {
      const f = files.find((x) => x === `${key}-${sheet}.csv`);
      assert.ok(f, `${key}-${sheet}.csv in ${files.join(" ")}`);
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
    const lines = (key, sheet) => read(key, sheet).split("\n").filter(Boolean).map(parse);
    for (const [sheet, cols, rows] of [
      [CRYPTO_SHEET, CRYPTO_COLUMNS, CRYPTO],
      [NET_SHEET, NET_COLUMNS, NETWORK],
      [COLLAB_SHEET, COLLAB_COLUMNS, COLLAB],
      [PRACTICE_SHEET, PRACTICE_COLUMNS, PRACTICE_IN],
    ]) {
      const got = lines("filled", sheet);
      assert.deepEqual(
        got[0],
        cols.map((x) => x.header),
      );
      const at = cols.findIndex((x) => x.check);
      rows.forEach(([x, want], i) => {
        assert.equal(got[i + 1]?.[at], want, `${sheet} row ${i + 2} ${JSON.stringify(x)}`);
      });
      if (sheet !== PRACTICE_SHEET)
        for (const cells of got.slice(rows.length + 1))
          assert.ok(
            cells.every((x) => x === ""),
            `blank row: ${cells}`,
          );
    }

    const summary = (key) => Object.fromEntries(lines(key, "Summary").map((x) => [x[0], x[1]]));
    const s = summary("filled");
    assert.equal(s["Encryption rows listed"], String(CRYPTO.length));
    assert.equal(s["Holding CUI (or not known)"], String(CRYPTO.length - 3));
    assert.equal(s["CUI sent or stored with no protection (3.13.8, 3.13.16)"], "3");
    assert.equal(s["Encryption that is not FIPS-validated (3.13.11)"], "1");
    assert.equal(s["Keys with no manager or place recorded (3.13.10)"], "2");
    assert.equal(s["Network devices listed"], String(NETWORK.length));
    assert.equal(s["Inbound traffic allowed by default (3.13.6)"], "1");
    assert.equal(s["VPNs with split tunneling not off (3.13.7)"], "2");
    assert.equal(s["Session timeout or end gaps (3.13.9)"], "4");
    assert.equal(s["Sessions not certificate-validated (3.13.15)"], "1");
    assert.equal(s["Collaborative devices listed"], String(COLLAB.length));
    assert.equal(s["Remote activation allowed or no in-use sign (3.13.12)"], "2");
    assert.equal(s[`Practices complete (of ${PRACTICES.length})`], "1");
    assert.equal(s["Practices not yet written"], "1");
    assert.equal(s["Rows not reviewed within the Settings period"], "5");
    assert.equal(s["Settings approved"], "No");
    assert.match(
      s["What an assessor would ask about first"],
      /^CUI sent or stored with no protection/,
    );

    const b = summary("blank");
    assert.equal(b["Encryption rows listed"], "0");
    assert.equal(b["Practices not yet written"], String(PRACTICES.length));
    assert.match(b["What an assessor would ask about first"], /^Nothing listed yet/);

    const clean = summary("clean");
    assert.equal(clean[`Practices complete (of ${PRACTICES.length})`], String(PRACTICES.length));
    assert.equal(clean["Settings approved"], "Yes");
    assert.equal(clean["What an assessor would ask about first"], "Nothing open today");

    const strict = lines("strict", NET_SHEET);
    assert.equal(strict[1][NET_COLUMNS.findIndex((x) => x.check)], TEXT.idle);
    assert.match(
      summary("strict")["What an assessor would ask about first"],
      /^VPN or remote access sessions/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
