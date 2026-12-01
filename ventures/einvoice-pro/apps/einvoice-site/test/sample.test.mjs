// The worked example page ("example") shows the product's real output: content/sample-report.json
// must be what build-sample.mjs gets from the engine today, and every page language must show it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build, SAMPLE, SAMPLE_PATHS } from "../build.mjs";
import { SAMPLE_JSON, SAMPLE_LANGS, sampleInput, sampleReport, serialise } from "../build-sample.mjs";
import { esc } from "../content/format.mjs";
import { pathOf } from "../content/routes.mjs";
import { LANGS } from "../site.config.mjs";

const out = mkdtempSync(join(tmpdir(), "einvoice-sample-"));
build({ outDir: out });
const read = (rel) => readFileSync(join(out, rel), "utf8");
const pageOf = (lang) => read(`${pathOf("example", lang).slice(1)}index.html`);
const sha = (s) => createHash("sha256").update(s).digest("hex");

test("content/sample-report.json is the engine's output today (run `node build-sample.mjs` after an engine change)", async () => {
  const fresh = serialise(await sampleReport());
  assert.equal(readFileSync(SAMPLE_JSON, "utf8"), fresh);
});

test("the sample fails, two safe fixes apply, and the three findings left need the seller", () => {
  assert.deepEqual(SAMPLE_LANGS, LANGS);
  assert.equal(SAMPLE.input, sampleInput());
  assert.equal(SAMPLE.status, "fail");
  assert.equal(SAMPLE.profile, "xrechnung");
  assert.equal(SAMPLE.profileDetected, true);
  assert.deepEqual(
    SAMPLE.applied.map((a) => a.id),
    ["currency-case", "date-format"],
  );
  assert.deepEqual(SAMPLE.skipped, []);
  // The independent re-check of the corrected file agrees with the pipeline's own.
  assert.equal(SAMPLE.revalidationStatus, "fail");
  assert.equal(SAMPLE.fixedPasses, false);
  assert.deepEqual(SAMPLE.fixedRules, ["XR-002", "XR-004", "XR-014"]);
  assert.equal(sha(SAMPLE.fixed), SAMPLE.fixedSha256);
  assert.equal(sha(SAMPLE.input), SAMPLE.sha256);
  for (const lang of LANGS) {
    assert.deepEqual(
      SAMPLE.langs[lang].remaining.map((f) => f.rule),
      SAMPLE.fixedRules,
      lang,
    );
  }
  // The corrected file differs from the upload only on the two diff lines.
  const a = SAMPLE.input.split("\n");
  const b = SAMPLE.fixed.split("\n");
  assert.equal(a.length, b.length);
  assert.equal(a.filter((line, i) => line !== b[i]).length, 2);
});

test("every finding is explained in the page's own language (no checker text, no English-only notice)", () => {
  for (const lang of LANGS) {
    for (const f of [...SAMPLE.langs[lang].findings, ...SAMPLE.langs[lang].remaining]) {
      assert.equal(f.source, "template", `${lang} ${f.rule}`);
      assert.equal(f.notice, undefined, `${lang} ${f.rule}`);
    }
  }
});

test("each language's page shows every rule, explanation, fix and the diff, and links both files", () => {
  for (const lang of LANGS) {
    const html = pageOf(lang);
    const s = SAMPLE.langs[lang];
    for (const f of [...s.findings, ...s.remaining]) {
      assert.ok(html.includes(`<code>${esc(f.rule)}</code>`), `${lang}: ${f.rule}`);
      assert.ok(html.includes(esc(f.title)) || html.includes(esc(f.title).replace(/ ([:;?!»])/g, " $1")), `${lang}: title of ${f.rule}`);
    }
    for (const a of SAMPLE.applied) {
      for (const ch of a.changes) assert.ok(html.includes(`<code>${esc(ch.before)}</code>`), `${lang}: ${a.id}`);
      assert.ok(!html.includes(`<strong>${a.id}.</strong>`), `${lang}: ${a.id} has a label, not its id`);
    }
    assert.ok(html.includes(`<pre class="diff">${esc(SAMPLE.diff)}</pre>`), `${lang}: diff`);
    assert.ok(html.includes(`href="${SAMPLE_PATHS.input}"`), `${lang}: input link`);
    assert.ok(html.includes(`href="${SAMPLE_PATHS.fixed}"`), `${lang}: corrected link`);
    assert.ok(!/undefined|NaN|\[object/.test(html), `${lang}: no unfilled value`);
  }
  assert.equal(read(SAMPLE_PATHS.input.slice(1)), SAMPLE.input);
  assert.equal(read(SAMPLE_PATHS.fixed.slice(1)), SAMPLE.fixed);
});

test("every page's navigation links to the example", () => {
  for (const lang of LANGS) {
    for (const id of ["home", "accountants", "pricing"]) {
      const html = read(`${pathOf(id, lang).slice(1)}index.html`);
      assert.ok(html.includes(`href="${pathOf("example", lang)}"`), `${id}/${lang}`);
    }
  }
});
