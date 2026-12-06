// levelset-alternatives.html states counts of what PayApps covers. Bind them to the app's code so
// the page cannot drift when states are added (or removed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const here = new URL("./", import.meta.url);
const app = new URL("../payapps/", import.meta.url);
const page = readFileSync(new URL("levelset-alternatives.html", here), "utf8");
const count = (key) => Number(page.match(new RegExp(`data-count="${key}">(\\d+)<`))[1]);

test("lien deadline states match LIEN_DEADLINE_STATES (D.C. said separately)", () => {
  const src = readFileSync(new URL("apps/payapps/src/shared/lien-deadline-states.ts", app), "utf8");
  const list = src.match(/LIEN_DEADLINE_STATES = \[([^\]]*)\]/)[1].match(/"([A-Z]{2})"/g).map((s) => s.slice(1, 3));
  assert.ok(list.includes("DC"));
  assert.equal(count("lien-states"), list.length - 1);
});

test("statutory waiver states match the lien-waivers package's state forms pages", () => {
  const pages = readdirSync(here).filter((f) => f.endsWith("-lien-waiver-forms.html") && f !== "lien-waiver-forms-by-state.html");
  assert.equal(count("waiver-states"), pages.length);
  for (const f of pages) {
    const name = f.replace("-lien-waiver-forms.html", "").replace(/(^|-)([a-z])/g, (_, s, c) => (s ? " " : "") + c.toUpperCase());
    assert.ok(page.includes(name), `${name} named on the page`);
  }
});

test("page says PayApps does not mail or file, and makes no price claim about Levelset", () => {
  assert.match(page, /does not mail, serve or file anything/);
  assert.match(page, /does <strong>not<\/strong> mail notices/);
  assert.doesNotMatch(page.replace(/<!-- cta-status[\s\S]*?\/cta-status -->/, ""), /\$\d/);
});
