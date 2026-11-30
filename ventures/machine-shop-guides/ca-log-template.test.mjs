import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildWorkbook, FILE, FIXTURE, EXAMPLE_ROWS, HEADERS, HEADER_ROW, FIRST_ROW, LAST_ROW, KEYS } from "./ca-log-template.mjs";
import { CSV_HEAD, STAGE_LABEL, stage } from "./car.mjs";

function unzip(buf) {
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
    const name = buf.subarray(p + 30, p + 30 + nlen).toString("utf8");
    out[name] = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + size).toString("utf8");
    p += 30 + nlen + xlen + size;
  }
  return out;
}

test("the committed template and fixture are what ca-log-template.mjs builds", () => {
  assert.ok(readFileSync(new URL(`./${FILE}`, import.meta.url)).equals(buildWorkbook()), `${FILE} is stale: run node ca-log-template.mjs`);
  assert.ok(readFileSync(new URL(`./${FIXTURE}`, import.meta.url)).equals(buildWorkbook({ rows: EXAMPLE_ROWS })), `${FIXTURE} is stale: run node ca-log-template.mjs`);
});

test("the header is the workspace log's export, then Checked by", () => {
  assert.deepEqual(HEADERS, [...CSV_HEAD, "Checked by"]);
  assert.equal(HEADERS.length, KEYS.length);
  const ws = unzip(buildWorkbook())["xl/worksheets/sheet1.xml"];
  const head = [...ws.matchAll(new RegExp(`<c r="[A-Z]+${HEADER_ROW}"[^>]*><is><t[^>]*>([^<]*)</t>`, "g"))].map((m) => m[1]);
  assert.deepEqual(head, HEADERS);
});

test("the blank template ships no rows: only formulas with empty results below the header", () => {
  const ws = unzip(buildWorkbook())["xl/worksheets/sheet1.xml"];
  for (const m of ws.matchAll(/<c r="[A-Z]+(\d+)"[^>/]*(?:\/>()|>(.*?)<\/c>)/g)) {
    if (m[2] === "") continue; // an empty, styled cell
    if (Number(m[1]) < FIRST_ROW) continue;
    assert.match(m[3], /^<f>[^<]+<\/f><v><\/v>$/, `row ${m[1]} holds ${m[3]}`);
  }
  assert.match(ws, new RegExp(`<autoFilter ref="A${HEADER_ROW}:R${LAST_ROW}"/>`));
  const files = unzip(buildWorkbook());
  assert.doesNotMatch(Object.keys(files).join(" "), /vbaProject|externalLink/);
  assert.match(files["xl/workbook.xml"], /<sheet name="Corrective action log"[^>]*\/><sheet name="How to use"[^>]*\/><sheet name="Lists"/);
});

test("every stage of car.mjs is written by the formula with the same label", () => {
  const ws = unzip(buildWorkbook({ rows: EXAMPLE_ROWS }))["xl/worksheets/sheet1.xml"];
  EXAMPLE_ROWS.forEach((r, i) => {
    const want = STAGE_LABEL[stage({ ...r, effective: r.effective === "Yes" ? true : r.effective === "No" ? false : null })];
    assert.match(ws, new RegExp(`<c r="P${FIRST_ROW + i}"[^>]*><f>[^<]+</f><v>${want}</v>`));
  });
});

// LibreOffice, where installed, recalculates the formulas: Check due and Stage must come out as cached.
test("LibreOffice recalculates Check due and Stage to the cached values", { skip: (() => { try { execFileSync("soffice", ["--version"], { stdio: "ignore", timeout: 30_000 }); return false; } catch { return "soffice not installed"; } })() }, () => {
  const rows = [...EXAMPLE_ROWS,
    { raisedOn: "2026-09-01", nonconformity: "Wrong finish.", rootCause: "Old traveler.", action: "New traveler.", completedOn: "2026-09-10", verifiedOn: "2026-10-01", effective: "No" }];
  const dir = mkdtempSync(join(tmpdir(), "ca-log-"));
  writeFileSync(join(dir, "log.xlsx"), buildWorkbook({ rows }));
  execFileSync("soffice", ["--headless", `-env:UserInstallation=file://${dir}/profile`, "--convert-to", "csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,1", "--outdir", dir, join(dir, "log.xlsx")], { stdio: "ignore", timeout: 90_000 });
  const csv = readFileSync(join(dir, "log-Corrective action log.csv"), "utf8").split(/\r?\n/);
  const cells = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, ""));
  const want = [["2026-09-18", "Closed"], ["2027-02-08", "Check it worked"], ["", "Find the cause"], ["2026-11-13", "Check it worked"], ["2026-12-09", "Did not work: new action"]];
  want.forEach(([due, st], i) => {
    const c = cells(csv[FIRST_ROW - 1 + i]);
    assert.equal(c[11], due, `row ${i + 1} check due`);
    assert.equal(c[15], st, `row ${i + 1} stage`);
  });
});
