// The artifact hashing page: every quotation is word for word in the saved 32 CFR 170.16/170.17
// text (hashes pinned), the hasher's CSV matches the workspace's own artifact list, the pure helpers
// behave, and the open build ships the page script and its module.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CSV_HEADER,
  displayName,
  hex,
  listCsv,
  listIssues,
  manifest,
} from "../src/artifact-hash-lib.mjs";
import { HASH_PATH, QUOTES } from "../src/artifact-hashes.mjs";
import { build } from "../src/build.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const sha = (s) => createHash("sha256").update(s).digest("hex");

// sha256 of each saved text (eCFR versioner API, 2026-11-01 point in time, read 29 Nov 2026).
const PINNED = {
  "cfr170/cfr-32-170.16.txt": "97371689c97da8da3579e84c09cd39463ed1bb8bf3f578c823fb1ab0bbbd49b8",
  "cfr170/cfr-32-170.17.txt": "02a1b028db3da657c62887cb11719dbc9e47bc77b2cfe0c8bbf940c74f8f0763",
};

test("the saved regulation texts are the ones read", () => {
  for (const [f, h] of Object.entries(PINNED)) assert.equal(sha(fixture(f)), h, f);
});

test("every quotation is word for word in its saved text", () => {
  for (const [id, x] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(PINNED, x.file), `${id}: ${x.file} not pinned`);
    assert.ok(fixture(x.file).includes(x.text), `${id} not in ${x.file}`);
  }
});

test("170.16 has no hashing sentence, as the page says", () => {
  assert.ok(!/hash/i.test(fixture("cfr170/cfr-32-170.16.txt")));
  assert.match(fixture("cfr170/cfr-32-170.17.txt"), /NIST-approved hashing algorithm/);
});

test("the CSV header starts with the workspace's artifact list columns", () => {
  const app = readFileSync(
    new URL("../../cmmc/src/shared/artifact-list.ts", import.meta.url),
    "utf8",
  );
  const block = app.match(/ARTIFACT_CSV_HEADER = \[([\s\S]*?)\] as const/);
  assert.ok(block);
  const cols = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(CSV_HEADER.slice(0, 3), cols.slice(0, 3));
  assert.match(app, /ARTIFACT_HASH_ALGORITHM = "SHA-256"/);
});

test("hex, list, manifest and the checks", () => {
  assert.equal(hex(new Uint8Array([0, 15, 255]).buffer), "000fff");
  const a = { name: "b.pdf", sha256: sha("b"), size: 1 };
  const b = { name: "=cmd.pdf", sha256: sha("x"), size: 3 };
  const csv = listCsv([a, b]);
  assert.equal(
    csv,
    `${CSV_HEADER.join(",")}\r\n'=cmd.pdf,${sha("x")},SHA-256,3\r\nb.pdf,${sha("b")},SHA-256,1\r\n`,
  );
  assert.equal(manifest([a]), `${sha("b")}  b.pdf\n`);
  assert.equal(manifest([]), "");
  assert.deepEqual(listIssues([a, b]), []);
  const issues = listIssues([
    a,
    { name: "B.pdf", sha256: sha("other"), size: 2 },
    { name: "copy.pdf", sha256: sha("b"), size: 1 },
    { name: "empty.txt", sha256: sha(""), size: 0 },
  ]);
  assert.equal(issues.length, 3);
  assert.match(issues[0], /share this name/);
  assert.match(issues[1], /b\.pdf, copy\.pdf: the same contents 2 times/);
  assert.match(issues[2], /empty/);
});

test("displayName keeps the folder path and drops control characters", () => {
  assert.equal(
    displayName({ name: "x.pdf", webkitRelativePath: "ev\\3.1\\x.pdf" }),
    "ev/3.1/x.pdf",
  );
  assert.equal(displayName({ name: "a\nb.pdf", webkitRelativePath: "" }), "a_b.pdf");
});

test("the page shows every quotation, cites its sources and ships its script", () => {
  const page = buildPages().find((p) => p.path === HASH_PATH);
  assert.ok(page);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const id of ["cfr-170-17", "cfr-170-16", "fips-180-4"])
    assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /Nothing is uploaded or stored/);
  assert.match(page.body, /not a CUI enclave/);
  const files = build({});
  const html = files["cmmc-artifact-hashing.html"];
  assert.ok(html.includes('src="./artifact-hash-page.js"'));
  assert.ok(html.includes('id="hash-files"'));
  const pageJs = files["artifact-hash-page.js"];
  for (const m of pageJs.matchAll(/from "\.\/([^"]+)"/g))
    assert.ok(Object.hasOwn(files, m[1]), `${m[1]} not built`);
  assert.ok(
    !/fetch\(|XMLHttpRequest|sendBeacon|localStorage/.test(pageJs + files["artifact-hash-lib.js"]),
  );
  assert.ok(
    !/innerHTML|outerHTML|insertAdjacentHTML/.test(pageJs),
    "build the result with DOM nodes only",
  );
  assert.ok(files["sitemap.xml"].includes("/cmmc-artifact-hashing"));
});
