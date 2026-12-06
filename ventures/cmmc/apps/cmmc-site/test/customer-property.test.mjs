// The free customer property log: its columns, its copy (clause number only, no ISO text; NIST text
// word for word; no claim the workspace imports it), its worked-out State today and Summary recalculated
// in LibreOffice where installed, and that it is served with its page.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ISO9001_CLAUSES } from "../../cmmc/src/shared/quality/iso9001.ts";
import { build } from "../src/build.mjs";
import {
  buildCustomerPropertyWorkbook,
  COLUMNS,
  CUSTOMER_PROPERTY_FILE,
  CUSTOMER_PROPERTY_PATH,
  ITEM_ROWS,
  READ_ME,
  requirementText,
  STATE_TEXT,
  summaryLines,
} from "../src/customer-property.mjs";
import { launchState } from "../src/launch.mjs";
import { excelDate } from "../src/poam-template.mjs";

test("headers are unique and State today is the only worked-out column", () => {
  const headers = COLUMNS.map((c) => c.header);
  assert.equal(new Set(headers).size, headers.length);
  for (const c of COLUMNS) assert.ok(c.about.length > 5, `${c.header} explained`);
  assert.ok(COLUMNS.some((c) => c.key === "state"));
});

test("the copy names the clause, says the reading is ours, and never claims an import", () => {
  const all = [...READ_ME, ...summaryLines().map((l) => String(l[0]))].join(" ");
  assert.match(all, /8\.5\.3/);
  assert.match(all, /our reading/);
  assert.match(all, /does not import this file/);
  assert.doesNotMatch(all, /endorsed by ISO|ISO[- ]certified|certified by/i);
  assert.match(requirementText("3.8.1"), /^Protect \(i\.e\., physically control/);
});

test("the workspace's clause 8.5.3 row points at the two requirements the page names", () => {
  const c = ISO9001_CLAUSES.find((x) => x.number === "8.5.3");
  assert.ok(c);
  assert.deepEqual([...c.relatedControls].sort(), ["AC.L2-3.1.3", "MP.L2-3.8.1"]);
});

test("the build serves the workbook next to its page, in the sitemap and llms.txt, linked in", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cp-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const xlsx = files[CUSTOMER_PROPERTY_FILE];
    assert.ok(Buffer.isBuffer(xlsx));
    assert.equal(xlsx.readUInt32LE(0), 0x04034b50);
    const page = files[`${CUSTOMER_PROPERTY_PATH.slice(1)}.html`];
    assert.ok(page, "page built");
    const desc = page.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
    assert.ok(desc && desc.length <= 160, `description ${desc.length} chars`);
    assert.ok(page.includes(`href="/cmmc/${CUSTOMER_PROPERTY_FILE}"`), "download link");
    assert.ok(page.includes(requirementText("3.1.3")), "3.1.3 word for word");
    assert.ok(files["sitemap.xml"].includes(CUSTOMER_PROPERTY_PATH));
    assert.ok(files["llms.txt"].includes(CUSTOMER_PROPERTY_PATH));
    assert.ok(files["what-it-does.html"].includes(CUSTOMER_PROPERTY_PATH.slice(1)));
    assert.ok(files["index.html"].includes(CUSTOMER_PROPERTY_PATH.slice(1)), "linked from home");
    // every internal link on the page resolves to a built page or file
    for (const [, href] of page.matchAll(/href="\/cmmc\/([^"#?]+)"/g))
      assert.ok(files[href] || files[`${href}.html`], `link /cmmc/${href} resolves`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- LibreOffice recalculation ----

const DAY = 86_400_000;
const inDays = (n) => excelDate(new Date(Date.now() + n * DAY).toISOString().slice(0, 10));
const it = (id, extra = {}) => ({ id, customer: "Acme", description: `Item ${id}`, ...extra });

const ITEMS = [
  [it("CP-1"), STATE_TEXT.inCare],
  [it("CP-2", { condition: "Damaged" }), STATE_TEXT.receiptUntold],
  [it("CP-3", { condition: "Short or wrong count", told: inDays(-3) }), STATE_TEXT.inCare],
  [it("CP-4", { status: "Lost or damaged in our care" }), STATE_TEXT.lostUntold],
  [it("CP-5", { status: "Lost or damaged in our care", told: inDays(-1) }), STATE_TEXT.closed],
  [it("CP-6", { status: "Returned to customer", closedOn: inDays(-10) }), STATE_TEXT.closed],
  [it("CP-7", { status: "Used in the customer's parts" }), STATE_TEXT.closedNoDate],
  [it("CP-8", { cui: "Not sure" }), STATE_TEXT.askCui],
  [it("CP-9", { cui: "Yes" }), STATE_TEXT.cuiNoLocation],
  [it("CP-10", { cui: "Yes", location: "Locked drawer QC-2" }), STATE_TEXT.inCare],
  [it("CP-11", { returnBy: inDays(-1) }), STATE_TEXT.overdue],
  [it("CP-12", { returnBy: inDays(0) }), STATE_TEXT.dueSoon], // due today is not yet past
  [it("CP-13", { returnBy: inDays(30) }), STATE_TEXT.dueSoon],
  [it("CP-14", { returnBy: inDays(31) }), STATE_TEXT.inCare],
  [
    it("CP-15", {
      cui: "Yes",
      status: "Scrapped or destroyed with customer approval",
      closedOn: inDays(-2),
    }),
    STATE_TEXT.closed,
  ],
];

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice recalculates each row's state and the Summary", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-cp-"));
  try {
    const cases = {
      filled: buildCustomerPropertyWorkbook({ items: ITEMS.map(([r]) => r), cached: false }),
      blank: buildCustomerPropertyWorkbook({ cached: false }),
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
    const stateCol = COLUMNS.findIndex((c) => c.key === "state");
    const lines = read("filled", "Customer property").split("\n").filter(Boolean).map(parse);
    assert.deepEqual(
      lines[0],
      COLUMNS.map((c) => c.header),
    );
    ITEMS.forEach(([item, state], i) => {
      assert.equal(lines[i + 1]?.[stateCol], state, `${item.id} state`);
    });
    for (const cells of lines.slice(ITEMS.length + 1))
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
    assert.equal(Number(f("Items on the log")), ITEMS.length);
    // closed: CP-5, CP-6, CP-15 (Closed) and CP-7 (Closed with no date)
    assert.equal(Number(f("Still with us (not closed)")), ITEMS.length - 4);
    // CUI Yes: CP-9, CP-10, CP-15; CP-15 is closed
    assert.equal(Number(f("Of those, marked CUI")), 2);
    assert.equal(Number(f("Problems the customer has not been told about")), 2);
    assert.equal(Number(f("CUI status not known")), 1);
    assert.equal(Number(f("CUI with no storage location")), 1);
    assert.equal(Number(f("Past its return date")), 1);
    assert.equal(Number(f("Due back within 30 days")), 2);
    assert.equal(Number(f("Closed with no date")), 1);
    assert.match(f("What an auditor would ask about first"), /^Lost, damaged or short/);

    const b = sum("blank");
    assert.equal(Number(b("Items on the log")), 0);
    assert.match(b("What an auditor would ask about first"), /^The log is empty/);
    const blankLines = read("blank", "Customer property").split("\n").filter(Boolean).map(parse);
    for (const cells of blankLines.slice(1))
      assert.ok(
        cells.every((x) => x === ""),
        `blank: ${cells}`,
      );
    assert.ok(blankLines.length <= ITEM_ROWS + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
