// The free SSP template (.docx): every requirement, objective, point value and POA&M verdict is in
// the document, in order and in the right requirement's block; the package is a valid zip of
// well-formed XML; LibreOffice opens it (skipped without soffice); the page links the file and maps
// all eight 3.12.4 objectives.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { build } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { poamCounts } from "../src/poam-rules.mjs";
import { PARTIAL, REQUIREMENTS, SSP_ID } from "../src/sprs.mjs";
import {
  buildSspDocx,
  OBJECTIVES,
  objectiveRef,
  POAM_ROWS,
  poamText,
  pointsText,
  SSP_FILE,
  SSP_OBJECTIVE_MAP,
  SSP_PATH,
  statusChoices,
} from "../src/ssp-template.mjs";

/** name -> text, read through the central directory. */
function unzip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(end >= 0, "end of central directory");
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30);
    const comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    out.set(name, inflateRawSync(buf.subarray(start, start + size)).toString("utf8"));
    at += 46 + nameLen + extra + comment;
  }
  return out;
}

/** Throws unless every tag closes in order (no attribute or entity checks beyond the basics). */
function assertWellFormed(name, text) {
  const body = text.replace(/^<\?xml[^>]*\?>\s*/, "");
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)([^>]*?)(\/?)>/g)) {
    const [, close, tag, , self] = m;
    if (self) continue;
    if (close) assert.equal(stack.pop(), tag, `${name}: </${tag}> closes the wrong element`);
    else stack.push(tag);
  }
  assert.deepEqual(stack, [], `${name}: unclosed ${stack.join(", ")}`);
  // Check each text run between tags (split, not a tag-stripping replace).
  for (const run of body.split(/<[^>]*>/)) {
    assert.doesNotMatch(run, /&(?!(amp|lt|gt|quot|apos);)/, `${name}: raw &`);
  }
}

const parts = unzip(buildSspDocx());
const docXml = parts.get("word/document.xml") ?? "";
/** The document's paragraphs as plain text, entities decoded. */
const paras = [...docXml.matchAll(/<w:p>(.*?)<\/w:p>/g)].map((m) =>
  [...m[1].matchAll(/<w:t[^>]*>(.*?)<\/w:t>/g)]
    .map((t) => t[1])
    .join("")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&"),
);

test("the package has the parts Word needs, each well-formed", () => {
  assert.deepEqual(
    [...parts.keys()].sort(),
    [
      "[Content_Types].xml",
      "_rels/.rels",
      "docProps/core.xml",
      "word/_rels/document.xml.rels",
      "word/document.xml",
      "word/styles.xml",
    ].sort(),
  );
  for (const [name, text] of parts) assertWellFormed(name, text);
  // Every paragraph and character style the body names is defined.
  const styles = parts.get("word/styles.xml") ?? "";
  for (const m of docXml.matchAll(/<w:(?:pStyle|rStyle|tblStyle) w:val="([^"]+)"/g))
    assert.match(styles, new RegExp(`w:styleId="${m[1]}"`), `style ${m[1]}`);
});

test("all 110 requirements, word for word and in order, each with its own block", () => {
  assert.equal(REQUIREMENTS.length, 110);
  let at = 0;
  for (const r of REQUIREMENTS) {
    const head = paras.indexOf(r.code, at);
    assert.ok(head > at, `${r.code} heading after the previous one`);
    assert.equal(paras[head + 1], r.text, `${r.code} official text`);
    const next = REQUIREMENTS[REQUIREMENTS.indexOf(r) + 1];
    const end = next
      ? paras.indexOf(next.code, head + 1)
      : paras.indexOf("7. Plan of action and milestones (open items)");
    const block = paras.slice(head, end);
    const field = (label) => block[block.indexOf(label) + 1];
    assert.equal(field("Points if not met"), pointsText(r), `${r.code} points`);
    assert.equal(field("On a POA&M"), poamText(r), `${r.code} POA&M`);
    assert.equal(
      field("Status"),
      statusChoices(r.nistId)
        .map((s) => `☐ ${s}`)
        .join("   "),
    );
    const objectives = block.filter((t) => t.startsWith(`${r.nistId}[`));
    assert.deepEqual(
      objectives,
      (OBJECTIVES.get(r.nistId) ?? []).map((o, i) => `${objectiveRef(r.nistId, i)} ${o}`),
      `${r.code} objectives`,
    );
    at = head;
  }
});

test("320 objectives, partial credit only where the methodology allows it, the SSP's own line", () => {
  const all = paras.filter((t) => /^3\.\d+\.\d+\[[a-z]\] /.test(t));
  // Each objective once in section 6, and 3.12.4's eight again in the closing map's table.
  assert.equal(all.length, 320 + 8);
  for (const r of REQUIREMENTS)
    assert.equal(statusChoices(r.nistId).length, PARTIAL[r.nistId] ? 4 : 3, r.nistId);
  assert.deepEqual(Object.keys(PARTIAL).sort(), ["3.13.11", "3.5.3"]);
  const ssp = REQUIREMENTS.find((r) => r.nistId === SSP_ID);
  assert.ok(ssp);
  assert.match(pointsText(ssp), /no score/);
  assert.match(poamText(ssp), /^Never: no points/);
  assert.equal(pointsText(REQUIREMENTS[0]), "5");
  assert.equal(SSP_OBJECTIVE_MAP.length, 8);
});

test("the sections follow the app's SSP, and the POA&M note's numbers are poamCounts'", () => {
  const order = [
    "Plan identification",
    "Requirement baseline",
    "1. System description",
    "2. System boundary",
    "Asset inventory (32 CFR 170.19(c))",
    "External service providers (32 CFR 170.19(c)(2))",
    "3. Environment of operation",
    "4. Connections to other systems",
    "5. Self-assessment summary",
    "6. Requirement implementation",
    "7. Plan of action and milestones (open items)",
    "8. Security policies",
    "Revision history",
    "Where this plan answers 3.12.4",
  ];
  const idx = order.map((h) => paras.indexOf(h));
  for (const [i, n] of idx.entries()) assert.ok(n >= 0, order[i]);
  assert.deepEqual(
    [...idx].sort((a, b) => a - b),
    idx,
  );
  // The app's renderer uses the same numbered headings.
  const render = readFileSync(
    new URL("../../cmmc/src/worker/services/ssp/render.ts", import.meta.url),
    "utf8",
  );
  for (const h of order.filter((x) => /^\d\. /.test(x))) assert.ok(render.includes(`## ${h}`), h);
  const c = poamCounts();
  assert.ok(paras.some((t) => t.includes(`(${c.yes} of ${c.total}, plus 3.13.11`)));
  assert.equal(paras.filter((t) => t === "[3.x.y]").length, POAM_ROWS);
});

test("the page links the file, maps every 3.12.4 objective, and the build writes the .docx", () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ssp-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    assert.ok(Buffer.isBuffer(files[SSP_FILE]), "build writes the .docx");
    const page = files[`${SSP_PATH.slice(1)}/index.html`] ?? files[`${SSP_PATH.slice(1)}.html`];
    assert.ok(
      page,
      `page for ${SSP_PATH} in ${Object.keys(files).filter((k) => k.includes("ssp"))}`,
    );
    const fileRe = SSP_FILE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(page, new RegExp(`href="[^"]*${fileRe}" download`));
    for (let i = 0; i < 8; i++) assert.ok(page.includes(objectiveRef(SSP_ID, i)), `objective ${i}`);
    assert.match(page, /not legal advice/);
    const req = files["ca-l2-3-12-4/index.html"] ?? files["ca-l2-3-12-4.html"];
    assert.ok(req?.includes("cmmc-ssp-template"), "3.12.4's page links the template");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const soffice = spawnSync("soffice", ["--version"], { encoding: "utf8" }).status === 0;
test("LibreOffice opens it and reads every requirement", {
  skip: !soffice && "soffice not installed",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "cmmc-ssp-lo-"));
  try {
    const src = join(dir, SSP_FILE);
    writeFileSync(src, buildSspDocx());
    execFileSync(
      "soffice",
      [
        "--headless",
        `-env:UserInstallation=file://${dir}/profile`,
        "--convert-to",
        "txt:Text",
        "--outdir",
        dir,
        src,
      ],
      { stdio: "ignore", timeout: 180_000 },
    );
    const text = readFileSync(join(dir, SSP_FILE.replace(/\.docx$/, ".txt")), "utf8");
    for (const r of REQUIREMENTS) assert.ok(text.includes(r.code), r.code);
    assert.ok(text.includes("System Security Plan"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
