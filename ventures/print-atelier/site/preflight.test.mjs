/**
 * Ported from `../tests/print-file-preflight.test.ts` so the static surface and
 * the Next.js app are held to the same corpus and the same verdicts.
 *
 * `preflightImage` takes name/size/type and the pixel dimensions, so every case
 * here is a plain object — no browser, no real image bytes, no fixtures.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  MIN_IMPLIED_DPI,
  PRINT_FILE_SPEC_ID,
  batchPreflightExportFileName,
  buildBatchPreflightExportRecord,
  buildPreflightExportRecord,
  comparePreflightCandidates,
  defaultCompareSize,
  formatBytes,
  impliedDpiForNamedSize,
  isPrintSize,
  listPrintSizes,
  namedAspectDelta,
  namedSizeInches,
  preflightExportFileName,
  preflightImage,
  printSizeLabel,
  readTiffSize,
  summarizeFindings,
} from "./preflight.mjs";

const file = (name, size = 4_000_000, type = "image/jpeg") => ({ name, size, type });
const rulesOf = (result) => result.findings.map((f) => f.rule);

test("passes a correctly sized print master", () => {
  const result = preflightImage(file("harbor-11x14.jpg"), 3300, 4200);
  assert.deepEqual(result.findings, []);
  assert.equal(result.sizeToken, "11x14");
  assert.equal(summarizeFindings(result).passed, true);
});

test("uses the conservative pixel floor when no size is named", () => {
  const result = preflightImage(file("untitled.jpg"), 1200, 900);
  assert.equal(result.findings[0]?.rule, "pixel_floor");
  assert.equal(result.findings[0]?.severity, "blocking");
});

test("reports web exports and low implied DPI", () => {
  // 800x1000 is exactly the 8x10 ratio, so this isolates the two rules under
  // test from the crop check.
  const result = preflightImage(file("web-8x10.jpg"), 800, 1000);
  assert.deepEqual(rulesOf(result), ["web_filename", "implied_dpi"]);
});

test("an off-ratio web export reports the crop finding too", () => {
  // 600x800 is 4.5% off the 11x14 crop, past the 4% tolerance.
  const result = preflightImage(file("web-11x14.jpg"), 600, 800);
  assert.deepEqual(rulesOf(result).sort(), ["implied_dpi", "named_aspect", "web_filename"]);
});

test("a TIFF master is measured and flagged for review, not refused", () => {
  const result = preflightImage(file("scan-11x14.tif", 4_000_000, "image/tiff"), 3300, 4200);
  assert.equal(result.format, "tiff");
  assert.deepEqual(rulesOf(result), ["tiff_format"]);
  assert.equal(summarizeFindings(result).passed, true);
  // Some browsers give a .tif no MIME type; the extension still counts.
  assert.equal(preflightImage(file("scan.TIFF", 4_000_000, ""), 3000, 4000).format, "tiff");
  assert.equal(preflightImage(file("scan.webp", 4_000_000, "image/webp"), 3000, 4000).findings[0].rule, "format");
});

/** A minimal classic TIFF: header, then one IFD with ImageWidth/ImageLength. */
function tiffHeader({ little, width, height, widthType = 3, heightType = 4 }) {
  const bytes = new Uint8Array(8 + 2 + 2 * 12 + 4);
  const view = new DataView(bytes.buffer);
  bytes.set(little ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  view.setUint16(2, 42, little);
  view.setUint32(4, 8, little);
  view.setUint16(8, 2, little);
  const put = (at, tag, type, value) => {
    view.setUint16(at, tag, little);
    view.setUint16(at + 2, type, little);
    view.setUint32(at + 4, 1, little);
    if (type === 3) view.setUint16(at + 8, value, little);
    else view.setUint32(at + 8, value, little);
  };
  put(10, 256, widthType, width);
  put(22, 257, heightType, height);
  return bytes;
}

test("reads TIFF pixel dimensions from either byte order", () => {
  assert.deepEqual(readTiffSize(tiffHeader({ little: true, width: 3300, height: 4200 })), { width: 3300, height: 4200 });
  assert.deepEqual(
    readTiffSize(tiffHeader({ little: false, width: 70000, height: 5000, widthType: 4, heightType: 3 })),
    { width: 70000, height: 5000 },
  );
  assert.equal(readTiffSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])), null);
  const bigTiff = tiffHeader({ little: true, width: 1, height: 1 });
  bigTiff[2] = 43;
  assert.equal(readTiffSize(bigTiff), null);
});

test("recognises 11x17, 20x30, 24x30 and the ISO A-series", () => {
  for (const size of ["11x17", "20x30", "24x30", "A5", "A4", "A3", "A2", "A1"]) assert.ok(isPrintSize(size), size);
  assert.equal(preflightImage(file("poster-17x11.jpg"), 3400, 2200).sizeToken, "11x17");
  assert.equal(preflightImage(file("harbor-a3.jpg"), 3508, 4961).sizeToken, "A3");
  assert.equal(preflightImage(file("A4_final.png", 4_000_000, "image/png"), 2480, 3508).sizeToken, "A4");
  // "a4" inside a word or a longer number is not a size.
  assert.equal(preflightImage(file("pizza4.jpg"), 3000, 4000).sizeToken, null);
  assert.equal(preflightImage(file("a40-shot.jpg"), 3000, 4000).sizeToken, null);
  assert.equal(printSizeLabel("A3"), "A3 (297 × 420 mm)");
  assert.equal(printSizeLabel("11x17"), "11 × 17 in");
});

test("A-series DPI uses ISO 216 millimetres: 3508 x 4961 is 300 DPI at A3", () => {
  // ISO 216: A3 is 297 x 420 mm; 297 / 25.4 = 11.693 in, 3508 / 11.693 = 300.0.
  assert.equal(Math.round(impliedDpiForNamedSize(3508, 4961, "A3")), 300);
  // A4 at 150 DPI is 8.268 x 11.693 in * 150 = 1240.2 x 1754.0 px, so 1241 x 1755
  // clears the floor and the often-quoted 1240 x 1754 falls just short (149.98).
  assert.ok(impliedDpiForNamedSize(1241, 1755, "A4") >= MIN_IMPLIED_DPI);
  assert.ok(impliedDpiForNamedSize(1240, 1754, "A4") < MIN_IMPLIED_DPI);
  // A-series is 1:sqrt(2), so an ISO-shaped file raises no crop finding.
  assert.ok(namedAspectDelta(2480, 3508, "A4") < 0.001);
  // 20x30 at 150 DPI needs 3000 x 4500; 24x30 needs 3600 x 4500.
  assert.equal(impliedDpiForNamedSize(3000, 4500, "20x30"), 150);
  assert.equal(impliedDpiForNamedSize(3600, 4500, "24x30"), 150);
});

test("flags a named-size crop mismatch as review, not a warranty fail", () => {
  const result = preflightImage(file("harbor-8x10.jpg"), 3000, 3000);
  assert.equal(result.sizeToken, "8x10");
  const mismatch = result.findings.find((finding) => finding.rule === "named_aspect");
  assert.ok(mismatch);
  assert.equal(mismatch.severity, "degrading");
});

test("blocks files over the 50 MiB ceiling", () => {
  const result = preflightImage(file("harbor-11x14.jpg", 60 * 1024 * 1024), 3300, 4200);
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
  assert.ok(isPrintSize("24x36"));
  assert.ok(!isPrintSize("9x13"));
});

test("a named size is matched in either orientation", () => {
  // A landscape 11x14 is a 14x11 print, and measuring it against portrait
  // inches would report a DPI failure on a file that is fine.
  assert.deepEqual(namedSizeInches("11x14", 4200, 3300), [14, 11]);
  assert.deepEqual(namedSizeInches("11x14", 3300, 4200), [11, 14]);
  assert.deepEqual(preflightImage(file("harbor-11x14.jpg"), 4200, 3300).findings, []);
});

test("defaults the compare size to the most common named token", () => {
  const files = [
    preflightImage(file("a-11x14.jpg"), 3300, 4200),
    preflightImage(file("b-11x14.jpg"), 3300, 4200),
    preflightImage(file("c-8x10.jpg"), 2400, 3000),
  ];
  assert.equal(defaultCompareSize(files), "11x14");
  assert.equal(defaultCompareSize([]), "11x14");
});

test("ranks the higher-DPI master first and names it as the recommendation", () => {
  const printReady = preflightImage(file("harbor-18x24.jpg"), 3600, 4800);
  const webExport = preflightImage(file("web-18x24.jpg"), 900, 1200);
  const comparison = comparePreflightCandidates([printReady, webExport], "18x24");

  assert.equal(comparison.recommendedFileName, "harbor-18x24.jpg");
  assert.equal(comparison.rows[0]?.fileName, "harbor-18x24.jpg");
  assert.equal(comparison.rows[0]?.recommended, true);
  assert.equal(comparison.rows[1]?.meetsDpiFloor, false);
  assert.match(comparison.reason, /harbor-18x24\.jpg/);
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

  assert.equal(webTagged.findings.some((f) => f.rule === "web_filename"), true);
  assert.equal(comparison.rows.find((r) => r.fileName === "web-8x10.jpg")?.meetsDpiFloor, true);
  assert.equal(comparison.rows.find((r) => r.fileName === "phone-8x10.jpg")?.meetsDpiFloor, false);
  assert.equal(comparison.recommendedFileName, null);
  assert.match(comparison.reason, /blocked/i);
  assert.doesNotMatch(comparison.reason, /None of these files meet the 150 DPI floor/);
});

test("a blocked file is never recommended, however many pixels it has", () => {
  // The ranking must not send an artist to a proof on a web export just
  // because it is the sharpest thing in the batch.
  const huge = preflightImage(file("web-16x20.jpg"), 8000, 10000);
  const modest = preflightImage(file("studio-16x20.jpg"), 2400, 3000);
  const comparison = comparePreflightCandidates([huge, modest], "16x20");
  assert.equal(comparison.rows[0]?.fileName, "studio-16x20.jpg");
  assert.equal(comparison.recommendedFileName, "studio-16x20.jpg");
});

test("reports when no file meets the DPI floor at the chosen size", () => {
  const small = preflightImage(file("phone-export.jpg"), 1200, 1600);
  const alsoSmall = preflightImage(file("instagram-square.jpg"), 1080, 1080);
  const comparison = comparePreflightCandidates([small, alsoSmall], "24x36");

  assert.equal(comparison.recommendedFileName, null);
  assert.equal(comparison.rows.every((row) => row.meetsDpiFloor === false), true);
  assert.match(comparison.reason, /None of these files meet the 150 DPI floor at 24x36/);
});

test("a lone passing file is recommended, and still asked to be compared", () => {
  // Upstream behaviour, pinned deliberately: one passing master above the
  // floor is a fine thing to print, so it is recommended — but with nothing to
  // rank it against, the reason asks for a second rather than implying the
  // tool chose it over alternatives.
  const only = preflightImage(file("harbor-11x14.jpg"), 3300, 4200);
  const comparison = comparePreflightCandidates([only], "11x14");
  assert.equal(comparison.recommendedFileName, "harbor-11x14.jpg");
  assert.match(comparison.reason, /Add another master/);
});

test("a lone blocked file is not recommended", () => {
  const only = preflightImage(file("web-11x14.jpg"), 3300, 4200);
  const comparison = comparePreflightCandidates([only], "11x14");
  assert.equal(comparison.recommendedFileName, null);
  assert.match(comparison.reason, /still blocked/);
});

test("an unsupported target size is refused rather than guessed", () => {
  const only = preflightImage(file("harbor-11x14.jpg"), 3300, 4200);
  assert.throws(() => comparePreflightCandidates([only], "9x13"), /Unsupported print size/);
});

test("implied DPI is pixels over inches at the target size", () => {
  assert.equal(Math.round(impliedDpiForNamedSize(3300, 4200, "11x14")), 300);
  assert.ok(impliedDpiForNamedSize(3600, 4800, "18x24") >= MIN_IMPLIED_DPI);
  assert.ok(impliedDpiForNamedSize(3600, 4800, "24x36") < MIN_IMPLIED_DPI);
});

test("a portrait file between the size's ratio and square stays portrait", () => {
  // By hand: 2400 px / 11 in = 218, 3000 px / 14 in = 214 -> 214 DPI portrait.
  assert.equal(Math.round(impliedDpiForNamedSize(2400, 3000, "11x14")), 214);
  assert.equal(Math.round(impliedDpiForNamedSize(3000, 2400, "11x14")), 214);
  // 4500/24 = 187.5, 5625/36 = 156.25: clears the 150 floor at 24x36.
  assert.equal(Math.round(impliedDpiForNamedSize(4500, 5625, "24x36")), 156);
  const master = preflightImage(file("art-24x36.jpg"), 4500, 5625);
  assert.ok(!rulesOf(master).includes("implied_dpi"));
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

// Quality re-audit 2026-12-01: the web-export token was a substring match, so
// "spiderweb" and "webster" were blocked; and a 149.9 DPI file read "150 DPI;
// floor is 150 DPI".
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
  const finding = result.findings.find((f) => f.rule === "implied_dpi");
  assert.equal(finding?.detail, "149.9 DPI at 11x14; floor is 150 DPI");
  const low = preflightImage(file("harbor-8x10.jpg"), 800, 1000);
  assert.equal(low.findings.find((f) => f.rule === "implied_dpi")?.detail, "100 DPI at 8x10; floor is 150 DPI");
});
