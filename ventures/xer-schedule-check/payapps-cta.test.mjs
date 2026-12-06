import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { apply, block, pages, signupUrl, START, END } from "./payapps-cta.mjs";
import { APP_URL } from "../pay-app-guides/cta.mjs";

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

test("every page carries exactly the block payapps-cta.mjs writes (run `node payapps-cta.mjs` after a switch flips)", () => {
  const names = pages();
  assert.ok(names.length >= 19, `only ${names.length} pages`);
  for (const name of names) {
    const html = read(name);
    assert.equal(apply(html, name), html, `${name} is stale: run node ventures/xer-schedule-check/payapps-cta.mjs`);
    if (APP_URL) {
      assert.equal(html.split(START).length, 2, `${name}: one block`);
      assert.ok(html.indexOf(END) < html.lastIndexOf("</main>"), `${name}: block inside <main>`);
    }
  }
});

test("apply is idempotent and replaces an old block", () => {
  const html = "<main>\n<p>x</p>\n</main>\n";
  const once = apply(html, "a.html", "https://app.example", false);
  assert.equal(apply(once, "a.html", "https://app.example", false), once);
  const flipped = apply(once, "a.html", "https://app.example", true);
  assert.match(flipped, /\$99 to \$249 a month/);
  assert.doesNotMatch(flipped, /not on sale yet/);
  assert.equal(flipped.split(START).length, 2);
  assert.equal(apply(once, "a.html", null, false), html, "no app URL removes the block");
});

test("the sign-up link names the page that sent the visitor, HTML-escaped", () => {
  assert.equal(signupUrl("https://app.example/", "index.html"), "https://app.example/?signup&from=xer-schedule-check");
  assert.equal(signupUrl("https://app.example", "how-to-x.html"), "https://app.example/?signup&from=xer-schedule-check%2Fhow-to-x");
  assert.match(block("index.html", "https://app.example", false), /href="https:\/\/app\.example\/\?signup&amp;from=xer-schedule-check"/);
});

test("copy keeps the honesty rules: plans not on sale, AIA note, the tool's no-upload promise", () => {
  const b = block("index.html", "https://app.example", false);
  assert.match(b, /not on sale yet/);
  assert.match(b, /Not affiliated with the AIA/);
  assert.match(b, /nothing from this page or your schedule file is sent to it/);
  assert.doesNotMatch(b, /\bcustomers\b|\brated\b|trusted by|\d+ (contractors|companies)/i);
});
