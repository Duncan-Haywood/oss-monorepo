// The CMMC MFA page: every quotation is word for word in a saved source (fixtures/mfa/ hash-pinned here;
// fixtures/fips/ pinned by test/fips.test.mjs), the rule matches the requirement's words, the requirement
// rows, objectives and score stages are the calculator's own data, the readings are labelled ours, and the
// pages a reader comes from link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  MFA_IDS,
  MFA_PATH,
  mfaCounts,
  mfaObjectives,
  mfaRequirements,
  mfaRule,
  mfaStages,
  QUOTES,
  SITUATIONS,
} from "../src/mfa.mjs";
import { buildPages } from "../src/pages.mjs";
import { requirementPath } from "../src/requirement-pages.mjs";
import { source } from "../src/site.mjs";
import { REQUIREMENTS } from "../src/sprs.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of the saved source (read 3 Dec 2026; fixtures/mfa/README.md).
const HASHES = {
  "mfa/nist-sp-800-171r2-3.5.3.txt":
    "75736e08eebac57153ca8df05f2429ebbc5fd67e466cd3dbb8f8e711794519cb",
};
const PINNED_ELSEWHERE = ["fips/cfr-32-170.21.txt", "fips/cfr-32-170.24.txt"];

test("the saved source is the one read", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(fixture("mfa/nist-sp-800-171r2-3.5.3.txt").startsWith("3.5.3"));
});

test("every quotation is word for word in its source", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(HASHES, file) || PINNED_ELSEWHERE.includes(file), `${id}: ${file}`);
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not in ${file}`);
  }
});

test("the saved NIST text agrees with the official extract for 3.5.3 and 3.7.5", () => {
  const nist = flat(fixture("mfa/nist-sp-800-171r2-3.5.3.txt"));
  for (const id of ["3.5.3", "3.7.5"])
    assert.ok(nist.includes(REQUIREMENTS.find((y) => y.nistId === id).text), id);
});

test("the rule is the requirement's own words", () => {
  // "for local and network access to privileged accounts and for network access to non-privileged accounts"
  assert.equal(mfaRule({ privileged: true, access: "local" }), true);
  assert.equal(mfaRule({ privileged: true, access: "network" }), true);
  assert.equal(mfaRule({ privileged: false, access: "network" }), true);
  assert.equal(mfaRule({ privileged: false, access: "local" }), false);
  // "Remote access is a type of network access"
  assert.equal(mfaRule({ privileged: false, access: "remote" }), true);
  assert.throws(() => mfaRule({ privileged: false, access: "console" }));
  assert.deepEqual(mfaCounts(), {
    quotes: 16,
    situations: 9,
    needed: 7,
    notNeeded: 2,
    maintenance: 2,
  });
  for (const s of SITUATIONS.filter((x) => x.maintenance))
    assert.notEqual(s.access, "local", s.who);
});

test("the requirement rows, objectives and score stages are the calculator's", () => {
  const rows = mfaRequirements();
  assert.deepEqual(
    rows.map((r) => r.nistId),
    MFA_IDS,
  );
  for (const r of rows) {
    const x = REQUIREMENTS.find((y) => y.nistId === r.nistId);
    assert.equal(r.text, x.text);
    assert.equal(r.weight, x.weight);
    assert.equal(r.path, requirementPath(r.code));
  }
  assert.deepEqual(
    rows.map((r) => [r.weight, r.poamOk]),
    [
      [5, false],
      [1, true],
      [5, false],
    ],
  );
  assert.equal(mfaObjectives().length, 4);
  assert.match(mfaObjectives()[0], /privileged accounts are identified/);
  assert.deepEqual(
    mfaStages().map((s) => [s.score, s.conditional]),
    [
      [105, false],
      [107, false],
      [110, true],
    ],
  );
});

test("the page shows every quotation, labels its readings, and is linked from where readers come", () => {
  const pages = buildPages();
  const page = pages.find((p) => p.path === MFA_PATH);
  assert.ok(page);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const id of ["nist-800-171r2", "nist-800-171a", "cfr-170-24", "cfr-170-21"])
    assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /not a determination/);
  assert.match(page.body, /our reading/i);
  assert.ok(page.faq.length >= 5);
  assert.equal(
    (page.body.match(/<tr><th scope="row">/g) ?? []).length,
    MFA_IDS.length + SITUATIONS.length + mfaStages().length,
  );
  for (const from of [
    "/cmmc-identification-authentication-template",
    "/cmmc-remote-access-wireless-template",
    ...mfaRequirements().map((r) => r.path),
  ])
    assert.ok(pages.find((p) => p.path === from).body.includes(`href="${MFA_PATH}"`), from);
});
