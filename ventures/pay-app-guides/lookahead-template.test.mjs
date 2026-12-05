import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OUTPUTS, buildLookahead, EXAMPLE, FIRST, LAST, HOL } from "./lookahead-template.mjs";

// Each test file gets its own LibreOffice profile: node --test runs files in parallel, and two
// soffice processes on one profile make the second conversion fail.
const SOFFICE_PROFILE = `-env:UserInstallation=file://${mkdtempSync(join(tmpdir(), "soffice-profile-"))}`;

// Read the stored entries back out of our own zip.
function unzip(buf) {
  const out = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
    assert.equal(buf.readUInt16LE(p + 8), 0, "stored entries only");
    const name = buf.subarray(p + 30, p + 30 + nlen).toString("utf8");
    out[name] = buf.subarray(p + 30 + nlen + xlen, p + 30 + nlen + xlen + size).toString("utf8");
    p += 30 + nlen + xlen + size;
  }
  assert.equal(buf.readUInt32LE(p), 0x02014b50, "central directory follows the entries");
  return out;
}

test("the committed lookahead .xlsx files are exactly what lookahead-template.mjs builds", () => {
  for (const [name, build] of Object.entries(OUTPUTS)) {
    assert.ok(readFileSync(new URL(`./${name}`, import.meta.url)).equals(build()), `${name} is stale: run node lookahead-template.mjs`);
  }
});

test("the sheet has the workday formulas, valid styles, the bar rule and no macros or external links", () => {
  const files = unzip(buildLookahead({}));
  assert.deepEqual(Object.keys(files).sort(), ["[Content_Types].xml", "_rels/.rels", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml"]);
  const sh = files["xl/worksheets/sheet1.xml"].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), st = files["xl/styles.xml"];
  assert.match(files["xl/workbook.xml"], /<sheet name="Lookahead"/);
  assert.match(files["xl/workbook.xml"], /fullCalcOnLoad="1"/);
  for (const tag of ["cellXfs", "numFmts", "dxfs"]) {
    const block = st.split(`<${tag}`)[1].split(`</${tag}>`)[0];
    const child = { cellXfs: "<xf ", numFmts: "<numFmt ", dxfs: "<dxf>" }[tag];
    assert.equal(Number(/count="(\d+)"/.exec(block)[1]), block.split(child).length - 1, tag);
  }
  // dxfs must follow cellStyles in the schema order, or Excel repairs the file.
  assert.ok(st.indexOf("</cellStyles>") < st.indexOf("<dxfs"));
  assert.ok(sh.includes(`<f>IF(OR(E${FIRST}="",F${FIRST}="",N(F${FIRST})<1),"",WORKDAY(E${FIRST},F${FIRST}-1,${HOL}))</f>`), "finish formula");
  assert.match(sh, new RegExp(`<conditionalFormatting sqref="K${FIRST}:Y${LAST}">`));
  // conditionalFormatting sits between sheetData and pageMargins.
  assert.ok(sh.indexOf("</sheetData>") < sh.indexOf("<conditionalFormatting") && sh.indexOf("<conditionalFormatting") < sh.indexOf("<pageMargins"));
  const nums = [...sh.matchAll(/<row r="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(nums, [...nums].sort((a, b) => a - b));
  assert.equal(new Set(nums).size, nums.length);
  for (const [name, body] of Object.entries(files)) {
    assert.doesNotMatch(body, /vbaProject|externalLink|<hyperlink|oleObject|WEBSERVICE|connections/i, name);
  }
});

test("the page states the example's figures", () => {
  const html = readFileSync(new URL("./three-week-lookahead-template.html", import.meta.url), "utf8");
  for (const s of ["Wednesday 6 January", "Friday 15 January", "Tuesday 19 January", "Wednesday 20 January", "Wednesday 27 January", "Not ready, starts week 1", "Starts on a non-working day", "Runs past week 3"]) assert.ok(html.includes(s), s);
  assert.match(html, /href="three-week-lookahead-template\.xlsx" download/);
  assert.match(html, /href="three-week-lookahead-example\.xlsx" download/);
});

function soffice() {
  try { execFileSync("soffice", ["--version"], { stdio: "ignore", timeout: 60000 }); return true; } catch { return false; }
}
function recalc(buf) {
  const dir = mkdtempSync(join(tmpdir(), "la-"));
  writeFileSync(join(dir, "in.xlsx"), buf);
  execFileSync("soffice", [SOFFICE_PROFILE, "--headless", "--convert-to", "csv:Text - txt - csv (StarCalc):44,34,UTF8,1,,0,false,true,false,false,false,-1", "--outdir", dir, join(dir, "in.xlsx")], { stdio: "ignore", timeout: 120000 });
  return readFileSync(join(dir, readdirSync(dir).find((f) => f.endsWith(".csv"))), "utf8");
}

test("recalculated, the example matches the page: finish dates, bars around the holiday and the checks", { skip: !soffice() && "soffice not installed" }, () => {
  const csv = recalc(buildLookahead(EXAMPLE));
  assert.match(csv, /^,Week 1 starts \(Monday\),2027-01-04,/m);
  assert.match(csv, /^1,Layout and top track,Level 2,2,2027-01-04,3,2027-01-06,Level 2 slab poured and cleaned,Y,,■,■,■,,,,,,,,,,,,$/m);
  assert.match(csv, /^2,Frame walls,Level 2,4,2027-01-06,8,2027-01-15,[^,]+,Y,,,,■,■,■,■,■,■,■,■,,,,,$/m);
  assert.match(csv, /^3,Shaft wall,Stair 2,2,2027-01-05,2,2027-01-06,[^,]+,N,"Not ready, starts week 1",,■,■,,,,,,,,,,,,$/m);
  // Hang board skips Monday 18 January (the holiday): no bar that day, the finish moves to the 19th.
  assert.match(csv, /^4,Hang board,Level 1,4,2027-01-11,6,2027-01-19,[^,]+,N,,,,,,,■,■,■,■,■,,■,,,$/m);
  assert.match(csv, /^5,Ceiling grid,Level 1 corridor,2,2027-01-18,3,2027-01-20,[^,]+,Y,Starts on a non-working day,,,,,,,,,,,,■,■,,$/m);
  assert.match(csv, /^6,Tape and finish,Level 1,3,2027-01-20,6,2027-01-27,[^,]+,Y,Runs past week 3,,,,,,,,,,,,,■,■,■$/m);
  assert.match(csv, /^,Activities with a check,3,/m);
  assert.match(csv, /^,Not ready \(N in Ready\),2,/m);
});

test("recalculated, the blank sheet shows no dates, bars or checks", { skip: !soffice() && "soffice not installed" }, () => {
  const csv = recalc(buildLookahead({}));
  assert.doesNotMatch(csv, /■|\d{4}-\d{2}-\d{2}|Type a start|Workdays must/);
  assert.match(csv, /^,Activities with a check,0,/m);
});

test("recalculated, a mid-week date starts the grid on its Monday, and a missing start or workdays is flagged", { skip: !soffice() && "soffice not installed" }, () => {
  const data = { lines: [
    { id: "1", activity: "No start" },
    { id: "2", activity: "No workdays", start: "2027-01-07" },
    { id: "3", activity: "Weekend start", start: "2027-01-09", workdays: "2" },
    { id: "4", activity: "Done already", start: "2026-12-28", workdays: "2" },
  ], settings: { weekOf: "2027-01-07" } };
  const csv = recalc(buildLookahead(data));
  assert.match(csv, /^,Week 1 starts \(Monday\),2027-01-04,/m);
  assert.match(csv, /^1,No start,,,,,,,,Type a start date,/m);
  assert.match(csv, /^2,No workdays,,,2027-01-07,,,,,Workdays must be 1 or more,/m);
  // WORKDAY counts from the start day, so from a Saturday 2 workdays end on Monday: the check is what tells the user.
  assert.match(csv, /^3,Weekend start,,,2027-01-09,2,2027-01-11,,,Starts on a non-working day,/m);
  assert.match(csv, /^4,Done already,,,2026-12-28,2,2026-12-29,,,Finished before week 1,/m);
});

test("node lookahead-template.mjs --check passes on the committed files", () => {
  execFileSync(process.execPath, [new URL("./lookahead-template.mjs", import.meta.url).pathname, "--check"], { stdio: "pipe" });
});
