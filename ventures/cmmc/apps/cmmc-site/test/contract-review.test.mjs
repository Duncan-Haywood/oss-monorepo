// The free contract review log: each order's worked-out status follows the rules its Read me states
// (recalculated in LibreOffice where installed), the copy names the ISO clauses without quoting them,
// and the workbook is served with its page, linked from the home page.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import {
  buildContractReviewWorkbook,
  CHECKS,
  COLUMNS,
  CONTRACT_REVIEW_FILE,
  CONTRACT_REVIEW_PATH,
  READ_ME,
  STATUS_TEXT,
  summaryLines,
} from "../src/contract-review.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and every status the sheet can show is explained in the Read me", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  assert.ok(COLUMNS.length <= 26);
  const readMe = READ_ME.join(" ");
  for (const s of Object.values(STATUS_TEXT)) assert.ok(readMe.includes(s), `Read me names ${s}`);
});

test("no ISO text and no endorsement: the copy names the clauses and says the reading is ours", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /8\.2\.3/);
  assert.match(all, /8\.2\.4/);
  assert.match(all, /our reading/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cr-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[CONTRACT_REVIEW_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${CONTRACT_REVIEW_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    const title = page.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
    assert.ok(title.length <= 70, `title ${title.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${CONTRACT_REVIEW_FILE}"`), "download link");
    assert.ok(page.includes("does not import it yet"), "says the app does not import it");
    for (const href of [
      "fci-vs-cui",
      "itar-vs-cmmc",
      "dfars-cybersecurity-clauses",
      "ncr-log-template",
    ]) {
      assert.ok(page.includes(`href="/cmmc/${href}"`), `links ${href}`);
      assert.ok(files[`${href}.html`], `${href} exists`);
    }
    assert.ok(files["sitemap.xml"].includes(CONTRACT_REVIEW_PATH));
    assert.ok(files["llms.txt"].includes(CONTRACT_REVIEW_PATH));
    assert.ok(files["index.html"].includes(CONTRACT_REVIEW_PATH.slice(1)), "linked from home");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const iso = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const allYes = Object.fromEntries(CHECKS.map((c) => [c.key, "Yes"]));
const o = (ref, extra = {}) => ({
  ref,
  received: excelDate(iso(-10)),
  customer: "Acme Aero",
  po: `PO-${ref}`,
  part: "P-1",
  qty: 10,
  ...extra,
});
const signed = { by: "Pat", on: excelDate(iso(-7)) };
const clean = { ...allYes, cui: "Neither", export: "No" };

const ORDERS = [
  [o("R-1"), STATUS_TEXT.awaiting, 10],
  [o("R-2", { ...allYes, chkDate: "Asked customer" }), STATUS_TEXT.waiting, 10],
  [o("R-3", { ...clean, decision: "Accept" }), STATUS_TEXT.unsigned, 10],
  [
    o("R-4", { ...clean, decision: "Accept with changes", ...signed }),
    STATUS_TEXT.changesUnwritten,
    3,
  ],
  [
    o("R-5", { ...clean, chkMaterial: "No", decision: "Accept", ...signed }),
    STATUS_TEXT.checksOpen,
    3,
  ],
  [
    o("R-6", { ...allYes, cui: "Not sure", export: "No", decision: "Accept", ...signed }),
    STATUS_TEXT.checksOpen,
    3,
  ],
  [
    o("R-7", { ...clean, poRev: "1", changes: "Qty 10 to 12", decision: "Accept", ...signed }),
    STATUS_TEXT.floor,
    3,
  ],
  [
    o("R-8", {
      ...clean,
      chkOutside: "N/A",
      cui: "CUI",
      export: "ITAR",
      poRev: "1",
      changes: "Rev C to D",
      floor: excelDate(iso(-6)),
      decision: "Accept with changes",
      questions: "Buyer confirmed Rev D by email",
      ...signed,
    }),
    STATUS_TEXT.accepted,
    3,
  ],
  [o("R-9", { decision: "Decline", ...signed }), STATUS_TEXT.declined, 3],
  [o("R-10", { decision: "On hold" }), STATUS_TEXT.hold, 10],
  // Received over a year ago: on the log, not in the twelve-month counts.
  [
    o("R-11", {
      ...clean,
      cui: "CUI",
      received: excelDate(iso(-500)),
      decision: "Accept",
      by: "Pat",
      on: excelDate(iso(-498)),
    }),
    STATUS_TEXT.accepted,
    2,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice works out each order's status, days to review and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cr-"));
  try {
    const cases = {
      filled: buildContractReviewWorkbook({ reviews: ORDERS.map(([r]) => r), cached: false }),
      blank: buildContractReviewWorkbook({ cached: false }),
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
    const col = (key) => COLUMNS.findIndex((c) => c.key === key);

    const lines = read("filled", "Order reviews").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
    );
    ORDERS.forEach(([r, status, days], i) => {
      const cells = lines[i + 1] ?? [];
      assert.equal(cells[col("status")], status, `${r.ref} status`);
      assert.equal(Number(cells[col("days")]), days, `${r.ref} days to review`);
    });
    for (const cells of lines.slice(ORDERS.length + 1))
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
    assert.equal(Number(f("Orders on the log")), ORDERS.length);
    assert.equal(Number(f("Received in the last twelve months")), ORDERS.length - 1);
    assert.equal(Number(f("Awaiting review")), 1);
    assert.equal(Number(f("Waiting on the customer")), 1);
    assert.equal(Number(f("Accepted with no name or date")), 1);
    assert.equal(Number(f("Accepted with changes not written down")), 1);
    assert.equal(Number(f("Accepted with checks still open")), 2);
    assert.equal(Number(f("Revised POs not passed to the floor")), 1);
    assert.equal(Number(f("Accepted, all checks closed")), 2);
    assert.equal(Number(f("Declined")), 1);
    assert.equal(Number(f("On hold")), 1);
    assert.equal(Number(f("Orders with CUI (twelve months)")), 1);
    assert.equal(Number(f("Export-controlled orders (twelve months)")), 1);
    // Decided in the window with a review date: R-4..R-9 at 3 days each.
    assert.equal(Number(f("Average days to review (twelve months, decided)")), 3);
    assert.match(
      f("What an auditor would ask about first"),
      /^Orders accepted with no name or date/,
    );

    const b = sum("blank");
    assert.equal(Number(b("Orders on the log")), 0);
    assert.equal(b("Average days to review (twelve months, decided)"), "");
    assert.match(b("What an auditor would ask about first"), /^The log is empty/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
