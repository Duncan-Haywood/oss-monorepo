/**
 * Print-file preflight: the floor spec for a print master, and the comparison
 * that ranks several exports against one target print size.
 *
 * Ported 1:1 from `../src/lib/print-file-preflight.ts`. That copy is real,
 * tested and complete, and it is also unreachable: it lives in a Next.js app,
 * so `platform/pages/build.mjs` never publishes it and the front-door mirror
 * never sees it. This file is the same arithmetic in plain ESM, which is the
 * shape the delivery path can actually put in front of an artist.
 *
 * `parity.test.mjs` reads the TypeScript source as text and pins every
 * constant and every emitted rule id against this port, so a floor changed in
 * one place fails the build rather than quietly serving two different specs.
 *
 * What it decides, and what it refuses to: this reads a file's declared type,
 * its byte size, its filename, and the pixel dimensions the browser reports.
 * From those it can say whether a master clears a documented DPI floor at a
 * named print size. It cannot judge colour, sharpness, paper, or whether a
 * particular lab will accept the file, and PREFLIGHT_DISCLAIMER travels with
 * every record it produces because a passing row is easy to mistake for a
 * print-ready warranty.
 */

export const PRINT_FILE_SPEC_ID = "print-atelier-floor-2026-08-24";
export const MIN_IMPLIED_DPI = 150;
export const PIXEL_FLOOR_SHORT_EDGE = 1500;
export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_COMPARE_FILES = 5;
export const DEFAULT_COMPARE_SIZE = "11x14";

const WEB_FILENAME_TOKENS = ["web", "thumbnail", "lowres", "instagram", "facebook"];
const PRINT_SIZES = {
  "5x7": [5, 7],
  "8x10": [8, 10],
  "11x14": [11, 14],
  "11x17": [11, 17],
  "12x16": [12, 16],
  "16x20": [16, 20],
  "18x24": [18, 24],
  "20x30": [20, 30],
  "24x30": [24, 30],
  "24x36": [24, 36],
  // ISO 216 A-series, named in a filename as "a4", "A3" and so on. Sizes are
  // in millimetres (148 x 210 for A5) converted at exactly 25.4 mm an inch.
  A5: [148 / 25.4, 210 / 25.4],
  A4: [210 / 25.4, 297 / 25.4],
  A3: [297 / 25.4, 420 / 25.4],
  A2: [420 / 25.4, 594 / 25.4],
  A1: [594 / 25.4, 841 / 25.4],
};

export const PREFLIGHT_DISCLAIMER =
  "Limited automated evidence, not a print-ready warranty or lab approval. Confirm requirements with your printer.";

/**
 * A web-export token counts only as a whole word in the filename, delimited by
 * anything that is not a letter: "harbor-web-1080.jpg" and "web1080.jpg" are
 * flagged, "spiderweb-8x10.jpg" and "webster-portrait.jpg" are not (quality
 * audit 2026-12-01, defect 3: a substring match blocked legitimate masters).
 */
export function findWebToken(fileName) {
  const name = fileName.toLowerCase();
  return WEB_FILENAME_TOKENS.find((token) =>
    new RegExp(`(^|[^a-z])${token}(?![a-z])`).test(name),
  );
}

/**
 * A DPI below the floor is shown rounded down to one decimal, so a file at
 * 149.9 reads "149.9 DPI; floor is 150", never "150 DPI; floor is 150".
 */
export function formatDpiBelowFloor(dpi) {
  const shown = Math.floor(dpi * 10) / 10;
  return Number.isInteger(shown) ? String(shown) : shown.toFixed(1);
}

/**
 * `file` needs only `name`, `size` and `type` — a real `File` works, and so
 * does a plain object, which is what keeps this testable without a browser.
 * Width and height come from the caller because reading them means asking the
 * browser to decode the image; see `readImageSize` in index.html.
 */
export function preflightImage(file, width, height) {
  const format = detectFormat(file);
  const findings = [];
  const sizeToken = findSizeToken(file.name);

  if (format === "tiff") {
    // A TIFF is a normal fine-art master, so it is measured like any other
    // file. It is a review finding, not a block, because labs differ: some
    // take TIFF, many print-on-demand services ask for JPEG or PNG.
    findings.push({
      rule: "tiff_format",
      detail: "TIFF master: confirm your lab accepts TIFF, or export a JPEG or PNG from it",
      severity: "degrading",
    });
  } else if (!["jpeg", "png"].includes(format)) {
    findings.push({
      rule: "format",
      detail: `${format} is not JPEG, PNG or TIFF`,
      severity: "blocking",
    });
  }
  if (file.size > MAX_BYTES) {
    findings.push({
      rule: "byte_size",
      detail: `${formatBytes(file.size)} exceeds 50 MiB`,
      severity: "blocking",
    });
  }
  const webToken = findWebToken(file.name);
  if (webToken) {
    findings.push({
      rule: "web_filename",
      detail: `filename contains web-export token '${webToken}'`,
      severity: "blocking",
    });
  }
  if (sizeToken) {
    // A filename that names its print size is a stronger signal than any pixel
    // count: it says what the artist intends to print, so the floor becomes
    // DPI at that size rather than a generic short-edge minimum.
    const inches = namedSizeInches(sizeToken, width, height);
    const dpi = Math.min(width / inches[0], height / inches[1]);
    if (dpi < MIN_IMPLIED_DPI) {
      findings.push({
        rule: "implied_dpi",
        detail: `${formatDpiBelowFloor(dpi)} DPI at ${sizeToken}; floor is ${MIN_IMPLIED_DPI} DPI`,
        severity: "blocking",
      });
    }
    const ratio = width / height;
    const expected = inches[0] / inches[1];
    if (Math.abs(ratio - expected) / expected > 0.04) {
      findings.push({
        rule: "named_aspect",
        detail: `${width}x${height} does not match the ${sizeToken} crop`,
        severity: "degrading",
      });
    }
  } else if (Math.min(width, height) < PIXEL_FLOOR_SHORT_EDGE) {
    findings.push({
      rule: "pixel_floor",
      detail: `short edge is ${Math.min(width, height)}px; floor is ${PIXEL_FLOOR_SHORT_EDGE}px`,
      severity: "blocking",
    });
  }

  return {
    fileName: file.name,
    format,
    bytes: file.size,
    width,
    height,
    sizeToken,
    findings,
  };
}

function detectFormat(file) {
  if (file.type === "image/jpeg") return "jpeg";
  if (file.type === "image/png") return "png";
  // Some browsers report an empty type for .tif files, so the extension counts too.
  if (file.type === "image/tiff" || (!file.type && /\.tiff?$/i.test(file.name))) return "tiff";
  return file.type || "unknown";
}

/** True when a file should be measured with readTiffSize, not an <img> decode. */
export function isTiffFile(file) {
  return detectFormat(file) === "tiff";
}

/**
 * Pixel width and height from a TIFF's first image directory (TIFF 6.0,
 * section 2: tags 256 ImageWidth and 257 ImageLength, SHORT or LONG). Most
 * browsers cannot decode TIFF in an <img>, so the page reads the header
 * instead. Returns null for anything that is not a classic TIFF (BigTIFF too).
 */
export function readTiffSize(bytes) {
  if (bytes.length < 8) return null;
  const little = bytes[0] === 0x49 && bytes[1] === 0x49;
  const big = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!little && !big) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(2, little) !== 42) return null;
  const ifd = view.getUint32(4, little);
  if (ifd + 2 > bytes.length) return null;
  const count = view.getUint16(ifd, little);
  let width = 0;
  let height = 0;
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > bytes.length) return null;
    const tag = view.getUint16(entry, little);
    if (tag !== 256 && tag !== 257) continue;
    const type = view.getUint16(entry + 2, little);
    const value =
      type === 3 ? view.getUint16(entry + 8, little) : type === 4 ? view.getUint32(entry + 8, little) : 0;
    if (tag === 256) width = value;
    else height = value;
  }
  return width > 0 && height > 0 ? { width, height } : null;
}

export function listPrintSizes() {
  return Object.keys(PRINT_SIZES);
}

export function printSizeLabel(sizeToken) {
  const pair = PRINT_SIZES[sizeToken];
  if (!pair) return sizeToken;
  // A-series sizes are defined in millimetres, so they are labelled in them.
  if (/^A\d$/.test(sizeToken)) {
    return `${sizeToken} (${Math.round(pair[0] * 25.4)} × ${Math.round(pair[1] * 25.4)} mm)`;
  }
  return `${pair[0]} × ${pair[1]} in`;
}

export function isPrintSize(sizeToken) {
  return sizeToken in PRINT_SIZES;
}

/** Orients the named size to match the file, so a landscape 11x14 is 14x11. */
export function namedSizeInches(sizeToken, width, height) {
  const pair = PRINT_SIZES[sizeToken];
  if (!pair) {
    throw new Error(`Unsupported print size token: ${sizeToken}`);
  }
  const [a, b] = pair;
  // Orient by the file itself: a portrait file prints portrait, even when its
  // shape sits between the size's ratio and square (2400x3000 at 11x14 is
  // 214 DPI portrait, not 171 turned sideways; quality audit 2026-12-01).
  const landscape = width > height;
  return landscape ? [b, a] : [a, b];
}

export function impliedDpiForNamedSize(width, height, sizeToken) {
  const inches = namedSizeInches(sizeToken, width, height);
  return Math.min(width / inches[0], height / inches[1]);
}

export function namedAspectDelta(width, height, sizeToken) {
  const inches = namedSizeInches(sizeToken, width, height);
  const ratio = width / height;
  const expected = inches[0] / inches[1];
  return Math.abs(ratio - expected) / expected;
}

export function defaultCompareSize(results) {
  const counts = new Map();
  for (const result of results) {
    if (!result.sizeToken) continue;
    counts.set(result.sizeToken, (counts.get(result.sizeToken) ?? 0) + 1);
  }
  let best = null;
  let bestCount = 0;
  for (const [token, count] of counts.entries()) {
    if (count > bestCount || (count === bestCount && best !== null && token < best)) {
      best = token;
      bestCount = count;
    }
  }
  return best ?? DEFAULT_COMPARE_SIZE;
}

/**
 * Ordered so the comparison never recommends a file the checks blocked, even
 * when it is the sharpest of the batch: passing first, then clearing the DPI
 * floor, then DPI itself, then fewer review findings, then raw short edge.
 */
function comparisonScore(row) {
  return [
    row.passed ? 1 : 0,
    row.meetsDpiFloor ? 1 : 0,
    row.dpiAtTarget,
    -row.reviewCount,
    Math.min(row.width, row.height),
  ];
}

function compareScores(left, right) {
  for (let index = 0; index < left.length; index += 1) {
    const delta = (right[index] ?? 0) - (left[index] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function comparePreflightCandidates(results, targetSize) {
  if (!isPrintSize(targetSize)) {
    throw new Error(`Unsupported print size token: ${targetSize}`);
  }

  const scored = results.map((result) => {
    const summary = summarizeFindings(result);
    const dpiAtTarget = impliedDpiForNamedSize(result.width, result.height, targetSize);
    const row = {
      fileName: result.fileName,
      passed: summary.passed,
      blockingCount: summary.blockingCount,
      reviewCount: summary.reviewCount,
      width: result.width,
      height: result.height,
      dpiAtTarget,
      meetsDpiFloor: dpiAtTarget >= MIN_IMPLIED_DPI,
      aspectDelta: namedAspectDelta(result.width, result.height, targetSize),
    };
    return { row, score: comparisonScore(row) };
  });

  scored.sort((left, right) => {
    const byScore = compareScores(left.score, right.score);
    if (byScore !== 0) return byScore;
    return left.row.fileName.localeCompare(right.row.fileName);
  });

  const winner = scored[0];
  // A tie is not a recommendation. Naming a "winner" between two identical
  // masters would be arbitrary advice the artist then pays a proof to test.
  const hasClearWinner =
    winner !== undefined &&
    winner.row.passed &&
    winner.row.meetsDpiFloor &&
    (scored.length === 1 || compareScores(winner.score, scored[1]?.score ?? []) < 0);

  const rows = scored.map((entry, index) => ({
    ...entry.row,
    rank: index + 1,
    recommended: hasClearWinner && index === 0,
  }));

  return {
    targetSize,
    fileCount: results.length,
    rows,
    recommendedFileName: hasClearWinner ? winner.row.fileName : null,
    reason: comparisonReason(rows, targetSize),
  };
}

function comparisonReason(rows, targetSize) {
  if (rows.length === 0) {
    return "Add two print masters to compare.";
  }
  if (rows.length === 1) {
    const only = rows[0];
    if (!only.meetsDpiFloor) {
      return `${only.fileName} does not clear the ${MIN_IMPLIED_DPI} DPI floor at ${targetSize}. Add another master to compare.`;
    }
    if (!only.passed) {
      return `${only.fileName} meets the ${MIN_IMPLIED_DPI} DPI floor at ${targetSize} but is still blocked. Add another master to compare.`;
    }
    return `Add another master to compare against ${only.fileName} at ${targetSize}.`;
  }

  const recommended = rows.find((row) => row.recommended);
  if (!recommended) {
    if (rows.every((row) => !row.meetsDpiFloor)) {
      return `None of these files meet the ${MIN_IMPLIED_DPI} DPI floor at ${targetSize}.`;
    }
    if (rows.every((row) => !row.passed)) {
      return `No file both passes the checks and meets the ${MIN_IMPLIED_DPI} DPI floor at ${targetSize}. A blocked file can still be above the floor — check the dated record before you pay for a proof.`;
    }
    return `These files are too close to rank at ${targetSize}. Check the dated record before you pay for a proof.`;
  }

  const dpi = Math.round(recommended.dpiAtTarget);
  const runnerUp = rows[1];
  if (runnerUp && (!runnerUp.passed || !runnerUp.meetsDpiFloor)) {
    return `${recommended.fileName} is the better master for ${targetSize} at ${dpi} DPI; the other files are below the floor or blocked.`;
  }
  return `${recommended.fileName} is the better master for ${targetSize} at ${dpi} DPI.`;
}

function findSizeToken(name) {
  const match = name.match(/(?<!\d)(\d{1,2})x(\d{1,2})(?!\d)/i);
  if (match) {
    const token = `${Math.min(Number(match[1]), Number(match[2]))}x${Math.max(Number(match[1]), Number(match[2]))}`;
    if (token in PRINT_SIZES) return token;
  }
  // "harbor-a3.jpg", "A4_final.png": an A-series name standing on its own,
  // so "a4" inside a longer word or number ("pizza4", "a40") is not a size.
  const iso = name.match(/(?<![a-z0-9])a([1-5])(?![a-z0-9])/i);
  return iso ? `A${iso[1]}` : null;
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function summarizeFindings(result) {
  const blockingCount = result.findings.filter((finding) => finding.severity === "blocking").length;
  const reviewCount = result.findings.filter((finding) => finding.severity === "degrading").length;
  return {
    blockingCount,
    reviewCount,
    passed: blockingCount === 0,
  };
}

export function buildPreflightExportRecord(result, generatedAt) {
  return {
    spec: PRINT_FILE_SPEC_ID,
    generatedAt,
    ...result,
    disclaimer: PREFLIGHT_DISCLAIMER,
  };
}

export function preflightExportFileName(fileName) {
  return `${fileName.replace(/[^a-z0-9._-]/gi, "-")}-preflight.json`;
}

export function buildBatchPreflightExportRecord(results, targetSize, generatedAt) {
  return {
    spec: PRINT_FILE_SPEC_ID,
    generatedAt,
    disclaimer: PREFLIGHT_DISCLAIMER,
    comparison: comparePreflightCandidates(results, targetSize),
    files: [...results],
  };
}

export function batchPreflightExportFileName(targetSize, generatedAt) {
  const stamp = generatedAt.replace(/[:.]/g, "-");
  return `print-masters-${targetSize}-${stamp}-preflight.json`;
}
