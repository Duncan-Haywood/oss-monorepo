// A two-digit year typed into a date box (Chrome keeps "26" as 0026) must be refused, not counted.
// Date.UTC maps years 0 to 99 to 1900 to 1999, so before this every calculator below dated a
// "0026-05-01" last day as 1926 and told the user the Miller Act notice and suit dates had passed
// (red team 2026-11-28). The sweep imports every module here that exports parseDate, so a new
// calculator with its own copy is checked too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const typos = ["0026-05-01", "0002-05-01", "0202-05-01", "1026-05-01"];
const bad = (v) => v === null || Number.isNaN(v);

test("every exported parseDate refuses a year before 1900 and keeps a real one", async () => {
  const mods = readdirSync(dir).filter((f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs"));
  let checked = 0;
  for (const f of mods) {
    if (!/export (function|const) parseDate\b/.test(readFileSync(new URL(f, dir), "utf8"))) continue;
    const { parseDate } = await import(new URL(f, dir));
    for (const t of typos) assert.ok(bad(parseDate(t)), `${f}: parseDate(${t}) should be refused, got ${parseDate(t)}`);
    assert.ok(!bad(parseDate("2026-05-01")) && parseDate("2026-05-01") !== undefined, `${f}: 2026-05-01`);
    assert.ok(!bad(parseDate("1999-12-31")), `${f}: 1999-12-31`);
    checked++;
  }
  assert.ok(checked >= 4, `only ${checked} modules export parseDate`);
});

test("the Miller Act calculator asks for the year again instead of dating 0026 as 1926", async () => {
  const { millerDeadlines } = await import("./millerbond.mjs");
  const r = millerDeadlines({ tier: "second", lastDay: "0026-05-01", today: "2026-11-28" });
  assert.equal(r.notice, null);
  assert.match(r.errors.join(" "), /Last day/);
});

test("prompt payment and retainage letters refuse a two-digit year", async () => {
  const { promptPayInterest, retainageRelease } = await import("./calc.mjs");
  const p = promptPayInterest({ amount: "1000", received: "0026-05-01", paid: "2026-06-01", days: "7", rate: "1" });
  assert.ok(p.errors.length, "promptPayInterest");
  const r = retainageRelease({ held: "1000", trigger: "0026-05-01", days: "30", today: "2026-11-28" });
  assert.ok(r.errors.length, "retainageRelease");
});

test("each state bond page's calculator reads a date only with a year from 1900", () => {
  const pages = readdirSync(dir).filter((f) => /stateBondClaim\(/.test(f.endsWith(".html") ? readFileSync(new URL(f, dir), "utf8") : ""));
  assert.ok(pages.length >= 38, `${pages.length} bond pages`);
  for (const f of pages) {
    const m = /const read = \(id\) => \{ const v = document\.getElementById\(id\)\.value; return (\/.+?\/)\.test\(v\)/.exec(readFileSync(new URL(f, dir), "utf8"));
    assert.ok(m, `${f}: read() not found`);
    const re = new Function(`return ${m[1]}`)();
    for (const t of typos) assert.ok(!re.test(t), `${f}: accepts ${t}`);
    assert.ok(re.test("2026-05-01") && re.test("1999-12-31"), f);
  }
});
