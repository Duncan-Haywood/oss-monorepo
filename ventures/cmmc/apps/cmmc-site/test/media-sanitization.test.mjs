// The free media sanitization log: the columns cover every detail NIST SP 800-88 Rev. 2 section 4.6
// lists (from the saved fixture), the objectives come from apps/cmmc's official text, the build
// serves the workbook with its page and links it from the requirement pages, and LibreOffice
// recalculates each row's Check, the Summary and the Certificate.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import {
  buildSanitizationWorkbook,
  CERT_SHEET,
  COLUMNS,
  certificateLines,
  LOG_SHEET,
  level1Text,
  objectives,
  READ_ME,
  SANITIZATION_FILE,
  SANITIZATION_PATH,
  summaryLines,
  TEXT,
  WHERE,
} from "../src/media-sanitization.mjs";
import { excelDate } from "../src/poam-template.mjs";

const FIX = new URL("../fixtures/sanitization/", import.meta.url);
const fixture = (f) => readFileSync(new URL(f, FIX), "utf8");

test("headers are unique and single-letter; one worked-out Check", () => {
  const h = COLUMNS.map((c) => c.header);
  assert.equal(new Set(h).size, h.length);
  assert.ok(COLUMNS.length <= 26);
  assert.equal(COLUMNS.filter((c) => c.check).length, 1);
});

test("every detail SP 800-88r2 section 4.6 lists has a column or a certificate line", () => {
  const text = fixture("nist-sp-800-88r2-4.6-appendix-c.txt");
  const section = text.slice(text.indexOf("record at least"), text.indexOf("If the ISM has been"));
  const listed = [...section.matchAll(/^\s+[•o]\s+(.+?)\s*$/gm)]
    .map((m) => m[1].replace(/\s*\((?:i\.e\.|e\.g\.|if applicable|optional).*$/, "").trim())
    .filter((x) => !x.endsWith(":")); // "Information of individuals ...:" heads the sub-list
  assert.equal(listed.length, 17, `parsed ${listed.join(" | ")}`);
  const nist = new Set(COLUMNS.map((c) => c.nist).filter(Boolean));
  const certLabels = certificateLines().map((l) => l[0]);
  // The people details the log does not hold per row: on the certificate (typed once or signed).
  const onCert = {
    "Position/title of person": "Name and title",
    Location: "Location",
    "Contact information": "Phone",
    Signature: "Signature",
  };
  for (const d of listed) {
    if (nist.has(d)) continue;
    assert.ok(onCert[d] && certLabels.includes(onCert[d]), `no column or line for "${d}"`);
  }
  // Appendix C's destinations are all offered.
  for (const dest of ["Internal Reuse", "External Reuse", "Recycling Facility", "Manufacturer"])
    assert.ok(text.includes(dest));
  assert.match(text, /I attest that the information provided on this statement is accurate/);
  assert.ok(certLabels.some((l) => l.startsWith("I attest that the information provided")));
});

test("the degaussing checks and the Rev. 1 withdrawal rest on the saved NIST text", () => {
  const faq = fixture("nist-sp-800-88r2-faq-q6-q8.txt");
  assert.match(faq, /degaussing currently operates as a physical purge technique/);
  assert.match(faq, /does not\s+constitute a true destroy method/);
  assert.match(faq, /flash\/hybrid/);
  assert.match(faq, /multi-pass overwriting is unnecessary/);
  assert.match(fixture("csrc-sp-800-88r1-withdrawn.txt"), /Withdrawn on September 26, 2025/);
});

test("three objectives from the official text, each with a place in the file", () => {
  const o = objectives();
  assert.deepEqual(
    o.map((x) => x.nistId),
    ["3.8.3", "3.8.3", "3.7.3"],
  );
  assert.equal(WHERE.length, o.length);
  assert.match(level1Text(), /^Sanitize or destroy information system media containing Federal/);
});

test("copy makes no rule up: the Clear flag and retention are ours, no endorsement", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /Our reading, not a rule/);
  assert.match(all, /name no period|set no form or retention period/);
  assert.doesNotMatch(all, /endorsed by|certified by|guarantee/i);
});

test("the build serves the workbook next to its page, linked from requirement pages and home", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-sanitize-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[SANITIZATION_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${SANITIZATION_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${SANITIZATION_FILE}"`), "download link");
    assert.ok(page.includes(`href="/cmmc/mp-l1-b-1-vii"`), "links the requirement page");
    const slug = SANITIZATION_PATH.slice(1);
    for (const f of ["mp-l1-b-1-vii.html", "mp-l2-3-8-3.html", "ma-l2-3-7-3.html", "index.html"])
      assert.ok(files[f].includes(slug), `${f} links the template`);
    assert.ok(!files["mp-l2-3-8-1.html"].includes(slug), "not on 3.8.1");
    assert.ok(!files["pe-l1-b-1-ix.html"].includes(slug), "not on PE ix");
    assert.ok(files["sitemap.xml"].includes(SANITIZATION_PATH));
    assert.ok(files["llms.txt"].includes(SANITIZATION_PATH));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const d = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const ok = {
  date: d(-10),
  media: "Hard drive (HDD)",
  make: "Seagate",
  model: "ST1000DM010",
  property: "IT-014",
  source: "Old CAM PC",
  holds: "FCI",
  condition: "Working",
  method: "Purge",
  technique: "ATA Sanitize overwrite",
  tool: "hdparm 9.65",
  verification: "Tool reported success; drive reads blank",
  result: "Passed",
  performer: "J. Smith, IT lead",
  validator: "A. Owner, President",
  validated: d(-9),
  destination: "Recycling facility",
  details: "Acme E-Waste, certificate 4471",
};
const it = (serial, extra = {}) => ({ ...ok, serial, ...extra });
const ITEMS = [
  [it("A ok"), TEXT.complete],
  [it("B no date", { date: "" }), TEXT.noDate],
  [it("C no type", { media: "" }), TEXT.noMedia],
  [it("", { property: "", model: "X1" }), TEXT.noId],
  [it("", { property: "", media: "Paper", make: "", model: "", source: "Old POs" }), TEXT.complete],
  [it("F no method", { method: "" }), TEXT.noMethod],
  [it("G no technique", { technique: "" }), TEXT.noTechnique],
  [it("H no tool", { tool: "" }), TEXT.noTool],
  [it("I nobody", { performer: "" }), TEXT.noPerformer],
  [it("J flash", { media: "SSD", technique: "Degaussed" }), TEXT.degaussFlash],
  [it("K degauss destroy", { method: "Destroy", technique: "Degauss" }), TEXT.degaussDestroy],
  [it("L no verification", { result: "" }), TEXT.noVerification],
  [it("M failed", { result: "Failed" }), TEXT.failed],
  [it("N not validated", { validated: "" }), TEXT.noValidation],
  [it("O nowhere", { destination: "" }), TEXT.noDestination],
  [it("P clear left", { method: "Clear", technique: "Overwrite" }), TEXT.clearLeft],
  [
    it("Q clear kept", { method: "Clear", technique: "Overwrite", destination: "Internal reuse" }),
    TEXT.complete,
  ],
  [
    it("R clear nothing", { method: "Clear", technique: "Overwrite", holds: "Neither" }),
    TEXT.complete,
  ],
  [
    it("S old", { date: d(-500), validated: d(-499), method: "Destroy", technique: "Shred" }),
    TEXT.complete,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's Check, the Summary and the Certificate", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-sanitize-"));
  try {
    const cases = {
      filled: buildSanitizationWorkbook({
        items: ITEMS.map(([r]) => r),
        certRow: 2,
        cached: false,
      }),
      blank: buildSanitizationWorkbook({ cached: false }),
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
    const got = lines("filled", LOG_SHEET);
    assert.deepEqual(
      got[0],
      COLUMNS.map((c) => c.header),
    );
    const at = COLUMNS.findIndex((c) => c.check);
    ITEMS.forEach(([r, want], i) => {
      assert.equal(got[i + 1]?.[at], want, `row ${r.serial || r.media}`);
    });
    for (const cells of got.slice(ITEMS.length + 1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank row: ${cells}`,
      );

    const summary = (k) => Object.fromEntries(lines(k, "Summary").map((c) => [c[0], c[1]]));
    const s = summary("filled");
    assert.equal(s["Items logged"], String(ITEMS.length));
    assert.equal(s["Sanitized in the last 12 months"], String(ITEMS.length - 2)); // S old, B no date
    assert.equal(s.Complete, "5");
    assert.equal(s.Cleared, "3");
    assert.equal(s.Destroyed, "2");
    assert.equal(s["Verification missing or failed"], "2");
    assert.equal(s["Validation missing"], "1");
    assert.equal(s["Degaussing problems"], "2");
    assert.equal(s["Left your control after Clear only"], "1");
    assert.equal(s["Other gaps (date, type, number, method, technique, tool, who, where)"], "8");
    assert.match(s["What an assessor would ask about first"], /^Items with no verification/);
    const b = summary("blank");
    assert.equal(b["Items logged"], "0");
    assert.match(b["What an assessor would ask about first"], /^The log is empty/);

    const cert = Object.fromEntries(lines("filled", CERT_SHEET).map((c) => [c[0], c[1]]));
    assert.equal(cert["Vendor/Make"], "Seagate");
    assert.equal(cert["Serial number"], "A ok");
    assert.equal(cert["Sanitization method"], "Purge");
    assert.equal(cert["Tools used (include version)"], "hdparm 9.65");
    assert.equal(cert["Verification/Status"], "Tool reported success; drive reads blank (Passed)");
    assert.equal(cert.Validation, "A. Owner, President");
    assert.equal(cert["Check on the log row"], TEXT.complete);
    const bc = Object.fromEntries(lines("blank", CERT_SHEET).map((c) => [c[0], c[1]]));
    assert.equal(bc["Vendor/Make"], "");
    assert.equal(bc["Verification/Status"], "");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
