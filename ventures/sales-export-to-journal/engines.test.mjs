import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { SOURCES, compare } from "./copy-engines.mjs";
import { PLATFORMS } from "./calc.mjs";

// The hub's readers must be byte-for-byte copies of the single-platform tools. If this fails, a fix
// landed in one tool and not here: run `node ventures/sales-export-to-journal/copy-engines.mjs`.
test("every engine is an exact copy of its single-platform tool", () => {
  const off = compare().filter((r) => r.state !== "same");
  assert.deepEqual(off, [], "run copy-engines.mjs to copy the sources over");
});

test("every engine file and every platform has a source listed", () => {
  const files = readdirSync(new URL("./engines/", import.meta.url)).map((f) => f.replace(/\.mjs$/, "")).sort();
  assert.deepEqual(Object.keys(SOURCES).sort(), files);
  assert.deepEqual(PLATFORMS.map((p) => p.id).sort(), files);
});

// Red-team run of 2026-12-04: when a file carried its own payout row, nine readers dropped the
// "Deposit in your bank" figure without a word, so a deposit that disagreed read as agreeing.
// Every engine whose sample states one deposit must flag a typed figure one cent off.
test("a typed deposit one cent off the file's own payout is never accepted silently", async () => {
  const checked = [];
  for (const id of Object.keys(SOURCES)) {
    const m = await import(`./engines/${id}.mjs`);
    const sample = m.sampleReport();
    const base = m.validate(sample);
    const stated = (base.payouts || []).filter((p) => p.stated !== null);
    if (stated.length !== 1) continue;
    const flagged = (r) => r.findings.filter((f) => f.severity !== "info").length;
    const off = m.validate(sample, { expected: stated[0].stated + 1 });
    assert.ok(flagged(off) > flagged(base), `${id}: a deposit 1 cent off ${stated[0].stated} raised nothing`);
    checked.push(id);
  }
  assert.ok(checked.length >= 10, `only ${checked.join(", ")} were checked`);
});
