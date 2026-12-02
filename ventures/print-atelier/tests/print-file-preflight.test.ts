import assert from "node:assert/strict";
import test from "node:test";
import {
  PRINT_FILE_SPEC_ID,
  batchPreflightExportFileName,
  buildBatchPreflightExportRecord,
  buildPreflightExportRecord,
  comparePreflightCandidates,
  defaultCompareSize,
  formatBytes,
  impliedDpiForNamedSize,
  isTiffFile,
  listPrintSizes,
  preflightExportFileName,
  preflightImage,
  readTiffSize,
  summarizeFindings,
} from "../src/lib/print-file-preflight.ts";

const file = (name: string, size = 4_000_000, type = "image/jpeg") => ({ name, size, type });

test("passes a correctly sized print master", () => {
  const result = preflightImage(file("harbor-11x14.jpg"), 3300, 4200);
  assert.deepEqual(result.findings, []);
  assert.equal(result.sizeToken, "11x14");
  assert.equal(summarizeFindings(result).passed, true);
});

test("uses the conservative pixel floor when no size is named", () => {
  const result = preflightImage(file("untitled.png", 4_000_000, "image/png"), 1200, 1800);
  assert.equal(result.findings[0]?.rule, "pixel_floor");
  assert.equal(result.findings[0]?.severity, "blocking");
});

test("reports web exports and low implied DPI", () => {
  const result = preflightImage(file("web-8x10.jpg", 4_000_000, "image/jpeg"), 800, 1000);
  assert.deepEqual(
    result.findings.map((finding) => finding.rule),
    ["web_filename", "implied_dpi"],
  );
});

test("does not claim to validate unsupported formats", () => {
  const result = preflightImage(file("master.webp", 1_000, "image/webp"), 4000, 5000);
  assert.equal(result.findings[0]?.rule, "format");
});

test("a TIFF master is measured and flagged for review, not refused", () => {
  const result = preflightImage(file("master.tiff", 1_000, "image/tiff"), 4000, 5000);
  assert.equal(result.format, "tiff");
  assert.deepEqual(result.findings.map((f) => f.rule), ["tiff_format"]);
  assert.equal(isTiffFile({ name: "scan.TIF", type: "" }), true);
});

test("reads TIFF pixel dimensions from the first image directory", () => {
  const bytes = new Uint8Array(8 + 2 + 24 + 4);
  const view = new DataView(bytes.buffer);
  bytes.set([0x49, 0x49], 0);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 2, true);
  view.setUint16(10, 256, true); view.setUint16(12, 3, true); view.setUint32(14, 1, true); view.setUint16(18, 3300, true);
  view.setUint16(22, 257, true); view.setUint16(24, 4, true); view.setUint32(26, 1, true); view.setUint32(30, 4200, true);
  assert.deepEqual(readTiffSize(bytes), { width: 3300, height: 4200 });
  assert.equal(readTiffSize(new Uint8Array(4)), null);
});

test("recognises 11x17, 20x30, 24x30 and ISO A-series names", () => {
  assert.equal(preflightImage(file("poster-11x17.jpg"), 2200, 3400).sizeToken, "11x17");
  assert.equal(preflightImage(file("harbor-a3.jpg"), 3508, 4961).sizeToken, "A3");
  assert.equal(Math.round(impliedDpiForNamedSize(3508, 4961, "A3")), 300);
  assert.equal(preflightImage(file("pizza4.jpg"), 3000, 4000).sizeToken, null);
});

test("flags a named-size crop mismatch as review, not a warranty fail", () => {
  const result = preflightImage(file("sunset-8x10.jpg"), 4000, 3000);
  assert.equal(result.sizeToken, "8x10");
  assert.ok(result.findings.some((finding) => finding.rule === "named_aspect"));
  assert.equal(result.findings.find((finding) => finding.rule === "named_aspect")?.severity, "degrading");
});

test("blocks files over the 50 MiB ceiling", () => {
  const result = preflightImage(file("harbor-11x14.jpg", 51 * 1024 * 1024), 3300, 4200);
  assert.equal(result.findings[0]?.rule, "byte_size");
  assert.equal(result.findings[0]?.severity, "blocking");
});

test("builds a dated export record with non-warranty language", () => {
  const result = preflightImage(file("harbor-11x14.jpg"), 3300, 4200);
  const record = buildPreflightExportRecord(result, "2026-08-24T15:56:00.000Z");
  assert.equal(record.spec, PRINT_FILE_SPEC_ID);
  assert.equal(record.generatedAt, "2026-08-24T15:56:00.000Z");
  assert.match(record.disclaimer, /not a print-ready warranty/i);
  assert.equal(record.fileName, "harbor-11x14.jpg");
  assert.equal(preflightExportFileName("Harbor 11x14.jpg"), "Harbor-11x14.jpg-preflight.json");
});

test("formats tiny files in bytes instead of 0.00 MiB", () => {
  assert.equal(formatBytes(69), "69 B");
  assert.equal(formatBytes(4_000_000), "3.8 MiB");
});

test("lists the named print sizes the compare view can target", () => {
  assert.ok(listPrintSizes().includes("11x14"));
  assert.ok(listPrintSizes().includes("18x24"));
});

test("defaults the compare size to the most common named token", () => {
  const files = [
    preflightImage(file("harbor-11x14.jpg"), 3300, 4200),
    preflightImage(file("studio-11x14.png", 3_000_000, "image/png"), 1650, 2100),
    preflightImage(file("poster-18x24.jpg"), 2700, 3600),
  ];
  assert.equal(defaultCompareSize(files), "11x14");
  assert.equal(defaultCompareSize([]), "11x14");
});

test("ranks the higher-DPI master first and names it as the recommendation", () => {
  const printReady = preflightImage(file("harbor-18x24.jpg"), 3600, 4800);
  const webExport = preflightImage(file("web-18x24.jpg"), 900, 1200);
  const comparison = comparePreflightCandidates([webExport, printReady], "18x24");

  assert.equal(comparison.recommendedFileName, "harbor-18x24.jpg");
  assert.equal(comparison.rows[0]?.fileName, "harbor-18x24.jpg");
  assert.equal(comparison.rows[0]?.recommended, true);
  assert.equal(comparison.rows[1]?.fileName, "web-18x24.jpg");
  assert.equal(comparison.rows[1]?.meetsDpiFloor, false);
  assert.match(comparison.reason, /harbor-18x24\.jpg/);
  assert.ok(impliedDpiForNamedSize(3600, 4800, "18x24") >= 150);
});

test("a portrait file between the size's ratio and square stays portrait", () => {
  assert.equal(Math.round(impliedDpiForNamedSize(2400, 3000, "11x14")), 214);
  assert.equal(Math.round(impliedDpiForNamedSize(4500, 5625, "24x36")), 156);
});

test("does not pick a winner when two passing files are a DPI tie", () => {
  const left = preflightImage(file("alpha-11x14.jpg"), 3300, 4200);
  const right = preflightImage(file("bravo-11x14.jpg"), 3300, 4200);
  const comparison = comparePreflightCandidates([left, right], "11x14");

  assert.equal(comparison.recommendedFileName, null);
  assert.equal(comparison.rows.every((row) => row.recommended === false), true);
  assert.match(comparison.reason, /too close/i);
});

test("does not call a blocked high-DPI master a DPI-floor miss", () => {
  const webTagged = preflightImage(file("web-8x10.jpg"), 2000, 2500);
  const softCrop = preflightImage(file("phone-8x10.jpg"), 400, 500);
  const comparison = comparePreflightCandidates([webTagged, softCrop], "8x10");

  assert.equal(webTagged.findings.some((finding) => finding.rule === "web_filename"), true);
  assert.equal(comparison.rows.find((row) => row.fileName === "web-8x10.jpg")?.meetsDpiFloor, true);
  assert.equal(comparison.rows.find((row) => row.fileName === "phone-8x10.jpg")?.meetsDpiFloor, false);
  assert.equal(comparison.recommendedFileName, null);
  assert.match(comparison.reason, /blocked/i);
  assert.doesNotMatch(comparison.reason, /None of these files meet the 150 DPI floor/);
});

test("reports when no file meets the DPI floor at the chosen size", () => {
  const small = preflightImage(file("phone-export.jpg"), 1200, 1600);
  const alsoSmall = preflightImage(file("instagram-square.jpg"), 1080, 1080);
  const comparison = comparePreflightCandidates([small, alsoSmall], "24x36");

  assert.equal(comparison.recommendedFileName, null);
  assert.equal(comparison.rows.every((row) => row.meetsDpiFloor === false), true);
  assert.match(comparison.reason, /None of these files meet the 150 DPI floor at 24x36/);
});

test("builds a dated batch export without claiming a print-ready warranty", () => {
  const printReady = preflightImage(file("harbor-18x24.jpg"), 3600, 4800);
  const webExport = preflightImage(file("web-18x24.jpg"), 900, 1200);
  const record = buildBatchPreflightExportRecord(
    [printReady, webExport],
    "18x24",
    "2026-08-25T18:10:00.000Z",
  );

  assert.equal(record.spec, PRINT_FILE_SPEC_ID);
  assert.equal(record.comparison.recommendedFileName, "harbor-18x24.jpg");
  assert.equal(record.files.length, 2);
  assert.match(record.disclaimer, /not a print-ready warranty/i);
  assert.equal(
    batchPreflightExportFileName("18x24", "2026-08-25T18:10:00.000Z"),
    "print-masters-18x24-2026-08-25T18-10-00-000Z-preflight.json",
  );
});

// Quality re-audit 2026-12-01: same cases as site/preflight.test.mjs.
test("web-export tokens match whole words only", () => {
  for (const name of ["spiderweb-8x10.jpg", "cobweb-study.png", "webster-portrait.jpg"]) {
    const result = preflightImage(file(name), 4000, 5000);
    assert.equal(result.findings.some((f) => f.rule === "web_filename"), false, name);
  }
  for (const name of ["harbor-web-8x10.jpg", "harbor_web1080.jpg", "web.jpg", "harbor-instagram.png"]) {
    const result = preflightImage(file(name), 4000, 5000);
    assert.equal(result.findings.some((f) => f.rule === "web_filename"), true, name);
  }
});

test("a DPI just under the floor is never shown as the floor", () => {
  const result = preflightImage(file("harbor-11x14.jpg"), 1649, 2100);
  assert.equal(
    result.findings.find((f) => f.rule === "implied_dpi")?.detail,
    "149.9 DPI at 11x14; floor is 150 DPI",
  );
});
