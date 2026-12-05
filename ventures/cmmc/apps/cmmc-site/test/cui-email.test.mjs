// The "how to send CUI by email" page: every quotation is word for word in a saved source (the new
// fixtures/cui-email/ files hash-pinned here; fixtures/cui/ and fixtures/dfars/ pinned by their own
// pages' tests), the requirement rows are the calculator's own data, the readings are labelled ours,
// and the pages a reader comes from link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CUI_EMAIL_PATH,
  EMAIL_IDS,
  emailCounts,
  emailRequirements,
  QUOTES,
  WAYS,
} from "../src/cui-email.mjs";
import { buildPages } from "../src/pages.mjs";
import { requirementPath } from "../src/requirement-pages.mjs";
import { source } from "../src/site.mjs";
import { REQUIREMENTS } from "../src/sprs.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each saved source (read 1 Dec 2026; fixtures/cui-email/README.md).
const HASHES = {
  "cui-email/cfr-32-2002.14.txt":
    "9e4bb692f4c43b22f7e63e8abe80f18914241e5598b25db56275a6d0b29c31cc",
  "cui-email/nist-sp-800-171r2-3.13.8-3.1.3.txt":
    "89a867637dd131468a0cc7ece5b453da7a4824e5d97cc2ea7b229c4339c693e0",
};
const PINNED_ELSEWHERE = [
  "cui/cfr-32-2002.4.txt",
  "cui/cfr-32-2002.20.txt",
  "dfars/dfars-252.204-7012.txt",
];

test("the saved sources are the ones read", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(fixture("cui-email/cfr-32-2002.14.txt").startsWith("§ 2002.14 Safeguarding."));
  assert.ok(fixture("cui-email/nist-sp-800-171r2-3.13.8-3.1.3.txt").startsWith("3.13.8"));
});

test("every quotation is word for word in its source", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(HASHES, file) || PINNED_ELSEWHERE.includes(file), `${id}: ${file}`);
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not in ${file}`);
  }
});

test("the requirement rows are the official text and the calculator's points", () => {
  const rows = emailRequirements();
  assert.deepEqual(
    rows.map((r) => r.nistId),
    EMAIL_IDS,
  );
  for (const r of rows) {
    const x = REQUIREMENTS.find((y) => y.nistId === r.nistId);
    assert.equal(r.text, x.text);
    assert.equal(r.weight, x.weight);
    assert.equal(r.path, requirementPath(r.code));
  }
  // The saved NIST text agrees with the official extract for 3.13.8 and 3.1.3.
  const nist = flat(fixture("cui-email/nist-sp-800-171r2-3.13.8-3.1.3.txt"));
  for (const id of ["3.13.8", "3.1.3"])
    assert.ok(nist.includes(REQUIREMENTS.find((y) => y.nistId === id).text), id);
  assert.equal(rows.find((r) => r.nistId === "3.1.20").poamNever, true);
  assert.equal(rows.find((r) => r.nistId === "3.13.8").weight, 3);
});

test("every way names real requirements on the page", () => {
  for (const w of WAYS) {
    assert.ok(["fits", "depends", "no"].includes(w.ok), w.way);
    for (const id of w.ids) assert.ok(EMAIL_IDS.includes(id), `${w.way}: ${id}`);
  }
  assert.deepEqual(emailCounts(), { quotes: 16, ways: 6, fits: 4, depends: 1, no: 1 });
});

test("the page shows every quotation, labels its readings, and is linked from where readers come", () => {
  const pages = buildPages();
  const page = pages.find((p) => p.path === CUI_EMAIL_PATH);
  assert.ok(page);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const id of ["nist-800-171r2", "dfars-7012", "cfr-2002-14", "cfr-2002-20"])
    assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /not a determination/);
  assert.match(page.body, /our reading/i);
  assert.ok(page.faq.length >= 5);
  assert.equal(
    (page.body.match(/<tr><th scope="row">/g) ?? []).length,
    EMAIL_IDS.length + WAYS.length,
  );
  for (const from of [
    "/fci-vs-cui",
    "/cmmc-cloud-service-providers",
    "/fips-validated-encryption-cmmc",
    ...emailRequirements().map((r) => r.path),
  ])
    assert.ok(pages.find((p) => p.path === from).body.includes(`href="${CUI_EMAIL_PATH}"`), from);
});
